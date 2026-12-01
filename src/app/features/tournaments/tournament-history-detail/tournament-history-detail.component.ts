import {
  afterRenderEffect,
  ChangeDetectionStrategy,
  Component,
  computed,
  ElementRef,
  inject,
  viewChild,
} from "@angular/core";
import { toSignal } from "@angular/core/rxjs-interop";
import { MatButtonModule } from "@angular/material/button";
import { MatIconModule } from "@angular/material/icon";
import { MatTabNav, MatTabsModule } from "@angular/material/tabs";
import {
  ActivatedRoute,
  RouterLink,
  RouterLinkActive,
  RouterOutlet,
} from "@angular/router";
import { TranslocoPipe, TranslocoService } from "@jsverse/transloco";
import { map } from "rxjs";
import {
  AppBreadcrumbsComponent,
  Crumb,
} from "@ui/components/app-breadcrumbs/app-breadcrumbs.component";
import { AppPageLayoutContentDirective } from "@ui/components/app-page-layout/app-page-layout-content.directive";
import { AppPageLayoutComponent } from "@ui/components/app-page-layout/app-page-layout.component";
import { AppSecondaryToolbarComponent } from "@ui/components/app-secondary-toolbar/app-secondary-toolbar.component";
import { LeagueContextService } from "../../../core/league-context/league-context.service";
import { GroupsApi } from "../../groups/groups.api";
import { TournamentStatusChipComponent } from "../tournament-status-chip/tournament-status-chip.component";
import { TournamentsApi } from "../tournaments.api";
import { resourceValue } from "../../../core/http/resource-value";

/**
 * The detail of a finished tournament, read only: its header and a tab per section,
 * each with its own route so the link can be shared and reloading keeps the tab.
 */
@Component({
  selector: "app-tournament-history-detail",
  templateUrl: "./tournament-history-detail.component.html",
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    AppBreadcrumbsComponent,
    AppPageLayoutComponent,
    AppPageLayoutContentDirective,
    AppSecondaryToolbarComponent,
    MatButtonModule,
    MatIconModule,
    MatTabsModule,
    RouterLink,
    RouterLinkActive,
    RouterOutlet,
    TournamentStatusChipComponent,
    TranslocoPipe,
  ],
})
export class TournamentHistoryDetailComponent {
  private readonly route = inject(ActivatedRoute);
  private readonly transloco = inject(TranslocoService);

  protected readonly leagueContext = inject(LeagueContextService);

  private readonly id = toSignal(
    this.route.paramMap.pipe(map((params) => Number(params.get("id")) || null)),
    { initialValue: null },
  );

  protected readonly tournamentResource = inject(TournamentsApi).get(
    computed(() => this.id() ?? undefined),
  );

  /** A tournament that is not in the league, does not exist or is not finished has no detail */
  protected readonly tournament = computed(() => {
    const value = this.tournamentResource.hasValue()
      ? this.tournamentResource.value()
      : undefined;

    return value?.status === "finished" ? value : undefined;
  });

  protected readonly notFound = computed(
    () =>
      this.id() === null ||
      !!this.tournamentResource.error() ||
      (this.tournamentResource.hasValue() && !this.tournament()),
  );

  /** The year of the start date: the season */
  protected readonly season = computed(
    () => this.tournament()?.start_date.slice(0, 4) ?? "",
  );

  // Only a tournament with playoffs gets the tab
  private readonly groupsResource = inject(GroupsApi).view(
    computed(() => this.tournament()?.id),
  );
  protected readonly playoffsCount = computed(
    () => resourceValue(this.groupsResource)?.playoffs.length ?? 0,
  );
  protected readonly hasPlayoffs = computed(() => this.playoffsCount() > 0);

  private readonly tabNav = viewChild(MatTabNav);
  private readonly tabNavElement = viewChild(MatTabNav, { read: ElementRef });

  constructor() {
    // A tab opened by its URL can be out of view on a phone. It runs again when
    // the playoffs tab shows up, which pushes the ones after it further right.
    afterRenderEffect(() => {
      this.hasPlayoffs();
      const nav = this.tabNav();
      const host: HTMLElement | undefined = this.tabNavElement()?.nativeElement;

      if (nav && host) {
        // The router marks the active link and Material measures them first
        setTimeout(() => this.showActiveTab(nav, host));
      }
    });
  }

  private showActiveTab(nav: MatTabNav, host: HTMLElement): void {
    nav.updatePagination();

    // The arrows that pagination adds make the visible area narrower
    requestAnimationFrame(() => {
      const link = host.querySelector<HTMLElement>(".mdc-tab--active");
      const view = host.querySelector<HTMLElement>(
        ".mat-mdc-tab-link-container",
      );

      if (link && view) {
        const hidden = link.offsetLeft + link.offsetWidth - view.clientWidth;

        if (hidden > 0) {
          nav.scrollDistance = hidden;
        }
      }
    });
  }

  protected readonly crumbs = computed<Crumb[]>(() => [
    this.transloco.translate("nav.tournaments"),
    {
      label: this.transloco.translate("nav.history"),
      link: "/dashboard/torneos/historial",
    },
    ...(this.tournament() ? [this.tournament()!.name] : []),
  ]);
}
