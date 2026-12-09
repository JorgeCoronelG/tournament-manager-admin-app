import { DiscountDurationType } from "../discounts/discount.model";

/** The next charge of a tournament of the league: informative, no payments */
export interface LeagueUpcomingCharge {
  tournament: { id: number; name: string };
  plan_name: string | null;
  max_teams: number;
  number: number;
  /** Y-m-d */
  starts_on: string;
  /** Y-m-d */
  ends_on: string;
  /** MXN, like every amount */
  list_price: number;
  discount_name: string | null;
  discount_percentage: number | null;
  discount_duration_type: DiscountDurationType | null;
  /** Only for `months` */
  discount_duration_months: number | null;
  discount_amount: number;
  amount: number;
}

/** GET /leagues/{league}/billing/upcoming: not paginated */
export interface LeagueUpcomingBilling {
  data: LeagueUpcomingCharge[];
  totals: { total_amount: number; count: number };
}
