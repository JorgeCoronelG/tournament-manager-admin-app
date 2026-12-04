import { CurrencyPipe, LowerCasePipe } from "@angular/common";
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
import { MatProgressBarModule } from "@angular/material/progress-bar";
import { MatSelectModule } from "@angular/material/select";
import {
  disabled,
  form,
  FormField,
  max,
  min,
  required,
  validate,
  ValidationError,
} from "@angular/forms/signals";
import { TranslocoPipe, TranslocoService } from "@jsverse/transloco";
import { resourceValue } from "../../../core/http/resource-value";
import { discountDuration } from "../../discounts/discount-duration";
import { discountedPrice } from "../../discounts/discounted-price";
import { FieldHelpComponent } from "../../../shared/field-help/field-help.component";
import { FormSubmitService } from "../../../shared/form-submit/form-submit.service";
import { formUnchanged } from "../../../shared/form-unchanged/form-unchanged";
import {
  LeaguePlan,
  LEAGUE_PLAN_MAX_QUANTITY,
  LEAGUE_PLAN_MIN_QUANTITY,
} from "../league-plan.model";
import { LeaguePlansApi } from "../league-plans.api";

export interface LeaguePlanFormData {
  leagueId: number;
  leagueName: string;
  /** The league plan being edited; null when adding one */
  leaguePlan: LeaguePlan | null;
}

/** The select's value for "no discount": a null option would show as empty */
export const NO_DISCOUNT = 0;

interface LeaguePlanFormModel {
  plan_id: number | null;
  quantity: number | null;
  discount_id: number;
}

/**
 * Assigns a plan to a league, or changes the quantity and the discount of one of
 * its league plans.
 * Closes with the saved league plan.
 */
@Component({
  selector: "app-league-plan-form-dialog",
  templateUrl: "./league-plan-form-dialog.component.html",
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    CurrencyPipe,
    FieldHelpComponent,
    FormField,
    LowerCasePipe,
    MatButtonModule,
    MatDialogModule,
    MatFormFieldModule,
    MatIconModule,
    MatInputModule,
    MatProgressBarModule,
    MatSelectModule,
    TranslocoPipe,
  ],
})
export class LeaguePlanFormDialogComponent {
  private readonly api = inject(LeaguePlansApi);
  private readonly dialogRef =
    inject<MatDialogRef<LeaguePlanFormDialogComponent, LeaguePlan>>(
      MatDialogRef,
    );
  private readonly formSubmit = inject(FormSubmitService);
  private readonly transloco = inject(TranslocoService);
  private readonly data = inject<LeaguePlanFormData>(MAT_DIALOG_DATA);

  readonly leaguePlan = this.data.leaguePlan;
  readonly leagueName = this.data.leagueName;
  readonly occupied = this.leaguePlan?.occupied ?? 0;
  /** A league plan in use cannot hold fewer than the tournaments using it */
  readonly minQuantity = Math.max(LEAGUE_PLAN_MIN_QUANTITY, this.occupied);

  /** What the info icon of the quantity field explains */
  readonly quantityHelpKey = !this.leaguePlan
    ? "leaguePlans.form.quantityHint"
    : this.occupied > 0
      ? "leaguePlans.form.quantityHintInUse"
      : "leaguePlans.form.priceKept";

  /** Only needed when adding: an existing league plan keeps its plan */
  readonly plansResource = this.leaguePlan ? null : this.api.activePlans();
  readonly plans = computed(() =>
    this.plansResource ? (resourceValue(this.plansResource)?.data ?? []) : [],
  );

  /** The plan chosen in the select, to show its name and price */
  readonly selectedPlan = computed(() =>
    this.plans().find((plan) => plan.id === this.model().plan_id),
  );

  readonly noDiscount = NO_DISCOUNT;
  readonly duration = discountDuration;
  readonly discountsResource = this.api.activeDiscounts();

  /**
   * The active discounts. The one the league plan already has goes with its
   * agreed terms, even if it was deactivated later.
   */
  readonly discounts = computed(() => {
    const active = resourceValue(this.discountsResource)?.data ?? [];
    const current = this.leaguePlan?.discount;

    return current
      ? [current, ...active.filter(({ id }) => id !== current.id)]
      : active;
  });

  readonly selectedDiscount = computed(() =>
    this.discounts().find(({ id }) => id === this.model().discount_id),
  );

