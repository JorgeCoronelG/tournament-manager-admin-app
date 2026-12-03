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
}

/** Body of POST /leagues/{id}/plans; an update only sends the quantity */
export interface NewLeaguePlan {
  plan_id: number;
  quantity: number;
}
