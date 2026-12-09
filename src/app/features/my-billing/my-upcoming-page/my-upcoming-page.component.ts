import { CurrencyPipe } from "@angular/common";
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
} from "@angular/core";
import { MatButtonModule } from "@angular/material/button";
import { MatTooltipModule } from "@angular/material/tooltip";
import { MatIconModule } from "@angular/material/icon";
import { MatPaginatorModule } from "@angular/material/paginator";
import { MatProgressBarModule } from "@angular/material/progress-bar";
import { RouterLink } from "@angular/router";
import { TranslocoPipe, TranslocoService } from "@jsverse/transloco";
import { AppBreadcrumbsComponent } from "@ui/components/app-breadcrumbs/app-breadcrumbs.component";
import { AppPageLayoutContentDirective } from "@ui/components/app-page-layout/app-page-layout-content.directive";
import { AppPageLayoutComponent } from "@ui/components/app-page-layout/app-page-layout.component";
import { AppSecondaryToolbarComponent } from "@ui/components/app-secondary-toolbar/app-secondary-toolbar.component";
import { resourceValue } from "../../../core/http/resource-value";
import { LeagueContextService } from "../../../core/league-context/league-context.service";
import { localPaging } from "../../../shared/list-state/local-paging";
import { LeagueRequiredComponent } from "../../../shared/league-required/league-required.component";
import { injectIsMobile } from "../../../shared/responsive/is-mobile";
import {
  BillingPeriodItem,
  BillingPeriodsComponent,
} from "../../billing/billing-periods/billing-periods.component";
import { BillingStatComponent } from "../../billing/billing-stat/billing-stat.component";
import { EmptyStateComponent } from "../../../shared/empty-state/empty-state.component";
import { MyPlansApi } from "../../my-plans/my-plans.api";
import { MyBillingApi } from "../my-billing.api";
import { LeagueBillingBannerComponent } from "../../../shared/billing-access/league-billing-banner.component";

/** The next charges of the active league, for its administrator */
@Component({
  selector: "app-my-upcoming-page",
  templateUrl: "./my-upcoming-page.component.html",
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    LeagueBillingBannerComponent,
    AppBreadcrumbsComponent,
    AppPageLayoutComponent,
    AppPageLayoutContentDirective,
    AppSecondaryToolbarComponent,
    BillingPeriodsComponent,
    BillingStatComponent,
    CurrencyPipe,
    EmptyStateComponent,
    LeagueRequiredComponent,
    MatButtonModule,
    MatTooltipModule,
    MatIconModule,
    MatPaginatorModule,
    MatProgressBarModule,
    RouterLink,
    TranslocoPipe,
  ],
})
export class MyUpcomingPageComponent {
  private readonly transloco = inject(TranslocoService);

  readonly leagueContext = inject(LeagueContextService);
  readonly isMobile = injectIsMobile();

  private readonly plansResource = inject(MyPlansApi).plans();
  /** Without a plan there is nothing to charge */
  readonly noPlans = computed(
    () => resourceValue(this.plansResource)?.length === 0,
  );

  readonly resource = inject(MyBillingApi).upcoming();
  private readonly upcoming = computed(() => resourceValue(this.resource));
  readonly totals = computed(() => this.upcoming()?.totals);
  /** `undefined` until the first answer */
  readonly charges = computed<BillingPeriodItem[] | undefined>(() =>
    this.upcoming()?.data.map((charge) => ({
      ...charge,
      discount:
        charge.discount_percentage === null
          ? null
          : {
              name: charge.discount_name ?? "",
              percentage: charge.discount_percentage,
              // The same terms the superadmin's billing tells
              ...(charge.discount_duration_type && {
                duration_type: charge.discount_duration_type,
                duration_months: charge.discount_duration_months,
              }),
            },
    })),
  );

  /** Tournaments that will pay something, of all of them: a full discount does not */
  readonly chargedCount = computed(() => ({
    charged: (this.charges() ?? []).filter((charge) => charge.amount > 0)
      .length,
    total: this.charges()?.length ?? 0,
  }));

  /** The table's pages; the total above it covers every charge */
  private readonly list = localPaging(
    computed(() => this.charges() ?? []),
    this.leagueContext.activeLeagueId,
  );
  readonly paging = this.list.paging;
  readonly rows = this.list.rows;
  readonly total = this.list.total;
  readonly changePage = this.list.changePage;

  readonly crumbs = computed(() => [
    this.transloco.translate("nav.billing"),
    this.transloco.translate("nav.upcoming"),
  ]);
}
