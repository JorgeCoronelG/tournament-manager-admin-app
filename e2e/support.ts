import { Page } from "@playwright/test";

/** A fixed "now" so relative dates ("3 months ago") never change between runs */
export const FIXED_NOW = new Date("2026-09-19T12:00:00Z");

export async function freezeTime(page: Page): Promise<void> {
  await page.clock.setFixedTime(FIXED_NOW);
}

/**
 * `/dashboard/**` is behind `authGuard`, which checks the stored token against
 * `GET /user` (see `AuthSessionService`). There is no auth backend in the e2e
 * stack, so we seed a fake token and stub that request instead.
 */
async function mockSession(page: Page, role: string): Promise<void> {
  await page.addInitScript(() => {
    localStorage.setItem("app.auth.token", "e2e-fake-token");
  });

  // Empty names/photo_url/role name keep the "Guest" look the screenshots were baselined with;
  // the superadmin role is what shows the whole menu
  await page.route("http://localhost:8000/api/user", (route) =>
    route.fulfill({
      json: {
        id: 1,
        first_name: "",
        last_name: "",
        email: "e2e@example.com",
        photo_url: "",
        roles: [{ id: 1, code: role, name: "" }],
      },
    }),
  );
}

/** The toolbar loads the leagues of the user; with one, it is selected by itself */
async function mockMyLeagues(
  page: Page,
  leagues: { id: number; name: string }[],
): Promise<void> {
  await page.route(/\/my-leagues(\?.*)?$/, (route) =>
    route.fulfill({
      json: {
        data: leagues,
        links: { first: null, last: "x", prev: null, next: null },
        meta: {
          currentPage: 1,
          from: leagues.length ? 1 : null,
          lastPage: 1,
          perPage: 100,
          to: leagues.length || null,
          total: leagues.length,
        },
      },
    }),
  );
}

export interface GotoOptions {
  /** Leagues of the user; with several (or none) no league is active by itself */
  leagues?: { id: number; name: string }[];
  /** Role of the signed-in user */
  role?: "superadmin" | "league_admin";
}

/** Waits for the splash screen to disappear and, for pages inside the layout, for it to be ready */
/** What a league uses of its limits: room left for tournaments and teams */
async function mockLeagueLimits(page: Page): Promise<void> {
  await page.route(/\/leagues\/\d+\/limits$/, (route) =>
    route.fulfill({
      json: {
        plans: [],
        totals: { quantity_total: 3, occupied_total: 1, available_total: 2 },
        usage: { active_tournaments: 1, tournaments: [] },
      },
    }),
  );
}

/** The superadmin's panel cards: the backend sums them up */
async function mockDashboardSummary(page: Page): Promise<void> {
  await page.route(/\/dashboard\/summary(\?.*)?$/, (route) =>
    route.fulfill({
      json: {
        leagues_active: 7,
        tournaments_active: 19,
        teams_in_active_tournaments: 142,
        players_in_active_tournaments: 2310,
        matches_this_week: 96,
        referees_active: 48,
        week: { from: "2026-11-16", to: "2026-11-22" },
      },
    }),
  );
}

export async function gotoApp(
  page: Page,
  path = "/dashboard",
  {
    leagues = [{ id: 1, name: "Liga de prueba" }],
    role = "superadmin",
  }: GotoOptions = {},
): Promise<void> {
  if (path.startsWith("/dashboard")) {
    await mockSession(page, role);
    await mockMyLeagues(page, leagues);
    await mockDashboardSummary(page);
    await mockLeagueLimits(page);
  }

  await page.goto(path);
  await page.locator("#app-splash-screen").waitFor({ state: "detached" });
  if (path.startsWith("/dashboard")) {
    await page.locator("app-sidenav").waitFor({ state: "attached" });
  }
}

const FIRST_NAMES = [
  "Ana",
  "Bruno",
  "Carla",
  "Diego",
  "Elena",
  "Fabián",
  "Gloria",
  "Héctor",
  "Irene",
  "Javier",
  "Karla",
  "Luis",
  "Marta",
  "Néstor",
  "Olga",
  "Pablo",
  "Quetzal",
  "Rosa",
  "Sergio",
  "Tania",
  "Ulises",
  "Valeria",
  "Xavier",
  "Yolanda",
  "Zacarías",
];
const LAST_NAMES = ["Pérez", "García", "López", "Martínez", "Hernández"];

export interface MockUser {
  id: number;
  first_name: string;
  last_name: string;
  email: string;
  phone: string | null;
  user_code: string;
  photo_url: string | null;
  is_active: boolean;
  email_verified_at: string | null;
  status: "pending" | "active" | "inactive";
  roles: { id: number; code: string; name: string }[];
  created_at: string;
}

const ROLES = [
  { id: 2, code: "league_admin", name: "Administrador Liga" },
  { id: 3, code: "referee", name: "Árbitro" },
  { id: 4, code: "player", name: "Jugador" },
];

/** Deterministic users (up to 25 distinct first names), newest first by id */
export function makeUsers(count: number): MockUser[] {
  return Array.from({ length: count }, (_, i) => {
    const status =
      i % 5 === 3 ? "pending" : i % 5 === 4 ? "inactive" : "active";

    return {
      id: i + 1,
      first_name: FIRST_NAMES[i % FIRST_NAMES.length],
      last_name: LAST_NAMES[i % LAST_NAMES.length],
      email: `${FIRST_NAMES[i % FIRST_NAMES.length].toLowerCase()}@example.com`
        .normalize("NFD")
        .replace(/[̀-ͯ]/g, ""),
      phone: i % 2 === 0 ? "5512345678" : null,
      user_code: `U${String(i + 1).padStart(4, "0")}`,
      photo_url: null,
      is_active: status !== "inactive",
      email_verified_at: status === "pending" ? null : "2026-09-01T12:00:00Z",
      status,
      roles: i % 3 === 0 ? [ROLES[0]] : [],
      created_at: new Date(
        FIXED_NOW.getTime() - (i + 1) * 86_400_000,
      ).toISOString(),
    } satisfies MockUser;
  });
}

export interface UsersApiOptions {
  users?: MockUser[];
  /** What `POST /users` answers (default: 201 with the created user) */
  create?: { status: number; body: unknown };
  /** What deleting an account would do; by default nothing else and it is allowed */
  deletionPreview?: Record<string, unknown>;
}

export interface UsersApi {
  /** Query strings of every `GET /users` so far */
  queries: URLSearchParams[];
  /** Ids of the accounts deleted for good so far */
  accountsDeleted: number[];
  /** Bodies of the `POST /users` so far */
  created: unknown[];
}

/**
 * Stubs the users and roles endpoints of the backend, which the e2e stack does not
 * have: search, sort and pagination work like the real list, and deletes remove the user.
 */
export async function mockUsersApi(
  page: Page,
  { users = [], create, deletionPreview }: UsersApiOptions = {},
): Promise<UsersApi> {
  const state = [...users];
  const api: UsersApi = {
    queries: [],
    accountsDeleted: [],
    created: [],
  };

  await page.route(/\/users\/\d+\/account-deletion-preview$/, (route) =>
    route.fulfill({
      json: {
        can_delete: true,
        administered_leagues: [],
        open_billing: [],
        keeps_billing_records: false,
        retained_rosters: [],
        released_rosters: [],
        cancelled_requests: 0,
        teams_without_manager: [],
        matches_without_referee: [],
        stores_blocked_identity: false,
        ...deletionPreview,
      },
    }),
  );

  await page.route(/\/users\/\d+\/account$/, (route) => {
    const id = Number(route.request().url().split("/").at(-2));
    api.accountsDeleted.push(id);
    state.splice(0, state.length, ...state.filter((user) => user.id !== id));

    return route.fulfill({ status: 204 });
  });

  await page.route(/\/roles$/, (route) => route.fulfill({ json: ROLES }));

  await page.route(/\/users\/\d+$/, (route) => route.fulfill({ json: {} }));

  await page.route(/\/users(\?.*)?$/, (route) => {
    const request = route.request();

    if (request.method() === "POST") {
      api.created.push(request.postDataJSON());

      return route.fulfill(
        create
          ? { status: create.status, json: create.body }
          : { status: 201, json: state[0] ?? {} },
      );
    }

    const query = new URL(request.url()).searchParams;
    api.queries.push(query);

    const search = (query.get("search") ?? "").toLowerCase();
    const sort = query.get("sort") ?? "-created_at";
    const field = sort.replace(/^-/, "") as keyof MockUser;
    const direction = sort.startsWith("-") ? -1 : 1;
    const perPage = Number(query.get("per_page") ?? 5);
    const current = Number(query.get("page") ?? 1);

    const matching = state
      .filter((user) =>
        `${user.first_name} ${user.last_name} ${user.email}`
          .toLowerCase()
          .includes(search),
      )
      .sort(
        (a, b) => String(a[field]).localeCompare(String(b[field])) * direction,
      );
    const data = matching.slice((current - 1) * perPage, current * perPage);

    return route.fulfill({
      json: {
        data,
        links: { first: null, last: "x", prev: null, next: null },
        meta: {
          currentPage: current,
          from: data.length ? (current - 1) * perPage + 1 : null,
          lastPage: Math.max(1, Math.ceil(matching.length / perPage)),
          perPage,
          to: data.length ? (current - 1) * perPage + data.length : null,
          total: matching.length,
        },
      },
    });
  });

  return api;
}

export interface MockBillingAccess {
  state: "ok" | "grace" | "suspended";
  blocked_from: string | null;
  grace_days: number;
}

export const GRACE: MockBillingAccess = {
  state: "grace",
  blocked_from: "2026-09-25",
  grace_days: 14,
};
export const SUSPENDED: MockBillingAccess = {
  state: "suspended",
  blocked_from: "2026-09-10",
  grace_days: 14,
};

/** GET /leagues/{league}/billing/access */
export async function mockBillingAccess(
  page: Page,
  tournaments: Array<{ id: number; name: string; access: MockBillingAccess }>,
  contact: string | null = "cobranza@velto.test",
): Promise<void> {
  await page.route(/\/leagues\/\d+\/billing\/access$/, (route) =>
    route.fulfill({
      json: {
        state: tournaments.some((t) => t.access.state === "suspended")
          ? "suspended"
          : tournaments.length
            ? "grace"
            : "ok",
        tournaments: tournaments.map(({ id, name, access }) => ({
          id,
          name,
          state: access.state,
          blocked_from: access.blocked_from,
        })),
        grace_days: 14,
        contact,
      },
    }),
  );
}

export interface MockTournament {
  billing_access?: MockBillingAccess;
  id: number;
  league_id: number;
  name: string;
  gender: "male" | "female" | "mixed";
  min_age: number | null;
  max_age: number | null;
  start_date: string;
  max_roster_size: number | null;
  min_matches_for_playoffs: number | null;
  yellow_card_limit: number | null;
  rounds: 1 | 2;
  match_duration_minutes: number;
  walkover_goals: number;
  tiebreakers: string[];
  playoffs_started: boolean;
  status: "planning" | "in_progress" | "playoffs" | "finished";
  created_at: string;
}

const GENDERS = ["male", "female", "mixed"] as const;
const STATUSES = ["planning", "in_progress", "finished"] as const;

/** Deterministic tournaments of league 1, newest first by id */
export function makeTournaments(count: number): MockTournament[] {
  return Array.from({ length: count }, (_, i) => ({
    id: i + 1,
    league_id: 1,
    name: `Torneo ${String(i + 1).padStart(2, "0")}`,
    gender: GENDERS[i % 3],
    min_age: i % 4 === 0 ? 18 : null,
    max_age: i % 4 === 0 ? 35 : null,
    start_date: `2026-10-${String((i % 28) + 1).padStart(2, "0")}`,
    max_roster_size: null,
    min_matches_for_playoffs: null,
    yellow_card_limit: null,
    rounds: 1,
    match_duration_minutes: 60,
    walkover_goals: 3,
    tiebreakers: ["points", "goal_difference", "goals_for", "head_to_head"],
    playoffs_started: false,
    status: STATUSES[i % 3],
    created_at: new Date(
      FIXED_NOW.getTime() - (i + 1) * 86_400_000,
    ).toISOString(),
  }));
}

export interface TournamentsApi {
  /** Query strings of every `GET /tournaments` so far */
  queries: URLSearchParams[];
  /** Ids of the tournaments deleted so far */
  deleted: number[];
  /** `{ id, status }` of every `PATCH /status` so far */
  statusChanges: { id: number; status: string; league_plan_id?: number }[];
  /** Bodies of the `POST /tournaments` so far */
  created: unknown[];
}

/** Stubs `/leagues/1/tournaments`: filters, sort and pagination work like the real list */
export async function mockTournamentsApi(
  page: Page,
  { tournaments = [] }: { tournaments?: MockTournament[] } = {},
): Promise<TournamentsApi> {
  const state = [...tournaments];
  const api: TournamentsApi = {
    queries: [],
    deleted: [],
    statusChanges: [],
    created: [],
  };

  await page.route(/\/tournaments\/\d+\/status$/, (route) => {
    const id = Number(route.request().url().split("/").at(-2));
    const body = route.request().postDataJSON() as {
      status: string;
      league_plan_id?: number;
    };
    const { status } = body;
    api.statusChanges.push({ id, ...body });
    const found = state.find((t) => t.id === id);

    if (found) {
      found.status = status as MockTournament["status"];
    }

    return route.fulfill({ json: found ?? {} });
  });

  await page.route(/\/tournaments\/\d+$/, (route) => {
    if (route.request().method() === "DELETE") {
      const id = Number(route.request().url().split("/").pop());
      api.deleted.push(id);
      state.splice(0, state.length, ...state.filter((t) => t.id !== id));

      return route.fulfill({ status: 204 });
    }

    return route.fulfill({ json: {} });
  });

  await page.route(/\/tournaments(\?.*)?$/, (route) => {
    const request = route.request();

    if (request.method() === "POST") {
      api.created.push(request.postDataJSON());

      return route.fulfill({ status: 201, json: state[0] ?? {} });
    }

    const query = new URL(request.url()).searchParams;
    api.queries.push(query);

    const search = (query.get("search") ?? "").toLowerCase();
    const sort = query.get("sort") ?? "-created_at";
    const field = sort.replace(/^-/, "") as keyof MockTournament;
    const direction = sort.startsWith("-") ? -1 : 1;
    const perPage = Number(query.get("per_page") ?? 5);
    const current = Number(query.get("page") ?? 1);

    const matching = state
      .filter(
        (t) =>
          t.name.toLowerCase().includes(search) &&
          (!query.get("gender") || t.gender === query.get("gender")) &&
          (!query.get("status") || t.status === query.get("status")),
      )
      .sort(
        (a, b) => String(a[field]).localeCompare(String(b[field])) * direction,
      );
    const data = matching.slice((current - 1) * perPage, current * perPage);

    return route.fulfill({
      json: {
        data,
        links: { first: null, last: "x", prev: null, next: null },
        meta: {
          currentPage: current,
          from: data.length ? (current - 1) * perPage + 1 : null,
          lastPage: Math.max(1, Math.ceil(matching.length / perPage)),
          perPage,
          to: data.length ? (current - 1) * perPage + data.length : null,
          total: matching.length,
        },
      },
    });
  });

  return api;
}

