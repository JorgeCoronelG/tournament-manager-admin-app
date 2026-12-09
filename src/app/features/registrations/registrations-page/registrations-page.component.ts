import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  ElementRef,
  inject,
  signal,
  viewChild,
} from "@angular/core";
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
import { AppDateFormatRelativePipe } from "@ui/pipes/app-date-format-relative/app-date-format-relative.pipe";
import { LeagueContextService } from "../../../core/league-context/league-context.service";
import { SnackbarService } from "../../../core/snackbar/snackbar.service";
import { ConfirmDialogService } from "../../../shared/confirm-dialog/confirm-dialog.service";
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
import { LogoImageComponent } from "../../../shared/logo-image/logo-image.component";
import { GroupsApi } from "../../groups/groups.api";
import { TournamentStatusChipComponent } from "../../tournaments/tournament-status-chip/tournament-status-chip.component";
import { TournamentsApi } from "../../tournaments/tournaments.api";
import { UserStatusChipComponent } from "../../users/user-status-chip/user-status-chip.component";
import {
  RegistrationDialogComponent,
  RegistrationDialogData,
} from "../registration-dialog/registration-dialog.component";
import {
  isBanned,
  isWithdrawn,
  Registration,
  ReplaceResult,
  WithdrawResult,
} from "../registration.model";
import {
  ReplaceDialogComponent,
  ReplaceDialogData,
} from "../replace-dialog/replace-dialog.component";
import {
  WithdrawDialogComponent,
  WithdrawDialogData,
} from "../withdraw-dialog/withdraw-dialog.component";
import {
  TeamChangesDialogComponent,
  TeamChangesDialogData,
} from "../team-changes-dialog/team-changes-dialog.component";
import { RegistrationsApi } from "../registrations.api";
import { resourceValue } from "../../../core/http/resource-value";
import { billingGate } from "../../../shared/billing-access/billing-access";
import { BillingAccessChipComponent } from "../../../shared/billing-access/billing-access-chip.component";
import { TournamentBillingNoticeComponent } from "../../../shared/billing-access/tournament-billing-notice.component";

@Component({
  selector: "app-registrations-page",
  templateUrl: "./registrations-page.component.html",
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: "app-page-fill" },
  imports: [
    BillingAccessChipComponent,
    TournamentBillingNoticeComponent,
    AppBreadcrumbsComponent,
    AppDateFormatRelativePipe,
    AppPageLayoutComponent,
    AppPageLayoutContentDirective,
    AppSecondaryToolbarComponent,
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
    MatSortModule,
    MatTableModule,
    MatTooltipModule,
    RowActionsComponent,
    TournamentStatusChipComponent,
    TranslocoPipe,
    UserStatusChipComponent,
  ],
})
export class RegistrationsPageComponent {
  private readonly api = inject(RegistrationsApi);
  private readonly confirmDialog = inject(ConfirmDialogService);
  private readonly dialog = inject(MatDialog);
  private readonly snackbar = inject(SnackbarService);
  private readonly transloco = inject(TranslocoService);

  protected readonly leagueContext = inject(LeagueContextService);

  protected readonly tournamentsResource =
    inject(TournamentsApi).activeOptions();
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

  /** Only a tournament in planning takes or loses teams */
  readonly editable = computed(() => this.tournament()?.status === "planning");

  /** In progress or in the playoffs a team is withdrawn instead of removed */
  readonly canWithdraw = computed(
    () =>
      this.tournament()?.status === "in_progress" ||
      this.tournament()?.status === "playoffs",
  );

  /** Only the regular phase takes a replacement, for an active or a withdrawn team */
  readonly canReplace = computed(
    () => this.tournament()?.status === "in_progress",
  );

  /** Which notice explains why teams are not enrolled or removed here */
  readonly readOnlyKey = computed(() => {
    switch (this.tournament()?.status) {
      case "in_progress":
        return "registrations.readOnlyInProgress";
      case "playoffs":
        return "registrations.readOnlyPlayoffs";
      default:
        return "";
    }
  });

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

