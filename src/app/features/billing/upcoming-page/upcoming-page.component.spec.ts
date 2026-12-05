import { BreakpointObserver } from "@angular/cdk/layout";
import { signal } from "@angular/core";
import { TestBed } from "@angular/core/testing";
import { of } from "rxjs";
import { provideTestI18n } from "../../../../testing/i18n";
import { LeagueContextService } from "../../../core/league-context/league-context.service";
import { BillingApi } from "../billing.api";
import { UpcomingPageComponent } from "./upcoming-page.component";

describe("UpcomingPageComponent", () => {
  const data = Array.from({ length: 7 }, (_, i) => ({ number: i + 1 }));

  function setup() {
    TestBed.configureTestingModule({
      providers: [
        provideTestI18n(),
        {
          provide: BillingApi,
          useValue: {
            leagues: () => ({
              hasValue: () => true,
              value: signal([{ id: 2 }]),
              error: signal(undefined),
            }),
            upcoming: () => ({
              isLoading: signal(false),
              error: signal(undefined),
              hasValue: () => true,
              value: signal({ data, totals: { total_amount: 7, count: 7 } }),
            }),
          },
        },
        {
          provide: LeagueContextService,
          useValue: {
            activeLeagueId: signal(null),
            isLoading: signal(false),
          },
        },
        {
          provide: BreakpointObserver,
          useValue: { observe: () => of({ matches: false }) },
        },
      ],
    });
    TestBed.overrideComponent(UpcomingPageComponent, { set: { template: "" } });

    return TestBed.createComponent(UpcomingPageComponent).componentInstance;
  }

  it("paginates the full list here", () => {
    const component = setup();
    expect(component.total()).toBe(7);
    expect(component.rows()).toHaveLength(5);

    component.changePage({ pageIndex: 1, pageSize: 5, length: 7 });

    expect(component.rows().map((row) => row.number)).toEqual([6, 7]);
  });

  it("goes back to the first page when a filter changes", () => {
    const component = setup();
    component.changePage({ pageIndex: 1, pageSize: 5, length: 7 });

    component.scope.leagueField().value.set(2);

    expect(component.paging()).toEqual({ page: 0, pageSize: 5 });
  });
});
