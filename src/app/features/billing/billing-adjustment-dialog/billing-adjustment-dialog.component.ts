import { CurrencyPipe, formatCurrency } from "@angular/common";
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  LOCALE_ID,
  signal,
} from "@angular/core";
import { MatButtonModule } from "@angular/material/button";
import {
  MAT_DIALOG_DATA,
  MatDialog,
  MatDialogModule,
  MatDialogRef,
} from "@angular/material/dialog";
import { MatFormFieldModule } from "@angular/material/form-field";
import { MatIconModule } from "@angular/material/icon";
import { MatInputModule } from "@angular/material/input";
import { MatTooltipModule } from "@angular/material/tooltip";
import {
  form,
  FormField,
  maxLength,
  required,
  validate,
  ValidationError,
} from "@angular/forms/signals";
import { TranslocoPipe, TranslocoService } from "@jsverse/transloco";
import { firstValueFrom } from "rxjs";
import { SnackbarService } from "../../../core/snackbar/snackbar.service";
import { ConfirmDialogService } from "../../../shared/confirm-dialog/confirm-dialog.service";
import { resourceValue } from "../../../core/http/resource-value";
import { formUnchanged } from "../../../shared/form-unchanged/form-unchanged";
import { FormSubmitService } from "../../../shared/form-submit/form-submit.service";
import { discountDuration } from "../../discounts/discount-duration";
import { billingDate, billingDateTime } from "../billing-dates";
import { BillingChanges } from "../billing-changes";
import { BillingApi } from "../billing.api";
import { BillingPeriod } from "../billing.model";

export const REASON_MIN = 5;
export const REASON_MAX = 500;

/** The period to adjust, and where it belongs */
export interface BillingAdjustmentData {
  tournament: { id: number; name: string };
  leagueName: string;
  period: Pick<
    BillingPeriod,
    | "number"
    | "starts_on"
    | "ends_on"
    | "list_price"
    | "discount"
    | "amount"
    | "adjustment"
  > & { id: number };
}

const cents = (amount: number) => Math.round(amount * 100) / 100;

/** At most two decimals, without trusting floating point */
const hasTwoDecimals = (value: number) =>
  Number.isInteger(Number((value * 100).toFixed(6)));

/**
 * Replaces the discount of a saved period that is not paid with a percentage and
 * a reason; with an adjustment already, it edits it or takes it off. The change
 * is told to `BillingChanges`, so every open billing screen reads it again.
 */
@Component({
  selector: "app-billing-adjustment-dialog",
  templateUrl: "./billing-adjustment-dialog.component.html",
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    CurrencyPipe,
    FormField,
    MatButtonModule,
    MatDialogModule,
    MatFormFieldModule,
    MatIconModule,
    MatInputModule,
    MatTooltipModule,
    TranslocoPipe,
  ],
})
export class BillingAdjustmentDialogComponent {
  private readonly api = inject(BillingApi);
  private readonly changes = inject(BillingChanges);
  private readonly confirmDialog = inject(ConfirmDialogService);
  private readonly dialogRef =
    inject<MatDialogRef<BillingAdjustmentDialogComponent>>(MatDialogRef);
  private readonly formSubmit = inject(FormSubmitService);
  private readonly snackbar = inject(SnackbarService);
  private readonly transloco = inject(TranslocoService);
  private readonly locale = inject(LOCALE_ID);

  readonly data = inject<BillingAdjustmentData>(MAT_DIALOG_DATA);
  readonly period = this.data.period;
  readonly adjustment = this.period.adjustment ?? null;
  readonly reasonMax = REASON_MAX;
  readonly date = billingDate;
  readonly dateTime = billingDateTime;

  /** What the plan gave this period, before any adjustment */
  readonly planDiscount = this.adjustment
    ? this.adjustment.original.discount_percentage
    : (this.period.discount?.percentage ?? null);

  /** Only it tells how long the discount of the plan lasts, to name it */
  private readonly tournamentBilling =
    this.planDiscount !== null
      ? this.api.tournament(this.data.tournament.id)
      : null;

  /** A refusal that belongs to no field, e.g. the period was just paid */
  readonly serverError = signal<string | null>(null);
  readonly removing = signal(false);

  private readonly model = signal<{
    percentage: number | null;
    reason: string;
  }>({
    percentage: this.adjustment
      ? (this.period.discount?.percentage ?? 0)
      : null,
    reason: this.adjustment?.reason ?? "",
  });

  /** Editing an adjustment with the same values: Save stays disabled */
  readonly unchanged = this.adjustment
    ? formUnchanged(this.model)
    : signal(false);

