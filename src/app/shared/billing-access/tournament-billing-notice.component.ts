import { HttpContext, httpResource } from "@angular/common/http";
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
} from "@angular/core";
import { MatButtonModule } from "@angular/material/button";
import { MatIconModule } from "@angular/material/icon";
import { RouterLink } from "@angular/router";
import { TranslocoPipe, TranslocoService } from "@jsverse/transloco";
import { SKIP_ERROR_NOTIFICATION } from "../../core/http/error.interceptor";
import { LeagueContextService } from "../../core/league-context/league-context.service";
import { resourceValue } from "../../core/http/resource-value";
import { billingDate } from "../../features/billing/billing-dates";
import { LeagueTournamentBilling } from "../../features/billing/billing.model";
import { BillingContactTextComponent } from "./billing-contact-text.component";
import { billingRestricted, leagueBillingAccess } from "./billing-access";
import { BillingAccess, pendingMonth } from "./billing-access.model";
import { leagueShortName, whatsappUrl } from "./whatsapp";

/**
 * The warning of the picked tournament: a banner during the grace days, or the
 * panel that takes the place of the screen once suspended
 */
@Component({
  selector: "app-tournament-billing-notice",
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    BillingContactTextComponent,
    MatButtonModule,
    MatIconModule,
    RouterLink,
    TranslocoPipe,
  ],
  template: `
    @if (state() === "grace") {
      <div
        class="mb-4 flex items-start gap-3 rounded border border-amber-500 bg-amber-50 p-3 text-sm text-amber-900 dark:border-amber-400/50 dark:bg-amber-400/10 dark:text-amber-200"
        role="status"
      >
        <mat-icon class="shrink-0" svgIcon="mat:warning" />
        <!-- Phones: the link goes under the text -->
        <div
          class="flex min-w-0 flex-1 flex-col gap-2 sm:flex-row sm:items-start sm:justify-between sm:gap-x-4"
        >
          <div class="min-w-0 break-words">
            <app-billing-contact-text
              [contact]="contact()"
              [message]="message()"
              [text]="'billingAccess.grace' | transloco: { date: date() }"
            />
          </div>
          <a
            [queryParams]="query()"
            class="shrink-0 font-semibold text-amber-800 underline dark:text-amber-400 max-sm:py-2"
            routerLink="/dashboard/mi-facturacion/gestion"
          >
            {{ "billingAccess.league.link" | transloco }}
          </a>
        </div>
      </div>
    } @else if (state() === "suspended" && loading()) {
      <!-- The card is painted once, with everything it tells -->
      <div
        aria-busy="true"
        class="flex flex-col items-center rounded bg-foreground px-6 py-10 shadow max-sm:px-4 max-sm:py-6"
        data-testid="billing-skeleton"
      >
        <div
          aria-hidden="true"
          class="flex w-full flex-col items-center motion-safe:animate-pulse [&>*]:bg-gray-500/20"
        >
          <span class="size-14 rounded-full"></span>
          <span class="mt-5 h-5 w-44 rounded"></span>
          <span class="mt-4 h-3.5 w-full max-w-sm rounded"></span>
          <span class="mt-2 h-3 w-56 rounded"></span>
          <span class="mt-6 h-10 w-full max-w-xs rounded-full"></span>
        </div>
      </div>
    } @else if (state() === "suspended") {
      <div
        class="rounded bg-foreground px-6 py-10 text-center shadow max-sm:px-4 max-sm:py-6"
        role="alert"
      >
        <span
          class="inline-flex size-14 items-center justify-center rounded-full bg-red-600/10"
        >
          <mat-icon
            class="!size-7 !text-3xl text-red-600 dark:text-red-400"
            svgIcon="mat:lock"
          />
        </span>
        <h2 class="mb-0 mt-4 text-lg font-semibold">
          {{ "billingAccess.panel.title" | transloco }}
        </h2>
        <p class="mb-0 mt-2 text-sm text-secondary">
          {{ "billingAccess.panel.text" | transloco }}
        </p>
        @if (date()) {
          <p class="mb-0 mt-1 text-xs text-secondary">
            {{ "billingAccess.blockedSince" | transloco: { date: date() } }}
            @if (overdueCount(); as count) {
              ·
              {{
                (count === 1
                  ? "billingAccess.panel.overdue.one"
                  : "billingAccess.panel.overdue.other"
                ) | transloco: { count }
              }}
            }
          </p>
        }
        @if (contact() && !whatsapp()) {
          <p class="mb-0 mt-1 break-words text-sm text-secondary">
            {{ contact() }}
          </p>
        }
        <div class="mt-5 flex flex-wrap justify-center gap-2 max-sm:flex-col">
          <a
            [queryParams]="query()"
            mat-stroked-button
            routerLink="/dashboard/mi-facturacion/gestion"
          >
            {{ "billingAccess.league.link" | transloco }}
          </a>
          @if (whatsapp(); as url) {
            <a [href]="url" mat-stroked-button rel="noopener" target="_blank">
              <svg
                aria-hidden="true"
                class="mr-2 inline-block size-[18px] align-[-0.25em]"
                fill="none"
                stroke="currentColor"
                stroke-linecap="round"
                stroke-linejoin="round"
                stroke-width="1.7"
                viewBox="0 0 24 24"
              >
                <path d="M3 21l1.65-3.8a9 9 0 1 1 3.4 2.9L3 21" />
                <path
                  d="M9 10a.5.5 0 0 0 1 0V9a.5.5 0 0 0-1 0v1a5 5 0 0 0 5 5h1a.5.5 0 0 0 0-1h-1a.5.5 0 0 0 0 1"
                />
              </svg>
              {{ "billingAccess.panel.whatsapp" | transloco }}
            </a>
          }
        </div>
      </div>
    }
  `,
})
export class TournamentBillingNoticeComponent {
  readonly tournament = input<
    { id: number; name: string; billing_access?: BillingAccess } | undefined
  >();

