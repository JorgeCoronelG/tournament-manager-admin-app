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
import { MatIconModule } from "@angular/material/icon";
import { form } from "@angular/forms/signals";
import { TranslocoPipe, TranslocoService } from "@jsverse/transloco";
import { FormSubmitService } from "../../../shared/form-submit/form-submit.service";
import { formUnchanged } from "../../../shared/form-unchanged/form-unchanged";
import { formatDate } from "../../tournaments/tournament.model";
import { SanctionFieldsComponent } from "../sanction-fields/sanction-fields.component";
import {
  sanctionBody,
  SanctionFormModel,
  sanctionRules,
} from "../sanction-form";
import { Sanction } from "../sanction.model";
import { SanctionsApi } from "../sanctions.api";

export interface SanctionDialogData {
  tournamentId: number;
  sanction: Sanction;
}

/** Changes how long an active sanction lasts and its reason. Closes with `true` once saved. */
@Component({
  selector: "app-sanction-edit-dialog",
  templateUrl: "./sanction-edit-dialog.component.html",
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    MatButtonModule,
    MatDialogModule,
    MatIconModule,
    SanctionFieldsComponent,
    TranslocoPipe,
  ],
})
export class SanctionEditDialogComponent {
  private readonly api = inject(SanctionsApi);
  private readonly dialogRef =
    inject<MatDialogRef<SanctionEditDialogComponent, boolean>>(MatDialogRef);
  private readonly formSubmit = inject(FormSubmitService);
  private readonly transloco = inject(TranslocoService);

  private readonly data = inject<SanctionDialogData>(MAT_DIALOG_DATA);
  readonly sanction = this.data.sanction;

  /** Matches served count only while it is by matches */
  readonly served =
    this.sanction.duration_type === "matches"
      ? this.sanction.matches_served
      : 0;

  /** By months it keeps its start; changing to months starts today */
  readonly startsOn = this.sanction.is_waiting
    ? null
    : this.sanction.duration_type === "months"
      ? this.sanction.starts_on
      : formatDate(new Date());

  /** "Halcones · Decisión de la liga · Jornada 2" */
  readonly detail = [
    this.sanction.team_name,
    this.transloco.translate(`sanctions.origin.${this.sanction.origin}`),
    this.sanction.match?.label,
  ]
    .filter(Boolean)
    .join(" · ");

  private readonly model = signal<SanctionFormModel>({
    duration_type: this.sanction.duration_type,
    matches: this.sanction.matches ?? Math.max(1, this.served),
    months: this.sanction.months ?? 1,
    reason: this.sanction.reason,
  });
  readonly unchanged = formUnchanged(this.model);

  /** A refusal that belongs to no field */
  readonly serverError = signal<string | null>(null);

  readonly sanctionForm = form(this.model, (path) =>
    sanctionRules(path, this.served),
  );

  save(): Promise<boolean> {
    this.serverError.set(null);

    return this.formSubmit.submit(this.sanctionForm, {
      errors: "form",
      onFormError: (message) => this.serverError.set(message),
      send: () =>
        this.api.update(
          this.data.tournamentId,
          this.sanction.id,
          sanctionBody(this.model()),
        ),
      onSuccess: () => this.dialogRef.close(true),
    });
  }
}
