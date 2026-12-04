import { DiscountTerms } from "../discounts/discount.model";

/** Limits of the backend */
export const LEAGUE_PLAN_MIN_QUANTITY = 1;
export const LEAGUE_PLAN_MAX_QUANTITY = 65_535;

/**
 * A plan of a league: how many tournaments it may run with a plan. Name, teams
 * limit and price are the ones the plan had when it was assigned.
 */
export interface LeaguePlan {
  id: number;
  league_id: number;
  plan_id: number;
  plan_name: string;
  max_teams: number;
  /** MXN */
  monthly_price: number;
  quantity: number;
  /** Tournaments using the league plan now */
  occupied: number;
  available: number;
  /** ISO 8601 date */
  created_at: string;
  /** Y-m-d it was agreed */
  pactado_at?: string;
  /** The terms agreed when it was assigned; `id` is the one of the catalog */
  discount?: LeaguePlanDiscount | null;
  /** Tournaments that already got the discount */
  discount_uses?: number;
  /** The next tournament would still get the discount */
  discount_available?: boolean;
}

export interface LeaguePlanDiscount extends DiscountTerms {
  id: number;
}

/** Body of PUT /leagues/{id}/plans/{id}; a null discount removes it */
export interface LeaguePlanChanges {
  quantity: number;
  discount_id: number | null;
}

/** Body of POST /leagues/{id}/plans */
export interface NewLeaguePlan extends LeaguePlanChanges {
  plan_id: number;
}
