export const TRANSACTION_CATEGORIES = [
  "INCOME",
  "EXPENSES",
  "LOANS",
  "CREDIT_CARDS",
  "OTHER",
  "TRANSFER",
] as const;
export type TransactionCategoryValue = (typeof TRANSACTION_CATEGORIES)[number];

export const TRANSACTION_CATEGORY_LABELS: Record<TransactionCategoryValue, string> = {
  INCOME: "Income",
  EXPENSES: "Expenses",
  LOANS: "Loans",
  CREDIT_CARDS: "Credit Cards",
  OTHER: "Other",
  TRANSFER: "Transfer",
};

/**
 * Outflow categories listed (and summed) in the spending totals. Transfers move
 * money between your own accounts and Other is too much of a catch-all, so
 * neither appears in the totals.
 */
export const SPENDING_CATEGORIES: readonly TransactionCategoryValue[] = [
  "EXPENSES",
  "LOANS",
  "CREDIT_CARDS",
];