  readonly adjustForm = form(this.model, (value) => {
    // `required` also marks each label with its asterisk; 0 counts as filled
    required(value.percentage);
    required(value.reason);
    validate(value.percentage, ({ value: percentage }) => {
      const typed = percentage();

      if (typed === null || Number.isNaN(typed)) {
        return undefined;
      }

      if (typed < 0 || typed > 100) {
        return { kind: "range" };
      }

      return hasTwoDecimals(typed) ? undefined : { kind: "decimals" };
    });
    validate(value.reason, ({ value: reason }) => {
      const length = reason().trim().length;

      // Only spaces is as empty as nothing
      if (length === 0) {
        return reason() ? { kind: "required" } : undefined;
      }

      return length < REASON_MIN ? { kind: "minLength" } : undefined;
    });
    maxLength(value.reason, REASON_MAX);
  });

  /** The percentage typed, only while it is one that can be saved */
  private readonly percentage = computed(() => {
    const typed = this.model().percentage;

    return typed !== null &&
      !Number.isNaN(typed) &&
      typed >= 0 &&
      typed <= 100 &&
      hasTwoDecimals(typed)
      ? typed
      : null;
  });

  /** The amounts the percentage typed would leave, as the backend computes them */
  readonly preview = computed(() => {
    const percentage = this.percentage();

    if (percentage === null) {
      return null;
    }

    const amount = cents(this.period.list_price * (1 - percentage / 100));

    return { amount, discount: cents(this.period.list_price - amount) };
  });

  readonly reasonLength = computed(() => this.model().reason.length);
  readonly typed = this.percentage;

  /** Server messages win over the generic text of the failed rule */
  errorText(errors: readonly ValidationError[]): string {
    const message = errors.find((error) => error.message)?.message;

    if (message) {
      return message;
    }

    switch (errors[0]?.kind) {
      case "range":
        return this.transloco.translate("billing.adjustment.range");
      case "decimals":
        return this.transloco.translate("billing.adjustment.decimals");
      case "minLength":
        return this.transloco.translate("validation.minLength", {
          min: REASON_MIN,
        });
      case "maxLength":
        return this.transloco.translate("validation.maxLength", {
          max: REASON_MAX,
        });
      default:
        return this.transloco.translate("validation.required");
    }
  }

  save(): Promise<boolean> {
    this.serverError.set(null);

    return this.formSubmit.submit(this.adjustForm, {
      errors: "form",
      onFormError: (message) => {
        this.serverError.set(message);
        // The period may have changed behind this dialog (e.g. it got paid)
        this.changes.notify();
      },
      send: () =>
        this.api.adjust(this.data.tournament.id, this.period.id, {
          // `validate` already blocks an empty percentage
          percentage: this.model().percentage ?? 0,
          reason: this.model().reason.trim(),
        }),
      onSuccess: () => {
        this.changes.notify();
        this.snackbar.notifySuccess("billing.adjustment.saved");
        this.dialogRef.close(true);
      },
    });
  }

  /** Tells what the period goes back to: the plan's discount or none */
  private confirmRemoval() {
    const money = (value: number) =>
      formatCurrency(value, this.locale, "$", undefined, "1.2-2");
    const to = this.adjustment?.original.amount ?? this.period.list_price;
    const amounts = { from: money(this.period.amount), to: money(to) };

    return this.confirmDialog.confirm({
      width: "480px",
      ...(to === 0 ? { warningKey: "billing.adjustment.zeroWarning" } : {}),
      ...(this.planDiscount === null
        ? { key: "billing.adjustment.remove", params: amounts }
        : {
            key: "billing.adjustment.removeToPlan",
            params: { ...amounts, discount: this.planDiscountText() },
          }),
    });
  }

  /** "20% el primer mes"; only the percentage if the duration is unknown */
  planDiscountText(): string {
    const discount = this.tournamentBilling
      ? resourceValue(this.tournamentBilling)?.discount
      : null;
    const percentage = `${this.planDiscount}%`;

    if (!discount || discount.percentage !== this.planDiscount) {
      return percentage;
    }

    const { key, params } = discountDuration(discount);

    return `${percentage} ${this.transloco.translate(key, params)}`;
  }

  async remove(): Promise<void> {
    const confirmed = await firstValueFrom(this.confirmRemoval());

    if (!confirmed) {
      return;
    }

    this.serverError.set(null);
    this.removing.set(true);

    try {
      await firstValueFrom(
        this.api.removeAdjustment(this.data.tournament.id, this.period.id),
      );
      this.changes.notify();
      this.snackbar.notifySuccess("billing.adjustment.removed");
      this.dialogRef.close(true);
    } catch (error) {
      this.serverError.set(this.snackbar.failureText(error));
      this.changes.notify();
    } finally {
      this.removing.set(false);
    }
  }
}

export function openBillingAdjustment(
  dialog: MatDialog,
  data: BillingAdjustmentData,
): void {
  dialog.open<BillingAdjustmentDialogComponent, BillingAdjustmentData>(
    BillingAdjustmentDialogComponent,
    { data, width: "520px", maxWidth: "95vw", autoFocus: "dialog" },
  );
}
