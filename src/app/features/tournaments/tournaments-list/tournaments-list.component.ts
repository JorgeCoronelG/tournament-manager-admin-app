import {
  ChangeDetectionStrategy,
  Component,
  computed,
  ElementRef,
  inject,
  linkedSignal,
  viewChild,
} from "@angular/core";
import { NgTemplateOutlet } from "@angular/common";
import { Observable } from "rxjs";
import { MatButtonModule } from "@angular/material/button";
import { MatDialog } from "@angular/material/dialog";
import { MatFormFieldModule } from "@angular/material/form-field";
import { MatIconModule } from "@angular/material/icon";
import { MatInputModule } from "@angular/material/input";
import { MatPaginatorModule } from "@angular/material/paginator";
import { MatProgressBarModule } from "@angular/material/progress-bar";
import { MatSelectModule } from "@angular/material/select";
import { MatSortModule } from "@angular/material/sort";
import { MatTableModule } from "@angular/material/table";
import { MatTooltipModule } from "@angular/material/tooltip";
import { debounce, form, FormField } from "@angular/forms/signals";
import { TranslocoPipe, TranslocoService } from "@jsverse/transloco";
import { AppBreadcrumbsComponent } from "@ui/components/app-breadcrumbs/app-breadcrumbs.component";
import { AppPageLayoutContentDirective } from "@ui/components/app-page-layout/app-page-layout-content.directive";
import { AppPageLayoutComponent } from "@ui/components/app-page-layout/app-page-layout.component";
import { AppSecondaryToolbarComponent } from "@ui/components/app-secondary-toolbar/app-secondary-toolbar.component";
import { LeagueContextService } from "../../../core/league-context/league-context.service";
import { SnackbarService } from "../../../core/snackbar/snackbar.service";
import { ConfirmDialogService } from "../../../shared/confirm-dialog/confirm-dialog.service";
import { FiltersPanelComponent } from "../../../shared/mobile-filters/filters-panel.component";
import { FiltersToggleComponent } from "../../../shared/mobile-filters/filters-toggle.component";
import { injectIsMobile } from "../../../shared/responsive/is-mobile";
import {
  mobileList,
  mobilePageSize,
} from "../../../shared/responsive/mobile-list";
import {
  RowAction,
  RowActionsComponent,
} from "../../../shared/row-actions/row-actions.component";
import { LeagueRequiredComponent } from "../../../shared/league-required/league-required.component";
import { listState } from "../../../shared/list-state/list-state";
import { ActivateTournamentDialogComponent } from "../activate-tournament-dialog/activate-tournament-dialog.component";
import { TournamentFormDialogComponent } from "../tournament-form-dialog/tournament-form-dialog.component";
import { TournamentStatusChipComponent } from "../tournament-status-chip/tournament-status-chip.component";
import {
  TOURNAMENT_GENDERS,
  TOURNAMENT_STATUSES,
  isPastDate,
  parseDate,
  Tournament,
  TournamentsFilters,
} from "../tournament.model";
import { LeagueLimitsApi } from "../../leagues/league-limits.api";
import { TournamentsApi } from "../tournaments.api";
import {
  billingRestricted,
  reloadOnBillingOverdue,
} from "../../../shared/billing-access/billing-access";
import { BillingAccessChipComponent } from "../../../shared/billing-access/billing-access-chip.component";

const START_DATE_FORMAT = new Intl.DateTimeFormat("es-MX", {
  day: "2-digit",
  month: "2-digit",
  year: "numeric",
});

@Component({
  selector: "app-tournaments-list",
  templateUrl: "./tournaments-list.component.html",
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: "app-page-fill" },
  imports: [
    BillingAccessChipComponent,
    AppBreadcrumbsComponent,
    AppPageLayoutComponent,
    AppPageLayoutContentDirective,
    AppSecondaryToolbarComponent,
    FiltersPanelComponent,
    FiltersToggleComponent,
    FormField,
    LeagueRequiredComponent,
    MatButtonModule,
    MatFormFieldModule,
    MatIconModule,
    MatInputModule,
    MatPaginatorModule,
    MatProgressBarModule,
    MatSelectModule,
    MatSortModule,
    MatTableModule,
    MatTooltipModule,
    NgTemplateOutlet,
    RowActionsComponent,
    TournamentStatusChipComponent,
    TranslocoPipe,
  ],
})
export class TournamentsListComponent {
  private readonly api = inject(TournamentsApi);
  private readonly limitsApi = inject(LeagueLimitsApi);
  private readonly confirmDialog = inject(ConfirmDialogService);
  private readonly dialog = inject(MatDialog);
  private readonly snackbar = inject(SnackbarService);
  private readonly transloco = inject(TranslocoService);

