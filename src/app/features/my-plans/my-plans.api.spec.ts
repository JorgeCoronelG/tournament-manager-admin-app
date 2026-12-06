import { provideHttpClient } from "@angular/common/http";
import {
  HttpTestingController,
  provideHttpClientTesting,
} from "@angular/common/http/testing";
import { signal } from "@angular/core";
import { TestBed } from "@angular/core/testing";
import { LeagueContextService } from "../../core/league-context/league-context.service";
import { MyPlansApi } from "./my-plans.api";

describe("MyPlansApi", () => {
  const league = signal<number | null>(null);
  let api: MyPlansApi;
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
    api = TestBed.inject(MyPlansApi);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it("waits for a league and asks for its plans", () => {
    TestBed.runInInjectionContext(() => {
      api.plans();
    });
    TestBed.tick();
    http.expectNone(() => true);

    league.set(4);
    TestBed.tick();
    http.expectOne("/leagues/4/plans").flush([]);
  });
});
