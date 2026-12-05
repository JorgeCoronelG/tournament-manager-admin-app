import { MatDialog } from "@angular/material/dialog";
import { UpcomingCharge } from "./billing.model";
import { TournamentBillingDialogComponent } from "./tournament-billing-dialog/tournament-billing-dialog.component";

export function openTournamentBilling(
  dialog: MatDialog,
  row: UpcomingCharge,
): void {
  dialog.open<TournamentBillingDialogComponent, UpcomingCharge>(
    TournamentBillingDialogComponent,
    { data: row, width: "880px", maxWidth: "95vw", autoFocus: "dialog" },
  );
}
