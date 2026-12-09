import { provideHttpClient } from "@angular/common/http";
import {
  HttpTestingController,
  provideHttpClientTesting,
} from "@angular/common/http/testing";
import { signal } from "@angular/core";
import { TestBed } from "@angular/core/testing";
import { LeagueContextService } from "../../core/league-context/league-context.service";
import { MyBillingApi } from "./my-billing.api";

describe("MyBillingApi", () => {
  const league = signal<number | null>(null);
  let api: MyBillingApi;
  let http: HttpTestingController;

  beforeEach(() => {
    league.set(null);
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        {
          provide: LeagueContextService,
          useValue: {
            leagueApi: (path: string) =>
              league() === null ? undefined : `/leagues/${league()}${path}`,
          },
        },
      ],
    });
    api = TestBed.inject(MyBillingApi);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it("waits for a league and asks for its next charges", () => {
    TestBed.runInInjectionContext(() => {
      api.upcoming();
    });
    TestBed.tick();
    http.expectNone(() => true);

    league.set(4);
    TestBed.tick();
    http.expectOne("/leagues/4/billing/upcoming").flush({});
  });
});
