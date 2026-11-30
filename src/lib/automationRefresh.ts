import type { QueryClient } from "@tanstack/react-query";

/** Refresh mounted display reads only. Dormant display caches become stale, not fetched. */
export async function refreshMountedAutomationReads(queryClient: QueryClient, userId: number): Promise<void> {
  await Promise.all(["campaigns-today","performance","live-discovery"].map(view =>
    queryClient.invalidateQueries({queryKey:["automation",view,userId],refetchType:"active"},{cancelRefetch:false}),
  ));
}
