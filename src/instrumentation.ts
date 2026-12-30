// Runs once per server process boot, before the first request. Storefront and
// worker share one process per service, so a crash/restart leaves video jobs
// with accepted dispatch claims but no live runner; settle them honestly.
export async function register() {
  // Only the live service may settle orphans. Deployment candidates boot with
  // the same database while the current service is still generating jobs, so
  // they must never run this recovery scan.
  if (process.env.NEXT_RUNTIME === "nodejs" && process.env.WORKSPACE_WORKER_RECOVERY === "1") {
    const { recoverInterruptedWorkspaceJobs } = await import("@/lib/stores/workspace-worker-recovery");
    await recoverInterruptedWorkspaceJobs();
    // Periodic credit/task reconciliation recovers expired task holds and
    // stale jobs even when no new submit or browser refresh arrives.
    const { scheduleWorkspaceCreditReconciliation } = await import("@/lib/stores/workspace-credit-reconciler");
    scheduleWorkspaceCreditReconciliation();
    // Same single-instance guard as the recovery scan: deployment candidates
    // must never purge assets while the current service is serving them.
    const { scheduleWorkspaceVideoRetentionSweeps } = await import("@/lib/aidreamcapes-workspace/retention");
    scheduleWorkspaceVideoRetentionSweeps();
    // Failed video jobs refunded by the watchdog can still finish upstream;
    // poll them with backoff and recover completed outputs after recharge.
    const { scheduleFailedVideoProviderRecovery } = await import("@/lib/stores/video-provider-recovery-sweep");
    scheduleFailedVideoProviderRecovery();
  }
}
