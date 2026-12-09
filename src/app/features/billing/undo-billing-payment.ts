import { formatCurrency } from "@angular/common";
import { inject, LOCALE_ID } from "@angular/core";
import { TranslocoService } from "@jsverse/transloco";
import { firstValueFrom } from "rxjs";
import { SnackbarService } from "../../core/snackbar/snackbar.service";
import { ConfirmDialogService } from "../../shared/confirm-dialog/confirm-dialog.service";
import { BillingChanges } from "./billing-changes";
import { billingDate } from "./billing-dates";
import { BillingApi } from "./billing.api";

/** A paid period, with what names it */
export interface PaidPeriod {
  id: number;
  number: number;
  amount: number;
  /** Y-m-d */
  paidOn: string | null;
  tournamentId: number;
  tournamentName: string;
  leagueName: string;
}

/**
 * Asks and undoes the payment of a period. Call it in an injection context and
 * use what it returns from the click.
 */
export function undoBillingPayment() {
  const api = inject(BillingApi);
  const changes = inject(BillingChanges);
  const confirmDialog = inject(ConfirmDialogService);
  const snackbar = inject(SnackbarService);

  const transloco = inject(TranslocoService);
  const locale = inject(LOCALE_ID);

  const summary = (period: PaidPeriod) => ({
    title: period.tournamentName,
    subtitle: [
      period.leagueName,
      transloco.translate("billing.periodNumber", { number: period.number }),
    ]
      .filter(Boolean)
      .join(" · "),
    rows: [
      {
        label: transloco.translate("billing.payment.amount"),
        value: formatCurrency(period.amount, locale, "$", "MXN"),
      },
      ...(period.paidOn
        ? [
            {
              label: transloco.translate("billing.payment.paidDate"),
              value: billingDate(period.paidOn),
            },
          ]
        : []),
    ],
  });

  return async (period: PaidPeriod): Promise<void> => {
    const confirmed = await firstValueFrom(
      confirmDialog.confirm({
        key: "billing.payment.undo",
        width: "480px",
        summary: summary(period),
      }),
    );

    if (!confirmed) {
      return;
    }

    try {
      await firstValueFrom(api.undoPayment(period.tournamentId, period.id));
      changes.notifyPayment();
      snackbar.notifySuccess("billing.payment.undone");
    } catch (error) {
      snackbar.notifyFailure(error);
      // Someone else got there first: show what is true now
      changes.notify();
    }
  };
}
