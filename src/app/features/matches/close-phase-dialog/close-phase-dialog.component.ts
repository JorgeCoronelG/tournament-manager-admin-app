import { NgTemplateOutlet } from "@angular/common";
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  signal,
  untracked,
} from "@angular/core";
import { rxResource } from "@angular/core/rxjs-interop";
import { MatButtonModule } from "@angular/material/button";
import { MatDatepickerModule } from "@angular/material/datepicker";
import {
  MAT_DIALOG_DATA,
  MatDialog,
  MatDialogModule,
  MatDialogRef,
} from "@angular/material/dialog";
import { MatExpansionModule } from "@angular/material/expansion";
import { MatFormFieldModule } from "@angular/material/form-field";
import { MatIconModule } from "@angular/material/icon";
import { MatTooltipModule } from "@angular/material/tooltip";
import { MatInputModule } from "@angular/material/input";
import { MatProgressBarModule } from "@angular/material/progress-bar";
import { MatSelectModule } from "@angular/material/select";
import { MatTabsModule } from "@angular/material/tabs";
import { applyEach, form, FormField, validate } from "@angular/forms/signals";
import { ScrollFadeComponent } from "../../../shared/scroll-fade/scroll-fade.component";
import { TranslocoPipe, TranslocoService } from "@jsverse/transloco";
import { map, Observable, of, switchMap } from "rxjs";
import {
  ScheduleConfigDialogComponent,
  ScheduleConfigDialogData,
} from "../schedule-config-dialog/schedule-config-dialog.component";
import { injectIsMobile } from "../../../shared/responsive/is-mobile";
import { ConfirmDialogService } from "../../../shared/confirm-dialog/confirm-dialog.service";
import { FormSubmitService } from "../../../shared/form-submit/form-submit.service";
import { datesInOrder } from "../../groups/group.model";
import { formatDate, parseDate } from "../../tournaments/tournament.model";
import { failureMessage } from "../../../core/http/api-errors";
import {
  TieOrderDialogComponent,
  TieOrderDialogData,
} from "../tie-order-dialog/tie-order-dialog.component";
import {
  BestOfTable,
  CloseBlocker,
  CloseBody,
  ClosePreview,
  PlayoffBestOnly,
  PlayoffProposal,
  tiedSets,
} from "../playoff.model";
import { PlayoffsApi } from "../playoffs.api";
import { resourceValue } from "../../../core/http/resource-value";
import { ShortDatePipe } from "../../../shared/dates/short-date.pipe";

export interface ClosePhaseDialogData {
  tournamentId: number;
  /** Y-m-d of the last regular match that has a date, to show what the first playoff date must follow */
  lastRegularDate: string | null;
  /** To open the hours' configuration from here */
  matchDuration: number | null;
  tournamentStartDate: string;
  /** Teams withdrawn from the tournament: they do not qualify */
  withdrawnCount?: number;
}

/** What closing the phase leaves to do: look at the standings, or nothing (it was closed) */
export type ClosePhaseResult = "closed" | "standings";

interface TieRow {
  position: number;
  a: number | "";
  b: number | "";
}

interface PlayoffRow {
  group_id: number;
  ties: TieRow[];
  dates: Array<{ date: Date | null }>;
}

/**
 * Shows what closing the regular phase would do. With blockers it only lists
 * them; without, each playoff's seeds, first-round pairings (adjustable) and
 * dates (editable) to confirm. Closes with what the page should do next.
 */
@Component({
  selector: "app-close-phase-dialog",
  templateUrl: "./close-phase-dialog.component.html",
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    ShortDatePipe,
    FormField,
    MatButtonModule,
    MatDatepickerModule,
    MatDialogModule,
    MatExpansionModule,
    MatFormFieldModule,
    MatIconModule,
    MatTooltipModule,
    MatInputModule,
    MatProgressBarModule,
    MatSelectModule,
    MatTabsModule,
    NgTemplateOutlet,
    ScrollFadeComponent,
    TranslocoPipe,
  ],
})
export class ClosePhaseDialogComponent {
  private readonly api = inject(PlayoffsApi);
  private readonly confirmDialog = inject(ConfirmDialogService);
  private readonly dialog = inject(MatDialog);
  private readonly dialogRef =
    inject<MatDialogRef<ClosePhaseDialogComponent, ClosePhaseResult>>(
      MatDialogRef,
    );
  private readonly formSubmit = inject(FormSubmitService);
  private readonly transloco = inject(TranslocoService);

