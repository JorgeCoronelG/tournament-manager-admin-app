import { provideHttpClient } from "@angular/common/http";
import {
  HttpTestingController,
  provideHttpClientTesting,
} from "@angular/common/http/testing";
import { signal } from "@angular/core";
import { TestBed } from "@angular/core/testing";
import { SKIP_ERROR_NOTIFICATION } from "../../core/http/error.interceptor";
import { LeagueContextService } from "../../core/league-context/league-context.service";
import { SanctionsQuery } from "./sanction.model";
import { SanctionsApi } from "./sanctions.api";

const query: SanctionsQuery = {
  page: 1,
  pageSize: 10,
  sort: "",
  search: "ana",
  team: 5,
  origin: "red_card",
};

const base = "/api/leagues/3/tournaments/8";

describe("SanctionsApi", () => {
  let api: SanctionsApi;
  let controller: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        {
          provide: LeagueContextService,
          useValue: { leagueApi: (path: string) => `/api/leagues/3${path}` },
        },
      ],
    });

    api = TestBed.inject(SanctionsApi);
    controller = TestBed.inject(HttpTestingController);
  });

  afterEach(() => controller.verify());

  it("waits while no tournament is picked", () => {
    TestBed.runInInjectionContext(() =>
      api.list(signal(undefined), signal("active" as const), signal(query)),
    );
    TestBed.tick();

    controller.expectNone(() => true);
  });

  it("reads a page of a view with its filters", () => {
    TestBed.runInInjectionContext(() =>
      api.list(signal(8), signal("history" as const), signal(query)),
    );
    TestBed.tick();

    const { params } = controller.expectOne(
      (r) => r.url === `${base}/sanctions`,
    ).request;
    expect(params.get("view")).toBe("history");
    expect(params.get("page")).toBe("2");
    expect(params.get("per_page")).toBe("10");
    expect(params.get("search")).toBe("ana");
    expect(params.get("registration_id")).toBe("5");
    expect(params.get("origin")).toBe("red_card");
  });

  it("sends no empty filters", () => {
    TestBed.runInInjectionContext(() =>
      api.list(
        signal(8),
        signal("active" as const),
        signal<SanctionsQuery>({ ...query, search: "", team: "", origin: "" }),
      ),
    );
    TestBed.tick();

    const { params } = controller.expectOne(
      (r) => r.url === `${base}/sanctions`,
    ).request;
    expect(params.get("view")).toBe("active");
    for (const name of ["search", "registration_id", "origin"]) {
      expect(params.has(name)).toBe(false);
    }
  });

  it("reads the players of a match", () => {
    TestBed.runInInjectionContext(() => api.players(8, 4));
    TestBed.tick();

    expect(
      controller.expectOne(`${base}/matches/4/sanctionable-players`).request
        .method,
    ).toBe("GET");
  });

  it("creates, edits and lifts without the generic error notification", () => {
    const body = {
      duration_type: "matches" as const,
      matches: 2,
      reason: "Insultos",
    };

    api.create(8, 4, 11, body).subscribe();
    api.update(8, 7, body).subscribe();
    api.lift(8, 7, "  Se revisó  ").subscribe();

    const create = controller.expectOne(`${base}/matches/4/sanctions`).request;
    const update = controller.expectOne(`${base}/sanctions/7`).request;
    const lift = controller.expectOne(`${base}/sanctions/7/lift`).request;

    expect(create.method).toBe("POST");
    expect(create.body).toEqual({ player_id: 11, ...body });
    expect(update.method).toBe("PUT");
    expect(update.body).toEqual(body);
    expect(lift.method).toBe("POST");
    expect(lift.body).toEqual({ reason: "Se revisó" });
    for (const request of [create, update, lift]) {
      expect(request.context.get(SKIP_ERROR_NOTIFICATION)).toBe(true);
    }
  });
});
