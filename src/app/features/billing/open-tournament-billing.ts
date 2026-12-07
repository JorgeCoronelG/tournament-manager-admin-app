import { MatDialog } from "@angular/material/dialog";
import { UpcomingCharge } from "./billing.model";
import { TournamentBillingDialogComponent } from "./tournament-billing-dialog/tournament-billing-dialog.component";

/** The row whose tournament to detail; `ofLeague` for the league's own view */
export type TournamentBillingData = UpcomingCharge & { ofLeague?: boolean };

export function openTournamentBilling(
  dialog: MatDialog,
  row: UpcomingCharge,
  ofLeague = false,
): void {
  dialog.open<TournamentBillingDialogComponent, TournamentBillingData>(
    TournamentBillingDialogComponent,
    {
      data: { ...row, ofLeague },
      width: "880px",
      maxWidth: "95vw",
      autoFocus: "dialog",
    },
  );
}
