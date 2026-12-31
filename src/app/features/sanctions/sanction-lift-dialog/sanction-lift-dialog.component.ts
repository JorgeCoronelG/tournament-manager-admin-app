import {
  ChangeDetectionStrategy,
  Component,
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
  form,
  FormField,
  maxLength,
  required,
  validate,
  ValidationError,
} from "@angular/forms/signals";
import { TranslocoPipe, TranslocoService } from "@jsverse/transloco";
import { FormSubmitService } from "../../../shared/form-submit/form-submit.service";
import { SanctionDialogData } from "../sanction-edit-dialog/sanction-edit-dialog.component";
import { MAX_SANCTION_REASON } from "../sanction.model";
import { SanctionsApi } from "../sanctions.api";

/** Asks why a sanction ends before its time. Closes with `true` once lifted. */
@Component({
  selector: "app-sanction-lift-dialog",
  templateUrl: "./sanction-lift-dialog.component.html",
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
export class SanctionLiftDialogComponent {
  private readonly api = inject(SanctionsApi);
  private readonly dialogRef =
    inject<MatDialogRef<SanctionLiftDialogComponent, boolean>>(MatDialogRef);
  private readonly formSubmit = inject(FormSubmitService);
  private readonly transloco = inject(TranslocoService);

  private readonly data = inject<SanctionDialogData>(MAT_DIALOG_DATA);
  readonly sanction = this.data.sanction;

  /** What happens to the player depends on the other sanctions */
  readonly messageKey = this.sanction.is_waiting
    ? "sanctions.lift.waiting"
    : this.sanction.has_next
      ? "sanctions.lift.hasNext"
      : "sanctions.lift.canPlay";

  private readonly model = signal({ reason: "" });

  /** A refusal that belongs to no field */
  readonly serverError = signal<string | null>(null);

  readonly liftForm = form(this.model, (path) => {
    required(path.reason);
    validate(path.reason, ({ value }) =>
      value() && !value().trim() ? { kind: "required" } : undefined,
    );
    maxLength(path.reason, MAX_SANCTION_REASON);
  });

  /** Server messages win over the generic text of the failed rule */
  errorText(errors: readonly ValidationError[]): string {
    return (
      errors.find((error) => error.message)?.message ??
      (errors[0]?.kind === "maxLength"
        ? this.transloco.translate("validation.maxLength", {
            max: MAX_SANCTION_REASON,
          })
        : this.transloco.translate("validation.required"))
    );
  }

  save(): Promise<boolean> {
    this.serverError.set(null);

    return this.formSubmit.submit(this.liftForm, {
      errors: "form",
      onFormError: (message) => this.serverError.set(message),
      send: () =>
        this.api.lift(
          this.data.tournamentId,
          this.sanction.id,
          this.model().reason,
        ),
      onSuccess: () => this.dialogRef.close(true),
    });
  }
}
