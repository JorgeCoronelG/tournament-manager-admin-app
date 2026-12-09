import { CurrencyPipe } from "@angular/common";
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  signal,
} from "@angular/core";
import { MatButtonModule } from "@angular/material/button";
import {
  MAT_DIALOG_DATA,
  MatDialogModule,
  MatDialogRef,
} from "@angular/material/dialog";
import { MatIconModule } from "@angular/material/icon";
import { MatProgressBarModule } from "@angular/material/progress-bar";
import { TranslocoPipe } from "@jsverse/transloco";
import { fieldErrors } from "../../../core/http/api-errors";
import { resourceValue } from "../../../core/http/resource-value";
import { SnackbarService } from "../../../core/snackbar/snackbar.service";
import { DiscountChipComponent } from "../../discounts/discount-chip/discount-chip.component";
import { discountedPrice } from "../../discounts/discounted-price";
import { LeagueLimitsApi } from "../../leagues/league-limits.api";
import { LeaguePlan } from "../../leagues/league-plan.model";
import { LeaguePlansApi } from "../../leagues/league-plans.api";
import { ScrollFadeComponent } from "../../../shared/scroll-fade/scroll-fade.component";
import { parseDate, Tournament } from "../tournament.model";
import { TournamentsApi } from "../tournaments.api";
import { leagueBillingAccess } from "../../../shared/billing-access/billing-access";

const START_DATE_FORMAT = new Intl.DateTimeFormat("es-MX", {
  day: "numeric",
  month: "short",
  year: "numeric",
});

/**
 * Starts the planned tournament passed as dialog data with one of its league's
 * plans. Closes with `true` once it started.
 */
@Component({
  selector: "app-activate-tournament-dialog",
  templateUrl: "./activate-tournament-dialog.component.html",
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    CurrencyPipe,
    DiscountChipComponent,
    MatButtonModule,
    MatDialogModule,
    MatIconModule,
    MatProgressBarModule,
    ScrollFadeComponent,
    TranslocoPipe,
  ],
})
export class ActivateTournamentDialogComponent {
  private readonly api = inject(TournamentsApi);
  private readonly dialogRef =
    inject<MatDialogRef<ActivateTournamentDialogComponent, boolean>>(
      MatDialogRef,
    );
  private readonly snackbar = inject(SnackbarService);

  readonly tournament = inject<Tournament>(MAT_DIALOG_DATA);
  readonly startDate = START_DATE_FORMAT.format(
    parseDate(this.tournament.start_date),
  );

  readonly plans = inject(LeaguePlansApi).list(this.tournament.league_id);
  /** Its usage says how many teams the tournament has */
  readonly limits = inject(LeagueLimitsApi).ofActiveLeague();

  readonly loading = computed(
    () => this.plans.isLoading() || this.limits.isLoading(),
  );
  readonly failed = computed(
    () => !!this.plans.error() || !!this.limits.error(),
  );

  /** The teams that count for the cap; undefined until both answers are in */
  readonly teams = computed(() => {
    const limits = resourceValue(this.limits);

    return limits
      ? (limits.usage.tournaments.find((row) => row.id === this.tournament.id)
          ?.active_registrations ?? 0)
      : undefined;
  });

  /** Every plan of the league; undefined until there is all it takes to choose */
  private readonly all = computed(() =>
    this.teams() === undefined ? undefined : resourceValue(this.plans),
  );
  readonly hasNoPlans = computed(() => this.all()?.length === 0);
  /** The plans with room left: the only ones listed */
  readonly options = computed(() =>
    this.all()?.filter((plan) => plan.available > 0),
  );

  /** There is room, but no plan takes as many teams as the tournament has */
  readonly noneFits = computed(() => {
    const options = this.options();

    return !!options?.length && !options.some((plan) => this.fits(plan));
  });

  /** The cards with a discount are taller: the list shows a bit more */
  readonly hasDiscounts = computed(
    () => !!this.options()?.some((plan) => plan.discount_available),
  );

  private readonly chosen = signal<number | null>(null);
  /** The chosen plan or, when only one can be chosen, that one */
  readonly selected = computed(() => {
    const eligible = (this.options() ?? []).filter((plan) => this.fits(plan));
    const chosen = eligible.find((plan) => plan.id === this.chosen());

    return (chosen ?? (eligible.length === 1 ? eligible[0] : undefined))?.id;
  });

  private readonly billing = leagueBillingAccess();
  /** A suspended tournament of the league stops any activation */
  readonly overdue = computed(
    () =>
      resourceValue(this.billing)?.tournaments.find(
        (item) => item.state === "suspended",
      )?.name,
  );
  readonly checkingPayments = this.billing.isLoading;

  readonly saving = signal(false);
  /** Why the backend did not start it */
  readonly error = signal("");

  /** What the tournament would pay with the plan's discount; null without one */
  discounted(plan: LeaguePlan) {
    return plan.discount_available && plan.discount
      ? discountedPrice(plan.monthly_price, plan.discount)
      : null;
  }

  /** Whole amounts without decimals */
  digits(amount: number): string {
    return amount % 1 ? "1.2-2" : "1.0-0";
  }

  fits(plan: LeaguePlan): boolean {
    return (this.teams() ?? 0) <= plan.max_teams;
  }

  choose(plan: LeaguePlan): void {
    this.chosen.set(plan.id);
    this.error.set("");
  }

  reload(): void {
    this.plans.reload();
    this.limits.reload();
  }

  activate(): void {
    const leaguePlanId = this.selected();

    if (
      leaguePlanId === undefined ||
      this.saving() ||
      this.overdue() !== undefined
    ) {
      return;
    }

    this.saving.set(true);
    this.error.set("");
    this.api
      .setStatus(this.tournament.id, "in_progress", leaguePlanId)
      .subscribe({
        next: () => this.dialogRef.close(true),
        error: (error: unknown) => {
          const errors = fieldErrors(error);

          this.saving.set(false);
          this.error.set(
            errors
              ? Object.values(errors).flat().join(" ")
              : this.snackbar.failureText(error),
          );
          // Another tournament may have taken the place meanwhile
          this.reload();
        },
      });
  }
}
