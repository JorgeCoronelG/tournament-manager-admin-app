import { HttpClient, HttpContext } from "@angular/common/http";
import { inject, Service, Signal } from "@angular/core";
import { SKIP_ERROR_NOTIFICATION } from "../../core/http/error.interceptor";
import { paginatedResource } from "../../core/http/paginated-resource";
import { SettingsService } from "../../core/settings/settings.service";
import {
  Discount,
  DiscountChanges,
  DiscountsQuery,
  NewDiscount,
} from "./discount.model";

/**
 * Discounts catalog (superadmin only; the backend authorizes it). Discounts are never
 * deleted, only deactivated. Writes skip the generic error notification: the
 * form maps 422 errors to its fields and reports the rest itself.
 */
@Service()
export class DiscountsApi {
  private readonly http = inject(HttpClient);
  private readonly settings = inject(SettingsService);

  private readonly ownErrors = {
    context: new HttpContext().set(SKIP_ERROR_NOTIFICATION, true),
  };

  private url(path = ""): string {
    return this.settings.authApi(`/discounts${path}`);
  }

  /** A page of discounts, in the backend's order. Empty filters are not sent. */
  list(query: Signal<DiscountsQuery>) {
    return paginatedResource<Discount, DiscountsQuery>(
      () => this.url(),
      query,
      ({ search, status }) => ({
        ...(search ? { search } : {}),
        ...(status ? { is_active: String(status === "active") } : {}),
      }),
    );
  }

  create(discount: NewDiscount) {
    return this.http.post<Discount>(this.url(), discount, this.ownErrors);
  }

  update(id: number, discount: DiscountChanges) {
    return this.http.put<Discount>(
      this.url(`/${id}`),
      discount,
      this.ownErrors,
    );
  }

  setStatus(id: number, isActive: boolean) {
    return this.http.patch<Discount>(
      this.url(`/${id}/status`),
      { is_active: isActive },
      this.ownErrors,
    );
  }

  /** A new active discount with the same terms; the backend names it "<name> (copia)" */
  duplicate(id: number) {
    return this.http.post<Discount>(
      this.url(`/${id}/duplicate`),
      {},
      this.ownErrors,
    );
  }
}