  protected readonly leagueContext = inject(LeagueContextService);

  readonly isMobile = injectIsMobile();

  private readonly dataColumns = [
    "name",
    "gender",
    "age",
    "start_date",
    "status",
  ];

  /** Desktop: icon buttons in the last column. Phones: a "⋮" menu as the first one. */
  readonly columns = computed(() =>
    this.isMobile()
      ? ["actionsMenu", ...this.dataColumns]
      : [...this.dataColumns, "actions"],
  );
  readonly genders = TOURNAMENT_GENDERS;
  readonly statuses = TOURNAMENT_STATUSES;

  // Filters (Signal Forms). The search box waits 300 ms before it reaches the model.
  /** Another league starts again with empty filters, as when the screen is opened */
  readonly filters = linkedSignal<number | null, TournamentsFilters>({
    source: this.leagueContext.activeLeagueId,
    computation: () => ({
      search: "",
      gender: "",
      status: "",
    }),
  });
  readonly filtersForm = form(this.filters, (filter) => {
    debounce(filter.search, 300);
  });

  private readonly list = listState({
    filters: this.filters,
    defaultSort: { active: "created_at", direction: "desc" },
    // Another league has other tournaments: start again from the first page
    resetOn: this.leagueContext.activeLeagueId,
    pageSize: mobilePageSize(this.isMobile()),
    load: (query) => this.api.list(query),
  });

  readonly sortState = this.list.sortState;
  readonly paging = this.list.paging;
  readonly resource = this.list.resource;
  readonly rows = this.list.rows;
  readonly total = this.list.total;
  readonly hasFilters = this.list.hasFilters;
  readonly sort = this.list.sort;

  private readonly tableCard = viewChild<ElementRef<HTMLElement>>("tableCard");

  /** Phones: the folding filters panel, its badge and the page scroll */
  private readonly mobile = mobileList({
    filters: this.filters,
    activeKeys: ["gender", "status"],
    changePage: this.list.changePage,
    tableCard: this.tableCard,
  });
  readonly filtersOpen = this.mobile.filtersOpen;
  readonly activeFilters = this.mobile.activeFilters;
  readonly clearFilters = this.mobile.clearFilters;
  readonly changePage = this.mobile.changePage;

  /** What the league uses of its plans, for the summary */
  readonly limits = this.limitsApi.ofActiveLeague();
  readonly usage = computed(() =>
    this.limits.hasValue() ? this.limits.value() : undefined,
  );

  private readonly restricted = billingRestricted();

  constructor() {
    reloadOnBillingOverdue(() => this.resource.reload());
  }

  /** Suspended for the league admin: only finishing is left */
  suspended(tournament: Tournament): boolean {
    return (
      this.restricted() && tournament.billing_access?.state === "suspended"
    );
  }

  /** Why a suspended tournament lacks its other actions */
  suspendedReason(tournament: Tournament): string {
    return tournament.status === "in_progress" ||
      tournament.status === "playoffs"
      ? "billingAccess.onlyFinish"
      : "billingAccess.noActions";
  }

  /** The row's actions for the phone menu: the same as the desktop buttons */
  rowActions(tournament: Tournament): RowAction[] {
    const planning = tournament.status === "planning";
    const suspended = this.suspended(tournament);
    const actions: RowAction[] = [
      ...(tournament.status !== "finished"
        ? [
            {
              icon: "mat:edit",
              labelKey: "tournaments.actions.edit",
              run: () => this.openForm(tournament),
            },
            {
              icon: planning ? "mat:play_circle" : "mat:check_circle",
              labelKey: planning
                ? "tournaments.actions.start"
                : "tournaments.actions.finish",
              run: () => this.advance(tournament),
            },
          ]
        : []),
      ...(planning
        ? [
            {
              icon: "mat:delete",
              labelKey: "tournaments.actions.delete",
              run: () => this.remove(tournament),
              danger: true,
              divider: true,
            },
          ]
        : []),
    ];

    return suspended
      ? actions.filter(
          (action) => action.labelKey === "tournaments.actions.finish",
        )
      : actions;
  }

