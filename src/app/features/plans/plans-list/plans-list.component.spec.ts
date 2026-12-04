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
import { Plan } from "../plan.model";
import { PlansApi } from "../plans.api";
import { PlansListComponent } from "./plans-list.component";

const plan = (id: number, changes: Partial<Plan> = {}): Plan => ({
  id,
  name: `Plan ${id}`,
  max_teams: 16,
  monthly_price: 399,
  is_active: true,
  in_use: false,
  leagues_count: 0,
  tournaments_count: 0,
  created_at: "2026-01-01T00:00:00.000Z",
  ...changes,
});

describe("PlansListComponent", () => {
  const setStatus = vi.fn();
  const duplicate = vi.fn();
  const reload = vi.fn();
  const notifySuccess = vi.fn();
  const notifyFailure = vi.fn();
  const open = vi.fn();
  const confirm = vi.fn();

  let rows: WritableSignal<Plan[]>;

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
          provide: PlansApi,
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

    const fixture = TestBed.createComponent(PlansListComponent);
    fixture.detectChanges();

    return fixture;
  }

  beforeEach(() => {
    vi.clearAllMocks();
    setStatus.mockReturnValue(of({}));
    duplicate.mockReturnValue(of(plan(3, { name: "Plan 1 (copia)" })));
    open.mockReturnValue({ afterClosed: () => of(undefined) });
    confirm.mockReturnValue(of(true));
    rows = signal([
      plan(1, { in_use: true, leagues_count: 1, tournaments_count: 3 }),
      plan(2, { is_active: false }),
    ]);
  });

  it("shows the price in pesos, the status and where it is used", () => {
    const [first, second] = Array.from<HTMLElement>(
      setup().nativeElement.querySelectorAll("tr[mat-row]"),
    );

    expect(first.textContent).toContain("$399.00");
    expect(first.textContent).toContain("Activo");
    expect(first.textContent).toContain("1 liga");
    expect(first.textContent).toContain("3 torneos");
    expect(second.textContent).toContain("Inactivo");
    expect(second.textContent).toContain("0 ligas");
    expect(second.textContent).toContain("0 torneos");
  });

  it("asks before activating and deactivating", () => {
    const component = setup().componentInstance;

    component.toggleStatus(rows()[0]);
    component.toggleStatus(rows()[1]);

    expect(confirm.mock.calls.map(([options]) => options.key)).toEqual([
      "plans.deactivate",
      "plans.activate",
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
    expect(notifySuccess).toHaveBeenCalledWith("plans.duplicated");
    expect(open.mock.calls[0][1].data.name).toBe("Plan 1 (copia)");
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
