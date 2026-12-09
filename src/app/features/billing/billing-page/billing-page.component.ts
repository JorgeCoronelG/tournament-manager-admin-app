import { CurrencyPipe } from "@angular/common";
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  linkedSignal,
  signal,
  untracked,
} from "@angular/core";
import { toSignal } from "@angular/core/rxjs-interop";
import { EMPTY } from "rxjs";
import { ActivatedRoute } from "@angular/router";
import { MatButtonModule } from "@angular/material/button";
import { MatDialog } from "@angular/material/dialog";
import { MatFormFieldModule } from "@angular/material/form-field";
import { MatIconModule } from "@angular/material/icon";
import { MatPaginatorModule } from "@angular/material/paginator";
import { MatProgressBarModule } from "@angular/material/progress-bar";
import { MatSelectModule } from "@angular/material/select";
import { form, FormField } from "@angular/forms/signals";
import { TranslocoPipe, TranslocoService } from "@jsverse/transloco";
import { AppBreadcrumbsComponent } from "@ui/components/app-breadcrumbs/app-breadcrumbs.component";
import { AppPageLayoutContentDirective } from "@ui/components/app-page-layout/app-page-layout-content.directive";
import { AppPageLayoutComponent } from "@ui/components/app-page-layout/app-page-layout.component";
import { AppSecondaryToolbarComponent } from "@ui/components/app-secondary-toolbar/app-secondary-toolbar.component";
import { LeagueContextService } from "../../../core/league-context/league-context.service";
import { resourceValue } from "../../../core/http/resource-value";
import { LeagueRequiredComponent } from "../../../shared/league-required/league-required.component";
import { listState } from "../../../shared/list-state/list-state";
import { injectIsMobile } from "../../../shared/responsive/is-mobile";
import { monthLabel, monthOf, shiftMonth } from "../billing-dates";
import {
  billingFilters,
  leagueBillingFilters,
} from "../billing-filters/billing-filters";
import { BillingFiltersComponent } from "../billing-filters/billing-filters.component";
import { openBillingAdjustment } from "../billing-adjustment-dialog/billing-adjustment-dialog.component";
import { BillingChanges, reloadOnBillingChange } from "../billing-changes";
import {
  openBillingPayment,
  PayablePeriod,
} from "../billing-payment-dialog/billing-payment-dialog.component";
import { undoBillingPayment } from "../undo-billing-payment";
import {
  BillingPeriodItem,
  BillingPeriodsComponent,
} from "../billing-periods/billing-periods.component";
import { BillingStatComponent } from "../billing-stat/billing-stat.component";
import { BillingApi } from "../billing.api";
import {
  BillingFilters,
  BillingRow,
  MonthlyBilling,
  UpcomingCharge,
} from "../billing.model";
import { openTournamentBilling } from "../open-tournament-billing";
import { STATUS_FILTERS } from "../payment-status";
import { LeagueBillingBannerComponent } from "../../../shared/billing-access/league-billing-banner.component";

/**
 * The billing periods that start in a month. Informative: nothing is charged.
 * The superadmin records payments; with `ofLeague` in the route data it is the
 * league's own read-only view.
 */
@Component({
  selector: "app-billing-page",
  templateUrl: "./billing-page.component.html",
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    LeagueBillingBannerComponent,
    AppBreadcrumbsComponent,
    AppPageLayoutComponent,
    AppPageLayoutContentDirective,
    AppSecondaryToolbarComponent,
    BillingFiltersComponent,
    BillingPeriodsComponent,
    BillingStatComponent,
    CurrencyPipe,
    FormField,
    LeagueRequiredComponent,
    MatButtonModule,
    MatFormFieldModule,
    MatIconModule,
    MatPaginatorModule,
    MatProgressBarModule,
    MatSelectModule,
    TranslocoPipe,
  ],
})
export class BillingPageComponent {
  private readonly api = inject(BillingApi);
  private readonly dialog = inject(MatDialog);
  private readonly transloco = inject(TranslocoService);

  readonly isMobile = injectIsMobile();

  private readonly changes = inject(BillingChanges);
  private readonly undoPayment = undoBillingPayment();
  readonly leagueContext = inject(LeagueContextService, { optional: true });

  readonly ofLeague =
    inject(ActivatedRoute, { optional: true })?.snapshot.data["ofLeague"] ===
    true;
  readonly scope = this.ofLeague ? leagueBillingFilters() : billingFilters();
  readonly month = signal(monthOf(new Date()));
  /** Only this page filters by payment: upcoming charges have none yet */
  readonly status = signal<BillingFilters["status"]>("");
  readonly statusField = form(this.status);
  readonly statuses = STATUS_FILTERS;
  readonly monthLabel = computed(() => monthLabel(this.month()));

  private readonly filters = computed<BillingFilters>(() => ({
    month: this.month(),
    leagueId: this.scope.leagueId(),
    tournamentId: this.scope.tournamentId(),
    status: this.status(),
  }));

  private readonly list = listState<BillingFilters, BillingRow, MonthlyBilling>(
    {
      filters: this.filters,
      defaultSort: { active: "", direction: "" },
      // Another league's rows must not linger while this one's load
      resetOn: this.ofLeague ? this.scope.leagueId : undefined,
      load: (query) =>
        this.ofLeague
          ? this.api.leagueMonth(query, this.scope.ready)
          : this.api.month(query, this.scope.ready),
    },
  );
  readonly resource = this.list.resource;
  readonly rows = this.list.rows;
  readonly total = this.list.total;
  readonly paging = this.list.paging;
  readonly changePage = this.list.changePage;
  readonly sortState = this.list.sortState;
  readonly sort = this.list.sort;

