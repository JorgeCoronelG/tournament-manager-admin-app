import { CurrencyPipe, NgTemplateOutlet } from "@angular/common";
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  input,
  output,
} from "@angular/core";
import { MatButtonModule } from "@angular/material/button";
import { MatIconModule } from "@angular/material/icon";
import { MatSortModule, Sort } from "@angular/material/sort";
import { MatTableModule } from "@angular/material/table";
import { MatTooltipModule } from "@angular/material/tooltip";
import { TranslocoPipe } from "@jsverse/transloco";
import { ScrollFadeComponent } from "../../../shared/scroll-fade/scroll-fade.component";
import { discountDuration } from "../../discounts/discount-duration";
import { billingDate } from "../billing-dates";
import { PAYMENT_STATUS_CLASSES } from "../payment-status";
import {
  BillingPeriod,
  BillingRow,
  PeriodDiscount,
  UpcomingCharge,
} from "../billing.model";

const BLUE = "bg-blue-600/10 text-blue-800 dark:text-blue-400";
const GRAY = "bg-gray-500/10 text-gray-600 dark:text-gray-400";

/** A period to list; the dialog's ones go without league and tournament */
export type BillingPeriodItem = Omit<
  BillingPeriod,
  "status" | "payment_status"
> &
  Partial<
    Pick<BillingRow, "league" | "tournament" | "status" | "payment_status">
  > & { plan_name: string | null };

/**
 * `month` shows the payment status, `upcoming` the expected amount,
 * `tournament` (the dialog) whether each period started and `league` the next
 * charges as the league admin reads them: nothing to open, no payments
 */
export type BillingPeriodsVariant =
  "month" | "upcoming" | "tournament" | "league";

/**
 * Billing periods: a table, or one card each on phones. Outside the dialog
 * they show the league, the tournament and how to open it.
 */
@Component({
  selector: "app-billing-periods",
  templateUrl: "./billing-periods.component.html",
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: "block" },
  imports: [
    CurrencyPipe,
    MatButtonModule,
    MatIconModule,
    MatSortModule,
    MatTableModule,
    MatTooltipModule,
    NgTemplateOutlet,
    ScrollFadeComponent,
    TranslocoPipe,
  ],
})
export class BillingPeriodsComponent {
  readonly periods = input.required<BillingPeriodItem[]>();
  readonly variant = input<BillingPeriodsVariant>("tournament");
  readonly view = output<UpcomingCharge>();
  /** The superadmin replaces the discount of a saved period that is not paid */
  readonly adjust = output<BillingPeriodItem>();
  /** The order of the month; the other variants cannot be sorted */
  readonly sort = input<Sort>({ active: "", direction: "" });
  readonly sortChange = output<Sort>();

  readonly sortable = computed(() => this.variant() === "month");

  readonly date = billingDate;
  readonly ADJUSTED = "bg-violet-600/10 text-violet-800 dark:text-violet-300";

  /** "el primer mes", "todo el torneo"…; null when the duration is unknown */
  duration({ duration_type, duration_months }: PeriodDiscount) {
    return duration_type
      ? discountDuration({
          duration_type,
          duration_months: duration_months ?? null,
        })
      : null;
  }

  /** Where a period can be adjusted: the month and the tournament's detail */
  private readonly adjustable = computed(
    () => this.variant() === "month" || this.variant() === "tournament",
  );
  /** The reason of an adjustment is told in the detail, not in the table */
  readonly showReason = computed(() => this.variant() === "tournament");

  /** Saved and not paid: pending or without charge */
  canAdjust(period: BillingPeriodItem): boolean {
    return (
      this.adjustable() &&
      period.id !== undefined &&
      (period.payment_status === "pending" ||
        period.payment_status === "no_charge")
    );
  }

  /** The detail only gets the column when some period can be adjusted */
  readonly anyAdjustable = computed(
    () => this.adjustable() && this.periods().some((p) => this.canAdjust(p)),
  );

  readonly withTournament = computed(() => this.variant() !== "tournament");
  readonly forLeague = computed(() => this.variant() === "league");
  /** The superadmin's lists open the billing of the tournament */
  readonly openable = computed(
    () => this.withTournament() && !this.forLeague(),
  );
  readonly amountKey = computed(() =>
    this.variant() === "upcoming"
      ? "billing.fields.expectedAmount"
      : "billing.fields.amount",
  );

  /**
   * The dialog already tells the plan and the discount of the tournament above:
   * the discount only goes by period when it lasts some months
   */
  readonly showDiscount = computed(
    () =>
      this.withTournament() ||
      this.periods().some(
        (period) =>
          period.discount?.duration_type === "months" || period.adjustment,
      ),
  );

  readonly columns = computed(() => [
    ...(this.openable() ? ["league"] : []),
    ...(this.withTournament() ? ["tournament", "plan"] : []),
    "period",
    "list_price",
    ...(this.showDiscount() ? ["discount"] : []),
    "amount",
    ...(this.variant() === "upcoming" || this.forLeague() ? [] : ["status"]),
    ...(this.openable() || this.anyAdjustable() ? ["actions"] : []),
  ]);

  /** From four periods on, the dialog's table scrolls inside its own box */
  readonly maxHeight = computed(() =>
    !this.withTournament() && this.periods().length >= 4
      ? "sm:max-h-64"
      : "max-h-none",
  );

  /** The chip of a period: its payment in a month, its start in the dialog */
  stateOf(period: BillingPeriodItem): { key: string; class: string } | null {
    if (this.variant() === "upcoming" || this.forLeague()) {
      return null;
    }

    if (this.variant() === "month") {
      return period.payment_status
        ? {
            key: `billing.paymentStatus.${period.payment_status}`,
            class: PAYMENT_STATUS_CLASSES[period.payment_status],
          }
        : null;
    }

    return {
      key: `billing.status.${period.status}`,
      class: period.status === "started" ? BLUE : GRAY,
    };
  }

  open(period: BillingPeriodItem): void {
    // Only the rows that carry their tournament offer it
    this.view.emit(period as UpcomingCharge);
  }
}
