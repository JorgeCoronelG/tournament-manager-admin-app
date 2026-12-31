import { Sanction } from "./sanction.model";

/** An active sanction by matches, for tests */
export const sanction = (extra: Partial<Sanction> = {}): Sanction => ({
  id: 7,
  player: { id: 1, name: "Luis Ramírez", user_code: "A1", photo_url: null },
  registration_id: 5,
  team_name: "Halcones",
  jersey_number: 9,
  origin: "league",
  reason: "Insultos al árbitro",
  match: { id: 3, label: "Jornada 4", rival: "Real Jurica" },
  duration_type: "matches",
  matches: 4,
  matches_served: 2,
  months: null,
  starts_on: "2026-05-01",
  ends_on: null,
  status: "active",
  is_waiting: false,
  has_next: false,
  closed_at: null,
  lift_reason: null,
  ...extra,
});
