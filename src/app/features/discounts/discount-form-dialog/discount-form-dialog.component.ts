import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  signal,
} from "@angular/core";
import { MatButtonModule } from "@angular/material/button";
import {
  MAT_DIALOG_DATA,
  MatDialogModule,
  MatDialogRef,
} from "@angular/material/dialog";
import { MatFormFieldModule } from "@angular/material/form-field";
import { MatIconModule } from "@angular/material/icon";
import { MatInputModule } from "@angular/material/input";
import { MatSelectModule } from "@angular/material/select";
import {
  disabled,
  form,
  FormField,
  max,
  maxLength,
  min,
  required,
  validate,
  ValidationError,
} from "@angular/forms/signals";
import { TranslocoPipe, TranslocoService } from "@jsverse/transloco";
import { FormSubmitService } from "../../../shared/form-submit/form-submit.service";
import { formUnchanged } from "../../../shared/form-unchanged/form-unchanged";
import {
  Discount,
  DISCOUNT_MAX_MONTHS,
  DISCOUNT_MAX_PERCENTAGE,
  DISCOUNT_MIN_MONTHS,
  DISCOUNT_MIN_PERCENTAGE,
  DISCOUNT_NAME_MAX,
  DiscountDurationType,
  NewDiscount,
} from "../discount.model";
import { DiscountsApi } from "../discounts.api";

interface DiscountFormModel {
  name: string;
  percentage: number | null;
  duration_type: DiscountDurationType;
  duration_months: number | null;
}

/** What the dialog closes with: the saved discount, or the wish to duplicate it */
export type DiscountFormResult =
  { action: "saved"; discount: Discount } | { action: "duplicate" };

/**
 * Creates a discount, or edits the one passed as dialog data. A discount in use
 * only lets its name change and offers to duplicate it instead.
 */
@Component({
  selector: "app-discount-form-dialog",
  templateUrl: "./discount-form-dialog.component.html",
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    FormField,
    MatButtonModule,
    MatDialogModule,
    MatFormFieldModule,
    MatIconModule,
    MatInputModule,
    MatSelectModule,
    TranslocoPipe,
  ],
})
export class DiscountFormDialogComponent {
  private readonly api = inject(DiscountsApi);
  private readonly dialogRef =
    inject<MatDialogRef<DiscountFormDialogComponent, DiscountFormResult>>(
      MatDialogRef,
    );
  private readonly formSubmit = inject(FormSubmitService);
  private readonly transloco = inject(TranslocoService);

  /** The discount being edited; null when creating */
  readonly discount = inject<Discount | null>(MAT_DIALOG_DATA, {
    optional: true,
  });

  readonly inUse = this.discount?.in_use ?? false;

  private readonly model = signal<DiscountFormModel>({
    name: this.discount?.name ?? "",
    percentage: this.discount?.percentage ?? null,
    duration_type: this.discount?.duration_type ?? "months",
    duration_months: this.discount?.duration_months ?? null,
  });

  readonly byMonths = computed(() => this.model().duration_type === "months");

  /** Editing with the same values as when it opened: Save stays disabled */
  private readonly sameValues = formUnchanged(this.model);
  readonly unchanged = computed(
    () => this.discount !== null && this.sameValues(),
  );

  readonly discountForm = form(this.model, (discount) => {
    required(discount.name);
    maxLength(discount.name, DISCOUNT_NAME_MAX);

    disabled(discount.percentage, () => this.inUse);
    required(discount.percentage);
    min(discount.percentage, DISCOUNT_MIN_PERCENTAGE);
    max(discount.percentage, DISCOUNT_MAX_PERCENTAGE);
    validate(discount.percentage, ({ value }) => {
      const percentage = value();

      return percentage !== null && Number(percentage.toFixed(2)) !== percentage
        ? { kind: "decimals" }
        : undefined;
    });

    disabled(discount.duration_type, () => this.inUse);

    // Disabled fields are not validated: the months only count for `months`
    disabled(
      discount.duration_months,
      ({ valueOf }) =>
        this.inUse || valueOf(discount.duration_type) !== "months",
    );
    required(discount.duration_months);
    min(discount.duration_months, DISCOUNT_MIN_MONTHS);
    max(discount.duration_months, DISCOUNT_MAX_MONTHS);
    validate(discount.duration_months, ({ value }) => {
      const months = value();

      return months !== null && !Number.isInteger(months)
        ? { kind: "integer" }
        : undefined;
    });
  });

  /** Server messages (e.g. a repeated name) win over the text of the failed rule */
  errorText(
    errors: readonly ValidationError[],
    rangeKey = "discounts.form.percentageOutOfRange",
  ): string {
    const message = errors.find((error) => error.message)?.message;

    if (message) {
      return message;
    }

    switch (errors[0]?.kind) {
      case "maxLength":
        return this.transloco.translate("validation.maxLength", {
          max: DISCOUNT_NAME_MAX,
        });
      case "integer":
        return this.transloco.translate("discounts.form.integer");
      case "decimals":
        return this.transloco.translate("discounts.form.decimals");
      case "min":
      case "max":
        return this.transloco.translate(rangeKey);
      default:
        return this.transloco.translate("validation.required");
    }
  }

  duplicate(): void {
    this.dialogRef.close({ action: "duplicate" });
  }

  save(): Promise<boolean> {
    return this.formSubmit.submit(this.discountForm, {
      errors: "form",
      send: () => {
        const { name, percentage, duration_type, duration_months } =
          this.model();
        const trimmed = name.trim();
        // `required` already blocks empty numbers
        const body: NewDiscount = {
          name: trimmed,
          percentage: percentage ?? 0,
          duration_type,
          ...(duration_type === "months"
            ? { duration_months: duration_months ?? 0 }
            : {}),
        };

        if (!this.discount) {
          return this.api.create(body);
        }

        return this.api.update(
          this.discount.id,
          this.inUse ? { name: trimmed } : body,
        );
      },
      onSuccess: (discount) =>
        this.dialogRef.close({ action: "saved", discount }),
    });
  }
}