export interface MockReferee {
  id: number;
  first_name: string;
  last_name: string;
  email: string;
  phone: string | null;
  user_code: string;
  photo_url: string | null;
  account_status: "pending" | "active" | "inactive";
  status: "active" | "inactive";
  created_at: string;
}

/** Deterministic referees of league 1, newest first by id */
export function makeReferees(count: number): MockReferee[] {
  return Array.from({ length: count }, (_, i) => ({
    id: i + 1,
    first_name: FIRST_NAMES[i % FIRST_NAMES.length],
    last_name: LAST_NAMES[i % LAST_NAMES.length],
    email: `arbitro${i + 1}@example.com`,
    phone: i % 2 === 0 ? "5512345678" : null,
    user_code: `ARB${String(i + 1).padStart(4, "0")}`,
    photo_url: null,
    account_status: i % 3 === 1 ? "pending" : "active",
    status: i % 4 === 3 ? "inactive" : "active",
    created_at: new Date(
      FIXED_NOW.getTime() - (i + 1) * 86_400_000,
    ).toISOString(),
  }));
}

export interface RefereesApiOptions {
  referees?: MockReferee[];
  /** What `POST /referees` answers (default: 201 with an empty body) */
  create?: { status: number; body: unknown };
  /** What `GET /referees/lookup` answers (default: 404) */
  lookup?: { status: number; body?: unknown };
}

export interface RefereesApi {
  /** Query strings of every `GET /referees` so far */
  queries: URLSearchParams[];
  /** Ids of the referees removed so far */
  removed: number[];
  /** `{ id, status }` of every `PATCH /status` so far */
  statusChanges: { id: number; status: string }[];
  /** Bodies of the `POST /referees` so far */
  created: unknown[];
  /** Bodies of the `POST /referees/attach` so far */
  attached: unknown[];
}

/** Stubs `/leagues/1/referees`: search, filter, sort and pagination work like the real list */
export async function mockRefereesApi(
  page: Page,
  { referees = [], create, lookup }: RefereesApiOptions = {},
): Promise<RefereesApi> {
  const state = [...referees];
  const api: RefereesApi = {
    queries: [],
    removed: [],
    statusChanges: [],
    created: [],
    attached: [],
  };

  await page.route(/\/referees\/lookup(\?.*)?$/, (route) =>
    route.fulfill({
      status: lookup?.status ?? 404,
      json: lookup?.body ?? { code: 404, error: "No encontrado." },
    }),
  );

  await page.route(/\/referees\/attach$/, (route) => {
    api.attached.push(route.request().postDataJSON());

    return route.fulfill({ status: 201, json: {} });
  });

  await page.route(/\/referees\/\d+\/status$/, (route) => {
    const id = Number(route.request().url().split("/").at(-2));
    const { status } = route.request().postDataJSON() as { status: string };
    api.statusChanges.push({ id, status });
    const found = state.find((r) => r.id === id);

    if (found) {
      found.status = status as MockReferee["status"];
    }

    return route.fulfill({ json: found ?? {} });
  });

  await page.route(/\/referees\/\d+$/, (route) => {
    if (route.request().method() === "DELETE") {
      const id = Number(route.request().url().split("/").pop());
      api.removed.push(id);
      state.splice(0, state.length, ...state.filter((r) => r.id !== id));

      return route.fulfill({ status: 204 });
    }

    return route.fulfill({ json: {} });
  });

  await page.route(/\/referees(\?.*)?$/, (route) => {
    const request = route.request();

    if (request.method() === "POST") {
      api.created.push(request.postDataJSON());

      return route.fulfill(
        create
          ? { status: create.status, json: create.body }
          : { status: 201, json: {} },
      );
    }

    const query = new URL(request.url()).searchParams;
    api.queries.push(query);

    const search = (query.get("search") ?? "").toLowerCase();
    const sort = query.get("sort") ?? "-created_at";
    const field = sort.replace(/^-/, "") as keyof MockReferee;
    const direction = sort.startsWith("-") ? -1 : 1;
    const perPage = Number(query.get("per_page") ?? 5);
    const current = Number(query.get("page") ?? 1);

    const matching = state
      .filter(
        (r) =>
          `${r.first_name} ${r.last_name} ${r.email}`
            .toLowerCase()
            .includes(search) &&
          (!query.get("status") || r.status === query.get("status")),
      )
      .sort(
        (a, b) => String(a[field]).localeCompare(String(b[field])) * direction,
      );
    const data = matching.slice((current - 1) * perPage, current * perPage);

    return route.fulfill({
      json: {
        data,
        links: { first: null, last: "x", prev: null, next: null },
        meta: {
          currentPage: current,
          from: data.length ? (current - 1) * perPage + 1 : null,
          lastPage: Math.max(1, Math.ceil(matching.length / perPage)),
          perPage,
          to: data.length ? (current - 1) * perPage + data.length : null,
          total: matching.length,
        },
      },
    });
  });

  return api;
}

export interface MockField {
  id: number;
  league_id: number;
  name: string;
  status: "active" | "inactive";
  created_at: string;
}

/** Deterministic fields of league 1, newest first by id */
export function makeFields(count: number): MockField[] {
  return Array.from({ length: count }, (_, i) => ({
    id: i + 1,
    league_id: 1,
    name: `Cancha ${String(i + 1).padStart(2, "0")}`,
    status: i % 4 === 3 ? "inactive" : "active",
    created_at: new Date(
      FIXED_NOW.getTime() - (i + 1) * 86_400_000,
    ).toISOString(),
  }));
}

export interface FieldsApiOptions {
  fields?: MockField[];
  /** What `POST /fields` answers (default: 201 with the new field) */
  create?: { status: number; body: unknown };
}

export interface FieldsApi {
  /** Query strings of every `GET /fields` so far */
  queries: URLSearchParams[];
  /** Ids of the fields deleted so far */
  deleted: number[];
  /** `{ id, status }` of every `PATCH /status` so far */
  statusChanges: { id: number; status: string }[];
  /** Bodies of the `POST /fields` so far */
  created: unknown[];
  /** `{ id, body }` of every `PUT /fields/{id}` so far */
  updated: { id: number; body: unknown }[];
}

/** Stubs `/leagues/1/fields`: search, filter, sort and pagination work like the real list */
export async function mockFieldsApi(
  page: Page,
  { fields = [], create }: FieldsApiOptions = {},
): Promise<FieldsApi> {
  const state = [...fields];
  const api: FieldsApi = {
    queries: [],
    deleted: [],
    statusChanges: [],
    created: [],
    updated: [],
  };

  await page.route(/\/fields\/\d+\/status$/, (route) => {
    const id = Number(route.request().url().split("/").at(-2));
    const { status } = route.request().postDataJSON() as { status: string };
    api.statusChanges.push({ id, status });
    const found = state.find((f) => f.id === id);

    if (found) {
      found.status = status as MockField["status"];
    }

    return route.fulfill({ json: found ?? {} });
  });

  await page.route(/\/fields\/\d+$/, (route) => {
    const request = route.request();
    const id = Number(request.url().split("/").pop());

    if (request.method() === "DELETE") {
      api.deleted.push(id);
      state.splice(0, state.length, ...state.filter((f) => f.id !== id));

      return route.fulfill({ status: 204 });
    }

    const body = request.postDataJSON() as { name: string };
    api.updated.push({ id, body });
    const found = state.find((f) => f.id === id);

    if (found) {
      found.name = body.name;
    }

    return route.fulfill({ json: found ?? {} });
  });

  await page.route(/\/fields(\?.*)?$/, (route) => {
    const request = route.request();

    if (request.method() === "POST") {
      const body = request.postDataJSON() as {
        name: string;
        status: MockField["status"];
      };
      api.created.push(body);

      if (create) {
        return route.fulfill({ status: create.status, json: create.body });
      }

      const next: MockField = {
        id: Math.max(0, ...state.map((f) => f.id)) + 1,
        league_id: 1,
        name: body.name,
        status: body.status,
        created_at: FIXED_NOW.toISOString(),
      };
      state.push(next);

      return route.fulfill({ status: 201, json: next });
    }

    const query = new URL(request.url()).searchParams;
    api.queries.push(query);

    const search = (query.get("search") ?? "").toLowerCase();
    const sort = query.get("sort") ?? "-created_at";
    const field = sort.replace(/^-/, "") as keyof MockField;
    const direction = sort.startsWith("-") ? -1 : 1;
    const perPage = Number(query.get("per_page") ?? 5);
    const current = Number(query.get("page") ?? 1);

    const matching = state
      .filter(
        (f) =>
          f.name.toLowerCase().includes(search) &&
          (!query.get("status") || f.status === query.get("status")),
      )
      .sort(
        (a, b) => String(a[field]).localeCompare(String(b[field])) * direction,
      );
    const data = matching.slice((current - 1) * perPage, current * perPage);

    return route.fulfill({
      json: {
        data,
        links: { first: null, last: "x", prev: null, next: null },
        meta: {
          currentPage: current,
          from: data.length ? (current - 1) * perPage + 1 : null,
          lastPage: Math.max(1, Math.ceil(matching.length / perPage)),
          perPage,
          to: data.length ? (current - 1) * perPage + data.length : null,
          total: matching.length,
        },
      },
    });
  });

  return api;
}

export interface MockTeam {
  id: number;
  name: string;
  logo_url: string | null;
  status: "active" | "banned";
  manager: {
    id: number;
    first_name: string;
    last_name: string;
    email: string;
    phone: string | null;
    user_code: string;
    photo_url: string | null;
    account_status: "pending" | "active" | "inactive";
  } | null;
  created_at: string;
}

/** Deterministic teams of league 1, newest first by id: every third one has no delegate */
export function makeTeams(count: number): MockTeam[] {
  return Array.from({ length: count }, (_, i) => ({
    id: i + 1,
    name: `Equipo ${String(i + 1).padStart(2, "0")}`,
    logo_url: null,
    status: i % 4 === 3 ? "banned" : "active",
    manager:
      i % 3 === 2
        ? null
        : {
            id: 100 + i,
            first_name: FIRST_NAMES[i % FIRST_NAMES.length],
            last_name: LAST_NAMES[i % LAST_NAMES.length],
            email: `delegado${i + 1}@example.com`,
            phone: null,
            user_code: `DEL${String(i + 1).padStart(4, "0")}`,
            photo_url: null,
            account_status: i % 3 === 1 ? "pending" : "active",
          },
    created_at: new Date(
      FIXED_NOW.getTime() - (i + 1) * 86_400_000,
    ).toISOString(),
  }));
}

export interface TeamsApiOptions {
  teams?: MockTeam[];
  /** What `POST /teams` answers (default: 201 with the new team) */
  create?: { status: number; body: unknown };
  /** What `GET /manager-lookup` answers (default: 404) */
  lookup?: { status: number; body?: unknown };
  /** What `PUT /teams/{id}/manager` answers (default: 200 with the team) */
  assign?: { status: number; body: unknown };
  /** What `DELETE /teams/{id}/manager` answers (default: 204) */
  unassign?: { status: number; body: unknown };
}

export interface TeamsApi {
  /** Query strings of every `GET /teams` so far */
  queries: URLSearchParams[];
  /** Bodies of the `POST /teams` so far */
  created: unknown[];
  /** Ids of the teams deleted so far */
  deleted: number[];
  /** `{ id, status }` of every `PATCH /status` so far */
  statusChanges: { id: number; status: string }[];
  /** `{ id, body }` of every `PUT /teams/{id}/manager` so far */
  managerSet: { id: number; body: unknown }[];
  /** Ids of the teams whose delegate was removed so far */
  managerRemoved: number[];
  /** `{ id, contentType }` of every `POST /teams/{id}/logo` so far */
  logos: { id: number; contentType: string }[];
}

/** Stubs `/leagues/1/teams`: search, filters, sort and pagination work like the real list */
export async function mockTeamsApi(
  page: Page,
  { teams = [], create, lookup, assign, unassign }: TeamsApiOptions = {},
): Promise<TeamsApi> {
  const state = [...teams];
  const api: TeamsApi = {
    queries: [],
    created: [],
    deleted: [],
    statusChanges: [],
    managerSet: [],
    managerRemoved: [],
    logos: [],
  };
  const idOf = (url: string, fromEnd: number) =>
    Number(new URL(url).pathname.split("/").at(-fromEnd));

  await page.route(/\/teams\/managers$/, (route) =>
    route.fulfill({
      json: [
        ...new Map(
          state.flatMap((t) => (t.manager ? [[t.manager.id, t.manager]] : [])),
        ).values(),
      ].map(({ id, first_name, last_name }) => ({ id, first_name, last_name })),
    }),
  );

  await page.route(/\/manager-lookup(\?.*)?$/, (route) =>
    route.fulfill({
      status: lookup?.status ?? 404,
      json: lookup?.body ?? { code: 404, error: "No encontrado." },
    }),
  );

  await page.route(/\/teams\/\d+\/logo$/, (route) => {
    const request = route.request();
    const id = idOf(request.url(), 2);

    if (request.method() === "POST") {
      api.logos.push({
        id,
        contentType: request.headers()["content-type"] ?? "",
      });
    }

    return route.fulfill({
      status: request.method() === "DELETE" ? 204 : 200,
      json: state.find((t) => t.id === id) ?? {},
    });
  });

  await page.route(/\/teams\/\d+\/manager$/, (route) => {
    const request = route.request();
    const id = idOf(request.url(), 2);
    const found = state.find((t) => t.id === id);

    if (request.method() === "DELETE") {
      if (unassign) {
        return route.fulfill({ status: unassign.status, json: unassign.body });
      }

      api.managerRemoved.push(id);

      if (found) {
        found.manager = null;
      }

      return route.fulfill({ status: 204 });
    }

    api.managerSet.push({ id, body: request.postDataJSON() });

    if (assign) {
      return route.fulfill({ status: assign.status, json: assign.body });
    }

    return route.fulfill({ json: found ?? {} });
  });

  await page.route(/\/teams\/\d+\/ban\/preview$/, (route) =>
    route.fulfill({
      json: {
        tournaments: [
          {
            tournament_id: 1,
            name: "Torneo Apertura",
            status: "in_progress",
            action: "withdrawn",
            pending_matches: 3,
            players_released: 8,
          },
        ],
        totals: {
          removed_tournaments: 0,
          withdrawn_tournaments: 1,
          pending_matches: 3,
          players_released: 8,
        },
      },
    }),
  );

  await page.route(/\/teams\/\d+\/status$/, (route) => {
    const id = idOf(route.request().url(), 2);
    const { status } = route.request().postDataJSON() as { status: string };
    api.statusChanges.push({ id, status });
    const found = state.find((t) => t.id === id);

    if (found) {
      found.status = status as MockTeam["status"];
    }

    return route.fulfill({
      json: {
        ...found,
        ...(status === "banned" && {
          ban_effects: {
            removed_tournaments: 1,
            withdrawn_tournaments: 2,
            pending_matches: 3,
            players_released: 8,
          },
        }),
      },
    });
  });

  await page.route(/\/teams\/\d+$/, (route) => {
    const request = route.request();
    const id = idOf(request.url(), 1);

    if (request.method() === "DELETE") {
      api.deleted.push(id);
      state.splice(0, state.length, ...state.filter((t) => t.id !== id));

      return route.fulfill({ status: 204 });
    }

    const found = state.find((t) => t.id === id);

    if (found) {
      found.name = (request.postDataJSON() as { name: string }).name;
    }

    return route.fulfill({ json: found ?? {} });
  });

  await page.route(/\/teams(\?.*)?$/, (route) => {
    const request = route.request();

    if (request.method() === "POST") {
      const body = request.postDataJSON() as {
        name: string;
        manager?: Record<string, string>;
      };
      api.created.push(body);

      if (create) {
        return route.fulfill({ status: create.status, json: create.body });
      }

      const next: MockTeam = {
        id: Math.max(0, ...state.map((t) => t.id)) + 1,
        name: body.name,
        logo_url: null,
        status: "active",
        manager: body.manager?.first_name
          ? {
              id: 900,
              first_name: body.manager.first_name,
              last_name: body.manager.last_name,
              email: body.manager.email,
              phone: null,
              user_code: "NEW0001",
              photo_url: null,
              account_status: "pending",
            }
          : null,
        created_at: FIXED_NOW.toISOString(),
      };
      state.push(next);

      return route.fulfill({ status: 201, json: next });
    }

    const query = new URL(request.url()).searchParams;
    api.queries.push(query);

    const search = (query.get("search") ?? "").toLowerCase();
    const sort = query.get("sort") ?? "-created_at";
    const field = sort.replace(/^-/, "") as keyof MockTeam;
    const direction = sort.startsWith("-") ? -1 : 1;
    const perPage = Number(query.get("per_page") ?? 5);
    const current = Number(query.get("page") ?? 1);

    const matching = state
      .filter(
        (t) =>
          `${t.name} ${t.manager?.first_name ?? ""} ${t.manager?.last_name ?? ""}`
            .toLowerCase()
            .includes(search) &&
          (!query.get("status") || t.status === query.get("status")) &&
          (query.get("has_manager") !== "false" || t.manager === null) &&
          (!query.get("manager_user_id") ||
            t.manager?.id === Number(query.get("manager_user_id"))),
      )
      .sort(
        (a, b) => String(a[field]).localeCompare(String(b[field])) * direction,
      );
    const data = matching.slice((current - 1) * perPage, current * perPage);

    return route.fulfill({
      json: {
        data,
        links: { first: null, last: "x", prev: null, next: null },
        meta: {
          currentPage: current,
          from: data.length ? (current - 1) * perPage + 1 : null,
          lastPage: Math.max(1, Math.ceil(matching.length / perPage)),
          perPage,
          to: data.length ? (current - 1) * perPage + data.length : null,
          total: matching.length,
        },
      },
    });
  });

  return api;
}

