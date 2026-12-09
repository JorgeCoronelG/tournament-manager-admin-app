import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
} from "@angular/core";
import { MatButtonModule } from "@angular/material/button";
import { MatProgressBarModule } from "@angular/material/progress-bar";
import { TranslocoPipe, TranslocoService } from "@jsverse/transloco";
import { AppBreadcrumbsComponent } from "@ui/components/app-breadcrumbs/app-breadcrumbs.component";
import { AppPageLayoutContentDirective } from "@ui/components/app-page-layout/app-page-layout-content.directive";
import { AppPageLayoutComponent } from "@ui/components/app-page-layout/app-page-layout.component";
import { AppSecondaryToolbarComponent } from "@ui/components/app-secondary-toolbar/app-secondary-toolbar.component";
import { resourceValue } from "../../../core/http/resource-value";
import { LeagueContextService } from "../../../core/league-context/league-context.service";
import { EmptyStateComponent } from "../../../shared/empty-state/empty-state.component";
import { LeagueRequiredComponent } from "../../../shared/league-required/league-required.component";
import { MyPlanCardComponent } from "../my-plan-card/my-plan-card.component";
import { NextChargeCardComponent } from "../next-charge-card/next-charge-card.component";
import { MyPlansApi } from "../my-plans.api";
import { LeagueBillingBannerComponent } from "../../../shared/billing-access/league-billing-banner.component";

/** The plans of the active league, for its administrator */
@Component({
  selector: "app-my-plans-page",
  templateUrl: "./my-plans-page.component.html",
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    LeagueBillingBannerComponent,
    AppBreadcrumbsComponent,
    AppPageLayoutComponent,
    AppPageLayoutContentDirective,
    AppSecondaryToolbarComponent,
    EmptyStateComponent,
    LeagueRequiredComponent,
    MatButtonModule,
    MatProgressBarModule,
    MyPlanCardComponent,
    NextChargeCardComponent,
    TranslocoPipe,
  ],
})
export class MyPlansPageComponent {
  private readonly transloco = inject(TranslocoService);

  readonly leagueContext = inject(LeagueContextService);

  readonly plansResource = inject(MyPlansApi).plans();
  readonly plans = computed(() => resourceValue(this.plansResource));

  readonly crumbs = computed(() => [this.transloco.translate("nav.myPlans")]);
}