  /** `?torneo=ID&mes=Y-m`: what a warning's "Ver facturación" asks for */
  private readonly linked = toSignal(
    inject(ActivatedRoute, { optional: true })?.queryParamMap ?? EMPTY,
  );
  private applied: unknown;
  private readonly followLink = effect(() => {
    const params = this.linked();

    // Waits for the league, which empties the tournament filter when it changes
    if (
      !this.ofLeague ||
      !params ||
      params === this.applied ||
      this.scope.leagueId() === ""
    ) {
      return;
    }

    this.applied = params;
    const tournament = Number(params.get("torneo"));
    const month = params.get("mes");

    untracked(() => {
      if (tournament) {
        this.scope.tournamentId.set(tournament);
      }

      if (month && /^\d{4}-\d{2}$/.test(month)) {
        this.month.set(month);
      }
    });
  });

  // Another page, month, filter or order starts with nothing selected, and so
  // does a payment
  private readonly selectedIds = linkedSignal<unknown, ReadonlySet<number>>({
    source: () => [
      this.filters(),
      this.paging(),
      this.sortState(),
      this.changes.payments(),
    ],
    computation: () => new Set<number>(),
  });
  /** Only what is on screen and still pending */
  private readonly selectedRows = computed(() =>
    this.rows().filter(
      (row) =>
        row.id !== undefined &&
        row.payment_status === "pending" &&
        this.selectedIds().has(row.id),
    ),
  );
  readonly selected = computed<ReadonlySet<number>>(
    () => new Set(this.selectedRows().map((row) => row.id as number)),
  );
  readonly selection = computed(() => ({
    count: this.selectedRows().length,
    total:
      this.selectedRows().reduce(
        (cents, row) => cents + Math.round(row.amount * 100),
        0,
      ) / 100,
  }));

  constructor() {
    // An adjustment changes the rows and the totals of the month
    reloadOnBillingChange(this.resource);

    // Phones show cards, without headers to order or to clear the order: they
    // use the default one, also after turning a screen that had one chosen
    effect(() => {
      if (this.isMobile() && untracked(this.sortState).active) {
        this.sort({ active: "", direction: "" });
      }
    });
  }
  /** Also while the filters are being decided, so nothing reads as empty */
  readonly loading = computed(
    () => !this.scope.ready() || this.resource.isLoading(),
  );

  // The totals stay on screen while another page loads, not while other
  // filters do: those figures are no longer the ones asked for
  private readonly lastTotals = linkedSignal<
    { totals: MonthlyBilling["totals"] | undefined; filters: BillingFilters },
    MonthlyBilling["totals"] | undefined
  >({
    source: () => ({
      totals: resourceValue(this.resource)?.totals,
      filters: this.filters(),
    }),
    computation: ({ totals, filters }, previous) =>
      totals ??
      (previous?.source.filters === filters ? previous.value : undefined),
  });
  readonly totals = computed(() =>
    this.resource.error() ? undefined : this.lastTotals(),
  );

  readonly crumbs = computed(() => [
    this.transloco.translate("nav.billing"),
    ...(this.ofLeague ? [this.transloco.translate("nav.manage")] : []),
  ]);

  toggleSelected(id: number): void {
    this.selectedIds.update((current) => {
      const next = new Set(current);

      if (!next.delete(id)) {
        next.add(id);
      }

      return next;
    });
  }

  toggleAll(): void {
    const pending = this.rows()
      .filter((row) => row.id !== undefined && row.payment_status === "pending")
      .map((row) => row.id as number);
    const all = pending.every((id) => this.selected().has(id));

    this.selectedIds.set(new Set(all ? [] : pending));
  }

  clearSelection(): void {
    this.selectedIds.set(new Set());
  }

  paySelected(): void {
    this.openPayment(this.selectedRows());
  }

  payPeriod(period: BillingPeriodItem): void {
    this.openPayment([period]);
  }

  undoPay(period: BillingPeriodItem): void {
    const { id, tournament } = period;

    if (id !== undefined && tournament) {
      void this.undoPayment({
        id,
        number: period.number,
        amount: period.amount,
        paidOn: period.payment?.paid_on ?? null,
        tournamentId: tournament.id,
        tournamentName: tournament.name,
        leagueName: period.league?.name ?? "",
      });
    }
  }

  private openPayment(periods: BillingPeriodItem[]): void {
    const payable: PayablePeriod[] = periods.map((period) => ({
      id: period.id as number,
      number: period.number,
      amount: period.amount,
      tournamentName: period.tournament?.name ?? "",
      leagueName: period.league?.name ?? "",
    }));

    if (payable.length) {
      openBillingPayment(this.dialog, payable);
    }
  }

  moveMonth(offset: number): void {
    this.month.update((month) => shiftMonth(month, offset));
  }

  adjustPeriod(period: BillingPeriodItem): void {
    const { id, tournament, league } = period;

    if (id === undefined || !tournament) {
      return;
    }

    openBillingAdjustment(this.dialog, {
      tournament,
      leagueName: league?.name ?? "",
      period: { ...period, id, adjustment: period.adjustment ?? null },
    });
  }

  openTournament(row: UpcomingCharge): void {
    openTournamentBilling(
      this.dialog,
      this.ofLeague
        ? {
            ...row,
            league: {
              id: this.scope.leagueId() as number,
              name: this.leagueContext?.activeLeague()?.name ?? "",
            },
          }
        : row,
      this.ofLeague,
    );
  }
}
