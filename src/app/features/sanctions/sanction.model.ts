import { PageQuery } from "../../core/http/paginated-resource";

export type SanctionOrigin = "red_card" | "yellow_cards" | "league";

export type SanctionDuration = "matches" | "months" | "tournament";

export type SanctionStatus = "active" | "completed" | "lifted" | "expired";

/** Active sanctions, or the ones already served, lifted or expired */
export type SanctionView = "active" | "history";

export const SANCTION_ORIGINS: readonly SanctionOrigin[] = [
  "red_card",
  "yellow_cards",
  "league",
];

export const SANCTION_DURATIONS: readonly SanctionDuration[] = [
  "matches",
  "months",
  "tournament",
];

/** Matches or months the backend accepts */
export const MAX_SANCTION_AMOUNT = 99;
export const MAX_SANCTION_REASON = 255;

export interface Sanction {
  id: number;
  player: {
    id: number;
    name: string;
    user_code: string | null;
    photo_url: string | null;
  };
  registration_id: number | null;
  team_name: string | null;
  jersey_number: number | null;
  origin: SanctionOrigin;
  reason: string;
  /** The match it comes from; `label` is "Jornada 4" or "Semifinal (ida)" */
  match: { id: number; label: string; rival: string | null } | null;
  duration_type: SanctionDuration;
  matches: number | null;
  matches_served: number;
  months: number | null;
  /** Y-m-d; null while it waits for the previous one */
  starts_on: string | null;
  /** Y-m-d; only by months */
  ends_on: string | null;
  status: SanctionStatus;
  /** Starts when the player finishes the previous one */
  is_waiting: boolean;
  /** Another sanction starts when this one ends */
  has_next: boolean;
  /** ISO 8601 date */
  closed_at: string | null;
  lift_reason: string | null;
}

export interface SanctionsFilters {
  /** Matches the player's name or code */
  search: string;
  /** Registration of the team */
  team: number | "";
  origin: SanctionOrigin | "";
}

export type SanctionsQuery = SanctionsFilters & PageQuery;

/** Body of a new sanction (with its player) and of an edit */
export interface SanctionBody {
  duration_type: SanctionDuration;
  matches?: number;
  months?: number;
  reason: string;
}

export interface SanctionablePlayer {
  id: number;
  name: string;
  user_code: string | null;
  photo_url: string | null;
  jersey_number: number | null;
  /** "tournament": suspended for all of it, cannot get another one */
  suspension: "active" | "tournament" | null;
}

export interface SanctionableTeam {
  registration_id: number;
  team_name: string;
  logo_url: string | null;
  /** False when the team is out of the tournament: its players do not come */
  can_play: boolean;
  players: SanctionablePlayer[];
}

/** `Y-m-d` plus some months; a day the month does not have is its last one */
export function addMonths(date: string, months: number): string {
  const [year, month, day] = date.split("-").map(Number);
  const last = new Date(year, month - 1 + months + 1, 0);
  const pad = (value: number) => String(value).padStart(2, "0");

  return `${last.getFullYear()}-${pad(last.getMonth() + 1)}-${pad(Math.min(day, last.getDate()))}`;
}

/** Text without accents or case, to search in it */
export function searchable(text: string): string {
  return text
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();
}