export interface MockGroupTeam {
  /** Registration id */
  id: number;
  name: string;
  manager: string | null;
  groupId: number | null;
}

export interface MockGroup {
  id: number;
  name: string;
  type: "regular_stage" | "playoff";
  start_date?: string | null;
  round_interval_days?: number;
  /** Dates sent by hand (Y-m-d per match); when absent they come from start and interval */
  round_dates?: string[];
  /** Matches of each round (1 or 2); absent means one each */
  round_legs?: (1 | 2)[];
  /** False when the backend locks the playoff; absent means editable */
  editable?: boolean;
  sources?: {
    kind?: "range" | "best_of_position";
    source_group_id?: number;
    position_start: number;
    position_end: number;
    best_count?: number;
  }[];
}

export interface GroupsApiOptions {
  groups?: MockGroup[];
  teams?: MockGroupTeam[];
}

export interface GroupsApi {
  /** Bodies of every write so far, as `[method, path, body]` */
  writes: [string, string, unknown][];
}

/**
 * Stubs `/leagues/1/tournaments/{id}/groups` (and the registrations list that
 * shows each team's group) over one in-memory tournament: the rules the
 * backend enforces that the screens depend on (unique names, power-of-2
 * playoffs, delete restrictions, balanced random assignment) work like the real thing.
 */
export async function mockGroupsApi(
  page: Page,
  {
    groups = [{ id: 1, name: "Fase regular", type: "regular_stage" }],
    teams = [],
  }: GroupsApiOptions = {},
): Promise<GroupsApi> {
  const api: GroupsApi = { writes: [] };
  // Copies: a test that moves a team must not change the fixtures the next one reads
  const state = {
    groups: groups.map((group) => ({ ...group })),
    teams: teams.map((team) => ({ ...team })),
    nextId: 100,
  };
  const regular = () => state.groups.filter((g) => g.type === "regular_stage");
  const countOf = (s: NonNullable<MockGroup["sources"]>[number]) =>
    s.kind === "best_of_position"
      ? (s.best_count ?? 0)
      : s.position_end - s.position_start + 1;
  const totalOf = (group: MockGroup) =>
    (group.sources ?? []).reduce((sum, s) => sum + countOf(s), 0);
  const ROUND_NAMES: Record<number, string> = {
    2: "Final",
    4: "Semifinal",
    8: "Cuartos de final",
    16: "Octavos de final",
  };
  const legsOf = (group: MockGroup): (1 | 2)[] => {
    const rounds = Math.log2(totalOf(group));

    return group.round_legs?.length === rounds
      ? group.round_legs
      : Array.from({ length: rounds }, (): 1 | 2 => 1);
  };
  /** One date per match, first round to the final */
  const roundDates = (group: MockGroup): (string | null)[] => {
    const matches = legsOf(group).reduce<number>((sum, legs) => sum + legs, 0);

    if (group.round_dates?.length === matches) {
      return group.round_dates;
    }

    return Array.from({ length: matches }, (_, index) => {
      if (!group.start_date) {
        return null;
      }

      const date = new Date(`${group.start_date}T00:00:00Z`);
      date.setUTCDate(
        date.getUTCDate() + (group.round_interval_days ?? 7) * index,
      );

      return date.toISOString().slice(0, 10);
    });
  };
  const finalDate = (group: MockGroup) => roundDates(group).at(-1) ?? null;
  const teamJson = (team: MockGroupTeam) => ({
    id: team.id,
    team: {
      id: team.id * 10,
      name: team.name,
      logo_url: null,
      status: "active",
      manager: team.manager ? { name: team.manager, pending: false } : null,
    },
  });
  const groupJson = (group: MockGroup) => {
    const base = {
      id: group.id,
      name: group.name,
      type: group.type,
      teams_count: state.teams.filter((t) => t.groupId === group.id).length,
    };

    if (group.type === "regular_stage") {
      return base;
    }

    const total = totalOf(group);

    return {
      ...base,
      start_date: group.start_date ?? null,
      round_interval_days: group.round_interval_days ?? 7,
      sources: (group.sources ?? []).map((s, i) => ({
        id: group.id * 10 + i,
        kind: "range",
        source_group_id: null,
        ...s,
        source_group_name:
          state.groups.find((g) => g.id === s.source_group_id)?.name ?? null,
        position: s.kind === "best_of_position" ? s.position_start : null,
        best_count: s.best_count ?? null,
      })),
      total_teams: total,
      rounds: Math.log2(total),
      round_dates: roundDates(group),
      ...(group.editable !== undefined && { editable: group.editable }),
      round_legs: legsOf(group),
      rounds_detail: (() => {
        const dates = roundDates(group);
        const legs = legsOf(group);
        let offset = 0;

        return legs.map((count, index) => {
          const detail = {
            name: ROUND_NAMES[2 ** (legs.length - index)] ?? "Ronda",
            legs: count,
            dates: dates.slice(offset, offset + count),
          };
          offset += count;

          return detail;
        });
      })(),
      final_date: finalDate(group),
    };
  };
  const overview = () => {
    const finals = new Set(
      state.groups
        .filter((g) => g.type === "playoff")
        .map(finalDate)
        .filter(Boolean),
    );

    return {
      groups: [
        ...regular().map(groupJson),
        ...state.groups.filter((g) => g.type === "playoff").map(groupJson),
      ],
      unassigned: state.teams.filter((t) => t.groupId === null).map(teamJson),
      finals_aligned: finals.size <= 1,
    };
  };
  const unprocessable = (error: unknown) => ({
    status: 422,
    json: { code: 422, error },
  });
  const normalize = (name: string) =>
    name
      .normalize("NFD")
      .replace(/\p{Diacritic}/gu, "")
      .trim()
      .replace(/\s+/g, " ")
      .toLowerCase();

  await page.route(/\/tournaments\/\d+\/registrations(\?.*)?$/, (route) => {
    const data = state.teams.map((t) => ({
      id: t.id,
      status: "active",
      created_at: "2026-01-01T00:00:00.000Z",
      team: teamJson(t).team,
    }));

    return route.fulfill({
      json: {
        data,
        links: { first: null, last: "x", prev: null, next: null },
        meta: {
          currentPage: 1,
          from: 1,
          lastPage: 1,
          perPage: 5,
          to: data.length,
          total: data.length,
        },
        summary: { registered: data.length, banned: 0 },
      },
    });
  });

  await page.route(/\/tournaments\/\d+\/groups(\/.*)?(\?.*)?$/, (route) => {
    const request = route.request();
    const method = request.method();
    const path = new URL(request.url()).pathname.split("/groups")[1] ?? "";
    const body = request.postDataJSON() as Record<string, unknown> | null;

    if (method !== "GET") {
      api.writes.push([method, path || "/", body]);
    }

    if (method === "GET" && path === "") {
      return route.fulfill({ json: overview() });
    }

    if (method === "GET") {
      const group = state.groups.find((g) => `/${g.id}` === path);

      return route.fulfill({
        json: {
          ...groupJson(group as MockGroup),
          teams: state.teams
            .filter((t) => t.groupId === group?.id)
            .map(teamJson),
        },
      });
    }

    if (path === "/assignments") {
      for (const row of (
        body as {
          assignments: { registration_id: number; group_id: number | null }[];
        }
      ).assignments) {
        const team = state.teams.find((t) => t.id === row.registration_id);

        if (team) {
          team.groupId = row.group_id;
        }
      }

      return route.fulfill({ json: overview() });
    }

    if (path === "/random-assignment") {
      const targets = regular();
      state.teams.forEach((team, i) => {
        team.groupId = targets[i % targets.length].id;
      });

      return route.fulfill({ json: overview() });
    }

    if (method === "DELETE") {
      state.groups = state.groups.filter((g) => `/${g.id}` !== path);

      return route.fulfill({ status: 204 });
    }

    const current = state.groups.find((g) => `/${g.id}` === path);
    const name = String(body?.["name"] ?? current?.name ?? "");

    if (
      state.groups.some(
        (g) => g !== current && normalize(g.name) === normalize(name),
      )
    ) {
      return route.fulfill(
        unprocessable({
          name: ["Ya hay un grupo con ese nombre en este torneo."],
        }),
      );
    }

    const sources = body?.["sources"] as MockGroup["sources"];

    if (sources) {
      const total = sources.reduce((sum, s) => sum + countOf(s), 0);
      const overlaps = sources.some((a, i) =>
        sources.some(
          (b, j) =>
            i < j &&
            a.kind !== "best_of_position" &&
            b.kind !== "best_of_position" &&
            a.source_group_id === b.source_group_id &&
            a.position_start <= b.position_end &&
            b.position_start <= a.position_end,
        ),
      );

      if (overlaps) {
        return route.fulfill(
          unprocessable({
            "sources.1.position_start": [
              "Las posiciones se traslapan con otra fuente de la liguilla.",
            ],
          }),
        );
      }

      if (total < 2 || (total & (total - 1)) !== 0) {
        return route.fulfill(
          unprocessable({
            sources: [`El total de equipos (${total}) no es potencia de 2.`],
          }),
        );
      }
    }

    if (current) {
      Object.assign(current, {
        name,
        ...(body?.["start_date"] !== undefined && {
          start_date: body["start_date"],
        }),
        ...(body?.["round_interval_days"] !== undefined && {
          round_interval_days: body["round_interval_days"],
        }),
        round_dates: body?.["round_dates"] as string[] | undefined,
        round_legs: body?.["round_legs"] as (1 | 2)[] | undefined,
        ...(sources && { sources }),
      });

      return route.fulfill({ json: groupJson(current) });
    }

    const created: MockGroup = {
      id: state.nextId++,
      name,
      type: body?.["type"] === "playoff" ? "playoff" : "regular_stage",
      ...(body?.["type"] === "playoff" && {
        start_date: (body["start_date"] as string | null) ?? null,
        round_interval_days: (body["round_interval_days"] as number) ?? 7,
        round_dates: body["round_dates"] as string[] | undefined,
        round_legs: body["round_legs"] as (1 | 2)[] | undefined,
        sources,
      }),
    };
    state.groups.push(created);

    return route.fulfill({ status: 201, json: groupJson(created) });
  });

  return api;
}

export interface MockScheduleGroup {
  id: number;
  name: string;
  teams: string[];
}

export interface MatchesApiOptions {
  groups?: MockScheduleGroup[];
  /** 1 or 2 rounds, as the tournament has them */
  rounds?: 1 | 2;
  /** Start with a calendar already generated */
  generated?: boolean;
  /** The first match is already played (2 - 1): the calendar is frozen */
  played?: boolean;
  /** The group's regular matches count as over (the real backend says it with `complete`), so ties are pending */
  regularComplete?: boolean;
  /** Refuses every write with this 422 message */
  refuse?: string;
  /** Tiebreakers the standings report, in order */
  criteria?: string[];
  /** Extra fields (referee, walkover, rescheduled...) merged into each match by id */
  extras?: Record<number, Record<string, unknown>>;
}

export interface MatchesApi {
  /** `[method, path, body]` of every write so far */
  writes: [string, string, unknown][];
}

interface MockMatch {
  id: number;
  group_id: number;
  group_name: string;
  matchday: number;
  round_number: number;
  phase: string;
  status: "scheduled" | "played";
  match_datetime: string | null;
  home: Record<string, unknown>;
  away: Record<string, unknown>;
  home_id: number;
  away_id: number;
  home_score: number | null;
  away_score: number | null;
}

/**
 * Stubs `/leagues/1/tournaments/{id}/matches` and `/standings` over one
 * in-memory tournament: a real round-robin per group (matchdays, rests, second
 * round), results that become played matches, and tables computed from them
 * (points, goal difference, goals for) with ties and manual order.
 */