  protected readonly isMobile = injectIsMobile();

  readonly data = inject<ClosePhaseDialogData>(MAT_DIALOG_DATA);

  readonly preview = rxResource<ClosePreview, number>({
    params: () => this.data.tournamentId,
    stream: ({ params }) => this.api.preview(params),
  });

  /** Asked again after the hours were configured, so the dates the user edited stay as they are */
  private readonly freshScheduleWarnings = signal<
    NonNullable<ClosePreview["schedule_warnings"]> | undefined
  >(undefined);

  /** Capacity notices of the proposed dates: they do not block the closing */
  readonly scheduleWarnings = computed(
    () =>
      this.freshScheduleWarnings() ??
      resourceValue(this.preview)?.schedule_warnings ??
      [],
  );

  /** The notices of a liguilla */
  warningsOf(name: string) {
    return this.scheduleWarnings().filter(
      (warning) => warning.liguilla === name,
    );
  }

  /** Opens the hours' configuration; its notices are refreshed once it is saved */
  configureSchedule(): void {
    this.dialog
      .open<ScheduleConfigDialogComponent, ScheduleConfigDialogData, boolean>(
        ScheduleConfigDialogComponent,
        {
          data: {
            tournamentId: this.data.tournamentId,
            matchDuration: this.data.matchDuration,
            tournamentStartDate: this.data.tournamentStartDate,
            playoffs: true,
            playoffDates: this.model()
              .playoffs.map((playoff) => ({
                group_id: playoff.group_id,
                round_dates: playoff.dates
                  .filter((row) => row.date !== null)
                  .map((row) => formatDate(row.date as Date)),
              }))
              .filter((playoff) => playoff.round_dates.length > 0),
          },
          width: "960px",
          maxWidth: "95vw",
          panelClass: this.isMobile() ? "app-dialog-fullscreen" : "",
        },
      )
      .afterClosed()
      .subscribe((saved) => {
        if (saved) {
          this.api
            .preview(this.data.tournamentId)
            .subscribe((fresh) =>
              this.freshScheduleWarnings.set(fresh.schedule_warnings ?? []),
            );
        }
      });
  }

  readonly blockers = computed(
    () => resourceValue(this.preview)?.blockers ?? [],
  );

  /** The blockers as listed: every tie among a group's positions is one entry, drawn once with all of them */
  readonly shownBlockers = computed(() => {
    let tiesShown = false;

    return this.blockers().filter((blocker) => {
      if (!this.asTies(blocker)) {
        return true;
      }

      const first = !tiesShown;
      tiesShown = true;

      return first;
    });
  });

  /** Ties among positions of a group, one row per group: "Grupo A · Posiciones 2–3 y 5–7" */
  readonly tieRows = computed(() => {
    const byGroup = new Map<string, number[][]>();

    for (const blocker of this.blockers()) {
      const tie = this.asTies(blocker);

      if (tie) {
        byGroup.set(tie.group, [
          ...(byGroup.get(tie.group) ?? []),
          tie.positions,
        ]);
      }
    }

    // With a single group there is nothing to tell apart: only its positions are shown
    const several = byGroup.size > 1;

    return [...byGroup.entries()].map(([group, sets]) => {
      const ranges = sets.map((positions) => this.dashRange(positions));
      const single = sets.length === 1 && sets[0].length === 1;

      return {
        group: several ? group : null,
        positions: this.transloco.translate(
          single
            ? "matches.close.blockers.tiePosition"
            : "matches.close.blockers.tiePositions",
          { list: this.joinList(ranges) },
        ),
      };
    });
  });

  /** Matches still to play, when that is what blocks the closing */
  readonly pendingCount = computed(
    () =>
      this.blockers()
        .map((blocker) => this.asPending(blocker))
        .find((pending) => pending)?.count ?? 0,
  );