  private readonly groups = inject(GroupsApi).view(this.tournamentId);

  /** Registration id to the name of its group, only with more than one regular group */
  private readonly groupNames = computed(() => {
    const regular = resourceValue(this.groups)?.regular ?? [];

    return regular.length > 1
      ? new Map(
          regular.flatMap((group) =>
            group.teams.map((team) => [team.id, group.name] as const),
          ),
        )
      : null;
  });

  /** The Group column only makes sense when the tournament has several regular groups */
  readonly isMobile = injectIsMobile();

  /** Desktop: icon buttons in a sticky last column. Phones: a "⋮" menu as the first one. */
  readonly columns = computed(() => {
    const data = [
      "logo",
      "team",
      ...(this.groupNames() ? ["group"] : []),
      "manager",
      "created_at",
    ];

    return this.isMobile() ? ["actionsMenu", ...data] : [...data, "actions"];
  });

  /** The row's actions for the phone menu: the same as the desktop buttons */
  rowActions(registration: Registration): RowAction[] {
    return [
      ...(this.canWithdraw()
        ? [
            ...(this.canReplace()
              ? [
                  {
                    icon: "mat:swap_horiz",
                    labelKey: "registrations.actions.replace",
                    run: () => this.replace(registration),
                  },
                ]
              : []),
            ...(!isWithdrawn(registration)
              ? [
                  {
                    icon: "mat:person_remove",
                    labelKey: "registrations.actions.withdraw",
                    run: () => this.withdraw(registration),
                    danger: true,
                  },
                ]
              : []),
            {
              icon: "mat:history",
              labelKey: "registrations.actions.history",
              run: () => this.history(registration),
            },
          ]
        : []),
      ...(this.editable()
        ? [
            {
              icon: "mat:remove_circle",
              labelKey: "registrations.actions.remove",
              run: () => this.remove(registration),
              danger: true,
            },
          ]
        : []),
    ];
  }

  /** Name of the registration's group as the backend says it (withdrawn teams keep theirs); null when it has none */
  groupName(registration: Registration): string | null {
    return (
      registration.group?.name ??
      this.groupNames()?.get(registration.id) ??
      null
    );
  }

  readonly filters = signal({ search: "" });
  readonly filtersForm = form(this.filters, (filter) => {
    debounce(filter.search, 300);
  });

  private readonly list = listState({
    filters: this.filters,
    defaultSort: { active: "created_at", direction: "desc" },
    resetOn: this.tournamentId,
    pageSize: mobilePageSize(this.isMobile()),
    load: (query) => this.api.list(this.tournamentId, query),
  });

  readonly paging = this.list.paging;
  readonly resource = this.list.resource;
  readonly rows = this.list.rows;
  readonly total = this.list.total;
  readonly hasFilters = this.list.hasFilters;

  private readonly tableCard = viewChild<ElementRef<HTMLElement>>("tableCard");

  /** Phones: back to the top of the table on a page change (there are no filters to fold) */
  readonly changePage = mobileList({
    filters: this.filters,
    activeKeys: [],
    changePage: this.list.changePage,
    tableCard: this.tableCard,
  }).changePage;

  /** Totals of the whole tournament, whatever the search or the page */
  private readonly summary = computed(
    () => resourceValue(this.resource)?.summary,
  );
  readonly registeredCount = computed(
    () =>
      resourceValue(this.resource)?.meta.active_count ??
      this.summary()?.["registered"] ??
      this.total(),
  );
  readonly withdrawnCount = computed(
    () => resourceValue(this.resource)?.meta.withdrawn_count ?? 0,
  );
  readonly bannedCount = computed(() => this.summary()?.["banned"] ?? 0);
  protected readonly isBanned = isBanned;
  protected readonly isWithdrawn = isWithdrawn;

  readonly crumbs = computed(() => [
    this.transloco.translate("nav.tournaments"),
    this.transloco.translate("nav.registrations"),
  ]);

