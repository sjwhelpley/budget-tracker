import { Prisma } from "@/app/generated/prisma/client";
import { monthEndExclusiveUtc, monthStartUtc } from "@/lib/ledger";
import { prisma } from "@/lib/prisma";

export type CreditCardRow = {
  id: string;
  name: string;
  /** The day of month the user entered (1–31). */
  dueDay: number;
  /** Due date within the viewed month, YYYY-MM-DD (clamped to the month's last day). */
  dueOn: string;
  /** True when the month is shorter than `dueDay`, so `dueOn` was moved earlier. */
  clamped: boolean;
  /** A transaction for this card's payee already exists in the viewed month. */
  added: boolean;
};

/**
 * Due date of a card in a given month. A day past the end of the month
 * (31 in April, 30 in February, …) falls back to the month's last day.
 */
export function dueDateInMonth(year: number, month: number, dueDay: number): Date {
  const lastDay = new Date(Date.UTC(year, month, 0)).getUTCDate();
  return new Date(Date.UTC(year, month - 1, Math.min(dueDay, lastDay)));
}

export function parseDueDay(raw: unknown): number {
  const value = Number(String(raw ?? "").trim());
  if (!Number.isInteger(value) || value < 1 || value > 31) {
    throw new Error("Due day must be a whole number from 1 to 31");
  }
  return value;
}

export async function getCreditCardsForMonth(
  userId: string,
  year: number,
  month: number,
): Promise<CreditCardRow[]> {
  const [cards, monthTxs] = await Promise.all([
    prisma.creditCard.findMany({ where: { userId } }),
    prisma.transaction.findMany({
      where: {
        userId,
        occurredOn: { gte: monthStartUtc(year, month), lt: monthEndExclusiveUtc(year, month) },
      },
      select: { payee: true },
    }),
  ]);
  const payeesThisMonth = new Set(monthTxs.map((t) => t.payee.trim().toLocaleLowerCase()));

  return cards
    .map((card) => {
      const due = dueDateInMonth(year, month, card.dueDay);
      return {
        id: card.id,
        name: card.name,
        dueDay: card.dueDay,
        dueOn: due.toISOString().slice(0, 10),
        clamped: due.getUTCDate() !== card.dueDay,
        added: payeesThisMonth.has(card.name.trim().toLocaleLowerCase()),
      };
    })
    .sort((a, b) => a.dueOn.localeCompare(b.dueOn) || a.name.localeCompare(b.name));
}

/** Adds a card, or updates the due day if a card with that name (any case) exists. */
export async function saveCreditCard(userId: string, rawName: string, dueDay: number) {
  const name = rawName.trim();
  if (!name) throw new Error("Choose or enter a card name");

  const existing = await prisma.creditCard.findFirst({
    where: { userId, name: { equals: name, mode: "insensitive" } },
    select: { id: true },
  });
  if (existing) {
    await prisma.creditCard.update({ where: { id: existing.id }, data: { dueDay } });
  } else {
    await prisma.creditCard.create({ data: { userId, name, dueDay } });
  }
}

export async function deleteCreditCard(userId: string, id: string): Promise<boolean> {
  const result = await prisma.creditCard.deleteMany({ where: { id, userId } });
  return result.count > 0;
}

/**
 * Adds this card's payment to the given month: dated on its due day (clamped),
 * category Credit Cards, status Estimated. The amount is the card's most recent
 * negative transaction so far (0 when there is none), as a starting estimate.
 */
export async function addCreditCardToMonth(
  userId: string,
  cardId: string,
  year: number,
  month: number,
): Promise<{ name: string }> {
  if (!Number.isInteger(year) || !Number.isInteger(month) || month < 1 || month > 12) {
    throw new Error("Invalid month");
  }
  const card = await prisma.creditCard.findFirst({ where: { id: cardId, userId } });
  if (!card) throw new Error("Credit card not found");

  const payeeMatch = { equals: card.name, mode: "insensitive" as const };
  const alreadyAdded = await prisma.transaction.findFirst({
    where: {
      userId,
      payee: payeeMatch,
      occurredOn: { gte: monthStartUtc(year, month), lt: monthEndExclusiveUtc(year, month) },
    },
    select: { id: true },
  });
  if (alreadyAdded) throw new Error(`${card.name} is already in this month`);

  const previous = await prisma.transaction.findFirst({
    where: { userId, payee: payeeMatch, amount: { lt: 0 } },
    orderBy: [{ occurredOn: "desc" }, { createdAt: "desc" }],
    select: { amount: true },
  });

  const occurredOn = dueDateInMonth(year, month, card.dueDay);
  const last = await prisma.transaction.findFirst({
    where: { userId, occurredOn },
    orderBy: [{ sortOrder: "desc" }, { createdAt: "desc" }],
    select: { sortOrder: true },
  });

  await prisma.transaction.create({
    data: {
      userId,
      occurredOn,
      payee: card.name,
      amount: previous?.amount ?? new Prisma.Decimal(0),
      category: "CREDIT_CARDS",
      status: "ESTIMATED",
      sortOrder: (last?.sortOrder ?? -1) + 1,
    },
  });
  return { name: card.name };
}