  /** The pending matches the backend lists, by matchday */
  pendingView(pending: Extract<CloseBlocker, { type: "pending_matches" }>) {
    const groups = new Map<
      string,
      {
        key: string;
        matchday: number;
        title: string;
        group: string | null;
        matches: typeof pending.examples;
      }
    >();
    const several =
      new Set(pending.examples.map((match) => match.group)).size > 1;

    for (const match of pending.examples) {
      const key = `${match.group}|${match.matchday}`;
      const group = groups.get(key) ?? {
        key,
        matchday: match.matchday,
        title: this.transloco.translate("matches.close.blockers.matchday", {
          matchday: match.matchday,
        }),
        /** Only to tell the groups apart: with a single one there is nothing to tell */
        group: several ? match.group : null,
        matches: [],
      };

      group.matches.push(match);
      groups.set(key, group);
    }

    return { groups: [...groups.values()] };
  }

  readonly warnings = computed(
    () => resourceValue(this.preview)?.warnings ?? [],
  );
  private readonly entries = computed(
    () => resourceValue(this.preview)?.playoffs ?? [],
  );

  /** Playoffs with a bracket to confirm: only when nothing blocks the closing */
  readonly proposals = computed(() =>
    this.entries().filter(
      (entry): entry is PlayoffProposal => "qualified" in entry,
    ),
  );

  /** The best-of-position comparisons, by playoff: they show even while something blocks the closing */
  readonly bestTables = computed(() =>
    this.entries()
      .map((entry: PlayoffProposal | PlayoffBestOnly) => ({
        name: entry.name,
        tables: entry.best_of ?? [],
      }))
      .filter((entry) => entry.tables.length > 0),
  );

  /** Sources whose tie blocks the closing: the others only get a notice */
  private readonly blockedSources = computed(
    () =>
      new Set(
        this.blockers().flatMap((blocker) => {
          const best = this.bestBlocker(blocker);

          return best ? [best.source_id] : [];
        }),
      ),
  );

  /** Sources where an order was saved in this dialog: the preview does not say if one exists */
  readonly savedOrder = signal<ReadonlySet<number>>(new Set());

  /** The backend's refusal (invalid pairings, dates...) */
  readonly formError = signal<string | null>(null);

  private readonly model = signal<{ playoffs: PlayoffRow[] }>({ playoffs: [] });
  readonly closeForm = form(this.model, (root) => {
    applyEach(root.playoffs, (playoff) => {
      validate(playoff.ties, ({ value }) => {
        const picked = value().flatMap((tie) => [tie.a, tie.b]);

        return picked.every((id) => id !== "") &&
          new Set(picked).size === picked.length
          ? undefined
          : { kind: "ties" };
      });
      validate(playoff.dates, ({ value }) => {
        const dates = value().map((row) => row.date);

        return dates.every((date) => date !== null) && datesInOrder(dates, true)
          ? undefined
          : { kind: "dates" };
      });
    });
  });

  // The form is filled when the proposal arrives
  private readonly fill = effect(() => {
    const proposals = this.proposals();

    untracked(() => this.initFrom(proposals));
  });

  /** Fills the form from the proposals */
  private initFrom(proposals: PlayoffProposal[]): void {
    this.model.set({
      playoffs: proposals.map((proposal) => ({
        group_id: proposal.group_id,
        ties: this.defaultTies(proposal),
        dates: proposal.dates.map((date) => ({ date: parseDate(date) })),
      })),
    });
  }

  private defaultTies(proposal: PlayoffProposal): TieRow[] {
    return (proposal.rounds[0]?.ties ?? []).map((tie) => ({
      position: tie.bracket_position,
      a: tie.team_a?.team_id ?? "",
      b: tie.team_b?.team_id ?? "",
    }));
  }

  /**
   * Earliest day a match of the playoff can take: the day of the last one of the
   * regular phase for the first, the day of the closest earlier date for the rest
   * (two rounds can be played the same day at different hours)
   */
  minDate(index: number, matchIndex: number): Date | null {
    const previous = (this.model().playoffs[index]?.dates ?? [])
      .slice(0, matchIndex)
      .reverse()
      .find((row) => row.date !== null)?.date;
    const base =
      previous ??
      (this.data.lastRegularDate ? parseDate(this.data.lastRegularDate) : null);

    return base;
  }

