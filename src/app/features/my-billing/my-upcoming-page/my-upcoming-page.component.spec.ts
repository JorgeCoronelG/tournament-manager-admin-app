import { BreakpointObserver } from "@angular/cdk/layout";
import { signal } from "@angular/core";
import { TestBed } from "@angular/core/testing";
import { of } from "rxjs";
import { provideTestI18n } from "../../../../testing/i18n";
import { LeagueContextService } from "../../../core/league-context/league-context.service";
import { MyPlansApi } from "../../my-plans/my-plans.api";
import { MyBillingApi } from "../my-billing.api";
import { MyUpcomingPageComponent } from "./my-upcoming-page.component";

describe("MyUpcomingPageComponent", () => {
  const resource = (value: unknown) => ({
    isLoading: signal(false),
    error: signal(undefined),
    hasValue: () => true,
    value: signal(value),
  });

  const charge = { number: 2, discount_name: null, discount_percentage: null };
  const league = signal(1);

  function setup(data: unknown[], plans: unknown[] = [{}]) {
    TestBed.configureTestingModule({
      providers: [
        provideTestI18n(),
        { provide: MyPlansApi, useValue: { plans: () => resource(plans) } },
        {
          provide: MyBillingApi,
          useValue: {
            upcoming: () =>
              resource({ data, totals: { total_amount: 7, count: 7 } }),
          },
        },
        {
          provide: LeagueContextService,
          useValue: {
            activeLeague: signal({ id: 1 }),
            activeLeagueId: league,
          },
        },
        {
          provide: BreakpointObserver,
          useValue: { observe: () => of({ matches: false }) },
        },
      ],
    });
    TestBed.overrideComponent(MyUpcomingPageComponent, {
      set: { template: "" },
    });

    return TestBed.createComponent(MyUpcomingPageComponent).componentInstance;
  }

  beforeEach(() => league.set(1));

  it("shows each charge with its discount, or without one", () => {
    const component = setup([
      charge,
      { ...charge, discount_name: "Promo", discount_percentage: 50 },
    ]);

    expect(component.rows().map((row) => row.discount)).toEqual([
      null,
      { name: "Promo", percentage: 50 },
    ]);
  });

  it("carries the duration of the discount, whole tournament or months", () => {
    const component = setup([
      {
        ...charge,
        discount_name: "A",
        discount_percentage: 20,
        discount_duration_type: "whole_tournament",
        discount_duration_months: null,
      },
      {
        ...charge,
        discount_name: "B",
        discount_percentage: 50,
        discount_duration_type: "months",
        discount_duration_months: 3,
      },
    ]);

    expect(component.rows().map((row) => row.discount)).toEqual([
      {
        name: "A",
        percentage: 20,
        duration_type: "whole_tournament",
        duration_months: null,
      },
      {
        name: "B",
        percentage: 50,
        duration_type: "months",
        duration_months: 3,
      },
    ]);
  });

  it("pages the charges without changing the total", () => {
    const component = setup(Array.from({ length: 7 }, () => charge));
    expect(component.rows()).toHaveLength(5);

    component.changePage({ pageIndex: 1, pageSize: 5 });

    expect(component.rows()).toHaveLength(2);
    expect(component.total()).toBe(7);
    expect(component.totals()?.total_amount).toBe(7);
  });

  it("goes back to the first page with another league", () => {
    const component = setup(Array.from({ length: 7 }, () => charge));
    component.changePage({ pageIndex: 1, pageSize: 5 });
    expect(component.paging().page).toBe(1);

    league.set(2);

    expect(component.paging()).toEqual({ page: 0, pageSize: 5 });
  });

  it("tells a league without plans from one without active tournaments", () => {
    expect(setup([], []).noPlans()).toBe(true);
  });

  it("has plans when the league has any", () => {
    expect(setup([]).noPlans()).toBe(false);
  });

  it("counts the tournaments that pay, out of all of them", () => {
    const component = setup([
      { ...charge, amount: 399 },
      { ...charge, amount: 399 },
      { ...charge, amount: 0, discount_percentage: 100 },
    ]);

    expect(component.chargedCount()).toEqual({ charged: 2, total: 3 });
  });
});
