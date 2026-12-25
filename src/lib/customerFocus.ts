type FocusStorage = Pick<Storage, "getItem" | "setItem">;

export const customerFocusKey = (userId: number) => `wb-customer-focus-v1:${userId}`;
export const normalizeCustomerFocus = (value: unknown): string[] =>
  Array.isArray(value) ? [...new Set(value.filter((id): id is string => typeof id === "string" && /^\d{1,24}$/.test(id)))] : [];

export function readCustomerFocus(storage: FocusStorage | undefined, userId: number | undefined): { ids: string[]; saved: boolean } {
  if (userId == null || !storage) return { ids: [], saved: false };
  try {
    return { ids: normalizeCustomerFocus(JSON.parse(storage.getItem(customerFocusKey(userId)) ?? "[]")), saved: true };
  } catch {
    return { ids: [], saved: false };
  }
}

export function writeCustomerFocus(storage: FocusStorage | undefined, userId: number | undefined, ids: string[]): boolean {
  if (userId == null || !storage) return false;
  try {
    storage.setItem(customerFocusKey(userId), JSON.stringify(normalizeCustomerFocus(ids)));
    return true;
  } catch {
    return false;
  }
}

export function missingCustomerFocus(ids: string[], rows: { id: string }[]): string[] {
  const reported = new Set(rows.map(row => row.id));
  return normalizeCustomerFocus(ids).filter(id => !reported.has(id));
}
