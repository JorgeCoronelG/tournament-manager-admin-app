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
import { resourceValue } from "../../../core/http/resource-value";
import { listState } from "../../../shared/list-state/list-state";
import { injectIsMobile } from "../../../shared/responsive/is-mobile";
import { monthLabel, monthOf, shiftMonth } from "../billing-dates";
import { billingFilters } from "../billing-filters/billing-filters";
import { BillingFiltersComponent } from "../billing-filters/billing-filters.component";
import { openBillingAdjustment } from "../billing-adjustment-dialog/billing-adjustment-dialog.component";
import { reloadOnBillingChange } from "../billing-changes";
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
  PaymentStatus,
  UpcomingCharge,
} from "../billing.model";
import { openTournamentBilling } from "../open-tournament-billing";
import { PAYMENT_STATUSES } from "../payment-status";

/** The billing periods that start in a month. Informative: nothing is charged. */
@Component({
  selector: "app-billing-page",
  templateUrl: "./billing-page.component.html",
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    AppBreadcrumbsComponent,
    AppPageLayoutComponent,
    AppPageLayoutContentDirective,
    AppSecondaryToolbarComponent,
    BillingFiltersComponent,
    BillingPeriodsComponent,
    BillingStatComponent,
    CurrencyPipe,
    FormField,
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

  readonly scope = billingFilters();
  readonly month = signal(monthOf(new Date()));
  /** Only this page filters by payment: upcoming charges have none yet */
  readonly status = signal<PaymentStatus | "">("");
  readonly statusField = form(this.status);
  readonly statuses = PAYMENT_STATUSES;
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
      load: (query) => this.api.month(query, this.scope.ready),
    },
  );
  readonly resource = this.list.resource;
  readonly rows = this.list.rows;
  readonly total = this.list.total;
  readonly paging = this.list.paging;
  readonly changePage = this.list.changePage;
  readonly sortState = this.list.sortState;
  readonly sort = this.list.sort;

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

  readonly crumbs = computed(() => [this.transloco.translate("nav.billing")]);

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
    openTournamentBilling(this.dialog, row);
  }
}