export async function mockMatchesApi(
  page: Page,
  {
    groups = [
      { id: 1, name: "Grupo A", teams: ["Águilas", "Búhos", "Cóndores"] },
    ],
    rounds = 1,
    generated = false,
    played = false,
    regularComplete = false,
    refuse,
    criteria = ["points", "goal_difference", "goals_for"],
    extras = {},
  }: MatchesApiOptions = {},
): Promise<MatchesApi> {
  const api: MatchesApi = { writes: [] };
  let nextId = 1;
  let matches: MockMatch[] = [];
  const manual = new Map<number, number[]>();

  const side = (group: MockScheduleGroup, id: number) => ({
    registration_id: id,
    team_id: id * 10,
    team_name: group.teams[id - 1],
    logo_url: null,
  });
  const build = (group: MockScheduleGroup): MockMatch[] => {
    // Circle method; an odd number gets a bye (null) so one team rests each day
    const ids: (number | null)[] = group.teams.map((_, i) => i + 1);

    if (ids.length % 2 === 1) {
      ids.push(null);
    }

    const result: MockMatch[] = [];
    let matchday = 0;

    for (let round = 1; round <= rounds; round++) {
      const ring = [...ids];

      for (let d = 0; d < ids.length - 1; d++) {
        matchday++;

        for (let i = 0; i < ring.length / 2; i++) {
          const first = ring[i];
          const second = ring[ring.length - 1 - i];

          if (first !== null && second !== null) {
            const [home, away] =
              round === 2 ? [second, first] : [first, second];
            result.push({
              id: nextId++,
              group_id: group.id,
              group_name: group.name,
              matchday,
              round_number: round,
              phase: "regular_stage",
              status: "scheduled",
              match_datetime: null,
              home: side(group, home),
              away: side(group, away),
              home_id: home,
              away_id: away,
              home_score: null,
              away_score: null,
            });
          }
        }

        ring.splice(1, 0, ring.pop() as number | null);
      }
    }

    return result;
  };
  const generate = () => {
    nextId = 1;
    matches = groups.flatMap(build);
  };
  const strip = ({ home_id, away_id, ...match }: MockMatch) => {
    void home_id;
    void away_id;

    return { ...match, ...extras[match.id] };
  };

  if (generated) {
    generate();

    if (played) {
      matches[0].status = "played";
      matches[0].home_score = 2;
      matches[0].away_score = 1;
    }
  }

  const schedule = () => ({
    generated: matches.length > 0,
    groups: groups.map((group) => {
      const own = matches.filter((m) => m.group_id === group.id);
      const days = [...new Set(own.map((m) => m.matchday))];

      return {
        group_id: group.id,
        group_name: group.name,
        matchdays: days.map((day) => {
          const today = own.filter((m) => m.matchday === day);
          const busy = today.flatMap((m) => [m.home_id, m.away_id]);

          return {
            matchday: day,
            round_number: today[0].round_number,
            matches: today.map(strip),
            resting: group.teams
              .map((name, i) => ({ registration_id: i + 1, team_name: name }))
              .filter((team) => !busy.includes(team.registration_id)),
          };
        }),
      };
    }),
  });

  const standings = () => ({
    groups: groups.map((group) => {
      const stats = group.teams.map((name, i) => ({
        position: 0,
        registration_id: i + 1,
        team_id: (i + 1) * 10,
        team_name: name,
        logo_url: null,
        played: 0,
        won: 0,
        drawn: 0,
        lost: 0,
        goals_for: 0,
        goals_against: 0,
        goal_difference: 0,
        points: 0,
        tied: false,
      }));

      for (const m of matches.filter(
        (x) => x.group_id === group.id && x.status === "played",
      )) {
        const home = stats[m.home_id - 1];
        const away = stats[m.away_id - 1];
        const [hs, as] = [m.home_score as number, m.away_score as number];
        home.played++;
        away.played++;
        home.goals_for += hs;
        home.goals_against += as;
        away.goals_for += as;
        away.goals_against += hs;
        if (hs === as) {
          home.drawn++;
          away.drawn++;
          home.points++;
          away.points++;
        } else {
          const [winner, loser] = hs > as ? [home, away] : [away, home];
          winner.won++;
          winner.points += 3;
          loser.lost++;
        }
      }

      stats.forEach((row) => {
        row.goal_difference = row.goals_for - row.goals_against;
      });

      const key = (row: (typeof stats)[number]) =>
        `${row.points}|${row.goal_difference}|${row.goals_for}`;
      const sorted = [...stats].sort(
        (a, b) =>
          b.points - a.points ||
          b.goal_difference - a.goal_difference ||
          b.goals_for - a.goals_for ||
          a.registration_id - b.registration_id,
      );
      const order = manual.get(group.id);
      const ties: number[][] = [];
      const rows: typeof stats = [];

      for (let i = 0; i < sorted.length;) {
        let j = i;
        while (j + 1 < sorted.length && key(sorted[j + 1]) === key(sorted[i])) {
          j++;
        }

        let set = sorted.slice(i, j + 1);
        const resolved =
          set.length > 1 &&
          !!order &&
          set.every((r) => order.includes(r.registration_id));

        if (resolved) {
          set = [...set].sort(
            (a, b) =>
              (order as number[]).indexOf(a.registration_id) -
              (order as number[]).indexOf(b.registration_id),
          );
        } else if (set.length > 1) {
          ties.push(set.map((r) => r.registration_id));
        }

        set.forEach((row, index) => {
          row.position = resolved ? i + index + 1 : i + 1;
          row.tied = set.length > 1 && !resolved;
          rows.push(row);
        });
        i = j + 1;
      }

      const complete =
        regularComplete ||
        matches
          .filter((x) => x.group_id === group.id)
          .every((x) => x.status === "played");

      return {
        group_id: group.id,
        group_name: group.name,
        criteria,
        rows,
        ties,
        has_manual_order: manual.has(group.id),
        complete,
        ties_pending: complete && ties.length > 0,
      };
    }),
  });

  const unprocessable = (message: string) => ({
    status: 422,
    json: { code: 422, error: message },
  });

  // The hours: a configuration with one play day and nothing outdated
  await page.route(/\/tournaments\/\d+\/schedule-config$/, (route) =>
    route.fulfill({
      json: {
        schedule_start_date: "2026-10-02",
        windows: [
          {
            weekday: 7,
            field: { id: 1, name: "Cancha 1" },
            start_time: "08:00",
            end_time: "13:00",
          },
        ],
        blocks: [],
        match_duration_minutes: 60,
      },
    }),
  );
  await page.route(/\/tournaments\/\d+\/schedule-config\/capacity$/, (route) =>
    route.fulfill({
      json: {
        weeks: [],
        matchdays: [],
        has_calendar: true,
        schedule_outdated: false,
      },
    }),
  );
  // Hours, field and referee of one match
  await page.route(/\/leagues\/\d+\/matches\/\d+\/.+$/, (route) => {
    const request = route.request();
    const path = new URL(request.url()).pathname;

    if (path.endsWith("/available-slots")) {
      return route.fulfill({
        json: {
          date: "2026-11-10",
          slots: [
            {
              start_time: "10:00",
              end_time: "11:00",
              field_id: 1,
              field_name: "Cancha 1",
            },
          ],
        },
      });
    }

    if (path.endsWith("/available-referees")) {
      return route.fulfill({
        json: {
          referees: [
            { id: 7, name: "Ana Ruiz", available: true, reason: null },
            {
              id: 8,
              name: "Luis Paz",
              available: false,
              reason: "Ocupado en Águilas vs Búhos.",
            },
          ],
        },
      });
    }

    api.writes.push([request.method(), path, request.postDataJSON()]);

    return route.fulfill({
      json: path.endsWith("/swap-schedule")
        ? { match: {}, with_match: {}, warnings: [] }
        : { warnings: [{ code: "past_date", message: "La fecha ya pasó." }] },
    });
  });
  const proposal = {
    seed: 42,
    scheduled: 1,
    unscheduled: 1,
    locked_kept: 0,
    played_kept: 0,
    assigned_kept: 0,
    matchdays: [
      {
        matchday: 1,
        week_start: "2026-11-02",
        week_end: "2026-11-08",
        matches: 2,
        scheduled: 1,
        unscheduled: 1,
      },
    ],
    warnings: [
      {
        matchday: 1,
        unscheduled: 1,
        message: "Faltan 1 espacios en la jornada 1.",
      },
    ],
    matches: [
      {
        id: 1,
        matchday: 1,
        group: "Grupo A",
        home_team: "Águilas",
        away_team: "Búhos",
        match_datetime: "2026-11-07T08:00:00",
        field: { id: 1, name: "Cancha 1" },
      },
    ],
  };
  await page.route(/\/tournaments\/\d+\/schedule(\/.*)?$/, (route) => {
    const request = route.request();

    if (request.method() !== "GET") {
      api.writes.push([
        request.method(),
        new URL(request.url()).pathname,
        request.postDataJSON(),
      ]);
    }

    // Assigning gives every pending match a time; clearing takes them away
    if (request.method() === "POST" && request.url().endsWith("/generate")) {
      matches = matches.map((m) => ({
        ...m,
        match_datetime: m.match_datetime ?? "2026-11-07T08:00:00",
      }));
    } else if (request.method() === "DELETE") {
      matches = matches.map((m) => ({ ...m, match_datetime: null }));
    }

    return route.fulfill({
      json: request.method() === "DELETE" ? { cleared: 3 } : proposal,
    });
  });
  await page.route(/\/tournaments\/\d+\/matches(\/.*)?$/, async (route) => {
    const request = route.request();
    const method = request.method();
    const path = new URL(request.url()).pathname.replace(/^.*\/matches/, "");

    if (method === "GET" && path === "/schedule") {
      return route.fulfill({ json: schedule() });
    }

    api.writes.push([method, path, request.postDataJSON() ?? null]);

    if (refuse) {
      return route.fulfill(unprocessable(refuse));
    }

    const result = /^\/(\d+)\/result$/.exec(path);

    if (result) {
      const found = matches.find((m) => m.id === Number(result[1]));

      if (!found) {
        return route.fulfill({ status: 404, json: { code: 404 } });
      }

      const body = request.postDataJSON() as {
        home_goals: number;
        away_goals: number;
      } | null;
      found.status = body ? "played" : "scheduled";
      found.home_score = body?.home_goals ?? null;
      found.away_score = body?.away_goals ?? null;

      return route.fulfill({ json: strip(found) });
    }

    if (method === "POST" && path === "/generate") {
      generate();

      return route.fulfill({
        json: {
          groups: groups.map((g) => ({
            group_id: g.id,
            group_name: g.name,
            teams: g.teams.length,
            matchdays: 0,
            matches: 0,
          })),
          total_matches: matches.length,
        },
      });
    }

    matches = [];

    return route.fulfill({ status: 204 });
  });

  await page.route(/\/tournaments\/\d+\/standings(\/.*)?$/, async (route) => {
    const request = route.request();
    const method = request.method();
    const url = new URL(request.url());

    if (method === "GET") {
      return route.fulfill({ json: standings() });
    }

    api.writes.push([
      method,
      "/standings" + url.pathname.replace(/^.*\/standings/, ""),
      request.postDataJSON() ?? Object.fromEntries(url.searchParams),
    ]);

    if (refuse) {
      return route.fulfill(unprocessable(refuse));
    }

    if (method === "PUT") {
      const body = request.postDataJSON() as {
        group_id: number;
        registration_ids: number[];
      };
      manual.set(body.group_id, [
        ...(manual.get(body.group_id) ?? []),
        ...body.registration_ids,
      ]);

      return route.fulfill({ json: standings() });
    }

    manual.delete(Number(url.searchParams.get("group_id")));

    return route.fulfill({ status: 204 });
  });

  return api;
}

export interface PlayoffsApiOptions {
  /** Answer of `GET /close-regular-phase/preview` */
  preview?: unknown;
  /** Answer of `GET /playoffs` */
  bracket?: unknown;
  /** Answer of the preview once a best-of-position order was saved or removed (the backend recalculates it) */
  previewAfterOrder?: unknown;
  /** Refuses `POST /close-regular-phase` and result writes with this 422 message */
  refuse?: string;
}

export interface PlayoffsApi {
  /** `[method, path, body]` of every write so far (path after `/tournaments/{id}`) */
  writes: [string, string, unknown][];
}

/**
 * Stubs the closing of the regular phase and the playoff bracket
 * (`/close-regular-phase`, `/playoffs`) and the results of playoff matches with
 * fixed answers: what the screens do with the backend's data is tested, not
 * the bracket rules. Register it after `mockMatchesApi`, whose result route it
 * overrides.
 */
export async function mockPlayoffsApi(
  page: Page,
  { preview, bracket, previewAfterOrder, refuse }: PlayoffsApiOptions = {},
): Promise<PlayoffsApi> {
  const api: PlayoffsApi = { writes: [] };
  let ordered = false;

  await page.route(
    /\/tournaments\/\d+\/playoff-sources\/\d+\/manual-order$/,
    (route) => {
      const request = route.request();
      const path = new URL(request.url()).pathname.replace(
        /^.*\/tournaments\/\d+/,
        "",
      );
      api.writes.push([request.method(), path, request.postDataJSON()]);

      if (refuse) {
        return route.fulfill({
          status: 422,
          json: { code: 422, error: refuse },
        });
      }

      ordered = request.method() === "PUT";

      return request.method() === "PUT"
        ? route.fulfill({ json: previewAfterOrder ?? preview })
        : route.fulfill({ status: 204 });
    },
  );

  await page.route(/\/tournaments\/\d+\/close-regular-phase/, (route) => {
    const request = route.request();
    const path = new URL(request.url()).pathname.replace(
      /^.*\/tournaments\/\d+/,
      "",
    );

    if (request.method() === "GET") {
      return route.fulfill({
        json: ordered ? (previewAfterOrder ?? preview) : preview,
      });
    }

    api.writes.push([request.method(), path, request.postDataJSON()]);

    return refuse
      ? route.fulfill({ status: 422, json: { code: 422, error: refuse } })
      : route.fulfill({ json: {} });
  });

  await page.route(/\/tournaments\/\d+\/playoffs$/, (route) =>
    route.fulfill({ json: bracket }),
  );

  await page.route(/\/tournaments\/\d+\/matches\/\d+\/result$/, (route) => {
    const request = route.request();
    const path = new URL(request.url()).pathname.replace(
      /^.*\/tournaments\/\d+/,
      "",
    );
    api.writes.push([request.method(), path, request.postDataJSON()]);

    return refuse
      ? route.fulfill({ status: 422, json: { code: 422, error: refuse } })
      : route.fulfill({ json: {} });
  });

  return api;
}

export interface AgendaApiOptions {
  /** Matches with an hour, as `GET /agenda` returns them (all on `2026-09-19`, the frozen day) */
  matches?: Array<{
    id: number;
    tournament: { id: number; name: string };
    round_label: string;
    home_team: string;
    away_team: string;
    start: string;
    end: string;
    field: { id: number; name: string } | null;
    referee: { id: number; name: string } | null;
    /** Any other field of the match JSON (score, status, leg...) */
    extra?: Record<string, unknown>;
  }>;
}

export interface AgendaApi {
  /** Query string of every `GET /agenda` so far */
  queries: URLSearchParams[];
}

