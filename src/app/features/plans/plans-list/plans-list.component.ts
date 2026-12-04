import { CurrencyPipe, NgTemplateOutlet } from "@angular/common";
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  ElementRef,
  inject,
  signal,
  viewChild,
} from "@angular/core";
import { finalize } from "rxjs";
import { MatButtonModule } from "@angular/material/button";
import { MatDialog } from "@angular/material/dialog";
import { MatFormFieldModule } from "@angular/material/form-field";
import { MatIconModule } from "@angular/material/icon";
import { MatInputModule } from "@angular/material/input";
import { MatPaginatorModule } from "@angular/material/paginator";
import { MatProgressBarModule } from "@angular/material/progress-bar";
import { MatSelectModule } from "@angular/material/select";
import { MatTableModule } from "@angular/material/table";
import { MatTooltipModule } from "@angular/material/tooltip";
import { debounce, form, FormField } from "@angular/forms/signals";
import { TranslocoPipe, TranslocoService } from "@jsverse/transloco";
import { AppBreadcrumbsComponent } from "@ui/components/app-breadcrumbs/app-breadcrumbs.component";
import { AppPageLayoutContentDirective } from "@ui/components/app-page-layout/app-page-layout-content.directive";
import { AppPageLayoutComponent } from "@ui/components/app-page-layout/app-page-layout.component";
import { AppSecondaryToolbarComponent } from "@ui/components/app-secondary-toolbar/app-secondary-toolbar.component";
import { SnackbarService } from "../../../core/snackbar/snackbar.service";
import { ConfirmDialogService } from "../../../shared/confirm-dialog/confirm-dialog.service";
import { listState } from "../../../shared/list-state/list-state";
import { FiltersPanelComponent } from "../../../shared/mobile-filters/filters-panel.component";
import { FiltersToggleComponent } from "../../../shared/mobile-filters/filters-toggle.component";
import { injectIsMobile } from "../../../shared/responsive/is-mobile";
import {
  mobileList,
  mobilePageSize,
} from "../../../shared/responsive/mobile-list";
import { FieldHelpComponent } from "../../../shared/field-help/field-help.component";
import {
  RowAction,
  RowActionsComponent,
} from "../../../shared/row-actions/row-actions.component";
import {
  PlanFormDialogComponent,
  PlanFormResult,
} from "../plan-form-dialog/plan-form-dialog.component";
import { PlanStatusChipComponent } from "../plan-status-chip/plan-status-chip.component";
import { Plan, PLAN_STATUSES, PlansFilters } from "../plan.model";
import { PlansApi } from "../plans.api";

@Component({
  selector: "app-plans-list",
  templateUrl: "./plans-list.component.html",
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: "app-page-fill" },
  imports: [
    AppBreadcrumbsComponent,
    AppPageLayoutComponent,
    AppPageLayoutContentDirective,
    AppSecondaryToolbarComponent,
    CurrencyPipe,
    FieldHelpComponent,
    FiltersPanelComponent,
    FiltersToggleComponent,
    FormField,
    MatButtonModule,
    MatFormFieldModule,
    MatIconModule,
    MatInputModule,
    MatPaginatorModule,
    MatProgressBarModule,
    MatSelectModule,
    MatTableModule,
    MatTooltipModule,
    NgTemplateOutlet,
    PlanStatusChipComponent,
    RowActionsComponent,
    TranslocoPipe,
  ],
})
export class PlansListComponent {
  private readonly api = inject(PlansApi);
  private readonly confirmDialog = inject(ConfirmDialogService);
  private readonly dialog = inject(MatDialog);
  private readonly snackbar = inject(SnackbarService);
  private readonly transloco = inject(TranslocoService);

  readonly isMobile = injectIsMobile();

  private readonly dataColumns = [
    "name",
    "max_teams",
    "monthly_price",
    "status",
    "leagues_count",
    "tournaments_count",
  ];

  /** Desktop: icon buttons in a sticky last column. Phones: a "⋮" menu as the first one. */
  readonly columns = computed(() =>
    this.isMobile()
      ? ["actionsMenu", ...this.dataColumns]
      : [...this.dataColumns, "actions"],
  );
  readonly statuses = PLAN_STATUSES;