  /**
   * The "agreed price" box at the end: the monthly price and, with a discount,
   * what is paid while it lasts. Null until a plan is chosen.
   */
  readonly pricing = computed(() => {
    // An existing league plan keeps the price it was agreed with
    const price =
      this.leaguePlan?.monthly_price ?? this.selectedPlan()?.monthly_price;

    if (price === undefined) {
      return null;
    }

    const discount = this.selectedDiscount();

    if (!discount) {
      return { price, discount: null };
    }

    return { price, discount: discountedPrice(price, discount) };
  });

  /** Whole amounts without decimals */
  digits(amount: number): string {
    return amount % 1 ? "1.2-2" : "1.0-0";
  }

  /** Changing the discount of a league plan that already used it restarts the count */
  readonly restartsCount = computed(() => {
    const chosen = this.model().discount_id;

    return (
      (this.leaguePlan?.discount_uses ?? 0) > 0 &&
      chosen !== NO_DISCOUNT &&
      chosen !== (this.leaguePlan?.discount?.id ?? NO_DISCOUNT)
    );
  });

  /**
   * Another discount was chosen while tournaments use the league plan: it only
   * applies to the next one that starts with it
   */
  readonly appliesToNext = computed(() => {
    const chosen = this.model().discount_id;

    return (
      this.occupied > 0 &&
      chosen !== NO_DISCOUNT &&
      chosen !== (this.leaguePlan?.discount?.id ?? NO_DISCOUNT)
    );
  });

  /** The discount was taken off while tournaments use the league plan */
  readonly removesDiscount = computed(
    () =>
      this.occupied > 0 &&
      !!this.leaguePlan?.discount &&
      this.model().discount_id === NO_DISCOUNT,
  );

  /** And there is no free place for that next one, with the quantity typed */
  readonly noRoomForNext = computed(
    () => (this.model().quantity ?? 0) <= this.occupied,
  );

  /** What to say about the discount chosen: never more than one notice */
  readonly notice = computed(() => {
    if (this.restartsCount()) {
      return "restart";
    }

    if (this.removesDiscount()) {
      return "removed";
    }

    return this.appliesToNext() ? "next" : null;
  });

  /** A failure that belongs to no field (e.g. the plan was just deactivated) */
  readonly formError = signal("");

  private readonly model = signal<LeaguePlanFormModel>({
    plan_id: this.leaguePlan?.plan_id ?? null,
    quantity: this.leaguePlan?.quantity ?? 1,
    discount_id: this.leaguePlan?.discount?.id ?? NO_DISCOUNT,
  });

  /** Editing with the same values as when it opened: Save stays disabled */
  private readonly sameValues = formUnchanged(this.model);
  readonly unchanged = computed(
    () => this.leaguePlan !== null && this.sameValues(),
  );

  readonly leaguePlanForm = form(this.model, (leaguePlan) => {
    // An existing league plan keeps its plan: there is nothing to choose or check
    disabled(leaguePlan.plan_id, () => this.leaguePlan !== null);
    required(leaguePlan.plan_id);

    required(leaguePlan.quantity);
    min(leaguePlan.quantity, this.minQuantity);
    max(leaguePlan.quantity, LEAGUE_PLAN_MAX_QUANTITY);
    validate(leaguePlan.quantity, ({ value }) => {
      const quantity = value();

      return quantity !== null && !Number.isInteger(quantity)
        ? { kind: "integer" }
        : undefined;
    });
  });

  /** Server messages win over the text of the failed rule */
  errorText(errors: readonly ValidationError[]): string {
    const message = errors.find((error) => error.message)?.message;

    if (message) {
      return message;
    }

    switch (errors[0]?.kind) {
      case "integer":
        return this.transloco.translate("leaguePlans.form.integer");
      case "min":
        return this.transloco.translate(
          this.occupied > 0
            ? "leaguePlans.form.belowInUse"
            : "leaguePlans.form.min",
          { min: this.minQuantity },
        );
      case "max":
        return this.transloco.translate("leaguePlans.form.max");
      default:
        return this.transloco.translate("validation.required");
    }
  }

  save(): Promise<boolean> {
    this.formError.set("");

    return this.formSubmit.submit(this.leaguePlanForm, {
      errors: "form",
      onFormError: (message) => this.formError.set(message),
      send: () => {
        const { plan_id, quantity, discount_id } = this.model();
        // `required` already blocks empty values
        const changes = {
          quantity: quantity ?? 0,
          discount_id: discount_id === NO_DISCOUNT ? null : discount_id,
        };

        return this.leaguePlan
          ? this.api.update(this.data.leagueId, this.leaguePlan.id, changes)
          : this.api.create(this.data.leagueId, {
              plan_id: plan_id ?? 0,
              ...changes,
            });
      },
      onSuccess: (saved) => this.dialogRef.close(saved),
    });
  }
}
