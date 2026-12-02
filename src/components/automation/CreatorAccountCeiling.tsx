import { useQuery, useQueryClient } from "@tanstack/react-query";
import { PILOT_BUDGET_CLIENT_ID } from "@/api/automation";
import { fetchAdditionalBudgetCapStatus, fetchBudgetStatus, type BudgetCapClientId, type BudgetCapStatus } from "@/api/automationBudget";
import { budgetReadPollInterval } from "@/lib/automationBudgetRead";
import { BudgetCapEditor } from "./BudgetCapEditor";

/** This is a Creator-level control, independent of a selected campaign or campaign sync. */
export function CreatorAccountCeiling({ clientId, userId, displayName, variant = "account-ceiling", onChanged }: {
  clientId: BudgetCapClientId;
  userId: number;
  displayName: string;
  variant?: "account-ceiling" | "settings";
  onChanged?: () => void | Promise<unknown>;
}) {
  const queryClient = useQueryClient();
  const pilot = clientId === PILOT_BUDGET_CLIENT_ID;
  const query = useQuery<BudgetCapStatus>({
    queryKey: ["automation", pilot ? "budget-status" : "cap-status", userId, clientId],
    queryFn: ({ signal }) => clientId === PILOT_BUDGET_CLIENT_ID
      ? fetchBudgetStatus(signal, clientId)
      : fetchAdditionalBudgetCapStatus(clientId, signal),
    retry: false,
    retryOnMount: false,
    staleTime: 20_000,
    refetchOnWindowFocus: ({ state }) => !state.error,
    refetchOnReconnect: ({ state }) => !state.error,
    refetchInterval: ({ state }) => state.error ? budgetReadPollInterval(state.error) : 25_000,
  });
  return <BudgetCapEditor key={`${userId}:${clientId}`} active clientId={clientId} displayName={displayName}
    status={query.isSuccess ? query.data : null} loading={query.isPending} variant={variant}
    refreshStatus={async () => {
      await Promise.all([
        query.refetch(),
        !pilot && queryClient.invalidateQueries({ queryKey: ["automation", "budget-status", userId, clientId], exact: true }),
        variant === "settings" && queryClient.invalidateQueries({ queryKey: ["automation", "budget-auto-status", userId, clientId] }),
        variant === "settings" && queryClient.invalidateQueries({ queryKey: ["automation", "budget-auto-overview", userId, clientId] }),
      ]);
      await onChanged?.();
    }} />;
}
