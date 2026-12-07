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
import {
  BillingPeriodItem,
  BillingPeriodsComponent,
} from "../billing-periods/billing-periods.component";
import { UpcomingCharge } from "../billing.model";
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
  readonly row = inject<UpcomingCharge>(MAT_DIALOG_DATA);

  readonly resource = inject(BillingApi).tournament(this.row.tournament.id);
  readonly billing = computed(() => resourceValue(this.resource));

  readonly date = billingDate;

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
          (period.adjustment
            ? period.discount
            : { ...billing.discount, ...period.discount }),
        plan_name: billing.plan_name,
      })) ?? []
    );
  });
}
