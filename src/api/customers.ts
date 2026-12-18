import { z } from "zod";
import { http, request } from "./client";
import type { DateRange } from "./performance";
const account = z.object({ id: z.string(), name: z.string() });
const row = z.object({
  key: z.string(), name: z.string(), kind: z.enum(["net-new", "consulting", "unclassified", "unmapped"]),
  accounts: z.array(account), mappedShops: z.number().int(),
  shops: z.array(z.object({ advertiserId: z.string(), storeId: z.string() })).optional(),
});
const nullable = z.number().nullable();
const reading = z.object({
  key: z.string(), currency: z.string().regex(/^[A-Z]{3}$/).nullable(),
  spend: nullable, priorSpend: nullable, change: nullable, gmv: nullable, productGmv: nullable, liveGmv: nullable,
  productSpend: nullable, liveSpend: nullable, adsComplete: z.boolean(), gmvComplete: z.boolean(),
  trend: z.array(z.object({ date: z.string(), value: nullable })), fetchedAt: z.string().datetime(),
});
export type CustomerDirectoryRow = z.infer<typeof row>;
export type CustomerReading = z.infer<typeof reading>;
export async function fetchCustomers(signal: AbortSignal) {
  const r = await request(z.object({ customers: z.array(row) }), "Customers", () => http.get("/customers/directory", { signal }));
  return r.customers;
}
export function fetchCustomerReading(key: string, range: DateRange, signal: AbortSignal) {
  return request(reading, "Customer Performance", () =>
    http.get("/customers/" + encodeURIComponent(key) + "/performance", { params: range, signal, timeout: 120_000 }));
}
