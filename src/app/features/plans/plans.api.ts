import { HttpClient, HttpContext } from "@angular/common/http";
import { inject, Service, Signal } from "@angular/core";
import { SKIP_ERROR_NOTIFICATION } from "../../core/http/error.interceptor";
import { paginatedResource } from "../../core/http/paginated-resource";
import { SettingsService } from "../../core/settings/settings.service";
import { NewPlan, Plan, PlanChanges, PlansQuery } from "./plan.model";

/**
 * Plans catalog (superadmin only; the backend authorizes it). Plans are never
 * deleted, only deactivated. Writes skip the generic error notification: the
 * form maps 422 errors to its fields and reports the rest itself.
 */
@Service()
export class PlansApi {
  private readonly http = inject(HttpClient);
  private readonly settings = inject(SettingsService);

  private readonly ownErrors = {
    context: new HttpContext().set(SKIP_ERROR_NOTIFICATION, true),
  };

  private url(path = ""): string {
    return this.settings.authApi(`/plans${path}`);
  }

  /** A page of plans, in the backend's order. Empty filters are not sent. */
  list(query: Signal<PlansQuery>) {
    return paginatedResource<Plan, PlansQuery>(
      () => this.url(),
      query,
      ({ search, status }) => ({
        ...(search ? { search } : {}),
        ...(status ? { is_active: String(status === "active") } : {}),
      }),
    );
  }

  create(plan: NewPlan) {
    return this.http.post<Plan>(this.url(), plan, this.ownErrors);
  }

  update(id: number, plan: PlanChanges) {
    return this.http.put<Plan>(this.url(`/${id}`), plan, this.ownErrors);
  }

  setStatus(id: number, isActive: boolean) {
    return this.http.patch<Plan>(
      this.url(`/${id}/status`),
      { is_active: isActive },
      this.ownErrors,
    );
  }

  /** A new active plan with the same terms; the backend names it "<name> (copia)" */
  duplicate(id: number) {
    return this.http.post<Plan>(
      this.url(`/${id}/duplicate`),
      {},
      this.ownErrors,
    );
  }
}
