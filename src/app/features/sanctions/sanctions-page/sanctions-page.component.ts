import { NgTemplateOutlet } from "@angular/common";
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  ElementRef,
  inject,
  linkedSignal,
  signal,
  viewChild,
} from "@angular/core";
import { ComponentType } from "@angular/cdk/portal";
import { MatButtonModule } from "@angular/material/button";
import { MatDialog } from "@angular/material/dialog";
import { MatFormFieldModule } from "@angular/material/form-field";
import { MatIconModule } from "@angular/material/icon";
import { MatInputModule } from "@angular/material/input";
import { MatPaginatorModule } from "@angular/material/paginator";
import { MatProgressBarModule } from "@angular/material/progress-bar";
import { MatSelectModule } from "@angular/material/select";
import { MatTableModule } from "@angular/material/table";
import { MatTabsModule } from "@angular/material/tabs";
import { MatTooltipModule } from "@angular/material/tooltip";
import { debounce, form, FormField } from "@angular/forms/signals";
import { TranslocoPipe, TranslocoService } from "@jsverse/transloco";
import { AppBreadcrumbsComponent } from "@ui/components/app-breadcrumbs/app-breadcrumbs.component";
import { AppPageLayoutContentDirective } from "@ui/components/app-page-layout/app-page-layout-content.directive";
import { AppPageLayoutComponent } from "@ui/components/app-page-layout/app-page-layout.component";
import { AppSecondaryToolbarComponent } from "@ui/components/app-secondary-toolbar/app-secondary-toolbar.component";
import { LeagueContextService } from "../../../core/league-context/league-context.service";
import { SnackbarService } from "../../../core/snackbar/snackbar.service";
import { billingGate } from "../../../shared/billing-access/billing-access";
import { BillingAccessChipComponent } from "../../../shared/billing-access/billing-access-chip.component";
import { TournamentBillingNoticeComponent } from "../../../shared/billing-access/tournament-billing-notice.component";
import { ShortDatePipe } from "../../../shared/dates/short-date.pipe";
import { LeagueRequiredComponent } from "../../../shared/league-required/league-required.component";
import { listState } from "../../../shared/list-state/list-state";
import { LogoImageComponent } from "../../../shared/logo-image/logo-image.component";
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
import { billingDate } from "../../billing/billing-dates";
import { RegistrationsApi } from "../../registrations/registrations.api";
import { TournamentsApi } from "../../tournaments/tournaments.api";
import {
  SanctionDialogData,
  SanctionEditDialogComponent,
} from "../sanction-edit-dialog/sanction-edit-dialog.component";
import { SanctionLiftDialogComponent } from "../sanction-lift-dialog/sanction-lift-dialog.component";
import {
  Sanction,
  SANCTION_ORIGINS,
  SanctionOrigin,
  SanctionsFilters,
  SanctionStatus,
  SanctionView,
} from "../sanction.model";
import { SanctionsApi } from "../sanctions.api";

const RED = "bg-red-600/10 text-red-800 dark:text-red-400";
const AMBER = "bg-amber-500/10 text-amber-800 dark:text-amber-400";

const ORIGIN_CLASSES: Record<SanctionOrigin, string> = {
  red_card: RED,
  yellow_cards: AMBER,
  league: "bg-blue-600/10 text-blue-800 dark:text-blue-300",
};

const STATUS_CLASSES: Record<SanctionStatus, string> = {
  active: RED,
  completed: "bg-green-600/10 text-green-800 dark:text-green-400",
  lifted: "bg-gray-500/10 text-gray-600 dark:text-gray-400",
  expired: AMBER,
};

/** The sanctions of a tournament: the active ones, which can be edited or lifted, and the past ones */
@Component({
  selector: "app-sanctions-page",
  templateUrl: "./sanctions-page.component.html",
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: "app-page-fill" },
  imports: [
    AppBreadcrumbsComponent,
    AppPageLayoutComponent,
    AppPageLayoutContentDirective,
    AppSecondaryToolbarComponent,
    BillingAccessChipComponent,
    FiltersPanelComponent,
    FiltersToggleComponent,
    FormField,
    LeagueRequiredComponent,
    LogoImageComponent,
    MatButtonModule,
    MatFormFieldModule,
    MatIconModule,
    MatInputModule,
    MatPaginatorModule,
    MatProgressBarModule,
    MatSelectModule,
    MatTableModule,
    MatTabsModule,
    MatTooltipModule,
    NgTemplateOutlet,
    RowActionsComponent,
    ShortDatePipe,
    TournamentBillingNoticeComponent,
    TranslocoPipe,
  ],
})
export class SanctionsPageComponent {
  private readonly api = inject(SanctionsApi);
  private readonly dialog = inject(MatDialog);
  private readonly snackbar = inject(SnackbarService);
  private readonly transloco = inject(TranslocoService);

  protected readonly leagueContext = inject(LeagueContextService);

  readonly isMobile = injectIsMobile();
  readonly origins = SANCTION_ORIGINS;

  /** The finished ones too: the sanctions that were not served are seen there */
  protected readonly tournamentsResource = inject(TournamentsApi).options([
    "in_progress",
    "playoffs",
    "finished",
  ]);
  readonly tournaments = computed(() =>
    this.tournamentsResource.hasValue()
      ? this.tournamentsResource.value().data
      : [],
  );

  /** The tournament picker ("" until one is chosen) */
  readonly picker = signal<{ tournament: number | "" }>({ tournament: "" });
  readonly pickerForm = form(this.picker);

