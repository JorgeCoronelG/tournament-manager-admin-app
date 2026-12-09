import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  signal,
} from "@angular/core";
import { MatIconModule } from "@angular/material/icon";
import { RouterLink } from "@angular/router";
import { TranslocoPipe, TranslocoService } from "@jsverse/transloco";
import { LeagueContextService } from "../../core/league-context/league-context.service";
import { resourceValue } from "../../core/http/resource-value";
import { billingDate } from "../../features/billing/billing-dates";
import { ScrollFadeComponent } from "../scroll-fade/scroll-fade.component";
import { BillingContactTextComponent } from "./billing-contact-text.component";
import { leagueBillingAccess } from "./billing-access";
import { LeagueBillingAccess, pendingMonth } from "./billing-access.model";
import { leagueShortName, namedTournaments } from "./whatsapp";

/** From this many tournaments in a state on, they share one warning */
const GROUPED_FROM = 2;

type Item = LeagueBillingAccess["tournaments"][number];

interface Notice {
  state: "suspended" | "grace";
  /** `one` names its tournament in the title, `many` counts and lists them */
  size: "one" | "many";
  params: Record<string, unknown>;
  /** The tournaments of a shared warning */
  rows: Array<{
    id: number;
    name: string;
    detail: string;
    query: Notice["query"];
  }>;
  /** Gestión, filtered by the tournament when there is only one */
  query: Record<string, string | number>;
  /** What the chat with Velto opens with */
  message: string;
}

/** Whole days from today to a Y-m-d date */
function daysUntil(date: string): number {
  const [year, month, day] = date.split("-").map(Number);
  const today = new Date();

  return Math.round(
    (Date.UTC(year, month - 1, day) -
      Date.UTC(today.getFullYear(), today.getMonth(), today.getDate())) /
      86_400_000,
  );
}

/**
 * The tournaments of the league with pending payments, the suspended ones first;
 * it cannot be closed
 */
@Component({
  selector: "app-league-billing-banner",
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    BillingContactTextComponent,
    MatIconModule,
    RouterLink,
    ScrollFadeComponent,
    TranslocoPipe,
  ],
  template: `
    @if (notices().length) {
      <div class="mb-4 flex flex-col gap-3">
        @for (notice of notices(); track $index) {
          @let red = notice.state === "suspended";
          <div
            [class]="
              red
                ? 'border-red-300 bg-red-50 dark:border-red-400/30 dark:bg-red-400/10'
                : 'border-amber-300 bg-amber-50 dark:border-amber-400/30 dark:bg-amber-400/10'
            "
            class="flex items-start gap-3 rounded-lg border border-solid p-3 text-sm sm:p-4"
            role="status"
          >
            <mat-icon
              [class]="
                red
                  ? 'text-red-700 dark:text-red-300'
                  : 'text-amber-800 dark:text-amber-400'
              "
              [svgIcon]="red ? 'mat:lock' : 'mat:warning'"
              class="shrink-0"
            />
            <!-- Phones: the link goes under the text -->
            <div
              class="flex min-w-0 flex-1 flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-start sm:justify-between sm:gap-x-4"
            >
              <div class="min-w-0 break-words sm:flex-1">
                <p
                  [class]="
                    red
                      ? 'text-red-800 dark:text-red-300'
                      : 'text-amber-800 dark:text-amber-400'
                  "
                  class="m-0 font-semibold"
                >
                  {{
                    "billingAccess.league." +
                      notice.state +
                      "." +
                      notice.size +
                      ".title" | transloco: notice.params
                  }}
                </p>
                <app-billing-contact-text
                  [contact]="contact()"
                  [message]="notice.message"
                  [tone]="notice.state"
                  [text]="
                    'billingAccess.league.' +
                      notice.state +
                      '.' +
                      notice.size +
                      '.text' | transloco: notice.params
                  "
                  class="mt-1"
                />
              </div>
              @if (!inBilling() || notice.size === "one") {
                <a
                  [class]="
                    red
                      ? 'text-red-800 dark:text-red-300'
                      : 'text-amber-800 dark:text-amber-400'
                  "
                  [queryParams]="notice.query"
                  class="shrink-0 font-semibold underline max-sm:py-2"
                  routerLink="/dashboard/mi-facturacion/gestion"
                >
                  {{
                    (inBilling()
                      ? "billingAccess.league." + notice.state + ".periods"
                      : "billingAccess.league.link"
                    ) | transloco
                  }}
                </a>
              }
              @if (notice.rows.length) {
                <div class="w-full">
                  <button
                    (click)="toggle(notice.state)"
                    [attr.aria-expanded]="isOpen(notice.state)"
                    [class]="
                      red
                        ? 'text-red-800 dark:text-red-300'
                        : 'text-amber-800 dark:text-amber-400'
                    "
                    class="inline-flex cursor-pointer items-center gap-1 border-0 bg-transparent p-0 font-semibold max-sm:min-h-11"
                    type="button"
                  >
                    {{
                      (isOpen(notice.state)
                        ? "billingAccess.league.hide"
                        : "billingAccess.league.show"
                      ) | transloco
                    }}
                    <mat-icon
                      [svgIcon]="
                        isOpen(notice.state)
                          ? 'mat:expand_less'
                          : 'mat:expand_more'
                      "
                      class="!size-5 shrink-0 !text-xl"
                    />
                  </button>
                </div>
              }
              @if (notice.rows.length && isOpen(notice.state)) {
                <!-- From four on: three rows and a bit of the next one -->
                <app-scroll-fade
                  [mask]="true"
                  [maxHeight]="
                    notice.rows.length > 3
                      ? 'max-h-36 max-sm:max-h-48'
                      : 'max-h-none'
                  "
                  [thin]="true"
                  class="w-full sm:order-last"
                >
                  <ul
                    [class.pr-3]="notice.rows.length > 3"
                    class="m-0 list-none p-0"
                  >
                    @for (row of notice.rows; track row.id) {
                      <li class="border-0 border-t border-solid border-divider">
                        <!-- The whole row opens its pending month -->
                        <a
                          [class]="
                            red
                              ? 'hover:bg-red-600/10 focus-visible:bg-red-600/10 dark:hover:bg-red-300/10 dark:focus-visible:bg-red-300/10'
                              : 'hover:bg-amber-600/10 focus-visible:bg-amber-600/10 dark:hover:bg-amber-300/10 dark:focus-visible:bg-amber-300/10'
                          "
                          [queryParams]="row.query"
                          class="flex items-center gap-2 rounded px-2 py-2 text-inherit no-underline"
                          routerLink="/dashboard/mi-facturacion/gestion"
                        >
                          <span
                            class="flex min-w-0 flex-1 justify-between gap-x-4 max-sm:flex-col"
                          >
                            <span class="min-w-0 break-words">{{
                              row.name
                            }}</span>
                            <span class="text-secondary">{{ row.detail }}</span>
                          </span>
                          <mat-icon
                            [class]="
                              red
                                ? 'text-red-800 dark:text-red-300'
                                : 'text-amber-800 dark:text-amber-400'
                            "
                            class="!size-5 shrink-0 !text-xl"
                            svgIcon="mat:chevron_right"
                          />
                        </a>
                      </li>
                    }
                  </ul>
                </app-scroll-fade>
              }
            </div>
          </div>
        }
      </div>
    }
  `,
})
export class LeagueBillingBannerComponent {
  /** On Gestión itself the link names the periods it shows */
  readonly inBilling = input(false);

