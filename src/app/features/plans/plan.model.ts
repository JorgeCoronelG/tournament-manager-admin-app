import { PageQuery } from "../../core/http/paginated-resource";

export type PlanStatus = "active" | "inactive";

export const PLAN_STATUSES: readonly PlanStatus[] = ["active", "inactive"];

/** Limits of the backend */
export const PLAN_NAME_MAX = 100;
export const PLAN_MIN_TEAMS = 2;
export const PLAN_MAX_TEAMS = 65_535;
export const PLAN_MAX_PRICE = 99_999_999.99;

/** A plan of the catalog, as the endpoints return it */
export interface Plan {
  id: number;
  name: string;
  /** Teams allowed per tournament */
  max_teams: number;
  /** MXN */
  monthly_price: number;
  is_active: boolean;
  /** Assigned or used by a tournament: its teams limit and price can no longer change */
  in_use: boolean;
  /** Leagues that have it assigned today */
  leagues_count: number;
  /** Tournaments that started with it */
  tournaments_count: number;
  /** ISO 8601 date */
  created_at: string;
}

/** Body of POST /plans */
export interface NewPlan {
  name: string;
  max_teams: number;
  monthly_price: number;
}

/** Body of PUT /plans/{id}; a plan in use only sends its name */
export type PlanChanges = Pick<NewPlan, "name"> & Partial<NewPlan>;

export interface PlansFilters {
  search: string;
  status: PlanStatus | "";
}

export type PlansQuery = PlansFilters & PageQuery;