/** Stubs `/leagues/1/agenda` and `/agenda/unscheduled` with fixed answers */
export async function mockAgendaApi(
  page: Page,
  { matches = [] }: AgendaApiOptions = {},
): Promise<AgendaApi> {
  const api: AgendaApi = { queries: [] };

  await page.route(/\/leagues\/\d+\/agenda\/unscheduled(\?.*)?$/, (route) =>
    route.fulfill({ json: { unscheduled: 3 } }),
  );
  await page.route(/\/leagues\/\d+\/agenda(\?.*)?$/, (route) => {
    const params = new URL(route.request().url()).searchParams;
    api.queries.push(params);

    const noReferee = params.get("unassigned_referee") === "1";
    const field = params.get("field_id");
    const from = params.get("date_from") ?? "";
    const to = params.get("date_to") ?? "9999";
    const listed = matches.filter(
      (match) =>
        match.start.slice(0, 10) >= from &&
        match.start.slice(0, 10) <= to &&
        (!noReferee || !match.referee) &&
        (!field || String(match.field?.id) === field),
    );

    return route.fulfill({
      json: {
        date_from: params.get("date_from"),
        date_to: params.get("date_to"),
        days: [...new Set(listed.map((match) => match.start.slice(0, 10)))]
          .sort()
          .map((date) => ({
            date,
            matches: listed
              .filter((match) => match.start.startsWith(date))
              .map((match) => ({
                id: match.id,
                tournament: match.tournament,
                phase: "regular",
                round_label: match.round_label,
                group: "Grupo A",
                home_team: match.home_team,
                away_team: match.away_team,
                match_datetime: match.start,
                end_datetime: match.end,
                field: match.field,
                referee: match.referee,
                status: "scheduled",
                schedule_locked: false,
                ...match.extra,
              })),
          })),
        fields: [
          { id: 1, name: "Cancha 1" },
          { id: 2, name: "Cancha 2" },
        ],
      },
    });
  });

  return api;
}

export interface MockLeague {
  id: number;
  name: string;
  admin: {
    id: number;
    first_name: string;
    last_name: string;
    email: string;
    status: "pending" | "active" | "inactive";
  };
  status: "active" | "inactive";
  is_active: boolean;
  created_at: string;
}

/** Deterministic leagues, newest first by id; the manager is the user with the same id (1 to 25) */
export function makeLeagues(count: number): MockLeague[] {
  return Array.from({ length: count }, (_, i) => {
    const manager = makeUsers(25)[i % 25];
    const active = i % 4 !== 3;

    return {
      id: i + 1,
      name: `Liga ${String(i + 1).padStart(2, "0")}`,
      admin: {
        id: manager.id,
        first_name: manager.first_name,
        last_name: manager.last_name,
        email: manager.email,
        status: manager.status,
      },
      status: active ? "active" : "inactive",
      is_active: active,
      created_at: new Date(
        FIXED_NOW.getTime() - (i + 1) * 86_400_000,
      ).toISOString(),
    } satisfies MockLeague;
  });
}

export interface LeaguesApi {
  /** Query strings of every `GET /leagues` so far */
  queries: URLSearchParams[];
  /** Ids of the leagues deleted so far */
  deleted: number[];
  /** `is_active` values sent to `PATCH /leagues/{id}/status`, by league id */
  statuses: { id: number; is_active: boolean }[];
}

/**
 * Stubs the leagues endpoints (`GET /leagues`, status change and delete): search,
 * manager and status filters, sort and pagination work like the real list.
 */
export async function mockLeaguesApi(
  page: Page,
  { leagues = [] }: { leagues?: MockLeague[] } = {},
): Promise<LeaguesApi> {
  const state = [...leagues];
  const api: LeaguesApi = { queries: [], deleted: [], statuses: [] };

  await page.route(/\/leagues\/\d+\/status$/, (route) => {
    const id = Number(route.request().url().split("/").at(-2));
    const body = route.request().postDataJSON() as { is_active: boolean };
    api.statuses.push({ id, is_active: body.is_active });
    const league = state.find((item) => item.id === id);

    if (league) {
      league.is_active = body.is_active;
      league.status = body.is_active ? "active" : "inactive";
    }

    return route.fulfill({ json: league ?? {} });
  });

  await page.route(/\/leagues\/\d+$/, (route) => {
    if (route.request().method() === "DELETE") {
      const id = Number(route.request().url().split("/").pop());
      api.deleted.push(id);
      state.splice(0, state.length, ...state.filter((item) => item.id !== id));

      return route.fulfill({ status: 204 });
    }

    return route.fulfill({ json: state[0] ?? {} });
  });

  await page.route(/\/leagues(\?.*)?$/, (route) => {
    const query = new URL(route.request().url()).searchParams;
    api.queries.push(query);

    const search = (query.get("search") ?? "").toLowerCase();
    const admin = query.get("admin_user_id");
    const status = query.get("status");
    const sort = query.get("sort") ?? "-created_at";
    const field = sort.replace(/^-/, "") as keyof MockLeague;
    const direction = sort.startsWith("-") ? -1 : 1;
    const perPage = Number(query.get("per_page") ?? 5);
    const current = Number(query.get("page") ?? 1);

    const matching = state
      .filter((item) => item.name.toLowerCase().includes(search))
      .filter((item) => !admin || item.admin.id === Number(admin))
      .filter((item) => !status || item.status === status)
      .sort(
        (a, b) => String(a[field]).localeCompare(String(b[field])) * direction,
      );
    const data = matching.slice((current - 1) * perPage, current * perPage);

    return route.fulfill({
      json: {
        data,
        links: { first: null, last: "x", prev: null, next: null },
        meta: {
          currentPage: current,
          from: data.length ? (current - 1) * perPage + 1 : null,
          lastPage: Math.max(1, Math.ceil(matching.length / perPage)),
          perPage,
          to: data.length ? (current - 1) * perPage + data.length : null,
          total: matching.length,
        },
      },
    });
  });

  return api;
}

export interface MockPlayer {
  id: number;
  first_name: string;
  last_name: string;
  photo_url: string | null;
  user_code: string;
  gender: "male" | "female";
  birth_date: string;
  age: number;
  phone: string | null;
  is_banned: boolean;
  active_teams: { team: string | null; tournament: string | null }[];
}

/** Deterministic players of league 1: every fifth one is banned, genders alternate */
export function makePlayers(count: number): MockPlayer[] {
  return Array.from({ length: count }, (_, i) => ({
    id: i + 1,
    first_name: FIRST_NAMES[i % FIRST_NAMES.length],
    last_name: LAST_NAMES[i % LAST_NAMES.length],
    photo_url: null,
    user_code: `JUG${String(i + 1).padStart(4, "0")}`,
    gender: i % 2 === 0 ? "male" : "female",
    birth_date: "2000-05-15",
    age: 26,
    phone: i % 2 === 0 ? "5512345678" : null,
    is_banned: i % 5 === 4,
    active_teams:
      i % 3 === 0 ? [{ team: "Halcones", tournament: "Torneo Apertura" }] : [],
  }));
}

export interface PlayersApi {
  /** Query strings of every `GET /players` so far */
  queries: URLSearchParams[];
  /** Ids of the players banned so far */
  banned: number[];
  /** Ids of the players reactivated so far */
  unbanned: number[];
}

/** Stubs `/leagues/1/players` (list, detail, ban and unban); search, filters, sort and pagination work like the real list */
export async function mockPlayersApi(
  page: Page,
  { players = [] }: { players?: MockPlayer[] } = {},
): Promise<PlayersApi> {
  const state = players.map((player) => ({ ...player }));
  const api: PlayersApi = { queries: [], banned: [], unbanned: [] };
  const idOf = (url: string, fromEnd: number) =>
    Number(new URL(url).pathname.split("/").at(-fromEnd));

  await page.route(/\/players\/\d+\/ban$/, (route) => {
    const id = idOf(route.request().url(), 2);
    api.banned.push(id);
    const player = state.find((item) => item.id === id);

    if (player) {
      player.is_banned = true;
    }

    return route.fulfill({
      json: { player, removed_rosters: 0, cancelled_requests: 0 },
    });
  });

  await page.route(/\/players\/\d+\/unban$/, (route) => {
    const id = idOf(route.request().url(), 2);
    api.unbanned.push(id);
    const player = state.find((item) => item.id === id);

    if (player) {
      player.is_banned = false;
    }

    return route.fulfill({ json: player ?? {} });
  });

  await page.route(/\/players\/\d+$/, (route) => {
    const player = state.find(
      (item) => item.id === idOf(route.request().url(), 1),
    );

    return route.fulfill({
      json: {
        ...player,
        rosters: [
          {
            id: 1,
            tournament: "Torneo Apertura con un nombre bastante largo",
            team: "Halcones del Norte de la Ciudad",
            jersey_number: 10,
            status: "approved",
            requested_at: FIXED_NOW.toISOString(),
            removed_by: null,
            removed_at: null,
            removal_reason: null,
          },
        ],
        bans: [],
      },
    });
  });

  await page.route(/\/players(\?.*)?$/, (route) => {
    const query = new URL(route.request().url()).searchParams;
    api.queries.push(query);

    const search = (query.get("search") ?? "").toLowerCase();
    const gender = query.get("gender");
    const banned = query.get("banned");
    const sort = query.get("sort") ?? "name";
    const direction = sort.startsWith("-") ? -1 : 1;
    const perPage = Number(query.get("per_page") ?? 5);
    const current = Number(query.get("page") ?? 1);
    const nameOf = (item: MockPlayer) => `${item.first_name} ${item.last_name}`;

    const matching = state
      .filter((item) =>
        `${nameOf(item)} ${item.user_code}`.toLowerCase().includes(search),
      )
      .filter((item) => !gender || item.gender === gender)
      .filter((item) => banned === null || String(item.is_banned) === banned)
      .sort((a, b) => nameOf(a).localeCompare(nameOf(b)) * direction);
    const data = matching.slice((current - 1) * perPage, current * perPage);

    return route.fulfill({
      json: {
        data,
        links: { first: null, last: "x", prev: null, next: null },
        meta: {
          currentPage: current,
          from: data.length ? (current - 1) * perPage + 1 : null,
          lastPage: Math.max(1, Math.ceil(matching.length / perPage)),
          perPage,
          to: data.length ? (current - 1) * perPage + data.length : null,
          total: matching.length,
        },
      },
    });
  });

  return api;
}

export interface MockRegistration {
  id: number;
  status: "active" | "withdrawn";
  created_at: string;
  withdrawn_reason?: string | null;
  team: {
    id: number;
    name: string;
    logo_url: null;
    manager: { name: string; pending: boolean } | null;
  };
}

/** Deterministic registrations, newest first by id; every fifth team is withdrawn */
export function makeRegistrations(
  count: number,
  { withdrawn = false }: { withdrawn?: boolean } = {},
): MockRegistration[] {
  return Array.from({ length: count }, (_, i) => ({
    id: i + 1,
    status: withdrawn && i % 5 === 4 ? "withdrawn" : "active",
    created_at: new Date(
      FIXED_NOW.getTime() - (i + 1) * 86_400_000,
    ).toISOString(),
    withdrawn_reason: withdrawn && i % 5 === 4 ? "Sin jugadores" : null,
    team: {
      id: i + 1,
      name: `Equipo ${String(i + 1).padStart(2, "0")} de los Halcones`,
      logo_url: null,
      manager:
        i % 7 === 6
          ? null
          : { name: `Delegado ${i + 1}`, pending: i % 2 === 1 },
    },
  }));
}

export interface RegistrationsApi {
  /** Ids removed by `DELETE .../registrations/{id}` so far */
  removed: number[];
  /** Registrations withdrawn so far, with their reason */
  withdrawn: { id: number; reason: string }[];
}

/**
 * Stubs the registrations of any tournament (list with search and paging,
 * delete, withdraw, replace, preview, history and available teams) and an
 * empty groups overview, so the page needs nothing else.
 */
export async function mockRegistrationsApi(
  page: Page,
  { registrations = [] }: { registrations?: MockRegistration[] } = {},
): Promise<RegistrationsApi> {
  const state = [...registrations];
  const api: RegistrationsApi = { removed: [], withdrawn: [] };
  const available = Array.from({ length: 12 }, (_, i) => ({
    id: 100 + i,
    name: `Disponible ${i + 1}`,
    logo_url: null,
    status: i === 3 ? "banned" : "active",
    manager: i % 2 ? { name: `Responsable ${i + 1}`, pending: false } : null,
  }));
  const paged = (data: unknown[], total = data.length) => ({
    data,
    links: { first: null, last: "x", prev: null, next: null },
    meta: {
      currentPage: 1,
      from: 1,
      lastPage: 1,
      perPage: 50,
      to: data.length,
      total,
    },
  });

  await page.route(/\/tournaments\/\d+\/groups(\/.*)?(\?.*)?$/, (route) =>
    route.fulfill({ json: { groups: [], teams: [] } }),
  );

  await page.route(/\/registrations\/available-teams(\?.*)?$/, (route) =>
    route.fulfill({ json: paged(available) }),
  );

  await page.route(/\/registrations\/\d+\/withdraw\/preview$/, (route) =>
    route.fulfill({
      json: {
        kept_played: 1,
        pending_matches: 3,
        players_released: 12,
        warnings: [],
      },
    }),
  );

  await page.route(/\/registrations\/\d+\/withdraw$/, (route) => {
    const id = Number(route.request().url().split("/").at(-2));
    const { reason } = route.request().postDataJSON() as { reason: string };
    api.withdrawn.push({ id, reason });
    const found = state.find((r) => r.id === id);

    if (found) {
      found.status = "withdrawn";
    }

    return route.fulfill({
      json: {
        kept_played: 1,
        pending_matches: 3,
        players_released: 12,
        registration: found,
      },
    });
  });

  await page.route(/\/registrations\/\d+\/replace$/, (route) =>
    route.fulfill({ json: { registration: state[0], warnings: [] } }),
  );

  await page.route(/\/registrations\/\d+\/team-changes$/, (route) =>
    route.fulfill({
      json: {
        data: Array.from({ length: 4 }, (_, i) => ({
          id: i + 1,
          old_team: { id: 1, name: `Equipo anterior número ${i + 1}` },
          new_team: { id: 2, name: `Equipo nuevo número ${i + 1}` },
          reason:
            "El equipo anterior abandonó el torneo por falta de jugadores",
          changed_by: { id: 1, name: "Administrador de la liga" },
          created_at: "2026-09-01T10:00:00.000Z",
        })),
      },
    }),
  );

  await page.route(/\/registrations\/\d+$/, (route) => {
    const id = Number(route.request().url().split("/").pop());
    api.removed.push(id);
    state.splice(0, state.length, ...state.filter((r) => r.id !== id));

    return route.fulfill({ status: 204 });
  });

  await page.route(/\/tournaments\/\d+\/registrations(\?.*)?$/, (route) => {
    if (route.request().method() === "POST") {
      return route.fulfill({ status: 201, json: {} });
    }

    const query = new URL(route.request().url()).searchParams;
    const search = (query.get("search") ?? "").toLowerCase();
    const perPage = query.has("skip_paging")
      ? 1000
      : Number(query.get("per_page") ?? 5);
    const current = Number(query.get("page") ?? 1);
    const matching = state.filter((r) =>
      r.team.name.toLowerCase().includes(search),
    );
    const data = matching.slice((current - 1) * perPage, current * perPage);

    return route.fulfill({
      json: {
        data,
        links: { first: null, last: "x", prev: null, next: null },
        meta: {
          currentPage: current,
          from: data.length ? (current - 1) * perPage + 1 : null,
          lastPage: Math.max(1, Math.ceil(matching.length / perPage)),
          perPage,
          to: data.length ? (current - 1) * perPage + data.length : null,
          total: matching.length,
          active_count: state.filter((r) => r.status === "active").length,
          withdrawn_count: state.filter((r) => r.status === "withdrawn").length,
        },
        summary: { registered: state.length, banned: 0 },
      },
    });
  });

  return api;
}

