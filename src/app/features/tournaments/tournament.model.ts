import { DiscountDurationType } from "../discounts/discount.model";
import { BillingAccess } from "../../shared/billing-access/billing-access.model";
import { PageQuery } from "../../core/http/paginated-resource";

export type TournamentGender = "male" | "female" | "mixed";

export type TournamentStatus =
  "planning" | "in_progress" | "playoffs" | "finished";

export const TOURNAMENT_GENDERS: readonly TournamentGender[] = [
  "male",
  "female",
  "mixed",
];

export const TOURNAMENT_STATUSES: readonly TournamentStatus[] = [
  "planning",
  "in_progress",
  "playoffs",
  "finished",
];

export type TournamentRounds = 1 | 2;

export type Tiebreaker =
  | "points"
  | "goal_difference"
  | "goals_for"
  | "goals_against"
  | "head_to_head"
  | "wins";

export const TOURNAMENT_ROUNDS: readonly TournamentRounds[] = [1, 2];

export const TIEBREAKERS: readonly Tiebreaker[] = [
  "points",
  "goal_difference",
  "goals_for",
  "goals_against",
  "head_to_head",
  "wins",
];

export const DEFAULT_ROUNDS: TournamentRounds = 1;
export const DEFAULT_MATCH_DURATION = 60;
export const DEFAULT_WALKOVER_GOALS = 3;
export const DEFAULT_TIEBREAKERS: readonly Tiebreaker[] = [
  "points",
  "goal_difference",
  "goals_for",
  "head_to_head",
];

/** Match length (minutes) the backend accepts */
export const MIN_MATCH_DURATION = 20;
export const MAX_MATCH_DURATION = 180;

/** Goals the backend accepts for a default win */
export const MIN_WALKOVER_GOALS = 1;
export const MAX_WALKOVER_GOALS = 99;

/** Yellow cards that suspend: what the backend accepts, and what a new tournament starts with */
export const MIN_YELLOW_CARD_LIMIT = 1;
export const MAX_YELLOW_CARD_LIMIT = 50;
export const DEFAULT_YELLOW_CARD_LIMIT = 5;

/** Ages the backend accepts */
export const MIN_AGE = 18;
export const MAX_AGE = 99;

export interface Tournament {
  id: number;
  league_id: number;
  name: string;
  gender: TournamentGender;
  min_age: number | null;
  max_age: number | null;
  /** Y-m-d */
  start_date: string;
  max_roster_size: number | null;
  min_matches_for_playoffs: number | null;
  /** Yellow cards that suspend a player for a match; null does not suspend */
  yellow_card_limit: number | null;
  rounds: TournamentRounds;
  match_duration_minutes: number;
  /** Score in favor of the team that wins because its rival did not show up or was withdrawn */
  walkover_goals: number;
  /** In the order they are applied */
  tiebreakers: Tiebreaker[];
  /** Once the playoffs start, rosters are closed */
  playoffs_started: boolean;
  status: TournamentStatus;
  billing_access?: BillingAccess;
  /** ISO 8601 date */
  created_at: string;
  /** The plan it was activated with; absent or null in planning and older tournaments */
  plan_name?: string | null;
  max_teams?: number | null;
  monthly_price?: number | null;
  /** The discount it was activated with, if it got one */
  discount_name?: string | null;
  discount_percentage?: number | null;
  discount_duration_type?: DiscountDurationType | null;
  discount_duration_months?: number | null;
}

/** Body of POST and PUT /tournaments; the status changes with PATCH /status */
export interface NewTournament {
  name: string;
  gender: TournamentGender;
  min_age: number | null;
  max_age: number | null;
  /** Y-m-d */
  start_date: string;
  max_roster_size: number | null;
  min_matches_for_playoffs: number | null;
  /** Yellow cards that suspend a player for a match; null does not suspend */
  yellow_card_limit: number | null;
  rounds: TournamentRounds;
  match_duration_minutes: number;
  walkover_goals: number;
  tiebreakers: Tiebreaker[];
}

export interface TournamentsFilters {
  search: string;
  gender: TournamentGender | "";
  status: TournamentStatus | "";
}

export type TournamentsQuery = TournamentsFilters & PageQuery;

/** A finished tournament in the history (`GET /tournaments/history`) */
export interface TournamentHistoryRow {
  id: number;
  name: string;
  /** Y-m-d */
  start_date: string;
  /** Y-m-d of the last match that was not cancelled; null when there is none */
  end_date: string | null;
  teams_count: number;
  playoffs_count: number;
  billing_access?: BillingAccess;
}

export interface TournamentHistoryFilters {
  search: string;
  /** The year of the tournaments; "" for every year */
  year: number | "";
}

export type TournamentHistoryQuery = TournamentHistoryFilters & PageQuery;

/** `Y-m-d` to a local date (`new Date("2026-03-01")` would be UTC and shift a day) */
export function parseDate(value: string): Date {
  const [year, month, day] = value.split("-").map(Number);

  return new Date(year, month - 1, day);
}

/** A local date to `Y-m-d` */
export function formatDate(date: Date): string {
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");

  return `${date.getFullYear()}-${month}-${day}`;
}

/** Whether a `Y-m-d` date is before today (local time) */
export function isPastDate(value: string): boolean {
  return value < formatDate(new Date());
}

/** A team as the summary names it */
export interface SummaryTeam {
  id: number;
  name: string;
  logo_url: string | null;
}

/** The result of a playoff in the summary */
export interface SummaryPlayoff {
  id: number;
  name: string;
  /** Where it takes teams from, as short text: "1-2", "3", "Mejor 4.o" */
  positions: string;
  champion: SummaryTeam | null;
  runner_up: SummaryTeam | null;
}

/** `GET /tournaments/{id}/summary`: everything comes calculated by the backend */
export interface TournamentSummary {
  teams_count: number;
  playoffs_count: number;
  matches_played: number;
  goals_scored: number;
  playoffs: SummaryPlayoff[];
  /** Only without playoffs: the leader of each group's table; null when it is not defined */
  champion: {
    source: "standings";
    teams: Array<SummaryTeam & { group_id: number; group_name: string }>;
  } | null;
}
