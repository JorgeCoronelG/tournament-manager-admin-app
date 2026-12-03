import { CurrencyPipe } from "@angular/common";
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

interface LeaguePlanFormModel {
  plan_id: number | null;
  quantity: number | null;
}

/**
 * Assigns a plan to a league, or changes the quantity of one of its league plans.
 * Closes with the saved league plan.
 */
@Component({
  selector: "app-league-plan-form-dialog",
  templateUrl: "./league-plan-form-dialog.component.html",
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    CurrencyPipe,
    FormField,
    MatButtonModule,
    MatDialogModule,
    MatFormFieldModule,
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

  /** Only needed when adding: an existing league plan keeps its plan */
  readonly plansResource = this.leaguePlan ? null : this.api.activePlans();
  readonly plans = computed(() =>
    this.plansResource ? (resourceValue(this.plansResource)?.data ?? []) : [],
  );

  /** The plan chosen in the select, to show its name and price */
  readonly selectedPlan = computed(() =>
    this.plans().find((plan) => plan.id === this.model().plan_id),
  );

  /** A failure that belongs to no field (e.g. the plan was just deactivated) */
  readonly formError = signal("");

  private readonly model = signal<LeaguePlanFormModel>({
    plan_id: this.leaguePlan?.plan_id ?? null,
    quantity: this.leaguePlan?.quantity ?? 1,
  });

  /** Editing with the same quantity as when it opened: Save stays disabled */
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

  /** Under the quantity field while it has no error */
  quantityHint(): string {
    if (!this.leaguePlan) {
      return this.transloco.translate("leaguePlans.form.quantityHint");
    }

    const kept = this.transloco.translate("leaguePlans.form.priceKept");

    return this.occupied > 0
      ? `${this.transloco.translate("leaguePlans.form.minInUse", { min: this.occupied })} ${kept}`
      : kept;
  }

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
        const { plan_id, quantity } = this.model();
        // `required` already blocks empty values
        const amount = quantity ?? 0;

        return this.leaguePlan
          ? this.api.update(this.data.leagueId, this.leaguePlan.id, amount)
          : this.api.create(this.data.leagueId, {
              plan_id: plan_id ?? 0,
              quantity: amount,
            });
      },
      onSuccess: (saved) => this.dialogRef.close(saved),
    });
  }
}