export interface MockRosterEntry {
  id: number;
  player: {
    id: number;
    first_name: string;
    last_name: string;
    photo_url: null;
    user_code: string;
  };
  jersey_number: number;
  status:
    "pending" | "active" | "rejected" | "cancelled" | "removed" | "released";
  requested_at: string;
  requested_by: { id: number; name: string } | null;
  removed_by: { id: number; name: string } | null;
  removed_at: string | null;
  removal_reason: string | null;
  rejoin_authorized_at: string | null;
}

/** Deterministic roster: active players, and every fourth one removed (the second of those with rejoin authorized) */
export function makeRosterEntries(count: number): MockRosterEntry[] {
  return Array.from({ length: count }, (_, i) => {
    const removed = i % 4 === 3;

    return {
      id: i + 1,
      player: {
        id: i + 1,
        first_name: `Jugador${i + 1}`,
        last_name: "Apellido Largo Compuesto",
        photo_url: null,
        user_code: `JUG${String(i + 1).padStart(4, "0")}`,
      },
      jersey_number: i + 1,
      status: removed ? "removed" : "active",
      requested_at: new Date(
        FIXED_NOW.getTime() - (i + 1) * 86_400_000,
      ).toISOString(),
      requested_by: { id: 9, name: "Delegado Muy Responsable" },
      removed_by: removed ? { id: 1, name: "Administrador" } : null,
      removed_at: removed
        ? new Date(FIXED_NOW.getTime() - 3_600_000).toISOString()
        : null,
      removal_reason: removed ? "Indisciplina reiterada en los partidos" : null,
      rejoin_authorized_at:
        removed && i % 8 === 7 ? "2026-09-18T10:00:00.000Z" : null,
    };
  });
}

/** Stubs `/registrations/{id}/roster` (filters and paging) and its remove and rejoin writes */
export async function mockRostersApi(
  page: Page,
  { entries = [] }: { entries?: MockRosterEntry[] } = {},
): Promise<{
  queries: URLSearchParams[];
  removed: number[];
  rejoin: string[];
}> {
  const state = [...entries];
  const api = {
    queries: [] as URLSearchParams[],
    removed: [] as number[],
    rejoin: [] as string[],
  };

  await page.route(/\/roster\/\d+\/remove$/, (route) => {
    const id = Number(route.request().url().split("/").at(-2));
    api.removed.push(id);
    const found = state.find((e) => e.id === id);

    if (found) {
      found.status = "removed";
    }

    return route.fulfill({ json: found ?? {} });
  });

  await page.route(/\/roster\/\d+\/rejoin$/, (route) => {
    const id = Number(route.request().url().split("/").at(-2));
    api.rejoin.push(`${route.request().method()} ${id}`);
    const found = state.find((e) => e.id === id);

    if (found) {
      found.rejoin_authorized_at =
        route.request().method() === "POST" ? "2026-09-19T10:00:00.000Z" : null;
    }

    return route.fulfill({ json: found ?? {} });
  });

  await page.route(/\/roster(\?.*)?$/, (route) => {
    const query = new URL(route.request().url()).searchParams;
    api.queries.push(query);
    const search = (query.get("search") ?? "").toLowerCase();
    const perPage = Number(query.get("per_page") ?? 5);
    const current = Number(query.get("page") ?? 1);
    const matching = state.filter(
      (e) =>
        `${e.player.first_name} ${e.player.last_name} ${e.player.user_code}`
          .toLowerCase()
          .includes(search) &&
        (!query.get("status") || e.status === query.get("status")),
    );
    const data = matching.slice((current - 1) * perPage, current * perPage);

    return route.fulfill({
      json: {
        data,
        links: { first: null, last: "x", prev: null, next: null },
        meta: {
          currentPage: current,
          from: data.length ? (current - 1) * perPage + 1 : null,
          lastPage: Math.max(1, Math.ceil(matching.length / perPage)),
          perPage,
          to: data.length ? (current - 1) * perPage + data.length : null,
          total: matching.length,
        },
        summary: {
          active: state.filter((e) => e.status === "active").length,
          max_roster_size: 20,
        },
      },
    });
  });

  return api;
}

export interface MockSanction {
  id: number;
  player: {
    id: number;
    name: string;
    user_code: string;
    photo_url: null;
  };
  registration_id: number;
  team_name: string;
  jersey_number: number;
  origin: "red_card" | "yellow_cards" | "league";
  reason: string;
  match: { id: number; label: string; rival: string } | null;
  duration_type: "matches" | "months" | "tournament";
  matches: number | null;
  matches_served: number;
  months: number | null;
  starts_on: string | null;
  ends_on: string | null;
  status: "active" | "completed" | "lifted" | "expired";
  is_waiting: boolean;
  has_next: boolean;
  closed_at: string | null;
  lift_reason: string | null;
}

const sanction = (
  id: number,
  name: string,
  team: number,
  extra: Partial<MockSanction> = {},
): MockSanction => ({
  id,
  player: {
    id: 100 + id,
    name,
    user_code: `SAN${String(id).padStart(4, "0")}`,
    photo_url: null,
  },
  registration_id: team,
  team_name: `Equipo ${String(team).padStart(2, "0")} de los Halcones`,
  jersey_number: id,
  origin: "league",
  reason: "Insultos al árbitro",
  match: { id: 1, label: "Jornada 2", rival: "San Pancho" },
  duration_type: "matches",
  matches: 4,
  matches_served: 2,
  months: null,
  starts_on: "2026-09-01",
  ends_on: null,
  status: "active",
  is_waiting: false,
  has_next: false,
  closed_at: null,
  lift_reason: null,
  ...extra,
});

/** Seven active sanctions of every kind (Diego has a second one waiting) and three past ones */
export function makeSanctions(): MockSanction[] {
  return [
    sanction(1, "Luis Ramírez Ortega", 1),
    sanction(2, "Diego Salas Mejía", 2, {
      origin: "red_card",
      reason: "Roja directa",
      matches: 1,
      matches_served: 0,
      has_next: true,
    }),
    sanction(3, "Marco Téllez Gil", 3, {
      origin: "yellow_cards",
      reason: "5 amarillas",
      matches: 1,
      matches_served: 0,
    }),
    sanction(4, "Óscar Peña Luna", 4, {
      reason: "Amenazas a un rival",
      duration_type: "months",
      matches: null,
      matches_served: 0,
      months: 2,
      starts_on: "2026-09-13",
      ends_on: "2026-11-13",
    }),
    sanction(5, "Iván Cordero Paz", 1, {
      reason: "Agresión a un rival",
      duration_type: "tournament",
      matches: null,
      matches_served: 0,
    }),
    sanction(6, "Diego Salas Mejía", 2, {
      matches: 2,
      matches_served: 0,
      starts_on: null,
      is_waiting: true,
    }),
    sanction(7, "Héctor Nava Ruiz", 4, { matches: 3, matches_served: 1 }),
    sanction(8, "Raúl Gómez Vera", 2, {
      origin: "red_card",
      reason: "Roja directa",
      matches: 1,
      matches_served: 1,
      status: "completed",
      closed_at: "2026-09-10T18:00:00.000Z",
    }),
    sanction(9, "Jaime Mora Solís", 3, {
      reason: "Conducta antideportiva",
      status: "lifted",
      closed_at: "2026-09-15T18:00:00.000Z",
      lift_reason: "Se revisó el video",
    }),
    sanction(10, "Tomás Vega León", 1, {
      status: "expired",
      closed_at: "2026-09-16T18:00:00.000Z",
    }),
  ];
}

export interface MockSanctionableTeam {
  registration_id: number;
  team_name: string;
  logo_url: null;
  can_play: boolean;
  players: {
    id: number;
    name: string;
    user_code: string;
    photo_url: null;
    jersey_number: number;
    suspension: "active" | "tournament" | null;
  }[];
}

/** The two teams of the first match of `mockMatchesApi`; `out` leaves the second one out of the tournament */
export function makeSanctionableTeams(out = false): MockSanctionableTeam[] {
  const players = (
    names: [string, number, "active" | "tournament" | null][],
    from: number,
  ) =>
    names.map(([name, jersey_number, suspension], i) => ({
      id: from + i,
      name,
      user_code: `JUG${from + i}`,
      photo_url: null,
      jersey_number,
      suspension,
    }));

  return [
    {
      registration_id: 1,
      team_name: "Águilas",
      logo_url: null,
      can_play: true,
      players: players(
        [
          ["Bruno Lara Ríos", 7, null],
          ["Emilio Sosa Cruz", 10, null],
          ["Iván Cordero Paz", 2, "tournament"],
          ["Luis Ramírez Ortega", 9, "active"],
          ["Ramón Ibarra Díaz", 1, null],
          ["Tomás Vega León", 5, null],
        ],
        201,
      ),
    },
    {
      registration_id: 2,
      team_name: "Búhos",
      logo_url: null,
      can_play: !out,
      players: out
        ? []
        : players(
            [
              ["Kevin Rojas Peña", 1, null],
              ["Nicolás Prado Mier", 11, null],
            ],
            301,
          ),
    },
  ];
}

export interface SanctionsApi {
  /** Query strings of every `GET /sanctions` so far */
  queries: URLSearchParams[];
  /** `[method, path, body]` of every write so far (path after `/tournaments/{id}`) */
  writes: [string, string, unknown][];
}

/**
 * Stubs the sanctions of any tournament (filters and paging work like the real
 * list; an edit or a lift changes the row) and the players of a match. Register
 * it after `mockMatchesApi`, whose matches route covers these paths too.
 */
export async function mockSanctionsApi(
  page: Page,
  {
    sanctions = [],
    teams = makeSanctionableTeams(),
    refuse,
  }: {
    sanctions?: MockSanction[];
    teams?: MockSanctionableTeam[];
    /** Refuses every write with this `error` of a 422 */
    refuse?: unknown;
  } = {},
): Promise<SanctionsApi> {
  const state = [...sanctions];
  const api: SanctionsApi = { queries: [], writes: [] };

  await page.route(
    /\/tournaments\/\d+\/matches\/\d+\/sanctionable-players$/,
    (route) => route.fulfill({ json: { teams } }),
  );

  await page.route(
    /\/tournaments\/\d+\/(matches\/\d+\/sanctions|sanctions\/\d+(\/lift)?)$/,
    (route) => {
      const request = route.request();
      const path = new URL(request.url()).pathname.replace(
        /^.*\/tournaments\/\d+/,
        "",
      );
      const body = request.postDataJSON() as Record<string, unknown>;
      api.writes.push([request.method(), path, body]);

      if (refuse) {
        return route.fulfill({
          status: 422,
          json: { code: 422, error: refuse },
        });
      }

      const found = state.find((s) => path.startsWith(`/sanctions/${s.id}`));

      if (found && path.endsWith("/lift")) {
        Object.assign(found, {
          status: "lifted",
          lift_reason: body["reason"],
          closed_at: FIXED_NOW.toISOString(),
        });
      } else if (found) {
        Object.assign(found, { matches: null, months: null, ...body });
      }

      return route.fulfill({
        status: found ? 200 : 201,
        json: found ?? {},
      });
    },
  );

  await page.route(/\/tournaments\/\d+\/sanctions(\?.*)?$/, (route) => {
    const query = new URL(route.request().url()).searchParams;
    api.queries.push(query);
    const search = (query.get("search") ?? "").toLowerCase();
    const perPage = Number(query.get("per_page") ?? 5);
    const current = Number(query.get("page") ?? 1);
    const matching = state.filter(
      (s) =>
        (s.status === "active") === (query.get("view") !== "history") &&
        `${s.player.name} ${s.player.user_code}`
          .toLowerCase()
          .includes(search) &&
        (!query.get("registration_id") ||
          s.registration_id === Number(query.get("registration_id"))) &&
        (!query.get("origin") || s.origin === query.get("origin")),
    );
    const data = matching.slice((current - 1) * perPage, current * perPage);

    return route.fulfill({
      json: {
        data,
        links: { first: null, last: "x", prev: null, next: null },
        meta: {
          currentPage: current,
          from: data.length ? (current - 1) * perPage + 1 : null,
          lastPage: Math.max(1, Math.ceil(matching.length / perPage)),
          perPage,
          to: data.length ? (current - 1) * perPage + data.length : null,
          total: matching.length,
        },
      },
    });
  });

  return api;
}

export interface MockPlan {
  id: number;
  name: string;
  max_teams: number;
  monthly_price: number;
  is_active: boolean;
  in_use: boolean;
  leagues_count: number;
  tournaments_count: number;
  created_at: string;
}

/** Deterministic plans; every fourth one is inactive and the first is in use */
export function makePlans(count: number): MockPlan[] {
  return Array.from({ length: count }, (_, i) => ({
    id: i + 1,
    name: `Hasta ${(i + 1) * 8} equipos`,
    max_teams: (i + 1) * 8,
    monthly_price: 299 + i * 100,
    is_active: i % 4 !== 3,
    in_use: i === 0,
    leagues_count: i === 0 ? 2 : 0,
    tournaments_count: i === 0 ? 1 : 0,
    created_at: FIXED_NOW.toISOString(),
  }));
}

export interface PlansApi {
  queries: URLSearchParams[];
  created: unknown[];
  updated: { id: number; body: unknown }[];
  duplicated: number[];
  statusChanges: { id: number; is_active: boolean }[];
}