  register(): void {
    const tournament = this.tournament();

    if (!tournament || !this.editable()) {
      return;
    }

    this.dialog
      .open<RegistrationDialogComponent, RegistrationDialogData, boolean>(
        RegistrationDialogComponent,
        {
          data: { tournamentId: tournament.id },
          width: "560px",
          maxWidth: "95vw",
        },
      )
      .afterClosed()
      .subscribe((saved) => {
        if (saved) {
          this.resource.reload();
          this.snackbar.notifySuccess("registrations.registered");
        }
      });
  }

  withdraw(registration: Registration): void {
    const tournament = this.tournament();

    if (!tournament || !this.canWithdraw()) {
      return;
    }

    this.dialog
      .open<WithdrawDialogComponent, WithdrawDialogData, WithdrawResult>(
        WithdrawDialogComponent,
        {
          data: {
            tournamentId: tournament.id,
            registration,
          },
          width: "560px",
          maxWidth: "95vw",
          autoFocus: "dialog",
        },
      )
      .afterClosed()
      .subscribe((result) => {
        if (result) {
          this.resource.reload();
          this.snackbar.success(this.withdrawMessage(result));
        }
      });
  }

  history(registration: Registration): void {
    const tournament = this.tournament();

    if (!tournament) {
      return;
    }

    this.dialog.open<TeamChangesDialogComponent, TeamChangesDialogData>(
      TeamChangesDialogComponent,
      {
        data: { tournamentId: tournament.id, registration },
        width: "520px",
        maxWidth: "95vw",
        autoFocus: "dialog",
      },
    );
  }

  replace(registration: Registration): void {
    const tournament = this.tournament();

    if (!tournament || !this.canReplace()) {
      return;
    }

    this.dialog
      .open<ReplaceDialogComponent, ReplaceDialogData, ReplaceResult>(
        ReplaceDialogComponent,
        {
          data: { tournamentId: tournament.id, registration },
          width: "560px",
          maxWidth: "95vw",
          autoFocus: "dialog",
        },
      )
      .afterClosed()
      .subscribe((result) => {
        if (result) {
          this.resource.reload();
          this.snackbar.success(
            `${this.transloco.translate("registrations.replaced")} ${this.transloco.translate("registrations.replacedRoster")}`,
          );
        }
      });
  }

  /** "Equipo dado de baja. Sus 3 partidos pendientes se conservan; quedaron libres 12 jugadores." */
  private withdrawMessage(result: WithdrawResult): string {
    const t = (key: string, count: number) =>
      this.transloco.translate(
        `registrations.withdrawResult.${key}.${count === 1 ? "one" : "other"}`,
        { count },
      );
    const parts = [
      result.pending_matches > 0 ? t("pending", result.pending_matches) : "",
      result.players_released > 0 ? t("released", result.players_released) : "",
    ].filter(Boolean);
    const done = this.transloco.translate("registrations.withdrawnDone");

    return parts.length
      ? `${done} ${parts.join(this.transloco.translate("registrations.withdrawResult.join"))}.`
      : done;
  }

  /** The confirmation names the delegate too: teams can share a name */
  remove(registration: Registration): void {
    const tournament = this.tournament();

    if (!tournament || !this.editable()) {
      return;
    }

    const { team } = registration;

    this.confirmDialog
      .confirm(
        team.manager
          ? {
              key: "registrations.remove",
              params: { team: team.name, manager: team.manager.name },
            }
          : {
              key: "registrations.removeNoManager",
              params: { team: team.name },
            },
      )
      .subscribe((confirmed) => {
        if (!confirmed) {
          return;
        }

        this.api.remove(tournament.id, registration.id).subscribe({
          next: () => {
            this.resource.reload();
            this.snackbar.notifySuccess("registrations.removed");
          },
          error: (error: unknown) => this.snackbar.notifyFailure(error),
        });
      });
  }
}
