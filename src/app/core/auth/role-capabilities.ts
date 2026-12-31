import { Role } from "./role.model";

export const CAPABILITIES = [
  "users.manage",
  "leagues.manage",
  "plans.manage",
  "discounts.manage",
  "billing.view",
  "myPlans.view",
  "myBilling.view",
  "leagues.select",
  "tournaments.manage",
  "teams.manage",
  "registrations.manage",
  "groups.manage",
  "rosters.manage",
  "players.manage",
  "referees.manage",
  "fields.manage",
  "matches.manage",
  "sanctions.manage",
] as const;

export type Capability = (typeof CAPABILITIES)[number];

/** The league admin's views of its own account, never for a superadmin */
const LEAGUE_ADMIN_ONLY: readonly Capability[] = [
  "myPlans.view",
  "myBilling.view",
];

/**
 * What each role can do in the web panel. The menu and the route guards read
 * from here. It only drives the UI: the backend authorizes every endpoint.
 */
export const ROLE_CAPABILITIES: Record<Role, readonly Capability[]> = {
  // The superadmin has the whole plans and billing instead of those views
  superadmin: CAPABILITIES.filter(
    (capability) => !LEAGUE_ADMIN_ONLY.includes(capability),
  ),
  league_admin: [
    "leagues.select",
    "myPlans.view",
    "myBilling.view",
    "tournaments.manage",
    "teams.manage",
    "registrations.manage",
    "groups.manage",
    "rosters.manage",
    "players.manage",
    "referees.manage",
    "fields.manage",
    "matches.manage",
    "sanctions.manage",
  ],
  referee: [],
  manager: [],
  player: [],
};

/** A user can hold several roles: the result is the union of all of them */
export function capabilitiesFor(
  roles: readonly Role[],
): ReadonlySet<Capability> {
  const capabilities = new Set(
    roles.flatMap((role) => ROLE_CAPABILITIES[role]),
  );

  // Also for a superadmin who administers a league
  if (roles.includes("superadmin")) {
    LEAGUE_ADMIN_ONLY.forEach((capability) => capabilities.delete(capability));
  }

  return capabilities;
}