/** Stubs the plans catalog: search, status filter and pagination work like the real one */
export async function mockPlansApi(
  page: Page,
  { plans = [] }: { plans?: MockPlan[] } = {},
): Promise<PlansApi> {
  const state = [...plans];
  const api: PlansApi = {
    queries: [],
    created: [],
    updated: [],
    duplicated: [],
    statusChanges: [],
  };
  const find = (id: number) => state.find((plan) => plan.id === id)!;
  const add = (data: Omit<MockPlan, "id" | "created_at">): MockPlan => {
    const plan = {
      ...data,
      id: Math.max(0, ...state.map((p) => p.id)) + 1,
      created_at: FIXED_NOW.toISOString(),
    };
    state.push(plan);

    return plan;
  };

  await page.route(/(?<!\/leagues\/\d+)\/plans\/\d+\/status$/, (route) => {
    const id = Number(route.request().url().split("/").at(-2));
    const { is_active } = route.request().postDataJSON() as {
      is_active: boolean;
    };
    api.statusChanges.push({ id, is_active });
    find(id).is_active = is_active;

    return route.fulfill({ json: find(id) });
  });

  await page.route(/(?<!\/leagues\/\d+)\/plans\/\d+\/duplicate$/, (route) => {
    const id = Number(route.request().url().split("/").at(-2));
    api.duplicated.push(id);
    const source = find(id);
    const copy = add({
      ...source,
      name: `${source.name} (copia)`,
      is_active: true,
      in_use: false,
      leagues_count: 0,
      tournaments_count: 0,
    });

    return route.fulfill({ status: 201, json: copy });
  });

  await page.route(/(?<!\/leagues\/\d+)\/plans\/\d+$/, (route) => {
    const id = Number(route.request().url().split("/").pop());
    const body = route.request().postDataJSON() as Partial<MockPlan>;
    api.updated.push({ id, body });
    Object.assign(find(id), body);

    return route.fulfill({ json: find(id) });
  });

  await page.route(/(?<!\/leagues\/\d+)\/plans(\?.*)?$/, (route) => {
    const request = route.request();

    if (request.method() === "POST") {
      const body = request.postDataJSON() as Pick<
        MockPlan,
        "name" | "max_teams" | "monthly_price"
      >;
      api.created.push(body);

      return route.fulfill({
        status: 201,
        json: add({
          ...body,
          is_active: true,
          in_use: false,
          leagues_count: 0,
          tournaments_count: 0,
        }),
      });
    }

    const query = new URL(request.url()).searchParams;
    api.queries.push(query);

    const search = (query.get("search") ?? "").toLowerCase();
    const active = query.get("is_active");
    const perPage = Number(query.get("per_page") ?? 5);
    const current = Number(query.get("page") ?? 1);
    const matching = state
      .filter((plan) => plan.name.toLowerCase().includes(search))
      .filter((plan) => !active || String(plan.is_active) === active)
      .sort((a, b) => a.max_teams - b.max_teams);
    const data = matching.slice((current - 1) * perPage, current * perPage);

    return route.fulfill({
      json: {
        data,
        links: { first: null, last: "x", prev: null, next: null },
        meta: {
          currentPage: current,
          from: data.length ? (current - 1) * perPage + 1 : null,
          lastPage: Math.max(1, Math.ceil(matching.length / perPage)),
          perPage,
          to: data.length ? (current - 1) * perPage + data.length : null,
          total: matching.length,
        },
      },
    });
  });

  return api;
}

export interface MockLeaguePlan {
  id: number;
  league_id: number;
  plan_id: number;
  plan_name: string;
  max_teams: number;
  monthly_price: number;
  quantity: number;
  occupied: number;
  available: number;
  created_at: string;
  pactado_at?: string;
  discount?: MockLeaguePlanDiscount | null;
  discount_uses?: number;
  discount_available?: boolean;
}

export type MockLeaguePlanDiscount = Pick<
  MockDiscount,
  "id" | "name" | "percentage" | "duration_type" | "duration_months"
>;

export function makeLeaguePlan(
  plan: MockPlan,
  id: number,
  quantity: number,
  occupied = 0,
): MockLeaguePlan {
  return {
    id,
    league_id: 1,
    plan_id: plan.id,
    plan_name: plan.name,
    max_teams: plan.max_teams,
    monthly_price: plan.monthly_price,
    quantity,
    occupied,
    available: quantity - occupied,
    created_at: FIXED_NOW.toISOString(),
  };
}

export interface LeaguePlansApi {
  created: unknown[];
  updated: { id: number; body: unknown }[];
  deleted: number[];
}

/** Stubs the plans of any league; the plans for the selector come from `mockPlansApi` */
export async function mockLeaguePlansApi(
  page: Page,
  {
    leaguePlans = [],
    plans = [],
    discounts = [],
  }: {
    leaguePlans?: MockLeaguePlan[];
    plans?: MockPlan[];
    discounts?: MockDiscount[];
  } = {},
): Promise<LeaguePlansApi> {
  let state = [...leaguePlans];
  const api: LeaguePlansApi = { created: [], updated: [], deleted: [] };

  const discountOf = (id: number | null) => {
    const discount = discounts.find((row) => row.id === id) ?? null;

    return { discount, discount_uses: 0, discount_available: !!discount };
  };

  await page.route(/\/leagues\/\d+\/plans\/\d+$/, (route) => {
    const request = route.request();
    const id = Number(request.url().split("/").pop());

    if (request.method() === "DELETE") {
      api.deleted.push(id);
      state = state.filter((leaguePlan) => leaguePlan.id !== id);

      return route.fulfill({ status: 204 });
    }

    const body = request.postDataJSON() as {
      quantity: number;
      discount_id: number | null;
    };
    api.updated.push({ id, body });
    const found = state.find((leaguePlan) => leaguePlan.id === id)!;
    found.quantity = body.quantity;
    Object.assign(found, discountOf(body.discount_id));
    found.available = body.quantity - found.occupied;

    return route.fulfill({ json: found });
  });

  await page.route(/\/leagues\/\d+\/plans$/, (route) => {
    const request = route.request();

    if (request.method() !== "POST") {
      return route.fulfill({ json: state });
    }

    const body = request.postDataJSON() as {
      plan_id: number;
      quantity: number;
      discount_id: number | null;
    };
    api.created.push(body);
    const leaguePlan = {
      ...makeLeaguePlan(
        plans.find((plan) => plan.id === body.plan_id)!,
        Math.max(0, ...state.map((s) => s.id)) + 1,
        body.quantity,
      ),
      ...discountOf(body.discount_id),
    };
    state.push(leaguePlan);

    return route.fulfill({ status: 201, json: leaguePlan });
  });

  return api;
}

/** A league with one plan and room: starting a tournament preselects it */
export async function mockActivationPlans(page: Page): Promise<void> {
  const [plan] = makePlans(1);

  await mockLeaguePlansApi(page, {
    leaguePlans: [makeLeaguePlan(plan, 1, 2)],
    plans: [plan],
  });
}

export interface MockDiscount {
  id: number;
  name: string;
  percentage: number;
  duration_type: "months" | "whole_tournament";
  duration_months: number | null;
  is_active: boolean;
  in_use: boolean;
  plans_count: number;
  tournaments_count: number;
  created_at: string;
}

export interface DiscountsApi {
  queries: URLSearchParams[];
  created: unknown[];
  updated: { id: number; body: unknown }[];
  duplicated: number[];
  statusChanges: { id: number; is_active: boolean }[];
}

/** The first one is in use; the third one is inactive */
export function makeDiscounts(): MockDiscount[] {
  const discount = (
    id: number,
    name: string,
    percentage: number,
    duration_months: number | null,
    changes: Partial<MockDiscount> = {},
  ): MockDiscount => ({
    id,
    name,
    percentage,
    duration_type: duration_months ? "months" : "whole_tournament",
    duration_months,
    is_active: true,
    in_use: false,
    plans_count: 0,
    tournaments_count: 0,
    created_at: FIXED_NOW.toISOString(),
    ...changes,
  });

  return [
    discount(1, "Primer torneo", 50, 1, {
      in_use: true,
      plans_count: 2,
      tournaments_count: 1,
    }),
    discount(2, "Liga fundadora", 15, null),
    discount(3, "Temporada de verano", 25, 3, { is_active: false }),
  ];
}

export async function mockDiscountsApi(
  page: Page,
  { discounts = [] }: { discounts?: MockDiscount[] } = {},
): Promise<DiscountsApi> {
  const state = discounts.map((row) => ({ ...row }));
  const api: DiscountsApi = {
    queries: [],
    created: [],
    updated: [],
    duplicated: [],
    statusChanges: [],
  };
  const find = (id: number) => state.find((row) => row.id === id)!;
  const add = (data: Omit<MockDiscount, "id" | "created_at">): MockDiscount => {
    const plan = {
      ...data,
      id: Math.max(0, ...state.map((p) => p.id)) + 1,
      created_at: FIXED_NOW.toISOString(),
    };
    state.push(plan);

    return plan;
  };

  await page.route(/\/discounts\/\d+\/status$/, (route) => {
    const id = Number(route.request().url().split("/").at(-2));
    const { is_active } = route.request().postDataJSON() as {
      is_active: boolean;
    };
    api.statusChanges.push({ id, is_active });
    find(id).is_active = is_active;

    return route.fulfill({ json: find(id) });
  });

  await page.route(/\/discounts\/\d+\/duplicate$/, (route) => {
    const id = Number(route.request().url().split("/").at(-2));
    api.duplicated.push(id);
    const source = find(id);
    const copy = add({
      ...source,
      name: `${source.name} (copia)`,
      is_active: true,
      in_use: false,
      plans_count: 0,
      tournaments_count: 0,
    });

    return route.fulfill({ status: 201, json: copy });
  });

  await page.route(/\/discounts\/\d+$/, (route) => {
    const id = Number(route.request().url().split("/").pop());
    const body = route.request().postDataJSON() as Partial<MockDiscount>;
    api.updated.push({ id, body });
    Object.assign(find(id), body);

    return route.fulfill({ json: find(id) });
  });

  await page.route(/\/discounts(\?.*)?$/, (route) => {
    const request = route.request();

    if (request.method() === "POST") {
      const body = request.postDataJSON() as Pick<
        MockDiscount,
        "name" | "percentage" | "duration_type" | "duration_months"
      >;
      api.created.push(body);

      return route.fulfill({
        status: 201,
        json: add({
          ...body,
          duration_months: body.duration_months ?? null,
          is_active: true,
          in_use: false,
          plans_count: 0,
          tournaments_count: 0,
        }),
      });
    }

    const query = new URL(request.url()).searchParams;
    api.queries.push(query);

    const search = (query.get("search") ?? "").toLowerCase();
    const active = query.get("is_active");
    const perPage = Number(query.get("per_page") ?? 5);
    const current = Number(query.get("page") ?? 1);
    const matching = state
      .filter((row) => row.name.toLowerCase().includes(search))
      .filter((row) => !active || String(row.is_active) === active)
      .sort((a, b) => a.name.localeCompare(b.name));
    const data = matching.slice((current - 1) * perPage, current * perPage);

    return route.fulfill({
      json: {
        data,
        links: { first: null, last: "x", prev: null, next: null },
        meta: {
          currentPage: current,
          from: data.length ? (current - 1) * perPage + 1 : null,
          lastPage: Math.max(1, Math.ceil(matching.length / perPage)),
          perPage,
          to: data.length ? (current - 1) * perPage + data.length : null,
          total: matching.length,
        },
      },
    });
  });

  return api;
}

export interface MockPeriodPayment {
  paid_on: string;
  paid_at: string;
  paid_by: { id: number; name: string } | null;
  method: "cash" | "transfer" | "other";
  note: string | null;
}

export interface MockPaymentBody {
  period_ids: number[];
  paid_on: string;
  method: MockPeriodPayment["method"];
  note: string | null;
}

export interface MockPeriodAdjustment {
  reason: string;
  adjusted_by: { id: number; name: string } | null;
  adjusted_at: string;
  original: {
    discount_name: string | null;
    discount_percentage: number | null;
    discount_amount: number | null;
    amount: number | null;
  };
}

export interface MockBillingPeriod {
  overdue?: boolean;
  blocked_from?: string | null;
  /** Saved periods only */
  id?: number;
  number: number;
  starts_on: string;
  ends_on: string;
  list_price: number;
  discount: { name: string; percentage: number } | null;
  discount_amount: number;
  amount: number;
  status: "started" | "upcoming";
  payment_status: "pending" | "paid" | "no_charge" | null;
  adjustment?: MockPeriodAdjustment | null;
  payment?: MockPeriodPayment | null;
}

export interface MockBillingRow extends MockBillingPeriod {
  league: { id: number; name: string };
  tournament: { id: number; name: string; status: string };
  plan_name: string;
}

export function makeBillingPeriod(
  number: number,
  changes: Partial<MockBillingPeriod> = {},
): MockBillingPeriod {
  return {
    id: number,
    number,
    starts_on: "2026-09-03",
    ends_on: "2026-10-02",
    list_price: 399,
    discount: null,
    discount_amount: 0,
    amount: 399,
    status: "started",
    payment_status: "pending",
    ...changes,
  };
}

const HALF = {
  discount: { name: "Primer torneo", percentage: 50 },
  discount_amount: 199.5,
  amount: 199.5,
};

export function makeBillingRow(
  id: number,
  changes: Partial<MockBillingPeriod> = {},
  league = id,
): MockBillingRow {
  return {
    // Period ids are told apart across tournaments: tournament * 10 + number
    ...makeBillingPeriod(1, {
      id: id * 10 + (changes.number ?? 1),
      ...changes,
    }),
    league: { id: league, name: `Liga 0${league}` },
    tournament: {
      id,
      name: `Torneo ${String(id).padStart(2, "0")}`,
      status: "in_progress",
    },
    plan_name: "Hasta 16 equipos",
  };
}

/** September 2026 (the frozen month): one row with a discount, one free */
export function makeBillingRows(): MockBillingRow[] {
  return [
    makeBillingRow(1, HALF),
    makeBillingRow(2, {
      number: 3,
      discount: { name: "Piloto gratis", percentage: 100 },
      discount_amount: 399,
      amount: 0,
      payment_status: "no_charge",
    }),
  ];
}

/**
 * Stubs the billing: `months` holds the rows of each Y-m (paginated like the
 * backend) and `upcoming` the next charges. Tournament 1 has a discount and a
 * next period; the others finished.
 */
