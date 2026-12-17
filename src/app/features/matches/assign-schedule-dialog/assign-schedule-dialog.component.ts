import { NgTemplateOutlet } from "@angular/common";
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  signal,
} from "@angular/core";
import { MatButtonModule } from "@angular/material/button";
import { MatCheckboxModule } from "@angular/material/checkbox";
import {
  MAT_DIALOG_DATA,
  MatDialogModule,
  MatDialogRef,
} from "@angular/material/dialog";
import { MatExpansionModule } from "@angular/material/expansion";
import { MatIconModule } from "@angular/material/icon";
import { MatProgressBarModule } from "@angular/material/progress-bar";
import { MatRadioModule } from "@angular/material/radio";
import { Observable } from "rxjs";
import { TranslocoPipe, TranslocoService } from "@jsverse/transloco";
import { injectIsMobile } from "../../../shared/responsive/is-mobile";
import { ScrollFadeComponent } from "../../../shared/scroll-fade/scroll-fade.component";
import { SnackbarService } from "../../../core/snackbar/snackbar.service";
import { formatDate, parseDate } from "../../tournaments/tournament.model";
import { billingDayMonth } from "../../billing/billing-dates";
import { ScheduleApi } from "../schedule.api";
import {
  deficitLines,
  occupiedLines,
  SchedulePhase,
  ScheduleMode,
  SchedulePreview,
  ScheduleProposal,
  ScheduleScope,
  slotLabel,
} from "../schedule.model";
import { ShortDatePipe } from "../../../shared/dates/short-date.pipe";

/** A matchday (or a playoff round) of the preview with its proposed matches */
interface ProposalGroup {
  key: string;
  number: number;
  title: string;
  /** "2 nov – 8 nov", or "28 dic 2026 – 3 ene 2027" across years */
  range: string | null;
  total: number;
  scheduled: number;
  matches: ScheduleProposal[];
}

/** "14 dic", the short date of Facturación */
const dayMonth = (date: Date) => billingDayMonth(formatDate(date));

/**
 * "14 dic – 20 dic" within one year, "28 dic 2026 – 3 ene 2027" when it crosses into
 * the next one; one day when both ends are the same
 */
function rangeLabel(start: Date, end: Date): string {
  if (start.getTime() === end.getTime()) {
    return dayMonth(end);
  }

  return start.getFullYear() === end.getFullYear()
    ? `${dayMonth(start)} – ${dayMonth(end)}`
    : `${dayMonth(start)} ${start.getFullYear()} – ${dayMonth(end)} ${end.getFullYear()}`;
}

export interface AssignScheduleDialogData {
  tournamentId: number;
  /** The bracket's matches ("playoffs") or the regular phase's; the regular phase by default */
  phase?: SchedulePhase;
}

/**
 * Assigns day, hour and field to the matches: the mode and scope are chosen,
 * the preview shows what would happen and only then can it be assigned. Closes
 * with `true` once assigned.
 */
@Component({
  selector: "app-assign-schedule-dialog",
  templateUrl: "./assign-schedule-dialog.component.html",
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    ShortDatePipe,
    MatButtonModule,
    MatCheckboxModule,
    MatDialogModule,
    MatExpansionModule,
    MatIconModule,
    MatProgressBarModule,
    MatRadioModule,
    NgTemplateOutlet,
    ScrollFadeComponent,
    TranslocoPipe,
  ],
})
export class AssignScheduleDialogComponent {
  private readonly api = inject(ScheduleApi);
  private readonly dialogRef =
    inject<MatDialogRef<AssignScheduleDialogComponent, boolean>>(MatDialogRef);
  private readonly snackbar = inject(SnackbarService);
  private readonly transloco = inject(TranslocoService);

  protected readonly isMobile = injectIsMobile();

  readonly data = inject<AssignScheduleDialogData>(MAT_DIALOG_DATA);

  readonly mode = signal<ScheduleMode>("balanced");
  readonly scope = signal<ScheduleScope>("all");
  /** Playoffs: the finals are scheduled together at the end of the day */
  readonly alignFinals = signal(true);

  readonly playoffs = this.data.phase === "playoffs";

  /** Only valid for the mode and scope it was asked with: changing them drops it */
  readonly preview = signal<SchedulePreview | undefined>(undefined);
  readonly working = signal(false);
  readonly error = signal<string | null>(null);

  /** The tournament has several groups: each match says which one it belongs to */
  readonly hasSeveralGroups = computed(
    () =>
      new Set(
        (this.preview()?.matches ?? [])
          .map((match) => match.group)
          .filter((name): name is string => !!name),
      ).size > 1,
  );

