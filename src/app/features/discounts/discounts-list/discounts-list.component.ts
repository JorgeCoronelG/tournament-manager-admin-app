import { NgTemplateOutlet } from "@angular/common";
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
  DiscountFormDialogComponent,
  DiscountFormResult,
} from "../discount-form-dialog/discount-form-dialog.component";
import { PlanStatusChipComponent } from "../../plans/plan-status-chip/plan-status-chip.component";
import { discountDuration } from "../discount-duration";
import {
  Discount,
  DISCOUNT_STATUSES,
  DiscountsFilters,
} from "../discount.model";
import { DiscountsApi } from "../discounts.api";

@Component({
  selector: "app-discounts-list",
  templateUrl: "./discounts-list.component.html",
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: "app-page-fill" },
  imports: [
    AppBreadcrumbsComponent,
    AppPageLayoutComponent,
    AppPageLayoutContentDirective,
    AppSecondaryToolbarComponent,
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
export class DiscountsListComponent {
  private readonly api = inject(DiscountsApi);
  private readonly confirmDialog = inject(ConfirmDialogService);
  private readonly dialog = inject(MatDialog);
  private readonly snackbar = inject(SnackbarService);
  private readonly transloco = inject(TranslocoService);

  readonly isMobile = injectIsMobile();

  private readonly dataColumns = [
    "name",
    "percentage",
    "duration",
    "status",
    "plans_count",
    "tournaments_count",
  ];

  /** Desktop: icon buttons in a sticky last column. Phones: a "⋮" menu as the first one. */
  readonly columns = computed(() =>
    this.isMobile()
      ? ["actionsMenu", ...this.dataColumns]
      : [...this.dataColumns, "actions"],
  );
  readonly statuses = DISCOUNT_STATUSES;
  readonly duration = (discount: Discount) =>
    discountDuration(discount, "durationColumn");

  // Filters (Signal Forms). The search box waits 300 ms before it reaches the model.
  readonly filters = signal<DiscountsFilters>({ search: "", status: "" });
  readonly filtersForm = form(this.filters, (filter) => {
    debounce(filter.search, 300);
  });

  private readonly list = listState({
    filters: this.filters,
    // The backend decides the order (by name): the table does not sort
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

  readonly crumbs = computed(() => [this.transloco.translate("nav.discounts")]);

  /** The row's actions for the phone menu: the same as the desktop buttons */
  rowActions(discount: Discount): RowAction[] {
    return [
      {
        icon: "mat:edit",
        labelKey: "discounts.actions.edit",
        run: () => this.openForm(discount),
      },
      {
        icon: "mat:content_copy",
        labelKey: "discounts.actions.duplicate",
        run: () => this.duplicate(discount),
      },
      {
        icon: discount.is_active ? "mat:toggle_on" : "mat:toggle_off",
        labelKey: discount.is_active
          ? "discounts.actions.deactivate"
          : "discounts.actions.activate",
        run: () => this.toggleStatus(discount),
      },
    ];
  }

  openForm(discount?: Discount): void {
    this.dialog
      .open<DiscountFormDialogComponent, Discount | null, DiscountFormResult>(
        DiscountFormDialogComponent,
        {
          data: discount ?? null,
          width: "480px",
          maxWidth: "95vw",
          // Creating focuses the first field; editing focuses the dialog, so nothing is typed by mistake
          autoFocus: discount ? "dialog" : "first-tabbable",
        },
      )
      .afterClosed()
      .subscribe((result) => {
        if (result?.action === "saved") {
          this.resource.reload();
          this.snackbar.notifySuccess(
            discount ? "discounts.updated" : "discounts.created",
          );
        } else if (result?.action === "duplicate" && discount) {
          this.duplicate(discount);
        }
      });
  }

  /** Creates the copy and opens it, so it can be named and adjusted */
  duplicate(discount: Discount): void {
    // A second tap while the first is on its way would create another copy
    if (this.duplicating) {
      return;
    }

    this.duplicating = true;
    this.api
      .duplicate(discount.id)
      .pipe(finalize(() => (this.duplicating = false)))
      .subscribe({
        next: (copy) => {
          this.resource.reload();
          this.snackbar.notifySuccess("discounts.duplicated");
          this.openForm(copy);
        },
        error: (error: unknown) => this.snackbar.notifyFailure(error),
      });
  }

  private duplicating = false;

  toggleStatus(discount: Discount): void {
    const activate = !discount.is_active;

    this.confirmDialog
      .confirm({
        key: activate ? "discounts.activate" : "discounts.deactivate",
        params: { name: discount.name },
        tone: "primary",
      })
      .subscribe((confirmed) => {
        if (confirmed) {
          this.api.setStatus(discount.id, activate).subscribe({
            next: () => {
              this.resource.reload();
              this.snackbar.notifySuccess(
                activate ? "discounts.activated" : "discounts.deactivated",
              );
            },
            error: (error: unknown) => this.snackbar.notifyFailure(error),
          });
        }
      });
  }
}
