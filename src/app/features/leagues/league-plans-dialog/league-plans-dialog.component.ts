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
import { MatTooltipModule } from "@angular/material/tooltip";
import { TranslocoPipe, TranslocoService } from "@jsverse/transloco";
import { resourceValue } from "../../../core/http/resource-value";
import { SnackbarService } from "../../../core/snackbar/snackbar.service";
import { ConfirmDialogService } from "../../../shared/confirm-dialog/confirm-dialog.service";
import {
  RowAction,
  RowActionsComponent,
} from "../../../shared/row-actions/row-actions.component";
import { ScrollFadeComponent } from "../../../shared/scroll-fade/scroll-fade.component";
import { LeaguePlanSummaryComponent } from "../league-plan-summary/league-plan-summary.component";
import { LeaguePlanUsageComponent } from "../league-plan-usage/league-plan-usage.component";
import { League } from "../league.model";
import { LeaguePlan } from "../league-plan.model";
import {
  LeaguePlanFormData,
  LeaguePlanFormDialogComponent,
} from "../league-plan-form-dialog/league-plan-form-dialog.component";
import { LeaguePlansApi } from "../league-plans.api";

/** The plans of the league passed as dialog data: list, add, edit and remove */
@Component({
  selector: "app-league-plans-dialog",
  templateUrl: "./league-plans-dialog.component.html",
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    LeaguePlanSummaryComponent,
    LeaguePlanUsageComponent,
    MatButtonModule,
    MatDialogModule,
    MatIconModule,
    MatProgressBarModule,
    MatTooltipModule,
    RowActionsComponent,
    ScrollFadeComponent,
    TranslocoPipe,
  ],
})
export class LeaguePlansDialogComponent {
  private readonly api = inject(LeaguePlansApi);
  private readonly confirmDialog = inject(ConfirmDialogService);
  private readonly dialog = inject(MatDialog);
  private readonly snackbar = inject(SnackbarService);
  private readonly transloco = inject(TranslocoService);

  readonly league = inject<League>(MAT_DIALOG_DATA);

  readonly resource = this.api.list(this.league.id);
  readonly leaguePlans = computed(() => resourceValue(this.resource));
  /** The cards with a discount are taller: the list shows a bit more */
  readonly hasDiscounts = computed(
    () => !!this.leaguePlans()?.some((leaguePlan) => leaguePlan.discount),
  );

  /** The "⋮" menu of a card on phones, where the icon buttons do not fit */
  leaguePlanActions(leaguePlan: LeaguePlan): RowAction[] {
    const used = leaguePlan.occupied > 0;

    return [
      {
        icon: "mat:edit",
        labelKey: "leaguePlans.edit",
        run: () => this.openForm(leaguePlan),
      },
      {
        icon: "mat:delete",
        labelKey: "leaguePlans.removeAction",
        danger: true,
        disabled: used,
        hint: used
          ? this.transloco.translate("leaguePlans.cannotRemove")
          : undefined,
        run: () => this.remove(leaguePlan),
      },
    ];
  }

  openForm(leaguePlan: LeaguePlan | null = null): void {
    this.dialog
      .open<LeaguePlanFormDialogComponent, LeaguePlanFormData, LeaguePlan>(
        LeaguePlanFormDialogComponent,
        {
          data: {
            leagueId: this.league.id,
            leagueName: this.league.name,
            leaguePlan,
          },
          width: "480px",
          maxWidth: "95vw",
          autoFocus: leaguePlan ? "dialog" : "first-tabbable",
        },
      )
      .afterClosed()
      .subscribe((saved) => {
        if (saved) {
          this.resource.reload();
          this.snackbar.notifySuccess(
            leaguePlan ? "leaguePlans.updated" : "leaguePlans.added",
          );
        }
      });
  }

  remove(leaguePlan: LeaguePlan): void {
    // The button stays interactive for its tooltip, so it can still be clicked
    if (leaguePlan.occupied > 0) {
      return;
    }

    this.confirmDialog
      .confirm({ key: "leaguePlans.remove" })
      .subscribe((confirmed) => {
        if (!confirmed) {
          return;
        }

        this.api.remove(this.league.id, leaguePlan.id).subscribe({
          next: () => {
            this.resource.reload();
            this.snackbar.notifySuccess("leaguePlans.removed");
          },
          error: (error: unknown) => {
            // The league plan may have been taken meanwhile: show what it is now
            this.resource.reload();
            this.snackbar.notifyFailure(error);
          },
        });
      });
  }
}
