import { PageQuery } from "../../core/http/paginated-resource";

export type DiscountStatus = "active" | "inactive";

export const DISCOUNT_STATUSES: readonly DiscountStatus[] = [
  "active",
  "inactive",
];

/** Limits of the backend */
export const DISCOUNT_NAME_MAX = 100;
export const DISCOUNT_MIN_PERCENTAGE = 0.01;
export const DISCOUNT_MAX_PERCENTAGE = 100;
export const DISCOUNT_MIN_MONTHS = 1;
export const DISCOUNT_MAX_MONTHS = 60;

export type DiscountDurationType = "months" | "whole_tournament";

export interface DiscountDuration {
  duration_type: DiscountDurationType;
  /** Only for `months` */
  duration_months: number | null;
}

/** What a discount gives, wherever it appears */
export interface DiscountTerms extends DiscountDuration {
  name: string;
  percentage: number;
}

/** A discount of the catalog, as the endpoints return it */
export interface Discount extends DiscountTerms {
  id: number;
  is_active: boolean;
  /** Assigned or applied to a tournament: its percentage and duration can no longer change */
  in_use: boolean;
  /** League plans that have it */
  plans_count: number;
  /** Tournaments that got it when they started */
  tournaments_count: number;
  /** ISO 8601 date */
  created_at: string;
}

/** Body of POST /discounts; `duration_months` only goes with `months` */
export interface NewDiscount {
  name: string;
  percentage: number;
  duration_type: DiscountDurationType;
  duration_months?: number;
}

/** Body of PUT /discounts/{id}; a discount in use only sends its name */
export type DiscountChanges = Pick<NewDiscount, "name"> & Partial<NewDiscount>;

export interface DiscountsFilters {
  search: string;
  status: DiscountStatus | "";
}

export type DiscountsQuery = DiscountsFilters & PageQuery;
