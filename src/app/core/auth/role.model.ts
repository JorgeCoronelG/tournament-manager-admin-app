/** Role names exactly as the backend `roles` table stores them */
export const ROLES = [
  "superadmin",
  "league_admin",
  "referee",
  "manager",
  "player",
] as const;

export type Role = (typeof ROLES)[number];

/** Keeps only the roles this app knows about, so an unexpected value never grants anything */
export function toRoles(values: readonly string[] | undefined): Role[] {
  const known: readonly string[] = ROLES;

  return (values ?? []).filter((value): value is Role => known.includes(value));
}

/** Role names come from the backend; the ones here read better in the panel */
const DISPLAY_NAMES: Readonly<Record<string, string>> = {
  league_admin: "Administrador de liga",
};

export function roleName(role: { code: string; name: string }): string {
  return DISPLAY_NAMES[role.code] ?? role.name;
}
