import { inject, Service } from "@angular/core";
import { MatDialog } from "@angular/material/dialog";
import { filter, Observable, tap } from "rxjs";
import { SnackbarService } from "../../core/snackbar/snackbar.service";
import {
  SanctionPlayerDialogComponent,
  SanctionPlayerDialogData,
} from "./sanction-player-dialog/sanction-player-dialog.component";

/** Opens the dialog that sanctions a player of a match; emits only once saved, after telling the user */
@Service()
export class SanctionPlayerService {
  private readonly dialog = inject(MatDialog);
  private readonly snackbar = inject(SnackbarService);

  open(data: SanctionPlayerDialogData): Observable<unknown> {
    return this.dialog
      .open<SanctionPlayerDialogComponent, SanctionPlayerDialogData, boolean>(
        SanctionPlayerDialogComponent,
        {
          data,
          width: "480px",
          maxWidth: "95vw",
          autoFocus: "dialog",
        },
      )
      .afterClosed()
      .pipe(
        filter((saved) => saved === true),
        tap(() => this.snackbar.notifySuccess("sanctions.created")),
      );
  }
}
