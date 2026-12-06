import { CurrencyPipe } from "@angular/common";
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
} from "@angular/core";
import { MatButtonModule } from "@angular/material/button";
import { MatDialog } from "@angular/material/dialog";
import { MatIconModule } from "@angular/material/icon";
import { MatPaginatorModule } from "@angular/material/paginator";
import { MatProgressBarModule } from "@angular/material/progress-bar";
import { TranslocoPipe, TranslocoService } from "@jsverse/transloco";
import { AppBreadcrumbsComponent } from "@ui/components/app-breadcrumbs/app-breadcrumbs.component";
import { AppPageLayoutContentDirective } from "@ui/components/app-page-layout/app-page-layout-content.directive";
import { AppPageLayoutComponent } from "@ui/components/app-page-layout/app-page-layout.component";
import { AppSecondaryToolbarComponent } from "@ui/components/app-secondary-toolbar/app-secondary-toolbar.component";
import { resourceValue } from "../../../core/http/resource-value";
import { localPaging } from "../../../shared/list-state/local-paging";
import { injectIsMobile } from "../../../shared/responsive/is-mobile";
import { billingFilters } from "../billing-filters/billing-filters";
import { BillingFiltersComponent } from "../billing-filters/billing-filters.component";
import { BillingPeriodsComponent } from "../billing-periods/billing-periods.component";
import { BillingStatComponent } from "../billing-stat/billing-stat.component";
import { BillingApi } from "../billing.api";
import { BillingScope, UpcomingCharge } from "../billing.model";
import { openTournamentBilling } from "../open-tournament-billing";

/** The next charge of each active tournament, paginated here */
@Component({
  selector: "app-upcoming-page",
  templateUrl: "./upcoming-page.component.html",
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
    MatButtonModule,
    MatIconModule,
    MatPaginatorModule,
    MatProgressBarModule,
    TranslocoPipe,
  ],
})
export class UpcomingPageComponent {
  private readonly dialog = inject(MatDialog);
  private readonly transloco = inject(TranslocoService);

  readonly isMobile = injectIsMobile();
  readonly scope = billingFilters();

  private readonly filters = computed<BillingScope>(() => ({
    leagueId: this.scope.leagueId(),
    tournamentId: this.scope.tournamentId(),
  }));

  readonly resource = inject(BillingApi).upcoming(
    this.filters,
    this.scope.ready,
  );
  /** Also while the filters are being decided, so nothing reads as empty */
  readonly loading = computed(
    () => !this.scope.ready() || this.resource.isLoading(),
  );
  private readonly upcoming = computed(() => resourceValue(this.resource));
  readonly totals = computed(() => this.upcoming()?.totals);
  private readonly charges = computed(() => this.upcoming()?.data ?? []);
  // Another filter starts again from the first page
  private readonly list = localPaging(this.charges, this.filters);
  readonly paging = this.list.paging;
  readonly rows = this.list.rows;
  readonly total = this.list.total;
  readonly changePage = this.list.changePage;

  readonly crumbs = computed(() => [
    this.transloco.translate("nav.billing"),
    this.transloco.translate("nav.upcoming"),
  ]);

  openTournament(row: UpcomingCharge): void {
    openTournamentBilling(this.dialog, row);
  }
}
