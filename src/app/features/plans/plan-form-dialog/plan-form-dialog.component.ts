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
  Plan,
  PLAN_MAX_PRICE,
  PLAN_MAX_TEAMS,
  PLAN_MIN_TEAMS,
  PLAN_NAME_MAX,
} from "../plan.model";
import { PlansApi } from "../plans.api";

interface PlanFormModel {
  name: string;
  max_teams: number | null;
  monthly_price: number | null;
}

/** What the dialog closes with: the saved plan, or the wish to duplicate it */
export type PlanFormResult =
  { action: "saved"; plan: Plan } | { action: "duplicate" };

/**
 * Creates a plan, or edits the one passed as dialog data. A plan in use only
 * lets its name change and offers to duplicate it instead.
 */
@Component({
  selector: "app-plan-form-dialog",
  templateUrl: "./plan-form-dialog.component.html",
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    FormField,
    MatButtonModule,
    MatDialogModule,
    MatFormFieldModule,
    MatIconModule,
    MatInputModule,
    TranslocoPipe,
  ],
})
export class PlanFormDialogComponent {
  private readonly api = inject(PlansApi);
  private readonly dialogRef =
    inject<MatDialogRef<PlanFormDialogComponent, PlanFormResult>>(MatDialogRef);
  private readonly formSubmit = inject(FormSubmitService);
  private readonly transloco = inject(TranslocoService);

  /** The plan being edited; null when creating */
  readonly plan = inject<Plan | null>(MAT_DIALOG_DATA, { optional: true });

  readonly inUse = this.plan?.in_use ?? false;

  private readonly model = signal<PlanFormModel>({
    name: this.plan?.name ?? "",
    max_teams: this.plan?.max_teams ?? null,
    monthly_price: this.plan?.monthly_price ?? null,
  });

  /** Editing with the same values as when it opened: Save stays disabled */
  private readonly sameValues = formUnchanged(this.model);
  readonly unchanged = computed(() => this.plan !== null && this.sameValues());

  readonly planForm = form(this.model, (plan) => {
    required(plan.name);
    maxLength(plan.name, PLAN_NAME_MAX);

    disabled(plan.max_teams, () => this.inUse);
    required(plan.max_teams);
    min(plan.max_teams, PLAN_MIN_TEAMS);
    max(plan.max_teams, PLAN_MAX_TEAMS);
    validate(plan.max_teams, ({ value }) => {
      const teams = value();

      return teams !== null && !Number.isInteger(teams)
        ? { kind: "integer" }
        : undefined;
    });

    disabled(plan.monthly_price, () => this.inUse);
    required(plan.monthly_price);
    min(plan.monthly_price, 0);
    max(plan.monthly_price, PLAN_MAX_PRICE);
    validate(plan.monthly_price, ({ value }) => {
      const price = value();

      return price !== null && Number(price.toFixed(2)) !== price
        ? { kind: "decimals" }
        : undefined;
    });
  });

  /** Server messages (e.g. a repeated name) win over the text of the failed rule */
  errorText(
    errors: readonly ValidationError[],
    rangeKey = "plans.form.outOfRange",
  ): string {
    const message = errors.find((error) => error.message)?.message;

    if (message) {
      return message;
    }

    switch (errors[0]?.kind) {
      case "maxLength":
        return this.transloco.translate("validation.maxLength", {
          max: PLAN_NAME_MAX,
        });
      case "integer":
        return this.transloco.translate("plans.form.integer");
      case "decimals":
        return this.transloco.translate("plans.form.decimals");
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
    return this.formSubmit.submit(this.planForm, {
      errors: "form",
      send: () => {
        const { name, max_teams, monthly_price } = this.model();
        const trimmed = name.trim();
        // `required` already blocks empty numbers
        const terms = {
          max_teams: max_teams ?? 0,
          monthly_price: monthly_price ?? 0,
        };

        if (!this.plan) {
          return this.api.create({ name: trimmed, ...terms });
        }

        return this.api.update(
          this.plan.id,
          this.inUse ? { name: trimmed } : { name: trimmed, ...terms },
        );
      },
      onSuccess: (plan) => this.dialogRef.close({ action: "saved", plan }),
    });
  }
}
