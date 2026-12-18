type Amount = { amount: number | null | undefined; currency: string | null | undefined };
export function totalInSameCurrency(items: readonly Amount[]) {
  const currency = items[0]?.currency;
  if (!currency || items.some(item => item.amount == null || !Number.isFinite(item.amount) || item.currency !== currency)) return null;
  return { amount: items.reduce((sum, item) => sum + (item.amount ?? 0), 0), currency };
}
export function targetProgress(monthCost: ReturnType<typeof totalInSameCurrency>, target: ReturnType<typeof totalInSameCurrency>) {
  return monthCost && target && monthCost.currency === target.currency && target.amount > 0
    ? 100 * monthCost.amount / target.amount : null;
}
