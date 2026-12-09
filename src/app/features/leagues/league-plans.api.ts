import { HttpClient, HttpContext, httpResource } from "@angular/common/http";
import { inject, Service } from "@angular/core";
import { SKIP_ERROR_NOTIFICATION } from "../../core/http/error.interceptor";
import { PaginatedResponse } from "../../core/http/paginated-response.model";
import { SettingsService } from "../../core/settings/settings.service";
import { Discount } from "../discounts/discount.model";
import { Plan } from "../plans/plan.model";
import {
  LeaguePlan,
  LeaguePlanChanges,
  NewLeaguePlan,
} from "./league-plan.model";

/** The catalogs are small: one page this size holds every active option */
const CATALOG_OPTIONS = 1000;

/**
 * Plans of a league (superadmin only; the backend authorizes them). Writes skip
 * the generic error notification: the dialogs report their own failures.
 */
@Service()
export class LeaguePlansApi {
  private readonly http = inject(HttpClient);
  private readonly settings = inject(SettingsService);

  private readonly ownErrors = {
    context: new HttpContext().set(SKIP_ERROR_NOTIFICATION, true),
  };

  private url(leagueId: number, path = ""): string {
    return this.settings.authApi(`/leagues/${leagueId}/plans${path}`);
  }

  /** Every plan of the league (not paginated) */
  list(leagueId: number) {
    return httpResource<LeaguePlan[]>(() => this.url(leagueId));
  }

  /** The plans that can be assigned: only the active ones */
  activePlans() {
    return httpResource<PaginatedResponse<Plan>>(() => ({
      url: this.settings.authApi("/plans"),
      params: { is_active: "true", per_page: CATALOG_OPTIONS },
    }));
  }

  /** The discounts that can be assigned: only the active ones */
  activeDiscounts() {
    return httpResource<PaginatedResponse<Discount>>(() => ({
      url: this.settings.authApi("/discounts"),
      params: { is_active: "true", per_page: CATALOG_OPTIONS },
    }));
  }

  create(leagueId: number, leaguePlan: NewLeaguePlan) {
    return this.http.post<LeaguePlan>(
      this.url(leagueId),
      leaguePlan,
      this.ownErrors,
    );
  }

  update(leagueId: number, id: number, changes: LeaguePlanChanges) {
    return this.http.put<LeaguePlan>(
      this.url(leagueId, `/${id}`),
      changes,
      this.ownErrors,
    );
  }

  remove(leagueId: number, id: number) {
    return this.http.delete<void>(this.url(leagueId, `/${id}`), this.ownErrors);
  }
}