  private readonly resource = leagueBillingAccess();
  private readonly leagueContext = inject(LeagueContextService);
  private readonly transloco = inject(TranslocoService);

  readonly contact = computed(() => resourceValue(this.resource)?.contact);
  private readonly open = signal<ReadonlySet<Notice["state"]>>(new Set());

  isOpen(state: Notice["state"]): boolean {
    return this.open().has(state);
  }

  toggle(state: Notice["state"]): void {
    this.open.update((current) => {
      const next = new Set(current);

      if (!next.delete(state)) {
        next.add(state);
      }

      return next;
    });
  }

  readonly notices = computed<Notice[]>(() => {
    const access = resourceValue(this.resource);

    return (["suspended", "grace"] as const).flatMap((state): Notice[] => {
      const items = (access?.tournaments ?? []).filter(
        (item) => item.state === state,
      );
      const graceDays = access?.grace_days ?? 0;

      if (items.length >= GROUPED_FROM) {
        return [
          {
            state,
            size: "many" as const,
            params: { count: items.length },
            rows: items.map((item) => ({
              id: item.id,
              name: item.name,
              detail: this.rowDetail(item),
              query: this.linkTo(item, graceDays),
            })),
            query: {},
            message: this.message(`${state}Many`, {
              count: items.length,
              names: namedTournaments(items.map((item) => item.name)),
            }),
          },
        ];
      }

      return items.map((item) => ({
        state,
        size: "one" as const,
        params: { name: item.name, ...this.deadline(item) },
        rows: [],
        message: this.message(`${state}One`, {
          tournament: item.name,
          date: this.deadline(item).date,
        }),
        query: this.linkTo(item, graceDays),
      }));
    });
  });

  /** Gestión, on a tournament and the month that is pending */
  private linkTo({ id, blocked_from }: Item, graceDays: number) {
    return {
      torneo: id,
      ...(blocked_from ? { mes: pendingMonth(blocked_from, graceDays) } : {}),
    };
  }

  private message(key: string, params: Record<string, unknown>): string {
    return this.transloco.translate(`billingAccess.message.${key}`, {
      ...params,
      league: leagueShortName(this.leagueContext.activeLeague()?.name),
    });
  }

  /** "17 dic 2026 · 9 días", or since when it is blocked */
  private rowDetail({ state, blocked_from }: Item): string {
    if (!blocked_from) {
      return "";
    }

    const date = billingDate(blocked_from);

    if (state === "suspended") {
      return `Bloqueado desde el ${date}`;
    }

    const days = daysUntil(blocked_from);

    return `${date} · ${days === 1 ? "1 día" : `${days} días`}`;
  }

  private deadline({ blocked_from }: Item) {
    const days = blocked_from ? daysUntil(blocked_from) : 0;

    return {
      date: blocked_from ? billingDate(blocked_from) : "",
      left: days === 1 ? "queda 1 día" : `quedan ${days} días`,
    };
  }
}
