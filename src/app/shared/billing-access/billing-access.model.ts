export type BillingAccessState = "ok" | "grace" | "suspended";

/** What the pending payments of a tournament allow */
export interface BillingAccess {
  state: BillingAccessState;
  /** Y-m-d; null without pending payments */
  blocked_from: string | null;
  grace_days: number;
}

/** GET /leagues/{league}/billing/access: the tournaments with pending payments */
export interface LeagueBillingAccess {
  state: BillingAccessState;
  tournaments: Array<{
    id: number;
    name: string;
    state: BillingAccessState;
    blocked_from: string | null;
  }>;
  grace_days: number;
  contact: string | null;
}

/** The month of the oldest pending period, the one that blocks */
export function pendingMonth(blockedFrom: string, graceDays: number): string {
  const [year, month, day] = blockedFrom.split("-").map(Number);

  return new Date(Date.UTC(year, month - 1, day - graceDays - 1))
    .toISOString()
    .slice(0, 7);
}
