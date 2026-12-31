import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
} from "@angular/core";
import { MatButtonModule } from "@angular/material/button";
import { MatFormFieldModule } from "@angular/material/form-field";
import { MatIconModule } from "@angular/material/icon";
import { MatInputModule } from "@angular/material/input";
import { MatRadioModule } from "@angular/material/radio";
import { MatTooltipModule } from "@angular/material/tooltip";
import { FieldTree, FormField, ValidationError } from "@angular/forms/signals";
import { TranslocoPipe, TranslocoService } from "@jsverse/transloco";
import { billingDate } from "../../billing/billing-dates";
import { SanctionFormModel } from "../sanction-form";
import {
  addMonths,
  MAX_SANCTION_AMOUNT,
  MAX_SANCTION_REASON,
  SANCTION_DURATIONS,
  SanctionDuration,
} from "../sanction.model";

/** How long the player is suspended and why: the same when sanctioning and when editing */
@Component({
  selector: "app-sanction-fields",
  templateUrl: "./sanction-fields.component.html",
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: "flex flex-col gap-2" },
  imports: [
    FormField,
    MatButtonModule,
    MatFormFieldModule,
    MatIconModule,
    MatInputModule,
    MatRadioModule,
    MatTooltipModule,
    TranslocoPipe,
  ],
})
export class SanctionFieldsComponent {
  private readonly transloco = inject(TranslocoService);

  readonly form = input.required<FieldTree<SanctionFormModel>>();
  /** Matches already served */
  readonly served = input(0);
  /** Y-m-d the months count from; null when it waits for another sanction */
  readonly startsOn = input.required<string | null>();

  protected readonly durations = SANCTION_DURATIONS;

  protected readonly type = computed(() => this.form().duration_type().value());

  /** "Hasta el 13 feb 2027" */
  protected readonly until = computed(() => {
    const start = this.startsOn();
    const months = this.form().months();

    return start && months.valid() && months.value()
      ? this.transloco.translate("sanctions.until", {
          date: billingDate(addMonths(start, months.value() as number)),
        })
      : "";
  });

  protected readonly matchesHint = computed(() => {
    const served = this.served();
    const hint = this.transloco.translate("sanctions.form.matchesHint");

    return served
      ? `${this.transloco.translate(
          served === 1
            ? "sanctions.form.servedHint.one"
            : "sanctions.form.servedHint.other",
          { count: served },
        )} ${hint}`
      : hint;
  });

  protected setType(type: SanctionDuration): void {
    this.form().duration_type().value.set(type);
  }

  /** Server messages win over the generic text of the failed rule */
  protected errorText(errors: readonly ValidationError[]): string {
    const message = errors.find((error) => error.message)?.message;

    if (message) {
      return message;
    }

    switch (errors[0]?.kind) {
      case "served":
        return this.transloco.translate(
          this.served() === 1
            ? "sanctions.form.servedError.one"
            : "sanctions.form.servedError.other",
          { count: this.served() },
        );
      case "positiveInteger":
        return this.transloco.translate("sanctions.form.positiveInteger");
      case "amountMax":
        return this.transloco.translate("sanctions.form.amountMax", {
          max: MAX_SANCTION_AMOUNT,
        });
      case "maxLength":
        return this.transloco.translate("validation.maxLength", {
          max: MAX_SANCTION_REASON,
        });
      default:
        return this.transloco.translate("validation.required");
    }
  }
}
