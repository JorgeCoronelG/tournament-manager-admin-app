import { CurrencyPipe } from "@angular/common";
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
} from "@angular/core";
import { MatButtonModule } from "@angular/material/button";
import {
  MAT_DIALOG_DATA,
  MatDialog,
  MatDialogModule,
} from "@angular/material/dialog";
import { MatIconModule } from "@angular/material/icon";
import { MatProgressBarModule } from "@angular/material/progress-bar";
import { TranslocoPipe } from "@jsverse/transloco";
import { resourceValue } from "../../../core/http/resource-value";
import { SnackbarService } from "../../../core/snackbar/snackbar.service";
import { discountDuration } from "../../discounts/discount-duration";
import { billingDate } from "../billing-dates";
import { openBillingAdjustment } from "../billing-adjustment-dialog/billing-adjustment-dialog.component";
import { reloadOnBillingChange } from "../billing-changes";
import { openBillingPayment } from "../billing-payment-dialog/billing-payment-dialog.component";
import type { TournamentBillingData } from "../open-tournament-billing";
import { undoBillingPayment } from "../undo-billing-payment";
import {
  BillingPeriodItem,
  BillingPeriodsComponent,
} from "../billing-periods/billing-periods.component";
import { LeagueTournamentBilling, TournamentBilling } from "../billing.model";
import { BillingApi } from "../billing.api";

/** The billing of the tournament of the row passed as dialog data */
@Component({
  selector: "app-tournament-billing-dialog",
  templateUrl: "./tournament-billing-dialog.component.html",
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    BillingPeriodsComponent,
    CurrencyPipe,
    MatButtonModule,
    MatDialogModule,
    MatIconModule,
    MatProgressBarModule,
    TranslocoPipe,
  ],
})
export class TournamentBillingDialogComponent {
  private readonly dialog = inject(MatDialog);
  private readonly snackbar = inject(SnackbarService);

  /** Names the tournament and its league, which the detail does not return */
  readonly row = inject<TournamentBillingData>(MAT_DIALOG_DATA);
  readonly ofLeague = this.row.ofLeague === true;

  private readonly api = inject(BillingApi);
  private readonly undoPayment = undoBillingPayment();

  readonly resource = this.ofLeague
    ? this.api.leagueTournament(this.row.league.id, this.row.tournament.id)
    : this.api.tournament(this.row.tournament.id);
  readonly billing = computed<TournamentBilling | undefined>(() => {
    const value = resourceValue<TournamentBilling | LeagueTournamentBilling>(
      this.resource,
    );

    return value && this.ofLeague
      ? fromLeague(value as LeagueTournamentBilling)
      : (value as TournamentBilling | undefined);
  });

  readonly date = billingDate;

  /** Since when the tournament is blocked: its oldest overdue period */
  readonly blockedSince = computed(() => {
    const [first] = (this.billing()?.periods ?? [])
      .flatMap((period) =>
        period.overdue && period.blocked_from ? [period.blocked_from] : [],
      )
      .sort();

    return first ? billingDate(first) : null;
  });

  /** The backend says why, e.g. a tournament without a plan */
  readonly errorText = computed(() => {
    const error = this.resource.error();

    return error ? this.snackbar.failureText(error) : "";
  });

  readonly duration = computed(() => {
    const discount = this.billing()?.discount;

    return discount ? discountDuration(discount) : null;
  });

  constructor() {
    // An adjustment changes the periods and what they add up to
    reloadOnBillingChange(this.resource);
  }

  payPeriod(period: BillingPeriodItem): void {
    if (period.id === undefined) {
      return;
    }

    openBillingPayment(this.dialog, [
      {
        id: period.id,
        number: period.number,
        amount: period.amount,
        tournamentName: this.row.tournament.name,
        leagueName: this.row.league.name ?? "",
      },
    ]);
  }

  undoPay({ id, number, amount, payment }: BillingPeriodItem): void {
    if (id !== undefined) {
      void this.undoPayment({
        id,
        number,
        amount,
        paidOn: payment?.paid_on ?? null,
        tournamentId: this.row.tournament.id,
        tournamentName: this.row.tournament.name,
        leagueName: this.row.league.name ?? "",
      });
    }
  }

  adjustPeriod(period: BillingPeriodItem): void {
    if (period.id === undefined) {
      return;
    }

    openBillingAdjustment(this.dialog, {
      tournament: this.row.tournament,
      leagueName: this.row.league.name ?? "",
      period: {
        ...period,
        id: period.id,
        adjustment: period.adjustment ?? null,
      },
    });
  }

  readonly periods = computed(() => {
    const billing = this.billing();

    return (
      billing?.periods.map((period) => ({
        ...period,
        // The discount of the tournament says how long each one lasts; a
        // manual adjustment lasts only its period
        discount:
          period.discount &&
          (period.adjustment || period.discount.manual
            ? period.discount
            : { ...billing.discount, ...period.discount }),
        plan_name: billing.plan_name,
      })) ?? []
    );
  });
}

/** The league's detail in the shape the dialog shows */
function fromLeague(detail: LeagueTournamentBilling): TournamentBilling {
  const next = detail.next_period;
  const started = detail.periods.map((period) => ({
    ...period,
    status: "started" as const,
  }));

  return {
    plan_name: detail.plan_name,
    monthly_price: detail.monthly_price,
    discount: detail.discount,
    started_count: started.length,
    total_amount_to_date:
      started.reduce(
        (cents, period) => cents + Math.round(period.amount * 100),
        0,
      ) / 100,
    next_period: next && { starts_on: next.starts_on, amount: next.amount },
    periods: next
      ? [...started, { ...next, status: "upcoming" as const }]
      : started,
  };
}