  /** The pairings differ from the default ones: only then there is something to reset */
  tiesChanged(index: number): boolean {
    const proposal = this.proposals()[index];
    const ties = this.model().playoffs[index]?.ties;

    if (!proposal || !ties) {
      return false;
    }

    return this.defaultTies(proposal).some(
      (tie, t) => tie.a !== ties[t]?.a || tie.b !== ties[t]?.b,
    );
  }

  /** "Restablecer cruces": back to best seed against worst seed */
  resetTies(index: number): void {
    const proposal = this.proposals()[index];

    this.model.update(({ playoffs }) => ({
      playoffs: playoffs.map((row, i) =>
        i === index ? { ...row, ties: this.defaultTies(proposal) } : row,
      ),
    }));
  }

  /** The team a pairing slot holds ("" when empty); slots are numbered `tie * 2 + side` */
  slotTeam(index: number, slot: number): number | "" {
    const tie = this.model().playoffs[index]?.ties[Math.floor(slot / 2)];

    return (slot % 2 === 0 ? tie?.a : tie?.b) ?? "";
  }

  /** Puts a team in a slot; if another slot of the playoff had it, that one takes the team this slot had (never a repeated team) */
  setSlot(index: number, slot: number, team: number): void {
    const previous = this.slotTeam(index, slot);

    this.model.update(({ playoffs }) => ({
      playoffs: playoffs.map((row, i) => {
        if (i !== index) {
          return row;
        }

        const slots = row.ties.flatMap((tie) => [tie.a, tie.b]);
        const other = slots.findIndex((id, s) => id === team && s !== slot);

        slots[slot] = team;

        if (other !== -1) {
          slots[other] = previous;
        }

        return {
          ...row,
          ties: row.ties.map((tie, t) => ({
            ...tie,
            a: slots[t * 2],
            b: slots[t * 2 + 1],
          })),
        };
      }),
    }));
  }

  /** "Cuartos de final", or "Semifinal (ida)" and "Semifinal (vuelta)" for each match */
  matchLabels(proposal: PlayoffProposal): string[] {
    return proposal.rounds.flatMap((round) =>
      round.legs === 2
        ? [
            this.transloco.translate("matches.closePhase.legFirst", {
              name: round.name,
            }),
            this.transloco.translate("matches.closePhase.legSecond", {
              name: round.name,
            }),
          ]
        : [round.name],
    );
  }

  /** Later rounds only as labels: "Semifinal (ida y vuelta)" */
  laterRounds(proposal: PlayoffProposal): string[] {
    return proposal.rounds.slice(1).map((round) =>
      round.legs === 2
        ? this.transloco.translate("matches.closePhase.twoLegs", {
            name: round.name,
          })
        : round.name,
    );
  }

  firstRoundName(proposal: PlayoffProposal): string {
    return proposal.rounds[0]?.name ?? "";
  }

  firstRoundLegs(proposal: PlayoffProposal): boolean {
    return proposal.rounds[0]?.legs === 2;
  }

  blockerRange(positions: number[] | undefined): string {
    if (!positions?.length) {
      return "";
    }

    const [first, last] = [Math.min(...positions), Math.max(...positions)];

    return first === last ? `${first}` : `${first}-${last}`;
  }

  /** "2–3" for consecutive positions, "3" for one */
  private dashRange(positions: number[]): string {
    const [first, last] = [Math.min(...positions), Math.max(...positions)];

    return first === last ? `${first}` : `${first}–${last}`;
  }

  /** "a", "a y b", "a, b y c" */
  private joinList(items: string[]): string {
    const and = this.transloco.translate("matches.close.blockers.and");

    return items.length < 2
      ? (items[0] ?? "")
      : `${items.slice(0, -1).join(", ")} ${and} ${items.at(-1)}`;
  }

  asPending(blocker: CloseBlocker) {
    return blocker.type === "pending_matches"
      ? (blocker as Extract<CloseBlocker, { type: "pending_matches" }>)
      : null;
  }

  /** Withdrawn teams a blocker names; empty for the other ones */
  withdrawnTeams(blocker: CloseBlocker): string[] {
    return "withdrawn_teams" in blocker ? (blocker.withdrawn_teams ?? []) : [];
  }

