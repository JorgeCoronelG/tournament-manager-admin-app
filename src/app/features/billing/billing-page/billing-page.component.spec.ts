import { signal } from "@angular/core";
import { TestBed } from "@angular/core/testing";
import { MatDialog } from "@angular/material/dialog";
import { BreakpointObserver } from "@angular/cdk/layout";
import { of } from "rxjs";
import { LeagueContextService } from "../../../core/league-context/league-context.service";
import { provideTestI18n } from "../../../../testing/i18n";
import { BillingApi } from "../billing.api";
import { BillingPageComponent } from "./billing-page.component";

describe("BillingPageComponent", () => {
  const open = vi.fn();

  const resource = (value: unknown) => ({
    isLoading: signal(false),
    error: signal(undefined),
    hasValue: () => true,
    value: signal(value),
  });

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
            month: () => ({
              resource: resource({ totals: undefined }),
              rows: signal([]),
              total: signal(0),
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
    TestBed.overrideComponent(BillingPageComponent, {
      set: {
        template: "",
        providers: [{ provide: MatDialog, useValue: { open } }],
      },
    });

    return TestBed.createComponent(BillingPageComponent).componentInstance;
  }

  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date(2026, 11, 4));
    open.mockReset();
  });

  afterEach(() => vi.useRealTimers());

  it("starts in the current month and moves by month, from page 1", () => {
    const component = setup();
    expect(component.month()).toBe("2026-12");
    expect(component.monthLabel()).toBe("Diciembre de 2026");

    component.changePage({ pageIndex: 2, pageSize: 10 });
    component.moveMonth(1);

    expect(component.month()).toBe("2027-01");
    expect(component.paging()).toEqual({ page: 0, pageSize: 10 });
  });

  it("goes back to page 1 when the status changes", () => {
    const component = setup();
    component.changePage({ pageIndex: 2, pageSize: 10 });

    component.statusField().value.set("paid");

    expect(component.status()).toBe("paid");
    expect(component.paging()).toEqual({ page: 0, pageSize: 10 });
  });

  it("orders from page 1 and keeps the order across months", () => {
    const component = setup();
    component.changePage({ pageIndex: 2, pageSize: 10 });

    component.sort({ active: "amount", direction: "asc" });
    expect(component.paging()).toEqual({ page: 0, pageSize: 10 });

    component.moveMonth(1);
    expect(component.sortState()).toEqual({
      active: "amount",
      direction: "asc",
    });
  });

  it("opens the adjustment of a saved period", () => {
    open.mockClear();

    setup().adjustPeriod({
      id: 31,
      number: 1,
      tournament: { id: 7, name: "Torneo 07" },
      league: { id: 1, name: "Liga 01" },
    } as never);

    expect(open.mock.calls[0][1].data).toMatchObject({
      tournament: { id: 7 },
      leagueName: "Liga 01",
      period: { id: 31, adjustment: null },
    });
  });

  it("opens the billing of the row's tournament", () => {
    const row = { tournament: { id: 7 } } as never;

    setup().openTournament(row);

    expect(open.mock.calls[0][1].data).toEqual(
      Object.assign({ ofLeague: false }, row),
    );
  });
});
