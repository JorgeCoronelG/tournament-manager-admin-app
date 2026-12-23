import { PageQuery } from "../../core/http/paginated-resource";

export type UserStatus = "pending" | "active" | "inactive";

export interface UserRole {
  id: number;
  code: string;
  name: string;
}

/** A user as the management endpoints return it */
export interface User {
  id: number;
  first_name: string;
  last_name: string;
  email: string;
  phone: string | null;
  user_code: string;
  photo_url: string | null;
  is_active: boolean;
  email_verified_at: string | null;
  status: UserStatus;
  roles: UserRole[];
  /** ISO 8601 date */
  created_at: string;
}

/** Body of POST /users; PUT /users/{id} also takes `is_active` */
export interface NewUser {
  first_name: string;
  last_name: string;
  email: string;
  phone: string | null;
  /** Role ids */
  roles: number[];
}

export type UpdatedUser = NewUser & { is_active: boolean };

export interface UsersFilters {
  search: string;
  roleId: number | "";
  status: UserStatus | "";
}

export type UsersQuery = UsersFilters & PageQuery;

/** A roster spot of the player whose account would be deleted */
export interface AccountRoster {
  tournament: string | null;
  league: string | null;
  team: string | null;
  jersey_number: number;
}

/** What deleting an account would do (GET /users/{id}/account-deletion-preview) */
export interface AccountDeletionPreview {
  /** False while they administer a league */
  can_delete: boolean;
  administered_leagues: Array<{ id: number; name: string }>;
  open_billing: Array<{
    tournament: { id: number; name: string };
    league: string | null;
    pending_periods: number;
    open_periods: number;
  }>;
  /** League admins: payments and periods stay */
  keeps_billing_records: boolean;
  /** Tournaments under way: the spot and jersey stay taken */
  retained_rosters: AccountRoster[];
  /** Tournaments in planning: the spot is freed */
  released_rosters: AccountRoster[];
  cancelled_requests: number;
  teams_without_manager: Array<{
    id: number;
    name: string;
    league: string | null;
  }>;
  matches_without_referee: Array<{
    id: number;
    /** ISO 8601 date */
    match_datetime: string | null;
    home: string | null;
    away: string | null;
    tournament: string | null;
    league: string | null;
  }>;
  /** An active ban or sanction: the email is kept encrypted to block it */
  stores_blocked_identity: boolean;
}
