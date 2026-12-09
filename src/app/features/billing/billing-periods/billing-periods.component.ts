import { CurrencyPipe, NgTemplateOutlet } from "@angular/common";
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  input,
  output,
} from "@angular/core";
import { MatButtonModule } from "@angular/material/button";
import { MatCheckboxModule } from "@angular/material/checkbox";
import { MatIconModule } from "@angular/material/icon";
import { MatSortModule, Sort } from "@angular/material/sort";
import { MatTableModule } from "@angular/material/table";
import { MatTooltipModule } from "@angular/material/tooltip";
import { TranslocoPipe } from "@jsverse/transloco";
import { ScrollFadeComponent } from "../../../shared/scroll-fade/scroll-fade.component";
import { discountDuration } from "../../discounts/discount-duration";
import { billingDate, billingDateTime } from "../billing-dates";
import { OVERDUE_CLASSES, PAYMENT_STATUS_CLASSES } from "../payment-status";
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
    MatCheckboxModule,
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
  /** A league reads its own billing: nothing to select, pay or adjust */
  readonly readOnly = input(false);
  /** Ids of the periods chosen to be paid together */
  readonly selected = input<ReadonlySet<number>>(new Set());
  readonly selectionToggle = output<number>();
  readonly selectionAll = output<void>();
  readonly pay = output<BillingPeriodItem>();
  readonly undoPay = output<BillingPeriodItem>();
  /** The order of the month; the other variants cannot be sorted */
  readonly sort = input<Sort>({ active: "", direction: "" });
  readonly sortChange = output<Sort>();

  readonly sortable = computed(() => this.variant() === "month");

  readonly date = billingDate;
  /**
   * A tint painted over the cells, not instead of their background: the sticky
   * actions cell stays opaque
   */
  readonly SELECTED_ROW =
    "[&>td]:bg-[linear-gradient(theme(colors.primary.600/0.12),theme(colors.primary.600/0.12))]";
  readonly SELECTED_CARD = "border-primary-600 bg-primary-600/10";
  readonly dateTime = billingDateTime;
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

  /** Where a period is adjusted and paid: the superadmin's month and detail */
  private readonly adjustable = computed(
    () =>
      !this.readOnly() &&
      (this.variant() === "month" || this.variant() === "tournament"),
  );
  /** The reason of an adjustment is told in the detail, not in the table */
  readonly showReason = computed(
    () => this.variant() === "tournament" && !this.readOnly(),
  );

  /** Saved and not paid: pending or without charge */
  canAdjust(period: BillingPeriodItem): boolean {
    return (
      this.adjustable() &&
      period.id !== undefined &&
      (period.payment_status === "pending" ||
        period.payment_status === "no_charge")
    );
  }

  canPay(period: BillingPeriodItem): boolean {
    return (
      this.adjustable() &&
      period.id !== undefined &&
      period.payment_status === "pending"
    );
  }

  canUndo(period: BillingPeriodItem): boolean {
    return (
      this.adjustable() &&
      period.id !== undefined &&
      period.payment_status === "paid"
    );
  }

  /** The detail only gets the column when some period has an action */
  readonly anyAction = computed(() =>
    this.periods().some((p) => this.canAdjust(p) || this.canUndo(p)),
  );

  /** The pending periods on screen, the ones the header checkbox takes */
  private readonly payable = computed(() =>
    this.variant() === "month"
      ? this.periods().filter((p) => this.canPay(p))
      : [],
  );
  readonly selectable = computed(() => this.payable().length > 0);
  readonly allSelected = computed(
    () =>
      this.selectable() &&
      this.payable().every((p) => this.selected().has(p.id as number)),
  );
  readonly someSelected = computed(
    () =>
      !this.allSelected() &&
      this.payable().some((p) => this.selected().has(p.id as number)),
  );

  isSelected(period: BillingPeriodItem): boolean {
    return period.id !== undefined && this.selected().has(period.id);
  }

  paidOn(period: BillingPeriodItem): string | null {
    return period.payment?.paid_on ?? period.paid_on ?? null;
  }

  /** In the detail of a tournament: when a pending period blocks it */
  blocking(period: BillingPeriodItem): { key: string; date: string } | null {
    return this.variant() === "tournament" &&
      period.payment_status === "pending" &&
      period.blocked_from
      ? {
          key: period.overdue
            ? "billingAccess.expiredOn"
            : "billingAccess.blocksOn",
          date: billingDate(period.blocked_from),
        }
      : null;
  }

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
          period.discount?.duration_type === "months" ||
          period.discount?.manual ||
          period.adjustment,
      ),
  );

  readonly columns = computed(() => [
    ...(this.selectable() ? ["select"] : []),
    ...(this.openable() && !this.readOnly() ? ["league"] : []),
    ...(this.withTournament() ? ["tournament", "plan"] : []),
    "period",
    "list_price",
    ...(this.showDiscount() ? ["discount"] : []),
    "amount",
    ...(this.variant() === "upcoming" || this.forLeague() ? [] : ["status"]),
    ...(this.openable() || this.anyAction() ? ["actions"] : []),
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

    if (period.overdue) {
      return { key: "billing.paymentStatus.overdue", class: OVERDUE_CLASSES };
    }

    // A saved period tells its payment; the one still to start, that it is not yet
    if (period.payment_status && period.status !== "upcoming") {
      return {
        key: `billing.paymentStatus.${period.payment_status}`,
        class: PAYMENT_STATUS_CLASSES[period.payment_status],
      };
    }

    return this.variant() === "month"
      ? null
      : {
          key: `billing.status.${period.status}`,
          class: period.status === "started" ? BLUE : GRAY,
        };
  }

  open(period: BillingPeriodItem): void {
    // Only the rows that carry their tournament offer it
    this.view.emit(period as UpcomingCharge);
  }
}
