import { PageQuery } from "../../core/http/paginated-resource";
import { UserStatus } from "../users/user.model";

/** The league's manager, as the leagues endpoints embed it */
export interface LeagueAdmin {
  id: number;
  first_name: string;
  last_name: string;
  email: string;
  status: UserStatus;
}

/**
 * Navigation state that opens the leagues list filtered by a manager. It travels
 * in the browser history, not in the URL, so no personal data ends up there.
 */
export interface LeaguesListState {
  admin: LeagueAdmin;
}

export type LeagueStatus = "active" | "inactive";

export interface League {
  id: number;
  name: string;
  admin: LeagueAdmin;
  status: LeagueStatus;
  is_active: boolean;
  /** ISO 8601 date */
  created_at: string;
}

/** Body of POST /leagues and PUT /leagues/{id} */
export interface NewLeague {
  name: string;
  admin_user_id: number;
}

/** `GET /leagues/{id}/limits`: the league's plans and what it uses of them */
export interface LeagueLimits {
  plans: Array<{
    id: number;
    plan_name: string;
    max_teams: number;
    monthly_price: number;
    quantity: number;
    occupied: number;
    available: number;
  }>;
  totals: {
    quantity_total: number;
    occupied_total: number;
    available_total: number;
  };
  usage: {
    /** Tournaments in progress or in their playoffs (planning ones do not count) */
    active_tournaments: number;
    /** The planned and ongoing ones, with the teams that count for a cap */
    tournaments: Array<{
      id: number;
      name: string;
      status: string;
      active_registrations: number;
    }>;
  };
}

export interface LeaguesFilters {
  search: string;
  adminUserId: number | "";
  status: LeagueStatus | "";
}

export type LeaguesQuery = LeaguesFilters & PageQuery;
