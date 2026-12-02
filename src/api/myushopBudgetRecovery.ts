import { z } from "zod";
import { MYUSHOP_CAP_CLIENT_ID } from "./automationBudget";
import { http, request } from "./client";

const id = z.string().regex(/^[1-9]\d{5,30}$/);
const uuid = z.string().uuid();
const clientId = z.literal(MYUSHOP_CAP_CLIENT_ID);
const tuple = { recoveryId: uuid, oldOperationId: uuid, oldCampaignId: id, newCampaignId: id };
const differentCampaigns = (value: { oldCampaignId: string; newCampaignId: string }) => value.oldCampaignId !== value.newCampaignId;

export const myushopRecoveryStatusSchema = z.union([
  z.object({ clientId, state: z.literal("UNAVAILABLE") }).strict(),
  z.object({ clientId, state: z.enum(["AVAILABLE", "STAGED", "QUARANTINED"]), ...tuple }).strict().refine(differentCampaigns),
]);
const recoveryInput = z.object({ ...tuple, acknowledgedUnknown: z.literal(true) }).strict().refine(differentCampaigns);
const recoveryResult = z.object({
  clientId, recoveryId: uuid, oldCampaignId: id, newCampaignId: id,
  status: z.literal("QUARANTINED"), historicalOutcome: z.literal("OUTCOME_UNKNOWN"),
}).strict();

export type MyushopRecoveryStatus = z.infer<typeof myushopRecoveryStatusSchema>;
export type MyushopRecoveryTuple = Omit<z.infer<typeof recoveryInput>, "acknowledgedUnknown">;
const scope = "/automation/budget/" + MYUSHOP_CAP_CLIENT_ID;

export function fetchMyushopRecoveryStatus(signal?: AbortSignal) {
  return request(myushopRecoveryStatusSchema, "Myushop recovery status", () =>
    http.get(`${scope}/recovery/status`, { signal }),
  );
}

/** A recovery can only acknowledge the exact old/new tuple shown on the server's status. */
export function confirmMyushopRecovery(reviewed: MyushopRecoveryTuple) {
  const body = recoveryInput.parse({ ...reviewed, acknowledgedUnknown: true });
  const exactResult = recoveryResult.refine((value) =>
    value.recoveryId === body.recoveryId && value.oldCampaignId === body.oldCampaignId && value.newCampaignId === body.newCampaignId,
  "mismatched Myushop recovery result");
  return request(exactResult, "Myushop recovery", () => http.post(`${scope}/recover-unknown`, body));
}
