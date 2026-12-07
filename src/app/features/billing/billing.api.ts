import { HttpClient, HttpContext, httpResource } from "@angular/common/http";
import { inject, Service, Signal } from "@angular/core";
import { SKIP_ERROR_NOTIFICATION } from "../../core/http/error.interceptor";
import { paginatedResource } from "../../core/http/paginated-resource";
import { SettingsService } from "../../core/settings/settings.service";
import {
  BillingLeague,
  BillingPeriod,
  PeriodAdjustmentBody,
  BillingQuery,
  BillingRow,
  BillingScope,
  BillingTournament,
  LeagueTournamentBilling,
  MonthlyBilling,
  PaymentBody,
  TournamentBilling,
  UpcomingBilling,
} from "./billing.model";

/** The `league_id` and `tournament_id` params of the chosen filters */
function scopeParams({
  leagueId,
  tournamentId,
}: BillingScope): Record<string, number> {
  return {
    ...(leagueId !== "" ? { league_id: leagueId } : {}),
    ...(tournamentId !== "" ? { tournament_id: tournamentId } : {}),
  };
}

/**
 * This endpoint takes the order as `sort` and `direction`, not as the `-field`
 * of the other lists. Nothing for the default order.
 */
function sortParams(sort: string): Record<string, string> {
  if (!sort) {
    return {};
  }

  const descending = sort.startsWith("-");

  return {
    sort: descending ? sort.slice(1) : sort,
    direction: descending ? "desc" : "asc",
  };
}

/**
 * Informative billing. The superadmin sees every league and records payments;
 * a league only reads its own (`league` methods). The backend authorizes both.
 */
@Service()
export class BillingApi {
  private readonly http = inject(HttpClient);
  private readonly settings = inject(SettingsService);

  /** The adjustment dialog reports its own failures */
  private readonly ownErrors = {
    context: new HttpContext().set(SKIP_ERROR_NOTIFICATION, true),
  };

  /** A page of the periods that start in a month */
  month(query: Signal<BillingQuery>, ready: () => boolean = () => true) {
    return paginatedResource<BillingRow, BillingQuery, MonthlyBilling>(
      () => (ready() ? this.settings.authApi("/billing") : undefined),
      query,
      (filters) => ({
        month: filters.month,
        ...scopeParams(filters),
        ...(filters.status !== "" ? { status: filters.status } : {}),
        ...sortParams(filters.sort),
      }),
    );
  }

  /** A page of a league's month; its filters are the superadmin's ones */
  leagueMonth(query: Signal<BillingQuery>, ready: () => boolean) {
    return paginatedResource<BillingRow, BillingQuery, MonthlyBilling>(
      () => {
        const id = query().leagueId;

        return ready() && id !== ""
          ? this.settings.authApi(`/leagues/${id}/billing`)
          : undefined;
      },
      query,
      (filters) => ({
        month: filters.month,
        ...scopeParams({ ...filters, leagueId: "" }),
        ...(filters.status !== "" ? { status: filters.status } : {}),
        ...sortParams(filters.sort),
      }),
    );
  }

  /** The next charge of every active tournament, all at once */
  upcoming(scope: Signal<BillingScope>, ready: () => boolean = () => true) {
    return httpResource<UpcomingBilling>(() =>
      ready()
        ? {
            url: this.settings.authApi("/billing/upcoming"),
            params: scopeParams(scope()),
          }
        : undefined,
    );
  }

  /** The tournaments of a league that have billing; waits for a league */
  tournaments(
    leagueId: Signal<number | "">,
    ofLeague: () => boolean = () => false,
  ) {
    return httpResource<BillingTournament[]>(() => {
      const id = leagueId();

      if (id === "") {
        return undefined;
      }

      return ofLeague()
        ? { url: this.settings.authApi(`/leagues/${id}/billing/tournaments`) }
        : {
            url: this.settings.authApi("/billing/tournaments"),
            params: { league_id: id },
          };
    });
  }

  /** The detail of a tournament as its league sees it */
  leagueTournament(leagueId: number, id: number) {
    return httpResource<LeagueTournamentBilling>(() => ({
      url: this.settings.authApi(
        `/leagues/${leagueId}/tournaments/${id}/billing`,
      ),
      context: new HttpContext().set(SKIP_ERROR_NOTIFICATION, true),
    }));
  }

  /** Marks periods as paid: all of them or none */
  pay(body: PaymentBody) {
    return this.http.post<BillingPeriod[]>(
      this.settings.authApi("/billing/payments"),
      body,
      this.ownErrors,
    );
  }

  /** Goes back to pending and forgets the payment */
  undoPayment(tournamentId: number, periodId: number) {
    return this.http.delete<BillingPeriod>(
      this.settings.authApi(
        `/tournaments/${tournamentId}/billing/periods/${periodId}/payment`,
      ),
      this.ownErrors,
    );
  }

  /** Every period of a tournament. The dialog reports its own failure. */
  tournament(id: number) {
    return httpResource<TournamentBilling>(() => ({
      url: this.settings.authApi(`/tournaments/${id}/billing`),
      context: new HttpContext().set(SKIP_ERROR_NOTIFICATION, true),
    }));
  }

  /** The leagues with something to bill, inactive ones too */
  leagues() {
    return httpResource<BillingLeague[]>(() => ({
      url: this.settings.authApi("/billing/leagues"),
    }));
  }

  private adjustmentUrl(tournamentId: number, periodId: number): string {
    return this.settings.authApi(
      `/tournaments/${tournamentId}/billing/periods/${periodId}/adjustment`,
    );
  }

  /** Replaces the discount of a saved period that is not paid yet */
  adjust(tournamentId: number, periodId: number, body: PeriodAdjustmentBody) {
    return this.http.put<BillingPeriod>(
      this.adjustmentUrl(tournamentId, periodId),
      body,
      this.ownErrors,
    );
  }

  /** Goes back to the discount of the plan */
  removeAdjustment(tournamentId: number, periodId: number) {
    return this.http.delete<BillingPeriod>(
      this.adjustmentUrl(tournamentId, periodId),
      this.ownErrors,
    );
  }
}