  asTies(blocker: CloseBlocker) {
    return blocker.type === "unresolved_ties" && !("scope" in blocker)
      ? (blocker as Extract<CloseBlocker, { positions: number[] }>)
      : null;
  }

  /** A tie among the best of a position that decides who qualifies */
  bestBlocker(blocker: CloseBlocker) {
    return blocker.type === "unresolved_ties" &&
      "scope" in blocker &&
      blocker.scope === "best_of_position"
      ? (blocker as Extract<CloseBlocker, { scope: "best_of_position" }>)
      : null;
  }

  /** Teams level in a comparison without it changing who qualifies: only a notice */
  hasInfoTie(table: BestOfTable): boolean {
    return (
      !this.blockedSources().has(table.source_id) && tiedSets(table).length > 0
    );
  }

  bestOf(
    proposal: PlayoffProposal,
    teamId: number,
  ): { position: number; group: string } | null {
    for (const table of proposal.best_of ?? []) {
      const row = table.table.find(
        (candidate) => candidate.team_id === teamId && candidate.qualified,
      );

      if (row) {
        return { position: table.position, group: row.group };
      }
    }

    return null;
  }

  /** The order dialog for the tied teams of a comparison: the same one the standings use */
  defineBestOrder(sourceId: number): void {
    const table = this.bestTables()
      .flatMap((entry) => entry.tables)
      .find((candidate) => candidate.source_id === sourceId);

    if (!table) {
      return;
    }

    this.dialog
      .open<TieOrderDialogComponent, TieOrderDialogData, boolean>(
        TieOrderDialogComponent,
        {
          autoFocus: "dialog",
          data: {
            title: this.transloco.translate("matches.close.bestOrder", {
              position: table.position,
            }),
            sets: tiedSets(table).map((set) =>
              set.map((row) => ({
                key: row.team_id,
                team_name: `${row.team_name} (${row.group})`,
                logo_url: null,
              })),
            ),
            save: (ids) =>
              this.api.saveBestManualOrder(
                this.data.tournamentId,
                sourceId,
                ids,
              ),
          },
          width: "460px",
          maxWidth: "95vw",
        },
      )
      .afterClosed()
      .subscribe((saved) => {
        if (saved) {
          this.savedOrder.update((ids) => new Set(ids).add(sourceId));
          this.preview.reload();
        }
      });
  }

  clearBestOrder(sourceId: number): void {
    this.formError.set(null);
    this.confirmDialog
      .confirm({ key: "matches.close.clearBestOrder" })
      .subscribe((confirmed) => {
        if (!confirmed) {
          return;
        }

        this.api
          .clearBestManualOrder(this.data.tournamentId, sourceId)
          .subscribe({
            next: () => {
              this.savedOrder.update((ids) => {
                const next = new Set(ids);
                next.delete(sourceId);

                return next;
              });
              this.preview.reload();
            },
            error: (error: unknown) =>
              this.formError.set(
                failureMessage(error, (key) => this.transloco.translate(key)),
              ),
          });
      });
  }

  /** The user asks for the standings tab to set the manual order there */
  goToStandings(): void {
    this.dialogRef.close("standings");
  }

  save(): Promise<boolean> {
    this.formError.set(null);

    return this.formSubmit.submit(this.closeForm, {
      errors: "form",
      onFormError: (message) => this.formError.set(message),
      send: () =>
        this.confirmDialog
          .confirm({ key: "matches.close.confirmation", tone: "primary" })
          .pipe(
            switchMap((confirmed): Observable<ClosePhaseResult | null> =>
              confirmed
                ? this.api
                    .close(this.data.tournamentId, this.body())
                    .pipe(map((): ClosePhaseResult => "closed"))
                : of(null),
            ),
          ),
      onSuccess: (result) => {
        if (result) {
          this.dialogRef.close(result);
        }
      },
    });
  }

  private body(): CloseBody {
    return {
      liguillas: this.model().playoffs.map((playoff) => ({
        group_id: playoff.group_id,
        ties: playoff.ties.map((tie) => ({
          bracket_position: tie.position,
          team_a_id: tie.a as number,
          team_b_id: tie.b as number,
        })),
        round_dates: playoff.dates.map((row) => formatDate(row.date as Date)),
      })),
    };
  }
}
