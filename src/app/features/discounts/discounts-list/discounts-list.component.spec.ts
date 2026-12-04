import { BreakpointObserver } from "@angular/cdk/layout";
import { signal, WritableSignal } from "@angular/core";
import { TestBed } from "@angular/core/testing";
import { MatDialog } from "@angular/material/dialog";
import { MatIconRegistry } from "@angular/material/icon";
import { FakeMatIconRegistry } from "@angular/material/icon/testing";
import { provideRouter } from "@angular/router";
import { of, throwError } from "rxjs";
import { appConfigs } from "@ui/config/app-configs";
import { provideApp } from "@ui/app.provider";
import { provideTestI18n } from "../../../../testing/i18n";
import { SnackbarService } from "../../../core/snackbar/snackbar.service";
import { ConfirmDialogService } from "../../../shared/confirm-dialog/confirm-dialog.service";
import { Discount } from "../discount.model";
import { DiscountsApi } from "../discounts.api";
import { DiscountsListComponent } from "./discounts-list.component";

const discount = (id: number, changes: Partial<Discount> = {}): Discount => ({
  id,
  name: `Descuento ${id}`,
  percentage: 50,
  duration_type: "months",
  duration_months: 1,
  is_active: true,
  in_use: false,
  plans_count: 0,
  tournaments_count: 0,
  created_at: "2026-01-01T00:00:00.000Z",
  ...changes,
});

describe("DiscountsListComponent", () => {
  const setStatus = vi.fn();
  const duplicate = vi.fn();
  const reload = vi.fn();
  const notifySuccess = vi.fn();
  const notifyFailure = vi.fn();
  const open = vi.fn();
  const confirm = vi.fn();

  let rows: WritableSignal<Discount[]>;

  function setup() {
    TestBed.configureTestingModule({
      providers: [
        provideTestI18n(),
        {
          provide: BreakpointObserver,
          useValue: {
            observe: () => of({ matches: false, breakpoints: {} }),
            isMatched: () => false,
          },
        },
        provideRouter([]),
        provideApp({ config: appConfigs.poseidon, availableThemes: [] }),
        { provide: MatIconRegistry, useClass: FakeMatIconRegistry },
        {
          provide: DiscountsApi,
          useValue: {
            setStatus,
            duplicate,
            list: () => ({
              resource: {
                isLoading: signal(false),
                error: signal(undefined),
                reload,
              },
              rows,
              total: signal(rows().length),
            }),
          },
        },
        { provide: MatDialog, useValue: { open } },
        { provide: ConfirmDialogService, useValue: { confirm } },
        {
          provide: SnackbarService,
          useValue: { notifySuccess, notifyFailure },
        },
      ],
    });

    const fixture = TestBed.createComponent(DiscountsListComponent);
    fixture.detectChanges();

    return fixture;
  }

  beforeEach(() => {
    vi.clearAllMocks();
    setStatus.mockReturnValue(of({}));
    duplicate.mockReturnValue(of(discount(3, { name: "Descuento 1 (copia)" })));
    open.mockReturnValue({ afterClosed: () => of(undefined) });
    confirm.mockReturnValue(of(true));
    rows = signal([
      discount(1, { in_use: true, plans_count: 1, tournaments_count: 3 }),
      discount(2, { is_active: false }),
    ]);
  });

  it("shows the percentage, the duration, the status and where it is used", () => {
    const [first, second] = Array.from<HTMLElement>(
      setup().nativeElement.querySelectorAll("tr[mat-row]"),
    );

    expect(first.textContent).toContain("50%");
    expect(first.textContent).toContain("Primer mes");
    expect(first.textContent).toContain("Activo");
    expect(first.textContent).toContain("1 plan");
    expect(first.textContent).toContain("3 torneos");
    expect(second.textContent).toContain("Inactivo");
    expect(second.textContent).toContain("0 planes");
    expect(second.textContent).toContain("0 torneos");
  });

  it("asks before activating and deactivating", () => {
    const component = setup().componentInstance;

    component.toggleStatus(rows()[0]);
    component.toggleStatus(rows()[1]);

    expect(confirm.mock.calls.map(([options]) => options.key)).toEqual([
      "discounts.deactivate",
      "discounts.activate",
    ]);
    expect(setStatus.mock.calls).toEqual([
      [1, false],
      [2, true],
    ]);
  });

  it("does nothing when the confirmation is dismissed", () => {
    confirm.mockReturnValue(of(undefined));

    setup().componentInstance.toggleStatus(rows()[0]);

    expect(setStatus).not.toHaveBeenCalled();
  });

  it("opens the copy for editing after duplicating", () => {
    setup().componentInstance.duplicate(rows()[0]);

    expect(duplicate).toHaveBeenCalledWith(1);
    expect(notifySuccess).toHaveBeenCalledWith("discounts.duplicated");
    expect(open.mock.calls[0][1].data.name).toBe("Descuento 1 (copia)");
  });

  it("duplicates when the dialog asks for it", () => {
    open
      .mockReturnValueOnce({
        afterClosed: () => of({ action: "duplicate" }),
      })
      .mockReturnValue({ afterClosed: () => of(undefined) });

    setup().componentInstance.openForm(rows()[0]);

    expect(duplicate).toHaveBeenCalledWith(1);
    expect(open).toHaveBeenCalledTimes(2);
  });

  it("reports a failed duplication and allows trying again", () => {
    duplicate.mockReturnValue(throwError(() => new Error("fail")));
    const component = setup().componentInstance;

    component.duplicate(rows()[0]);
    component.duplicate(rows()[0]);

    expect(notifyFailure).toHaveBeenCalledTimes(2);
    expect(open).not.toHaveBeenCalled();
  });
});