  readonly selected = computed(() => {
    const id = this.picker().tournament;

    return this.tournaments().find((item) => item.id === id);
  });
  private readonly billing = billingGate(
    this.selected,
    this.tournamentsResource,
  );
  /** The picked tournament, unless its payments suspended it */
  readonly tournament = this.billing.tournament;
  readonly suspended = this.billing.suspended;
  private readonly tournamentId = computed(() => this.tournament()?.id);

  // A tournament that is no longer in the league (another league was picked) is dropped
  private readonly dropGoneTournament = effect(() => {
    if (
      this.picker().tournament !== "" &&
      this.tournamentsResource.hasValue() &&
      !this.selected()
    ) {
      this.picker.set({ tournament: "" });
    }
  });

  private readonly teamsResource = inject(RegistrationsApi).all(
    this.tournamentId,
  );
  readonly teams = computed(() =>
    this.teamsResource.hasValue() ? this.teamsResource.value().data : [],
  );

  /** 0 is Activas, 1 is Historial */
  readonly selectedTab = signal(0);
  readonly view = computed<SanctionView>(() =>
    this.selectedTab() === 0 ? "active" : "history",
  );

  /** A finished tournament is only looked at */
  readonly editable = computed(
    () =>
      this.view() === "active" &&
      this.tournament() !== undefined &&
      this.tournament()?.status !== "finished",
  );

  readonly columns = computed(() => {
    const data = ["player", "origin", "reason", "duration"];

    if (this.view() === "history") {
      return [...data, "status"];
    }

    if (!this.editable()) {
      return data;
    }

    return this.isMobile() ? ["actionsMenu", ...data] : [...data, "actions"];
  });

  /** Another tournament has other teams: it starts again with empty filters */
  readonly filters = linkedSignal<number | undefined, SanctionsFilters>({
    source: this.tournamentId,
    computation: () => ({ search: "", team: "", origin: "" }),
  });
  readonly filtersForm = form(this.filters, (filter) => {
    debounce(filter.search, 300);
  });

  private readonly list = listState({
    filters: this.filters,
    defaultSort: { active: "", direction: "" },
    resetOn: computed(() => `${this.tournamentId()}:${this.view()}`),
    pageSize: mobilePageSize(this.isMobile()),
    load: (query) => this.api.list(this.tournamentId, this.view, query),
  });

  readonly resource = this.list.resource;
  readonly rows = this.list.rows;
  readonly total = this.list.total;
  readonly paging = this.list.paging;
  readonly hasFilters = this.list.hasFilters;

  private readonly tableCard = viewChild<ElementRef<HTMLElement>>("tableCard");

  /** Phones: the folding filters panel, its badge and the page scroll */
  private readonly mobile = mobileList({
    filters: this.filters,
    activeKeys: ["team", "origin"],
    changePage: this.list.changePage,
    tableCard: this.tableCard,
  });
  readonly filtersOpen = this.mobile.filtersOpen;
  readonly activeFilters = this.mobile.activeFilters;
  readonly clearFilters = this.mobile.clearFilters;
  readonly changePage = this.mobile.changePage;

  readonly crumbs = computed(() => [
    this.transloco.translate("nav.tournaments"),
    this.transloco.translate("nav.sanctions"),
  ]);

  originClass(origin: SanctionOrigin): string {
    return ORIGIN_CLASSES[origin];
  }

  statusClass(status: SanctionStatus): string {
    return STATUS_CLASSES[status];
  }

  /** "4 partidos", "1 mes" or "Todo el torneo" */
  durationText(sanction: Sanction): string {
    if (sanction.duration_type === "tournament") {
      return this.transloco.translate("sanctions.duration.tournament");
    }

    const count =
      (sanction.duration_type === "matches"
        ? sanction.matches
        : sanction.months) ?? 0;

    return this.transloco.translate(
      `sanctions.amount.${sanction.duration_type}.${count === 1 ? "one" : "other"}`,
      { count },
    );
  }

  /** How far an active sanction has gone, or when it ends */
  progressText(sanction: Sanction): string {
    if (sanction.is_waiting) {
      return this.transloco.translate("sanctions.waiting");
    }

    switch (sanction.duration_type) {
      case "matches":
        return this.transloco.translate("sanctions.served", {
          served: sanction.matches_served,
          total: sanction.matches,
        });
      case "months":
        return sanction.ends_on
          ? this.transloco.translate("sanctions.until", {
              date: billingDate(sanction.ends_on),
            })
          : "";
      default:
        return this.transloco.translate("sanctions.untilEnd");
    }
  }

  /** The row's actions for the phone menu: the same as the desktop buttons */
  rowActions(sanction: Sanction): RowAction[] {
    return [
      {
        icon: "mat:edit",
        labelKey: "sanctions.actions.edit",
        run: () => this.edit(sanction),
      },
      {
        icon: "mat:delete",
        labelKey: "sanctions.actions.lift",
        run: () => this.lift(sanction),
        danger: true,
      },
    ];
  }

  edit(sanction: Sanction): void {
    this.open(SanctionEditDialogComponent, sanction, "sanctions.saved");
  }

  lift(sanction: Sanction): void {
    this.open(SanctionLiftDialogComponent, sanction, "sanctions.lifted");
  }

  private open<C>(
    component: ComponentType<C>,
    sanction: Sanction,
    successKey: string,
  ): void {
    const tournamentId = this.tournamentId();

    if (tournamentId === undefined || !this.editable()) {
      return;
    }

    this.dialog
      .open<C, SanctionDialogData, boolean>(component, {
        data: { tournamentId, sanction },
        width: "480px",
        maxWidth: "95vw",
        autoFocus: "dialog",
      })
      .afterClosed()
      .subscribe((saved) => {
        if (saved) {
          this.resource.reload();
          this.snackbar.notifySuccess(successKey);
        }
      });
  }
}
