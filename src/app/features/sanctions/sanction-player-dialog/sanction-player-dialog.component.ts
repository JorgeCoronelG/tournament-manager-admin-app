import {
  afterNextRender,
  ChangeDetectionStrategy,
  Component,
  computed,
  ElementRef,
  inject,
  Injector,
  signal,
  viewChild,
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
import { MatTabsModule } from "@angular/material/tabs";
import { MatTooltipModule } from "@angular/material/tooltip";
import { form } from "@angular/forms/signals";
import { TranslocoPipe } from "@jsverse/transloco";
import { resourceValue } from "../../../core/http/resource-value";
import { FormSubmitService } from "../../../shared/form-submit/form-submit.service";
import { LogoImageComponent } from "../../../shared/logo-image/logo-image.component";
import { formatDate } from "../../tournaments/tournament.model";
import { SanctionFieldsComponent } from "../sanction-fields/sanction-fields.component";
import {
  newSanctionModel,
  sanctionBody,
  SanctionFormModel,
  sanctionRules,
} from "../sanction-form";
import { SanctionablePlayer, searchable } from "../sanction.model";
import { SanctionsApi } from "../sanctions.api";

export interface SanctionPlayerDialogData {
  tournamentId: number;
  matchId: number;
  /** "Halcones 2 - 1 Real Jurica · Jornada 4" */
  match: string;
}

/**
 * Sanctions a player of a match in two steps: who (the players of the teams
 * still in the tournament) and how long. Closes with `true` once saved.
 */
@Component({
  selector: "app-sanction-player-dialog",
  templateUrl: "./sanction-player-dialog.component.html",
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    LogoImageComponent,
    MatButtonModule,
    MatDialogModule,
    MatFormFieldModule,
    MatIconModule,
    MatInputModule,
    MatProgressBarModule,
    MatTabsModule,
    MatTooltipModule,
    SanctionFieldsComponent,
    TranslocoPipe,
  ],
})
export class SanctionPlayerDialogComponent {
  private readonly api = inject(SanctionsApi);
  private readonly dialogRef =
    inject<MatDialogRef<SanctionPlayerDialogComponent, boolean>>(MatDialogRef);
  private readonly formSubmit = inject(FormSubmitService);
  private readonly injector = inject(Injector);

  readonly data = inject<SanctionPlayerDialogData>(MAT_DIALOG_DATA);

  readonly resource = this.api.players(
    this.data.tournamentId,
    this.data.matchId,
  );
  private readonly allTeams = computed(
    () => resourceValue(this.resource)?.teams ?? [],
  );
  /** The teams whose players can be sanctioned */
  readonly teams = computed(() => this.allTeams().filter((t) => t.can_play));
  /** The team that is out of the tournament, if any */
  readonly teamOut = computed(() => this.allTeams().find((t) => !t.can_play));

  private readonly teamIndex = signal(0);
  readonly team = computed(() => this.teams()[this.teamIndex()]);

  readonly search = signal("");
  readonly players = computed(() => {
    const term = searchable(this.search().trim());

    return (this.team()?.players ?? []).filter((player) =>
      searchable(`${player.name} ${player.jersey_number ?? ""}`).includes(term),
    );
  });

  /** The chosen player; null in the first step */
  readonly player = signal<SanctionablePlayer | null>(null);

  /** One more sanction waits for the previous ones: its end is not known yet */
  readonly startsOn = computed(() =>
    this.player()?.suspension ? null : formatDate(new Date()),
  );

  private readonly model = signal<SanctionFormModel>(newSanctionModel());
  readonly sanctionForm = form(this.model, (path) => sanctionRules(path));

  /** A refusal that belongs to no field */
  readonly serverError = signal<string | null>(null);

  private readonly changeButton = viewChild("changeButton", {
    read: ElementRef<HTMLElement>,
  });
  private readonly searchField =
    viewChild<ElementRef<HTMLElement>>("searchField");

  pickTeam(index: number): void {
    this.teamIndex.set(index);
    this.search.set("");
  }

  pick(player: SanctionablePlayer): void {
    this.model.set(newSanctionModel());
    this.sanctionForm().reset();
    this.serverError.set(null);
    this.player.set(player);
    // The pressed button is gone: the focus stays in the dialog
    this.focus(() => this.changeButton());
  }

  /** Back to the list, as it was */
  change(): void {
    this.player.set(null);
    this.focus(() => this.searchField());
  }

  private focus(target: () => ElementRef<HTMLElement> | undefined): void {
    afterNextRender(() => target()?.nativeElement.focus(), {
      injector: this.injector,
    });
  }

  save(): Promise<boolean> {
    const player = this.player();

    if (!player) {
      return Promise.resolve(false);
    }

    this.serverError.set(null);

    return this.formSubmit.submit(this.sanctionForm, {
      errors: "form",
      onFormError: (message) => this.serverError.set(message),
      send: () =>
        this.api.create(
          this.data.tournamentId,
          this.data.matchId,
          player.id,
          sanctionBody(this.model()),
        ),
      onSuccess: () => this.dialogRef.close(true),
    });
  }
}
