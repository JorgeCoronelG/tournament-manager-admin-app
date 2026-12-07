import { provideHttpClient } from "@angular/common/http";
import {
  HttpTestingController,
  provideHttpClientTesting,
} from "@angular/common/http/testing";
import { signal } from "@angular/core";
import { TestBed } from "@angular/core/testing";
import { SettingsService } from "../../core/settings/settings.service";
import { BillingApi } from "./billing.api";
import { BillingQuery, BillingScope } from "./billing.model";

describe("BillingApi", () => {
  let api: BillingApi;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        {
          provide: SettingsService,
          useValue: { authApi: (path: string) => path },
        },
      ],
    });
    api = TestBed.inject(BillingApi);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it("asks for a page of the month with the chosen filters", () => {
    const query = signal<BillingQuery>({
      month: "2026-12",
      leagueId: "",
      tournamentId: "",
      status: "",
      page: 0,
      pageSize: 5,
      sort: "",
    });
    TestBed.runInInjectionContext(() => api.month(query));
    TestBed.tick();
    http.expectOne("/billing?page=1&per_page=5&month=2026-12").flush({});

    query.update((q) => ({ ...q, leagueId: 4, tournamentId: 9, page: 1 }));
    TestBed.tick();
    http
      .expectOne(
        "/billing?page=2&per_page=5&month=2026-12&league_id=4&tournament_id=9",
      )
      .flush({});
  });

  it("sends the status only when one is chosen", () => {
    const query = signal<BillingQuery>({
      month: "2026-12",
      leagueId: "",
      tournamentId: "",
      status: "no_charge",
      page: 0,
      pageSize: 5,
      sort: "",
    });
    TestBed.runInInjectionContext(() => api.month(query));
    TestBed.tick();
    http
      .expectOne("/billing?page=1&per_page=5&month=2026-12&status=no_charge")
      .flush({});

    query.update((q) => ({ ...q, status: "" }));
    TestBed.tick();
    http.expectOne("/billing?page=1&per_page=5&month=2026-12").flush({});
  });

  it("sends sort and direction only for a chosen order", () => {
    const query = signal<BillingQuery>({
      month: "2026-12",
      leagueId: "",
      tournamentId: "",
      status: "",
      page: 0,
      pageSize: 5,
      sort: "amount",
    });
    const url = "/billing?page=1&per_page=5&month=2026-12";
    TestBed.runInInjectionContext(() => api.month(query));
    TestBed.tick();
    http
      .expectOne(
        `/billing?page=1&per_page=5&sort=amount&month=2026-12&direction=asc`,
      )
      .flush({});

    query.update((q) => ({ ...q, sort: "-league" }));
    TestBed.tick();
    http
      .expectOne(
        `/billing?page=1&per_page=5&sort=league&month=2026-12&direction=desc`,
      )
      .flush({});

    query.update((q) => ({ ...q, sort: "" }));
    TestBed.tick();
    http.expectOne(url).flush({});
  });

  it("asks for the upcoming charges", () => {
    const scope = signal<BillingScope>({ leagueId: 4, tournamentId: "" });
    TestBed.runInInjectionContext(() => api.upcoming(scope));
    TestBed.tick();
    http.expectOne("/billing/upcoming?league_id=4").flush({});
  });

  it("asks for the tournaments only once there is a league", () => {
    const leagueId = signal<number | "">("");
    TestBed.runInInjectionContext(() => api.tournaments(leagueId));
    TestBed.tick();
    http.expectNone(() => true);

    leagueId.set(4);
    TestBed.tick();
    http.expectOne("/billing/tournaments?league_id=4").flush([]);
  });

  it("asks for the leagues that have billing", () => {
    TestBed.runInInjectionContext(() => api.leagues());
    TestBed.tick();
    http.expectOne("/billing/leagues").flush([]);
  });

  it("adjusts and removes the adjustment of a period", () => {
    api.adjust(7, 31, { percentage: 25, reason: "Cortesía" }).subscribe();
    const put = http.expectOne("/tournaments/7/billing/periods/31/adjustment");
    expect(put.request.method).toBe("PUT");
    expect(put.request.body).toEqual({ percentage: 25, reason: "Cortesía" });
    put.flush({});

    api.removeAdjustment(7, 31).subscribe();
    const del = http.expectOne("/tournaments/7/billing/periods/31/adjustment");
    expect(del.request.method).toBe("DELETE");
    del.flush({});
  });

  it("asks for the billing of a tournament", () => {
    TestBed.runInInjectionContext(() => api.tournament(7));
    TestBed.tick();
    http.expectOne("/tournaments/7/billing").flush({});
  });
});