  /** Text of the start/finish button */
  advanceTip(tournament: Tournament): string {
    return this.transloco.translate(
      tournament.status === "planning"
        ? "tournaments.actions.start"
        : "tournaments.actions.finish",
    );
  }

  readonly crumbs = computed(() => [
    this.transloco.translate("nav.tournaments"),
  ]);

  /** `Y-m-d` as dd/mm/yyyy (es-MX) */
  startDate(tournament: Tournament): string {
    return START_DATE_FORMAT.format(parseDate(tournament.start_date));
  }

  /** "18 – 35", "Desde 25", "Hasta 40" or "Sin límite" */
  ageRange(tournament: Tournament): string {
    const { min_age: min, max_age: max } = tournament;

    if (min !== null && max !== null) {
      return `${min} – ${max}`;
    }

    if (min !== null) {
      return this.transloco.translate("tournaments.age.from", { min });
    }

    if (max !== null) {
      return this.transloco.translate("tournaments.age.to", { max });
    }

    return this.transloco.translate("tournaments.age.none");
  }

  openForm(tournament?: Tournament): void {
    this.dialog
      .open<TournamentFormDialogComponent, Tournament | null, Tournament>(
        TournamentFormDialogComponent,
        {
          data: tournament ?? null,
          width: "560px",
          autoFocus: tournament ? "dialog" : "first-tabbable",
        },
      )
      .afterClosed()
      .subscribe((saved) => {
        if (saved) {
          this.resource.reload();
          this.snackbar.notifySuccess(
            tournament ? "tournaments.updated" : "tournaments.created",
          );
        }
      });
  }

  /** Starts a planned tournament or finishes one in progress; neither can be undone */
  advance(tournament: Tournament): void {
    if (tournament.status === "planning") {
      this.start(tournament);

      return;
    }

    this.confirmDialog
      .confirm({
        key: "tournaments.finish",
        params: { name: tournament.name },
        tone: "danger",
      })
      .subscribe((confirmed) => {
        if (confirmed) {
          this.run(
            this.api.setStatus(tournament.id, "finished"),
            "tournaments.finished",
          );
        }
      });
  }

  /** Starting takes a plan of the league: the dialog asks which one */
  private start(tournament: Tournament): void {
    // The backend rejects it: say so and offer to fix the date, without asking it
    if (isPastDate(tournament.start_date)) {
      this.warnPastStartDate(tournament);

      return;
    }

    this.dialog
      .open<ActivateTournamentDialogComponent, Tournament, boolean>(
        ActivateTournamentDialogComponent,
        { data: tournament, width: "520px", maxWidth: "95vw" },
      )
      .afterClosed()
      .subscribe((started) => {
        if (started) {
          this.resource.reload();
          this.limits.reload();
          this.snackbar.notifySuccess("tournaments.started");
        }
      });
  }

  private warnPastStartDate(tournament: Tournament): void {
    this.confirmDialog
      .confirm({ key: "tournaments.startPastDate", tone: "primary" })
      .subscribe((edit) => {
        if (edit) {
          this.openForm(tournament);
        }
      });
  }

  remove(tournament: Tournament): void {
    this.confirmDialog
      .confirm({
        key: "tournaments.delete",
        params: { name: tournament.name },
      })
      .subscribe((confirmed) => {
        if (confirmed) {
          this.run(this.api.remove(tournament.id), "tournaments.deleted");
        }
      });
  }

  private run(request: Observable<unknown>, successKey: string): void {
    request.subscribe({
      next: () => {
        this.resource.reload();
        this.limits.reload();
        this.snackbar.notifySuccess(successKey);
      },
      error: (error: unknown) => this.snackbar.notifyFailure(error),
    });
  }
}
