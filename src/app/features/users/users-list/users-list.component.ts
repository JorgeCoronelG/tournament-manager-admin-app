import {
  ChangeDetectionStrategy,
  Component,
  computed,
  ElementRef,
  inject,
  signal,
  viewChild,
} from "@angular/core";
import { Clipboard } from "@angular/cdk/clipboard";
import { Observable } from "rxjs";
import { NgTemplateOutlet } from "@angular/common";
import { MatButtonModule } from "@angular/material/button";
import { MatDialog } from "@angular/material/dialog";
import { MatFormFieldModule } from "@angular/material/form-field";
import { MatIconModule } from "@angular/material/icon";
import { MatInputModule } from "@angular/material/input";
import { MatPaginatorModule } from "@angular/material/paginator";
import { MatProgressBarModule } from "@angular/material/progress-bar";
import { MatSelectModule } from "@angular/material/select";
import { MatSortModule } from "@angular/material/sort";
import { MatTableModule } from "@angular/material/table";
import { MatTooltipModule } from "@angular/material/tooltip";
import { debounce, form, FormField } from "@angular/forms/signals";
import { TranslocoPipe, TranslocoService } from "@jsverse/transloco";
import { AppBreadcrumbsComponent } from "@ui/components/app-breadcrumbs/app-breadcrumbs.component";
import { AppPageLayoutContentDirective } from "@ui/components/app-page-layout/app-page-layout-content.directive";
import { AppPageLayoutComponent } from "@ui/components/app-page-layout/app-page-layout.component";
import { AppSecondaryToolbarComponent } from "@ui/components/app-secondary-toolbar/app-secondary-toolbar.component";
import { AppDateFormatRelativePipe } from "@ui/pipes/app-date-format-relative/app-date-format-relative.pipe";
import { SnackbarService } from "../../../core/snackbar/snackbar.service";
import { ConfirmDialogService } from "../../../shared/confirm-dialog/confirm-dialog.service";
import { FiltersPanelComponent } from "../../../shared/mobile-filters/filters-panel.component";
import { FiltersToggleComponent } from "../../../shared/mobile-filters/filters-toggle.component";
import { injectIsMobile } from "../../../shared/responsive/is-mobile";
import {
  mobileList,
  mobilePageSize,
} from "../../../shared/responsive/mobile-list";
import {
  RowAction,
  RowActionsComponent,
} from "../../../shared/row-actions/row-actions.component";
import { listState } from "../../../shared/list-state/list-state";
import { DeleteAccountDialogComponent } from "../delete-account-dialog/delete-account-dialog.component";
import { UserFormDialogComponent } from "../user-form-dialog/user-form-dialog.component";
import { UserStatusChipComponent } from "../user-status-chip/user-status-chip.component";
import { User, UsersFilters } from "../user.model";
import { UsersApi } from "../users.api";
import { resourceValue } from "../../../core/http/resource-value";
import { RoleNamePipe } from "../../../shared/role-name/role-name.pipe";

@Component({
  selector: "app-users-list",
  templateUrl: "./users-list.component.html",
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: "app-page-fill" },
  imports: [
    AppBreadcrumbsComponent,
    AppDateFormatRelativePipe,
    AppPageLayoutComponent,
    AppPageLayoutContentDirective,
    AppSecondaryToolbarComponent,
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
    MatSortModule,
    MatTableModule,
    MatTooltipModule,
    NgTemplateOutlet,
    RoleNamePipe,
    RowActionsComponent,
    TranslocoPipe,
    UserStatusChipComponent,
  ],
})
export class UsersListComponent {
  private readonly api = inject(UsersApi);
  private readonly clipboard = inject(Clipboard);
  private readonly confirmDialog = inject(ConfirmDialogService);
  private readonly dialog = inject(MatDialog);
  private readonly snackbar = inject(SnackbarService);
  private readonly transloco = inject(TranslocoService);

  readonly isMobile = injectIsMobile();

  private readonly dataColumns = [
    "first_name",
    "last_name",
    "user_code",
    "email",
    "phone",
    "roles",
    "status",
    "created_at",
  ];

  /** Desktop: icon buttons in a sticky last column. Phones: a "⋮" menu as the first one. */
  readonly columns = computed(() =>
    this.isMobile()
      ? ["actionsMenu", ...this.dataColumns]
      : [...this.dataColumns, "actions"],
  );

  private readonly roles = this.api.roles();
  readonly roleOptions = computed(() => resourceValue(this.roles) ?? []);