  /** The proposed matches by matchday (regular phase) or by round (playoffs) */
  readonly groups = computed<ProposalGroup[]>(() => {
    const result = this.preview();

    if (!result) {
      return [];
    }

    if (!this.playoffs) {
      return result.matchdays.map((day) => ({
        key: String(day.matchday),
        number: day.matchday,
        title: this.transloco.translate("matches.matchday", {
          number: day.matchday,
        }),
        range:
          day.week_start && day.week_end
            ? rangeLabel(parseDate(day.week_start), parseDate(day.week_end))
            : null,
        total: day.matches,
        scheduled: day.scheduled,
        matches: result.matches.filter((m) => m.matchday === day.matchday),
      }));
    }

    const rounds = new Map<string, ScheduleProposal[]>();

    for (const match of result.matches) {
      const key = this.roundName(match.round_name ?? "", match.leg ?? null);

      rounds.set(key, [...(rounds.get(key) ?? []), match]);
    }

    return [...rounds].map(([title, matches], index) => {
      const dates = matches
        .filter((m) => m.match_datetime)
        .map((m) => parseDate((m.match_datetime as string).slice(0, 10)))
        .sort((a, b) => a.getTime() - b.getTime());

      return {
        key: title,
        number: index + 1,
        title,
        range: dates.length
          ? rangeLabel(dates[0], dates[dates.length - 1])
          : null,
        total: matches.length,
        scheduled: dates.length,
        matches,
      };
    });
  });

  /**
   * The preview's notices, one box each. The regular phase's missing slots are
   * grouped like the capacity of the configuration ("Falta 1 espacio en las
   * jornadas 1, 2 y 3.") in a single box; the others keep the backend's text.
   * The first box also tells how many matches get a time and how many do not.
   */
  readonly warningBlocks = computed<
    Array<{ lines: string[]; reasons?: string[]; outcome: boolean }>
  >(() => {
    const result = this.preview();
    const warnings = result?.warnings ?? [];
    const missing = warnings.filter(
      (warning) => warning.matchday !== undefined && warning.unscheduled > 0,
    );
    const lines = deficitLines(
      missing.map((warning) => ({
        matchday: warning.matchday as number,
        deficit: warning.unscheduled,
      })),
      (key, params) => this.transloco.translate(key, params),
    );
    const blocks = [
      ...(lines.length
        ? [
            {
              lines,
              reasons: occupiedLines(result?.matchdays ?? [], (key, params) =>
                this.transloco.translate(key, params),
              ),
              outcome: false,
            },
          ]
        : []),
      ...warnings
        .filter(
          (warning) =>
            !missing.includes(warning) && warning.code !== "slot_taken",
        )
        .map((warning) => ({ lines: [warning.message], outcome: false })),
    ];

    if (blocks.length && (result?.unscheduled ?? 0) > 0) {
      blocks[0].outcome = true;
    }

    return blocks;
  });

  /** Matches left without a time because their slot was taken while assigning; null while not assigned */
  protected readonly taken = signal<number | null>(null);

  /** "Sábado 7 nov · 9:00 a. m." */
  when(iso: string): string {
    const date = new Date(iso);
    const day = `${date.toLocaleDateString("es", { weekday: "long" })} ${dayMonth(date)}`;
    const time = date.toLocaleTimeString("es", {
      hour: "numeric",
      minute: "2-digit",
      hour12: true,
    });

    return `${day.charAt(0).toUpperCase()}${day.slice(1)} · ${time}`;
  }

  setMode(mode: ScheduleMode): void {
    this.mode.set(mode);
    this.preview.set(undefined);
  }

  setAlignFinals(align: boolean): void {
    this.alignFinals.set(align);
    this.preview.set(undefined);
  }

  setScope(scope: ScheduleScope): void {
    this.scope.set(scope);
    this.preview.set(undefined);
  }

  /** "Semifinal (ida)" for a round played home and away */
  roundName(name: string, leg: number | null): string {
    return leg === null
      ? name
      : `${name} (${this.transloco.translate(leg === 1 ? "matches.bracket.first" : "matches.bracket.second").toLowerCase()})`;
  }

  slot(iso: string, field: string | null | undefined): string {
    return slotLabel(iso, field, (weekday) =>
      this.transloco.translate(`matches.config.weekdays.${weekday}`),
    );
  }

  calculate(): void {
    this.run(
      this.api.preview(this.data.tournamentId, this.options()),
      (result) => {
        this.preview.set(result);

        // The playoffs' options are one column: the dialog opens narrow and widens once there are matches to show
        // (on a phone the dialog is already full screen)
        if (this.playoffs && !this.isMobile()) {
          this.dialogRef.updateSize("960px");
        }
      },
    );
  }

  assign(): void {
    if (!this.preview()) {
      return;
    }

    this.run(
      this.api.generate(this.data.tournamentId, this.generateOptions()),
      (result) => {
        const taken = result.warnings.filter(
          (warning) => warning.code === "slot_taken",
        ).length;

        if (taken === 0) {
          this.dialogRef.close(true);

          return;
        }

        // It was saved: the notice stays until the user closes the dialog
        this.dialogRef.disableClose = true;
        this.taken.set(taken);
      },
    );
  }

  private options() {
    return this.playoffs
      ? {
          phase: "playoffs" as const,
          scope: this.scope(),
          align_finals: this.alignFinals(),
        }
      : { mode: this.mode(), scope: this.scope() };
  }

  /** Generating repeats the preview's draw, so the result is what was shown */
  private generateOptions() {
    return this.playoffs
      ? this.options()
      : { ...this.options(), seed: this.preview()?.seed ?? null };
  }

  private run<T>(request: Observable<T>, onSuccess: (result: T) => void): void {
    if (this.working()) {
      return;
    }

    this.working.set(true);
    this.error.set(null);
    request.subscribe({
      next: (result) => {
        this.working.set(false);
        onSuccess(result);
      },
      error: (error: unknown) => {
        this.working.set(false);
        this.error.set(this.snackbar.failureText(error));
      },
    });
  }
}
