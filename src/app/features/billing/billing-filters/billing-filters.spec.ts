import { signal } from "@angular/core";
import { TestBed } from "@angular/core/testing";
import { LeagueContextService } from "../../../core/league-context/league-context.service";
import { BillingApi } from "../billing.api";
import { billingFilters } from "./billing-filters";

describe("billingFilters", () => {
  const activeLeagueId = signal<number | null>(1);
  const select = vi.fn();
  const clear = vi.fn();
  const options = signal<Array<{ id: number }> | undefined>(undefined);
  const all = [{ id: 1 }, { id: 2 }, { id: 3 }];

  function setup(loaded = true) {
    activeLeagueId.set(1);
    options.set(loaded ? all : undefined);
    TestBed.configureTestingModule({
      providers: [
        {
          provide: LeagueContextService,
          useValue: {
            activeLeagueId,
            isLoading: signal(false),
            select,
            clear,
          },
        },
        {
          provide: BillingApi,
          useValue: {
            leagues: () => ({
              hasValue: () => options() !== undefined,
              value: options,
              error: signal(undefined),
            }),
          },
        },
      ],
    });

    return TestBed.runInInjectionContext(() => billingFilters());
  }

  it("waits for the options before taking the toolbar league", () => {
    const filters = setup(false);
    expect(filters.ready()).toBe(false);
    expect(filters.leagueId()).toBe("");

    options.set(all);

    expect(filters.ready()).toBe(true);
    expect(filters.leagueId()).toBe(1);
  });

  it("means every league when the toolbar one is not an option", () => {
    const filters = setup();
    activeLeagueId.set(9);
    expect(filters.leagueId()).toBe("");
    expect(filters.tournamentId()).toBe("");

    activeLeagueId.set(3);
    expect(filters.leagueId()).toBe(3);
  });

  it("follows the toolbar league, also when it is cleared", () => {
    const filters = setup();
    expect(filters.leagueId()).toBe(1);

    activeLeagueId.set(2);
    expect(filters.leagueId()).toBe(2);

    activeLeagueId.set(null);
    expect(filters.leagueId()).toBe("");
  });

  it("never changes the toolbar from the page", () => {
    const filters = setup();

    filters.leagueField().value.set(3);

    expect(filters.leagueId()).toBe(3);
    expect(activeLeagueId()).toBe(1);
    expect(select).not.toHaveBeenCalled();
    expect(clear).not.toHaveBeenCalled();
  });

  it("goes back to every tournament when the league changes", () => {
    const filters = setup();
    filters.tournamentField().value.set(7);
    expect(filters.tournamentId()).toBe(7);

    filters.leagueField().value.set(2);

    expect(filters.tournamentId()).toBe("");
  });
});
