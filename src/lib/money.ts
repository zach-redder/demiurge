/** Money is kept in the smallest coin of its currency. */
export const currencies = ["USD", "EUR", "GBP", "CAD", "AUD", "JPY"] as const;
const digits = (currency: string) => new Intl.NumberFormat("en", { style: "currency", currency }).resolvedOptions().maximumFractionDigits ?? 2;
export const formatMoney = (amount: number, currency: string) => new Intl.NumberFormat("en", { style: "currency", currency }).format(amount / 10 ** digits(currency));
export const toAmount = (text: string, currency: string) => { const n = Number(text.replace(/[^\d.]/g, "")); return Number.isFinite(n) ? Math.round(n * 10 ** digits(currency)) : 0; };
export const fromAmount = (amount: number, currency: string) => (amount / 10 ** digits(currency)).toFixed(digits(currency));

/** What has been paid and what is still owed, one line for each currency. */
export function totals(list: { amount: number; currency: string; status: string }[]) {
  const by = new Map<string, { currency: string; paid: number; owed: number }>();
  for (const c of list) {
    const t = by.get(c.currency) ?? { currency: c.currency, paid: 0, owed: 0 };
    if (c.status === "Paid") t.paid += c.amount; else t.owed += c.amount;
    by.set(c.currency, t);
  }
  return [...by.values()].sort((a, b) => a.currency.localeCompare(b.currency));
}