  // Filters (Signal Forms). The search box waits 300 ms before it reaches the model.
  readonly filters = signal<PlansFilters>({ search: "", status: "" });
  readonly filtersForm = form(this.filters, (filter) => {
    debounce(filter.search, 300);
  });

  private readonly list = listState({
    filters: this.filters,
    // The backend decides the order (teams, then name): the table does not sort
    defaultSort: { active: "", direction: "" },
    pageSize: mobilePageSize(this.isMobile()),
    load: (query) => this.api.list(query),
  });

  readonly paging = this.list.paging;
  readonly resource = this.list.resource;
  readonly rows = this.list.rows;
  readonly total = this.list.total;
  readonly hasFilters = this.list.hasFilters;

  private readonly tableCard = viewChild<ElementRef<HTMLElement>>("tableCard");

  /** Phones: the folding filters panel, its badge and the page scroll */
  private readonly mobile = mobileList({
    filters: this.filters,
    activeKeys: ["status"],
    changePage: this.list.changePage,
    tableCard: this.tableCard,
  });
  readonly filtersOpen = this.mobile.filtersOpen;
  readonly activeFilters = this.mobile.activeFilters;
  readonly clearFilters = this.mobile.clearFilters;
  readonly changePage = this.mobile.changePage;

  readonly crumbs = computed(() => [this.transloco.translate("nav.plans")]);

  /** The row's actions for the phone menu: the same as the desktop buttons */
  rowActions(plan: Plan): RowAction[] {
    return [
      {
        icon: "mat:edit",
        labelKey: "plans.actions.edit",
        run: () => this.openForm(plan),
      },
      {
        icon: "mat:content_copy",
        labelKey: "plans.actions.duplicate",
        run: () => this.duplicate(plan),
      },
      {
        icon: plan.is_active ? "mat:toggle_on" : "mat:toggle_off",
        labelKey: plan.is_active
          ? "plans.actions.deactivate"
          : "plans.actions.activate",
        run: () => this.toggleStatus(plan),
      },
    ];
  }

  openForm(plan?: Plan): void {
    this.dialog
      .open<PlanFormDialogComponent, Plan | null, PlanFormResult>(
        PlanFormDialogComponent,
        {
          data: plan ?? null,
          width: "480px",
          maxWidth: "95vw",
          // Creating focuses the first field; editing focuses the dialog, so nothing is typed by mistake
          autoFocus: plan ? "dialog" : "first-tabbable",
        },
      )
      .afterClosed()
      .subscribe((result) => {
        if (result?.action === "saved") {
          this.resource.reload();
          this.snackbar.notifySuccess(plan ? "plans.updated" : "plans.created");
        } else if (result?.action === "duplicate" && plan) {
          this.duplicate(plan);
        }
      });
  }

  /** Creates the copy and opens it, so it can be named and adjusted */
  duplicate(plan: Plan): void {
    // A second tap while the first is on its way would create another copy
    if (this.duplicating) {
      return;
    }

    this.duplicating = true;
    this.api
      .duplicate(plan.id)
      .pipe(finalize(() => (this.duplicating = false)))
      .subscribe({
        next: (copy) => {
          this.resource.reload();
          this.snackbar.notifySuccess("plans.duplicated");
          this.openForm(copy);
        },
        error: (error: unknown) => this.snackbar.notifyFailure(error),
      });
  }

  private duplicating = false;

  toggleStatus(plan: Plan): void {
    const activate = !plan.is_active;

    this.confirmDialog
      .confirm({
        key: activate ? "plans.activate" : "plans.deactivate",
        params: { name: plan.name },
        tone: "primary",
      })
      .subscribe((confirmed) => {
        if (confirmed) {
          this.api.setStatus(plan.id, activate).subscribe({
            next: () => {
              this.resource.reload();
              this.snackbar.notifySuccess(
                activate ? "plans.activated" : "plans.deactivated",
              );
            },
            error: (error: unknown) => this.snackbar.notifyFailure(error),
          });
        }
      });
  }
}
