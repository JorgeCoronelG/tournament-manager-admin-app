import { PaginatedResponse } from "../../core/http/paginated-response.model";
import { PageQuery } from "../../core/http/paginated-resource";
import { DiscountDuration } from "../discounts/discount.model";
import { TournamentStatus } from "../tournaments/tournament.model";

export type BillingStatus = "started" | "upcoming";

/** "paid" is not produced yet: it belongs to the payments phase */
export type PaymentStatus = "pending" | "paid" | "no_charge";

/**
 * The discount a period got. Its duration comes with the tournament: until the
 * lists send it too, only the percentage can be told there.
 */
export type PeriodDiscount = {
  name: string | null;
  percentage: number;
  /** The league's billing only says a discount is manual, without its adjustment */
  manual?: boolean;
} & Partial<DiscountDuration>;

export type PaymentMethod = "cash" | "transfer" | "other";

/** What was recorded when a period was marked as paid (superadmin only) */
export interface PeriodPayment {
  /** Y-m-d */
  paid_on: string;
  /** ISO 8601 */
  paid_at: string;
  paid_by: { id: number; name: string } | null;
  method: PaymentMethod;
  note: string | null;
}

/** POST /billing/payments */
export interface PaymentBody {
  period_ids: number[];
  /** Y-m-d, never in the future */
  paid_on: string;
  method: PaymentMethod;
  note: string | null;
}

/** A manual discount over the one of the plan, with what it replaced */
export interface PeriodAdjustment {
  reason: string;
  adjusted_by: { id: number; name: string } | null;
  /** ISO 8601 */
  adjusted_at: string;
  /** What the period had before; the discount is null if the plan gave none */
  original: {
    discount_name: string | null;
    discount_percentage: number | null;
    discount_amount: number | null;
    amount: number | null;
  };
}

/** Body of PUT /tournaments/{id}/billing/periods/{id}/adjustment */
export interface PeriodAdjustmentBody {
  /** 0 to 100, up to two decimals */
  percentage: number;
  reason: string;
}

/** One month of the informative billing of a tournament */
export interface BillingPeriod {
  /** Saved periods only: the one still to start has none */
  id?: number;
  number: number;
  /** Y-m-d */
  starts_on: string;
  /** Y-m-d */
  ends_on: string;
  /** MXN, like every amount */
  list_price: number;
  discount: PeriodDiscount | null;
  discount_amount: number;
  amount: number;
  status: BillingStatus;
  /** Null while the period has not started */
  payment_status: PaymentStatus | null;
  /** Only the superadmin's saved periods carry it; null without a manual discount */
  adjustment?: PeriodAdjustment | null;
  /** Only the rows of a month: pending past its grace days */
  overdue?: boolean;
  /** Y-m-d, only the pending rows of a month */
  blocked_from?: string | null;
  /** Only paid periods of the superadmin */
  payment?: PeriodPayment | null;
  /** The only thing the league is told about a payment */
  paid_on?: string | null;
}

/** A period with its tournament, as the list of a month returns it */
export interface BillingRow extends BillingPeriod {
  league: { id: number; name: string | null };
  tournament: { id: number; name: string };
  plan_name: string | null;
}

/** GET /billing: a page of the month; the totals cover all of it */
export interface MonthlyBilling extends PaginatedResponse<BillingRow> {
  /** Y-m */
  month: string;
  totals: {
    total_amount: number;
    total_list_price: number;
    total_discount: number;
    count: number;
  };
}

/** The next charge of a tournament: not a period yet, so without status */
export type UpcomingCharge = Omit<
  BillingRow,
  "status" | "payment_status" | "id" | "adjustment" | "payment" | "paid_on"
>;

/** GET /billing/upcoming: every active tournament, not paginated */
export interface UpcomingBilling {
  data: UpcomingCharge[];
  totals: { total_amount: number; count: number };
}

/** An option of the league filter: only leagues with something to bill */
export interface BillingLeague {
  id: number;
  name: string;
  is_active: boolean;
}

/** An option of the tournament filter */
export interface BillingTournament {
  id: number;
  name: string;
  status: TournamentStatus;
}

/** GET /tournaments/{id}/billing */
export interface TournamentBilling {
  plan_name: string | null;
  monthly_price: number;
  discount: (DiscountDuration & { name: string; percentage: number }) | null;
  started_count: number;
  total_amount_to_date: number;
  /** Null once the tournament finished */
  next_period: { starts_on: string; amount: number } | null;
  periods: BillingPeriod[];
}

export interface BillingScope {
  leagueId: number | "";
  tournamentId: number | "";
}

export interface BillingFilters extends BillingScope {
  /** Y-m */
  month: string;
  /** `overdue` is the pending ones past their grace days */
  status: PaymentStatus | "overdue" | "";
}

export type BillingQuery = BillingFilters & PageQuery;

/** A period as the league sees it: no ids, no internal data */
export interface LeagueBillingRow extends Pick<
  BillingPeriod,
  | "number"
  | "starts_on"
  | "ends_on"
  | "list_price"
  | "discount"
  | "discount_amount"
  | "amount"
> {
  tournament: { id: number; name: string };
  plan_name: string | null;
  max_teams: number;
  /** Null for the period still to start */
  payment_status: PaymentStatus | null;
  paid_on: string | null;
  overdue?: boolean;
  blocked_from?: string | null;
}

/** GET /leagues/{league}/tournaments/{tournament}/billing */
export interface LeagueTournamentBilling extends Pick<
  TournamentBilling,
  "plan_name" | "monthly_price" | "discount"
> {
  /** Only the started ones */
  periods: LeagueBillingRow[];
  next_period: LeagueBillingRow | null;
}