export async function mockBillingApi(
  page: Page,
  {
    months = {},
    upcoming = [],
    leagues,
    paidBehind = [],
  }: {
    months?: Record<string, MockBillingRow[]>;
    upcoming?: MockBillingRow[];
    /** Periods the list shows unpaid but the backend already has as paid */
    paidBehind?: number[];
    /** Options of the league filter; by default, those of the rows */
    leagues?: { id: number; name: string; is_active: boolean }[];
  } = {},
): Promise<{
  queries: URLSearchParams[];
  adjustments: {
    tournamentId: number;
    periodId: number;
    body: { percentage: number; reason: string };
  }[];
  removed: { tournamentId: number; periodId: number }[];
  payments: MockPaymentBody[];
  undone: { tournamentId: number; periodId: number }[];
}> {
  const api = {
    queries: [] as URLSearchParams[],
    adjustments: [] as {
      tournamentId: number;
      periodId: number;
      body: { percentage: number; reason: string };
    }[],
    removed: [] as { tournamentId: number; periodId: number }[],
    payments: [] as MockPaymentBody[],
    undone: [] as { tournamentId: number; periodId: number }[],
  };
  const sum = (values: number[]) => values.reduce((a, b) => a + b, 0);
  const cents = (value: number) => Math.round(value * 100) / 100;

  // The adjustments saved so far, by period: what the backend would keep
  const adjusted = new Map<number, { percentage: number; reason: string }>();
  // Payments recorded so far; `null` marks one that was undone
  const paid = new Map<number, MockPeriodPayment | null>();
  const view = <T extends MockBillingPeriod>(period: T): T => {
    const result = adjustedView(period);
    const payment = period.id === undefined ? undefined : paid.get(period.id);

    if (payment === undefined) {
      return result;
    }

    return {
      ...result,
      payment,
      payment_status: payment ? "paid" : "pending",
    };
  };
  const adjustedView = <T extends MockBillingPeriod>(period: T): T => {
    const change =
      period.id === undefined ? undefined : adjusted.get(period.id);

    if (!change) {
      return period;
    }

    const amount = cents(period.list_price * (1 - change.percentage / 100));

    return {
      ...period,
      discount: { name: "Ajuste manual", percentage: change.percentage },
      discount_amount: cents(period.list_price - amount),
      amount,
      payment_status: amount > 0 ? "pending" : "no_charge",
      adjustment: {
        reason: change.reason,
        adjusted_by: { id: 1, name: "Ada Lovelace" },
        adjusted_at: "2026-09-10T15:30:00.000Z",
        original: {
          discount_name: period.discount?.name ?? null,
          discount_percentage: period.discount?.percentage ?? null,
          discount_amount: period.discount_amount,
          amount: period.amount,
        },
      },
    };
  };
  /** The periods of a tournament's detail: tournament 1 is running, the others finished */
  const detailPeriods = (id: number): MockBillingPeriod[] =>
    id === 1
      ? [
          makeBillingPeriod(1, { id: 11, ...HALF }),
          makeBillingPeriod(2, {
            id: undefined,
            status: "upcoming",
            payment_status: null,
            starts_on: "2026-10-03",
            ends_on: "2026-11-02",
          }),
        ]
      : [
          makeBillingPeriod(1, { id: id * 10 + 1 }),
          makeBillingPeriod(2, { id: id * 10 + 2 }),
        ];
  const filtered = (rows: MockBillingRow[], query: URLSearchParams) =>
    rows.filter(
      (row) =>
        (!query.get("league_id") ||
          row.league.id === Number(query.get("league_id"))) &&
        (!query.get("tournament_id") ||
          row.tournament.id === Number(query.get("tournament_id"))),
    );
  const everyRow = [...Object.values(months).flat(), ...upcoming];

  await page.route(/\/billing\/leagues$/, (route) => {
    const options = new Map(
      everyRow.map((row) => [
        row.league.id,
        { ...row.league, is_active: true },
      ]),
    );

    return route.fulfill({ json: leagues ?? [...options.values()] });
  });

  await page.route(/\/billing\/tournaments\?.*$/, (route) => {
    const query = new URL(route.request().url()).searchParams;
    const options = new Map(
      filtered(everyRow, query).map((row) => [
        row.tournament.id,
        row.tournament,
      ]),
    );

    return route.fulfill({ json: [...options.values()] });
  });

  await page.route(/\/billing\/upcoming(\?.*)?$/, (route) => {
    const query = new URL(route.request().url()).searchParams;
    api.queries.push(query);
    const data = filtered(upcoming, query);

    return route.fulfill({
      json: {
        data,
        totals: {
          total_amount: sum(data.map((row) => row.amount)),
          count: data.length,
        },
      },
    });
  });

  await page.route(
    /\/tournaments\/\d+\/billing\/periods\/\d+\/adjustment$/,
    (route) => {
      const parts = new URL(route.request().url()).pathname.split("/");
      const tournamentId = Number(parts.at(-5));
      const periodId = Number(parts.at(-2));
      const base = [
        ...Object.values(months).flat(),
        ...upcoming,
        ...detailPeriods(tournamentId),
      ].find((period) => period.id === periodId);

      if (!base) {
        return route.fulfill({ status: 404, json: { code: 404, error: "" } });
      }

      if (base.payment_status === "paid" || paidBehind.includes(periodId)) {
        return route.fulfill({
          status: 422,
          json: {
            code: 422,
            error:
              "Este periodo ya está pagado, así que no se puede cambiar su descuento.",
          },
        });
      }

      if (route.request().method() === "PUT") {
        const body = route.request().postDataJSON();
        api.adjustments.push({ tournamentId, periodId, body });
        adjusted.set(periodId, body);
      } else {
        api.removed.push({ tournamentId, periodId });
        adjusted.delete(periodId);
      }

      return route.fulfill({ json: view(base) });
    },
  );

  await page.route(/\/billing\/payments$/, (route) => {
    const body = route.request().postDataJSON() as MockPaymentBody;
    const every = [...Object.values(months).flat(), ...upcoming];
    const invalid = body.period_ids.filter(
      (id) =>
        paidBehind.includes(id) ||
        view(every.find((p) => p.id === id) ?? makeBillingPeriod(1, { id }))
          .payment_status !== "pending",
    );

    if (invalid.length) {
      return route.fulfill({
        status: 422,
        json: {
          code: 422,
          error: {
            message:
              "Solo se pueden marcar como pagados los periodos pendientes. No se marcó ninguno.",
            invalid_period_ids: invalid,
          },
        },
      });
    }

    api.payments.push(body);

    for (const id of body.period_ids) {
      paid.set(id, {
        paid_on: body.paid_on,
        paid_at: "2026-09-10T15:30:00.000Z",
        paid_by: { id: 1, name: "Ada Lovelace" },
        method: body.method,
        note: body.note,
      });
    }

    return route.fulfill({ json: [] });
  });

  await page.route(
    /\/tournaments\/\d+\/billing\/periods\/\d+\/payment$/,
    (route) => {
      const parts = new URL(route.request().url()).pathname.split("/");
      const periodId = Number(parts.at(-2));
      api.undone.push({ tournamentId: Number(parts.at(-5)), periodId });
      paid.set(periodId, null);

      return route.fulfill({ json: {} });
    },
  );

  await page.route(/\/tournaments\/\d+\/billing$/, (route) => {
    const id = Number(route.request().url().split("/").at(-2));
    const finished = id !== 1;

    return route.fulfill({
      json: {
        plan_name: "Hasta 16 equipos",
        monthly_price: 399,
        discount: finished
          ? null
          : {
              name: "Primer torneo",
              percentage: 50,
              duration_type: "months",
              duration_months: 1,
            },
        started_count: finished ? 2 : 1,
        total_amount_to_date: finished ? 798 : 199.5,
        next_period: finished ? null : { starts_on: "2026-10-03", amount: 399 },
        periods: detailPeriods(id).map(view),
      },
    });
  });

  await page.route(/(?<!\/tournaments\/\d+)\/billing(\?.*)?$/, (route) => {
    const query = new URL(route.request().url()).searchParams;
    api.queries.push(query);
    const all = filtered(months[query.get("month") ?? ""] ?? [], query)
      .map(view)
      .filter(
        (row) =>
          !query.get("status") ||
          (query.get("status") === "overdue"
            ? row.overdue
            : row.payment_status === query.get("status")),
      );
    const current = Number(query.get("page") ?? 1);
    const perPage = Number(query.get("per_page") ?? 5);
    const sortValue: Record<string, (row: MockBillingRow) => string | number> =
      {
        league: (row) => row.league.name,
        tournament: (row) => row.tournament.name,
        period: (row) => row.starts_on,
        amount: (row) => row.amount,
        status: (row) => row.payment_status ?? "",
      };
    const value = sortValue[query.get("sort") ?? ""];
    const sign = query.get("direction") === "desc" ? -1 : 1;
    const ordered = value
      ? [...all].sort((a, b) =>
          value(a) < value(b) ? -sign : value(a) > value(b) ? sign : 0,
        )
      : all;
    const data = ordered.slice((current - 1) * perPage, current * perPage);

    return route.fulfill({
      json: {
        month: query.get("month"),
        data,
        meta: {
          currentPage: current,
          from: data.length ? (current - 1) * perPage + 1 : null,
          lastPage: Math.max(1, Math.ceil(all.length / perPage)),
          perPage,
          to: data.length ? (current - 1) * perPage + data.length : null,
          total: all.length,
        },
        totals: {
          total_amount: sum(all.map((row) => row.amount)),
          total_list_price: sum(all.map((row) => row.list_price)),
          total_discount: sum(all.map((row) => row.discount_amount)),
          count: all.length,
        },
      },
    });
  });

  return api;
}

export interface MockLeagueCharge {
  tournament: { id: number; name: string };
  plan_name: string;
  max_teams: number;
  number: number;
  starts_on: string;
  ends_on: string;
  list_price: number;
  discount_name: string | null;
  discount_percentage: number | null;
  discount_duration_type: "whole_tournament" | "months" | null;
  discount_duration_months: number | null;
  discount_amount: number;
  amount: number;
}

export function makeLeagueCharge(
  id: number,
  percentage: number | null = null,
  duration: { type: "whole_tournament" | "months"; months?: number } = {
    type: "whole_tournament",
  },
): MockLeagueCharge {
  const saved = percentage === null ? 0 : (399 * percentage) / 100;

  return {
    tournament: { id, name: `Torneo 0${id}` },
    plan_name: "Hasta 16 equipos",
    max_teams: 16,
    number: 2,
    starts_on: "2026-10-03",
    ends_on: "2026-11-02",
    list_price: 399,
    discount_name: percentage === null ? null : "Primer torneo",
    discount_percentage: percentage,
    discount_duration_type: percentage === null ? null : duration.type,
    discount_duration_months:
      percentage === null || duration.type === "whole_tournament"
        ? null
        : (duration.months ?? 1),
    discount_amount: saved,
    amount: 399 - saved,
  };
}

/** The plans and next charges of the league, as its administrator reads them */
export async function mockMyPlansApi(
  page: Page,
  {
    plans = [],
    charges = [],
  }: { plans?: MockLeaguePlan[]; charges?: MockLeagueCharge[] } = {},
): Promise<void> {
  await mockLeaguePlansApi(page, { leaguePlans: plans });
  await page.route(/\/leagues\/\d+\/billing\/upcoming$/, (route) =>
    route.fulfill({
      json: {
        data: charges,
        totals: {
          total_amount: charges.reduce((sum, c) => sum + c.amount, 0),
          count: charges.length,
        },
      },
    }),
  );
}

/** A period as the league receives it: no ids and no internal data */
function toLeagueRow(row: MockBillingRow) {
  return {
    tournament: { id: row.tournament.id, name: row.tournament.name },
    plan_name: row.plan_name,
    max_teams: 16,
    number: row.number,
    starts_on: row.starts_on,
    ends_on: row.ends_on,
    list_price: row.list_price,
    discount: row.discount && {
      ...row.discount,
      duration_type: null,
      duration_months: null,
      manual: row.adjustment != null,
    },
    discount_amount: row.discount_amount,
    amount: row.amount,
    payment_status: row.payment_status,
    paid_on: row.payment?.paid_on ?? null,
    overdue: row.overdue ?? false,
    blocked_from: row.blocked_from ?? null,
  };
}

/** Stubs a league's own billing of one month, read only */
export async function mockLeagueBillingApi(
  page: Page,
  { rows }: { rows: MockBillingRow[] },
): Promise<void> {
  const sum = (values: number[]) => values.reduce((a, b) => a + b, 0);

  await page.route(/\/leagues\/\d+\/billing\/tournaments$/, (route) =>
    route.fulfill({ json: rows.map((row) => row.tournament) }),
  );

  await page.route(/\/leagues\/\d+\/billing(\?.*)?$/, (route) => {
    const query = new URL(route.request().url()).searchParams;
    const all = rows.filter(
      (row) =>
        (!query.get("status") ||
          (query.get("status") === "overdue"
            ? row.overdue
            : row.payment_status === query.get("status"))) &&
        (!query.get("tournament_id") ||
          row.tournament.id === Number(query.get("tournament_id"))),
    );
    const perPage = Number(query.get("per_page") ?? 5);
    const current = Number(query.get("page") ?? 1);
    const data = all.slice((current - 1) * perPage, current * perPage);

    return route.fulfill({
      json: {
        month: query.get("month"),
        data: data.map(toLeagueRow),
        meta: {
          currentPage: current,
          from: data.length ? (current - 1) * perPage + 1 : null,
          lastPage: Math.max(1, Math.ceil(all.length / perPage)),
          perPage,
          to: data.length ? (current - 1) * perPage + data.length : null,
          total: all.length,
        },
        totals: {
          total_amount: sum(all.map((row) => row.amount)),
          total_list_price: sum(all.map((row) => row.list_price)),
          total_discount: sum(all.map((row) => row.discount_amount)),
          count: all.length,
        },
      },
    });
  });

  await page.route(/\/leagues\/\d+\/tournaments\/\d+\/billing$/, (route) => {
    const id = Number(route.request().url().split("/").at(-2));
    const row = rows.find((item) => item.tournament.id === id) ?? rows[0];

    return route.fulfill({
      json: {
        tournament: { id, name: row.tournament.name },
        plan_name: row.plan_name,
        max_teams: 16,
        monthly_price: 399,
        discount: null,
        periods: [toLeagueRow(row)],
        next_period: toLeagueRow({
          ...row,
          number: row.number + 1,
          starts_on: "2026-10-03",
          ends_on: "2026-11-02",
          payment_status: null,
          payment: null,
        }),
      },
    });
  });
}

/** The match endpoints of a suspended tournament: reads answer, writes are refused */
export async function mockSuspendedMatchWrites(
  page: Page,
  tournamentId: number,
): Promise<void> {
  await page.route(/\/matches\/\d+\/[a-z-]+(\?.*)?$/, (route) =>
    route.request().method() === "GET"
      ? route.fulfill({ json: { slots: [], referees: [] } })
      : route.fulfill({
          status: 403,
          json: {
            code: 403,
            error: {
              code: "billing_overdue",
              message: SUSPENDED_MESSAGE,
              tournament_id: tournamentId,
            },
          },
        }),
  );
}

export const SUSPENDED_MESSAGE =
  "Este torneo está suspendido por pagos pendientes. Contacta a Velto para reactivarlo.";

/** GET /tournaments/history with one finished tournament of each billing state */
export async function mockBillingHistory(page: Page): Promise<void> {
  const data = [undefined, GRACE, SUSPENDED].map((billing_access, i) => ({
    id: i + 1,
    name: `Copa ${i + 1}`,
    start_date: "2026-01-10",
    end_date: "2026-05-10",
    teams_count: 8,
    playoffs_count: 1,
    billing_access,
  }));

  await page.route(/\/tournaments\/history\/years$/, (route) =>
    route.fulfill({ json: { data: [2026] } }),
  );
  await page.route(/\/tournaments\/history(\?.*)?$/, (route) =>
    route.fulfill({
      json: {
        data,
        meta: {
          currentPage: 1,
          from: 1,
          lastPage: 1,
          perPage: 5,
          to: 3,
          total: 3,
        },
      },
    }),
  );
}

/** The detail of a tournament with a period past its grace and one still in it */
export async function mockOverdueDetail(page: Page): Promise<void> {
  const periods = [
    makeBillingPeriod(1, { overdue: true, blocked_from: "2026-09-10" }),
    makeBillingPeriod(2, { overdue: false, blocked_from: "2026-09-25" }),
  ];

  await page.route(/\/tournaments\/\d+\/billing$/, (route) =>
    route.fulfill({
      json: {
        plan_name: "Hasta 16 equipos",
        monthly_price: 399,
        discount: null,
        started_count: 2,
        total_amount_to_date: 798,
        next_period: null,
        periods,
      },
    }),
  );
}