  // Filters (Signal Forms). The search box waits 300 ms before it reaches the model.
  readonly filters = signal<UsersFilters>({
    search: "",
    roleId: "",
    status: "",
  });
  readonly filtersForm = form(this.filters, (filter) => {
    debounce(filter.search, 300);
  });

  private readonly list = listState({
    filters: this.filters,
    defaultSort: { active: "created_at", direction: "desc" },
    pageSize: mobilePageSize(this.isMobile()),
    load: (query) => this.api.list(query),
  });

  readonly sortState = this.list.sortState;
  readonly paging = this.list.paging;
  readonly resource = this.list.resource;
  readonly rows = this.list.rows;
  readonly total = this.list.total;
  readonly hasFilters = this.list.hasFilters;
  readonly sort = this.list.sort;

  private readonly tableCard = viewChild<ElementRef<HTMLElement>>("tableCard");

  /** Phones: the folding filters panel, its badge and the page scroll */
  readonly mobile = mobileList({
    filters: this.filters,
    activeKeys: ["roleId", "status"],
    changePage: this.list.changePage,
    tableCard: this.tableCard,
  });
  readonly filtersOpen = this.mobile.filtersOpen;
  readonly activeFilters = this.mobile.activeFilters;
  readonly clearFilters = this.mobile.clearFilters;
  readonly changePage = this.mobile.changePage;

  readonly crumbs = computed(() => [this.transloco.translate("nav.users")]);

  openForm(user?: User): void {
    this.dialog
      .open<UserFormDialogComponent, User | null, User>(
        UserFormDialogComponent,
        {
          data: user ?? null,
          // Creating focuses the first field; editing focuses the dialog, so nothing is typed by mistake
          autoFocus: user ? "dialog" : "first-tabbable",
          // Same width for create and edit (otherwise it follows the create-only notice)
          width: "560px",
          maxWidth: "95vw",
        },
      )
      .afterClosed()
      .subscribe((saved) => {
        if (saved) {
          this.resource.reload();
          this.snackbar.notifySuccess(user ? "users.updated" : "users.created");
        }
      });
  }

  /** The row's actions for the phone menu: the same as the desktop buttons */
  rowActions(user: User): RowAction[] {
    return [
      {
        icon: "mat:edit",
        labelKey: "users.actions.edit",
        run: () => this.openForm(user),
      },
      user.status === "pending"
        ? {
            icon: "mat:forward_to_inbox",
            labelKey: "users.actions.resendInvitation",
            run: () => this.resendInvitation(user),
          }
        : {
            icon: user.is_active ? "mat:toggle_on" : "mat:toggle_off",
            labelKey: user.is_active
              ? "users.actions.deactivate"
              : "users.actions.activate",
            run: () => this.toggleActive(user),
          },
      {
        icon: "mat:delete_forever",
        labelKey: "users.actions.deleteAccount",
        run: () => this.deleteAccount(user),
        danger: true,
      },
    ];
  }

  copyCode(user: User): void {
    if (this.clipboard.copy(user.user_code)) {
      this.snackbar.notifySuccess("users.codeCopied");
    }
  }

  toggleActive(user: User): void {
    this.confirmDialog
      .confirm({
        key: user.is_active ? "users.deactivate" : "users.activate",
        params: { name: `${user.first_name} ${user.last_name}` },
        tone: "primary",
        cancelOutlined: true,
      })
      .subscribe((confirmed) => {
        if (confirmed) {
          this.run(
            this.api.setStatus(user.id, !user.is_active),
            user.is_active ? "users.deactivated" : "users.activated",
          );
        }
      });
  }

  resendInvitation(user: User): void {
    this.run(this.api.resendInvitation(user.id), "users.invitationSent");
  }

  /** Erases the account and its personal data; the dialog shows what it implies */
  deleteAccount(user: User): void {
    this.dialog
      .open<DeleteAccountDialogComponent, User, boolean>(
        DeleteAccountDialogComponent,
        {
          data: user,
          autoFocus: "dialog",
          width: "560px",
          maxWidth: "min(560px, calc(100vw - 32px))",
          // The middle scrolls; the user and the buttons stay in view
          maxHeight: "calc(100dvh - 32px)",
        },
      )
      .afterClosed()
      .subscribe((deleted) => {
        if (deleted) {
          this.resource.reload();
          this.snackbar.notifySuccess("users.accountDeleted");
        }
      });
  }

  private run(request: Observable<unknown>, successKey: string): void {
    request.subscribe({
      next: () => {
        this.resource.reload();
        this.snackbar.notifySuccess(successKey);
      },
      error: (error: unknown) => this.snackbar.notifyFailure(error),
    });
  }
}
