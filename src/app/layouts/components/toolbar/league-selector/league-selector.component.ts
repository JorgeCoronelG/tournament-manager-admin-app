import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  signal,
} from "@angular/core";
import { MatButtonModule } from "@angular/material/button";
import { MatIconModule } from "@angular/material/icon";
import { MatSelectModule } from "@angular/material/select";
import { MatTooltipModule } from "@angular/material/tooltip";
import { RouterLink } from "@angular/router";
import { TranslocoPipe } from "@jsverse/transloco";
import { LeagueContextService } from "../../../../core/league-context/league-context.service";
import { CurrentUserService } from "../../../../core/user/current-user.service";
import { injectIsMobile } from "../../../../shared/responsive/is-mobile";
import { SpinnerComponent } from "../../../../shared/spinner/spinner.component";

/** From this many leagues on, the list gets a search box */
const SEARCH_FROM = 8;

/** Width of the list of leagues, and on a phone */
const PANEL_WIDTH = "20rem";
const PANEL_WIDTH_MOBILE = "16rem";

/** Longest league name the toolbar shows before cutting it with an ellipsis */
const MAX_NAME_LENGTH = 15;

/**
 * Shows the active league in the toolbar and lets the user switch it. Renders
 * nothing for users without the `leagues.select` capability.
 */
@Component({
  selector: "app-league-selector",
  templateUrl: "./league-selector.component.html",
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: "block min-w-0" },
  imports: [
    SpinnerComponent,
    MatButtonModule,
    MatIconModule,
    MatSelectModule,
    MatTooltipModule,
    RouterLink,
    TranslocoPipe,
  ],
})
export class LeagueSelectorComponent {
  private readonly currentUser = inject(CurrentUserService);
  private readonly context = inject(LeagueContextService);
  private readonly isMobile = injectIsMobile();

  readonly leagues = this.context.leagues;
  readonly active = this.context.activeLeague;
  readonly isLoading = this.context.isLoading;
  readonly error = this.context.error;
  readonly allInactive = this.context.allInactive;
  readonly disabled = this.context.disabled;

  readonly visible = computed(() => this.currentUser.can("leagues.select"));
  /** The superadmin can create the league that is missing; a league admin cannot */
  readonly canManageLeagues = computed(() =>
    this.currentUser.can("leagues.manage"),
  );

  /**
   * Fixed width of the list, so it does not change with what it shows. On a
   * phone it is narrower: it opens aligned to the selector's right edge and
   * leaves room on the left instead of touching the edge of the screen
   */
  readonly panelWidth = computed(() =>
    this.isMobile() ? PANEL_WIDTH_MOBILE : PANEL_WIDTH,
  );

  readonly query = signal("");
  readonly searchable = computed(() => this.leagues().length >= SEARCH_FROM);
  readonly filtered = computed(() => {
    const query = this.query().trim().toLowerCase();

    return query
      ? this.leagues().filter((league) =>
          league.name.toLowerCase().includes(query),
        )
      : this.leagues();
  });

  /** The name as the toolbar shows it: cut at 15 characters with an ellipsis */
  short(name: string): string {
    return name.length > MAX_NAME_LENGTH
      ? `${name.slice(0, MAX_NAME_LENGTH)}…`
      : name;
  }

  select(id: number): void {
    this.context.select(id);
  }

  /** An option of the list: a league, or `null` for every league */
  choose(id: number | null): void {
    if (id === null) {
      this.clear();
    } else {
      this.select(id);
    }
  }

  /** The search starts over every time the list opens */
  opened(open: boolean): void {
    if (!open) {
      this.query.set("");
    }
  }

  clear(): void {
    this.context.clear();
  }

  reload(): void {
    this.context.reload();
  }

  search(event: Event): void {
    this.query.set((event.target as HTMLInputElement).value);
  }

  /** The select keeps its typeahead, space and arrow keys to itself unless told otherwise */
  keepKeys(event: Event): void {
    event.stopPropagation();
  }
}