  private readonly restricted = billingRestricted();
  private readonly leagueContext = inject(LeagueContextService);
  private readonly transloco = inject(TranslocoService);

  readonly state = computed(() =>
    this.restricted()
      ? (this.tournament()?.billing_access?.state ?? "ok")
      : "ok",
  );
  readonly date = computed(() => {
    const date = this.tournament()?.billing_access?.blocked_from;

    return date ? billingDate(date) : "";
  });

  /** Gestión, on this tournament and the month that is pending */
  readonly query = computed(() => {
    const tournament = this.tournament();
    const access = tournament?.billing_access;

    return {
      torneo: tournament?.id,
      ...(access?.blocked_from
        ? { mes: pendingMonth(access.blocked_from, access.grace_days) }
        : {}),
    };
  });

  private readonly league = leagueBillingAccess(() => this.state() !== "ok");
  readonly contact = computed(() => resourceValue(this.league)?.contact);

  /** What the chat opens with, during the grace days or once suspended */
  readonly message = computed(() =>
    this.transloco.translate<string>(
      this.state() === "grace"
        ? "billingAccess.message.graceOne"
        : "billingAccess.message.suspendedOne",
      {
        tournament: this.tournament()?.name,
        date: this.date(),
        league: leagueShortName(this.leagueContext.activeLeague()?.name),
      },
    ),
  );
  readonly whatsapp = computed(() =>
    whatsappUrl(this.contact(), this.message()),
  );

  /** Only the panel tells how many periods are overdue */
  private readonly billing = httpResource<LeagueTournamentBilling>(() => {
    const id = this.tournament()?.id;
    const url =
      this.state() === "suspended" && id
        ? this.leagueContext.leagueApi(`/tournaments/${id}/billing`)
        : undefined;

    return url
      ? { url, context: new HttpContext().set(SKIP_ERROR_NOTIFICATION, true) }
      : undefined;
  });
  readonly overdueCount = computed(
    () =>
      resourceValue(this.billing)?.periods.filter((period) => period.overdue)
        .length,
  );

  /** The first load of the contact and the periods; a reload keeps the card */
  readonly loading = computed(
    () =>
      (this.league.isLoading() && !this.league.hasValue()) ||
      (this.billing.isLoading() && !this.billing.hasValue()),
  );
}
