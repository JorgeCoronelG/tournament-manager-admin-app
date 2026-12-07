import { computed, inject, linkedSignal } from "@angular/core";
import { disabled, form } from "@angular/forms/signals";
import { LeagueContextService } from "../../../core/league-context/league-context.service";
import { resourceValue } from "../../../core/http/resource-value";
import { BillingApi } from "../billing.api";

/**
 * League and tournament filters of the billing pages. The league starts as the
 * one of the toolbar and follows it, one way: choosing here leaves the toolbar
 * alone. A toolbar league that is not among the options means every league.
 * Call it in an injection context.
 */
export function billingFilters() {
  const context = inject(LeagueContextService);
  const options = inject(BillingApi).leagues();
  const leagues = computed(() => resourceValue(options) ?? []);

  const loaded = computed(
    () => options.hasValue() || options.error() !== undefined,
  );
  /** Both the options and the toolbar league are known: lists can be asked */
  const ready = computed(
    () =>
      loaded() && (context.activeLeagueId() !== null || !context.isLoading()),
  );

  // Decided again when the toolbar changes or the options arrive
  const leagueId = linkedSignal<[number | null, boolean], number | "">({
    source: () => [context.activeLeagueId(), loaded()],
    computation: ([id]) =>
      leagues().some((league) => league.id === id) ? (id as number) : "",
  });
  /**
   * The name of the toolbar league when it is not among the options, to explain
   * why every league is shown. Null once another one is chosen here.
   */
  const unavailableLeague = computed(() => {
    const league = context.activeLeague();

    return ready() &&
      options.hasValue() &&
      leagueId() === "" &&
      league !== null &&
      !leagues().some((item) => item.id === league.id)
      ? league.name
      : null;
  });
  // Another league starts again from every tournament
  const tournamentId = linkedSignal<number | "", number | "">({
    source: leagueId,
    computation: () => "",
  });

  return {
    ofLeague: false,
    leagues,
    ready,
    unavailableLeague,
    leagueId,
    tournamentId,
    leagueField: form(leagueId, (path) => {
      disabled(path, () => !ready());
    }),
    tournamentField: form(tournamentId),
  };
}

export type BillingFiltersState = Omit<
  ReturnType<typeof billingFilters>,
  "ofLeague"
> & { ofLeague: boolean };

/**
 * The filters of a league's own billing: the league is the toolbar one, with no
 * selector of its own. Call it in an injection context.
 */
export function leagueBillingFilters(): BillingFiltersState {
  const context = inject(LeagueContextService);
  const leagueId = computed<number | "">(() => context.activeLeagueId() ?? "");
  const tournamentId = linkedSignal<number | "", number | "">({
    source: leagueId,
    computation: () => "",
  });
  const own = linkedSignal(leagueId);

  return {
    ofLeague: true,
    leagues: computed(() => []),
    ready: computed(() => leagueId() !== ""),
    unavailableLeague: computed(() => null),
    leagueId: own,
    tournamentId,
    leagueField: form(own),
    tournamentField: form(tournamentId),
  };
}
