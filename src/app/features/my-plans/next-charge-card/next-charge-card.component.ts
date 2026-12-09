import { CurrencyPipe } from "@angular/common";
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
} from "@angular/core";
import { MatButtonModule } from "@angular/material/button";
import { MatIconModule } from "@angular/material/icon";
import { MatProgressBarModule } from "@angular/material/progress-bar";
import { RouterLink } from "@angular/router";
import { TranslocoPipe } from "@jsverse/transloco";
import { resourceValue } from "../../../core/http/resource-value";
import { MyBillingApi } from "../../my-billing/my-billing.api";

/** What the active league is expected to pay next, with a way to the detail */
@Component({
  selector: "app-next-charge-card",
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    CurrencyPipe,
    MatButtonModule,
    MatIconModule,
    MatProgressBarModule,
    RouterLink,
    TranslocoPipe,
  ],
  host: {
    class:
      "block overflow-hidden rounded border-0 border-l-4 border-solid border-primary-600 bg-foreground shadow",
  },
  template: `
    <mat-progress-bar
      [class.invisible]="!resource.isLoading()"
      mode="indeterminate"
    />
    <div
      class="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 px-4 pb-4 pt-3"
    >
      <div class="min-w-0">
        <span class="block text-sm text-secondary">
          {{ "myPlans.nextCharge" | transloco }}
        </span>
        @if (resource.error()) {
          <span class="block text-sm" role="alert">
            {{ "myBilling.error" | transloco }}
          </span>
        } @else {
          <span class="block text-2xl font-semibold">
            {{ (total() | currency: "MXN" : "symbol-narrow") ?? "—" }}
          </span>
          @if (charged() !== undefined) {
            <span class="block text-sm text-secondary">
              {{
                (charged() === 1 ? "myPlans.chargedOne" : "myPlans.chargedMany")
                  | transloco: { count: charged() }
              }}
            </span>
          }
        }
      </div>

      @if (resource.error()) {
        <button (click)="resource.reload()" mat-stroked-button type="button">
          {{ "common.retry" | transloco }}
        </button>
      } @else {
        <a
          class="text-primary-600 dark:text-primary-400"
          mat-button
          routerLink="/dashboard/mi-facturacion/proximos-cobros"
        >
          {{ "myPlans.seeUpcoming" | transloco }}
          <mat-icon iconPositionEnd svgIcon="mat:arrow_forward" />
        </a>
      }
    </div>
  `,
})
export class NextChargeCardComponent {
  readonly resource = inject(MyBillingApi).upcoming();
  private readonly upcoming = computed(() => resourceValue(this.resource));
  readonly total = computed(() => this.upcoming()?.totals.total_amount);
  /** Tournaments that will pay something: a full discount does not count */
  readonly charged = computed(
    () => this.upcoming()?.data.filter((charge) => charge.amount > 0).length,
  );
}
