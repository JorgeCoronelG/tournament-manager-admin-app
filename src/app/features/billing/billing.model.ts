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
} & Partial<DiscountDuration>;

/** One month of the informative billing of a tournament */
export interface BillingPeriod {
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
export type UpcomingCharge = Omit<BillingRow, "status" | "payment_status">;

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
  status: PaymentStatus | "";
}

export type BillingQuery = BillingFilters & PageQuery;
