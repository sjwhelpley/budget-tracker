"use client";

import { useActionState, useState, useTransition } from "react";
import {
  addCreditCardToMonth,
  deleteCreditCard,
  saveCreditCard,
} from "@/app/actions/ledger";
import { useToast } from "@/app/components/Toaster";
import { PayeeAutocompleteInput } from "@/app/ledger/PayeeAutocompleteInput";
import type { CreditCardRow } from "@/lib/creditCards";

type Props = {
  cards: CreditCardRow[];
  year: number;
  month: number;
  monthLabel: string;
  payeeSuggestions: string[];
};

function formatDue(dueOn: string) {
  return new Date(`${dueOn}T00:00:00Z`).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    timeZone: "UTC",
  });
}

export function CreditCardsSection({ cards, year, month, monthLabel, payeeSuggestions }: Props) {
  const showToast = useToast();
  // Bumped after a successful save so the (controlled) payee field starts empty again.
  const [formKey, setFormKey] = useState(0);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [, startTransition] = useTransition();

  const [, saveAction, isSaving] = useActionState(async (_prev: null, formData: FormData) => {
    const result = await saveCreditCard(formData);
    if (result && "error" in result) {
      showToast(result.error, "error");
    } else {
      showToast("Credit card saved", "success");
      setFormKey((k) => k + 1);
    }
    return null;
  }, null);

  function addToMonth(card: CreditCardRow) {
    setBusyId(card.id);
    startTransition(async () => {
      const fd = new FormData();
      fd.set("id", card.id);
      fd.set("year", String(year));
      fd.set("month", String(month));
      const result = await addCreditCardToMonth(fd);
      if (result && "error" in result) showToast(result.error, "error");
      else showToast(`Added ${card.name} to ${monthLabel}`, "success");
      setBusyId(null);
    });
  }

  function remove(card: CreditCardRow) {
    if (!window.confirm(`Remove ${card.name} from your credit cards? Existing transactions are kept.`)) {
      return;
    }
    setBusyId(card.id);
    startTransition(async () => {
      const fd = new FormData();
      fd.set("id", card.id);
      const result = await deleteCreditCard(fd);
      if (result && "error" in result) showToast(result.error, "error");
      setBusyId(null);
    });
  }

  return (
    <section className="rounded-xl border border-zinc-200 bg-white p-4 shadow-sm md:p-5">
      <h2 className="mb-3 text-sm font-medium text-zinc-700">
        Credit cards — {monthLabel}
      </h2>

      {cards.length === 0 ? (
        <p className="text-sm text-zinc-500">
          No credit cards yet. Add one below to get a one-tap payment entry each month.
        </p>
      ) : (
        <ul className="divide-y divide-zinc-100">
          {cards.map((card) => (
            <li className="flex items-center gap-3 py-3" key={card.id}>
              <div className="min-w-0 flex-1">
                <div className="break-words font-medium text-zinc-900">{card.name}</div>
                <div className="text-xs text-zinc-500">
                  Due {formatDue(card.dueOn)}
                  {card.clamped ? ` (card day ${card.dueDay})` : ""}
                  {" · "}
                  <button
                    className="underline decoration-zinc-300 hover:text-red-700 disabled:opacity-60"
                    disabled={busyId === card.id}
                    onClick={() => remove(card)}
                    type="button"
                  >
                    Remove
                  </button>
                </div>
              </div>
              {card.added ? (
                <span className="shrink-0 rounded-full bg-sky-50 px-3 py-1 text-xs font-medium text-sky-800">
                  ✓ Added
                </span>
              ) : (
                <button
                  aria-label={`Add ${card.name} to ${monthLabel}`}
                  className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-emerald-700 text-2xl leading-none text-white hover:bg-emerald-600 disabled:opacity-60"
                  disabled={busyId === card.id}
                  onClick={() => addToMonth(card)}
                  type="button"
                >
                  +
                </button>
              )}
            </li>
          ))}
        </ul>
      )}

      <form
        action={saveAction}
        className="mt-4 grid gap-3 border-t border-zinc-100 pt-4 sm:grid-cols-[1fr_auto_auto] sm:items-end"
        key={formKey}
      >
        <label className="flex min-w-0 flex-col gap-1 text-sm">
          <span className="text-zinc-700">Card (payee)</span>
          <PayeeAutocompleteInput
            name="name"
            placeholder="Chase Sapphire, …"
            required
            suggestions={payeeSuggestions}
          />
        </label>
        <label className="flex flex-col gap-1 text-sm">
          <span className="text-zinc-700">Due day of month</span>
          <input
            className="w-full rounded-lg border border-zinc-200 bg-white px-3 py-2 font-mono text-sm text-zinc-900 placeholder:text-zinc-400 sm:w-32"
            inputMode="numeric"
            max={31}
            min={1}
            name="dueDay"
            placeholder="1–31"
            required
            type="number"
          />
        </label>
        <button
          className="rounded-lg bg-zinc-900 px-4 py-2 text-sm font-medium text-white hover:bg-zinc-800 disabled:opacity-60 sm:self-end"
          disabled={isSaving}
          type="submit"
        >
          {isSaving ? "Saving…" : "Save card"}
        </button>
      </form>
      <p className="mt-2 text-xs text-zinc-500">
        Saving a card that&apos;s already listed updates its due day. If a month is
        shorter than the due day (say 31 in April), the payment is dated the
        month&apos;s last day.
      </p>
    </section>
  );
}
