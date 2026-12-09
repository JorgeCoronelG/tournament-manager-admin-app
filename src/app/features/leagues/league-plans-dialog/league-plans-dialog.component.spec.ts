import { signal, WritableSignal } from "@angular/core";
import { TestBed } from "@angular/core/testing";
import { MAT_DIALOG_DATA, MatDialog } from "@angular/material/dialog";
import { MatIconRegistry } from "@angular/material/icon";
import { FakeMatIconRegistry } from "@angular/material/icon/testing";
import { of } from "rxjs";
import { provideTestI18n } from "../../../../testing/i18n";
import { SnackbarService } from "../../../core/snackbar/snackbar.service";
import { ConfirmDialogService } from "../../../shared/confirm-dialog/confirm-dialog.service";
import { LeaguePlan } from "../league-plan.model";
import { LeaguePlansApi } from "../league-plans.api";
import { LeaguePlansDialogComponent } from "./league-plans-dialog.component";

const leaguePlan = (id: number, occupied = 0): LeaguePlan => ({
  id,
  league_id: 3,
  plan_id: id,
  plan_name: `Plan ${id}`,
  max_teams: 16,
  monthly_price: 399,
  quantity: 3,
  occupied,
  available: 3 - occupied,
  created_at: "2026-01-01T00:00:00.000Z",
});

describe("LeaguePlansDialogComponent", () => {
  const remove = vi.fn();
  const reload = vi.fn();
  const confirm = vi.fn();
  const open = vi.fn();
  const notifySuccess = vi.fn();
  let leaguePlans: WritableSignal<LeaguePlan[]>;

  function setup() {
    TestBed.configureTestingModule({
      providers: [
        provideTestI18n(),
        { provide: MatIconRegistry, useClass: FakeMatIconRegistry },
        { provide: MAT_DIALOG_DATA, useValue: { id: 3, name: "Liga A" } },
        {
          provide: LeaguePlansApi,
          useValue: {
            remove,
            list: () => ({
              isLoading: signal(false),
              error: signal(undefined),
              hasValue: () => true,
              value: leaguePlans,
              reload,
            }),
          },
        },
        { provide: ConfirmDialogService, useValue: { confirm } },
        { provide: SnackbarService, useValue: { notifySuccess } },
      ],
    });
    // Over the one `MatDialogModule` brings with the component
    TestBed.overrideComponent(LeaguePlansDialogComponent, {
      add: { providers: [{ provide: MatDialog, useValue: { open } }] },
    });

    const fixture = TestBed.createComponent(LeaguePlansDialogComponent);
    fixture.detectChanges();

    return fixture;
  }

  beforeEach(() => {
    vi.clearAllMocks();
    remove.mockReturnValue(of(undefined));
    confirm.mockReturnValue(of(true));
    open.mockReturnValue({ afterClosed: () => of(undefined) });
    leaguePlans = signal([leaguePlan(1), leaguePlan(2, 1)]);
  });

  it("shows the discount of a league plan, muted once used up", () => {
    const discount = {
      id: 1,
      name: "Primer torneo",
      percentage: 50,
      duration_type: "months" as const,
      duration_months: 1,
    };
    leaguePlans.set([
      { ...leaguePlan(1), discount, discount_available: true },
      { ...leaguePlan(2), discount, discount_available: false },
      leaguePlan(3),
    ]);
    const element: HTMLElement = setup().nativeElement;
    const [available, used, none] = Array.from(element.querySelectorAll("li"));

    expect(available.textContent).toContain(
      "Primer torneo · 50% el primer mes",
    );
    expect(available.textContent).not.toContain("Descuento ya utilizado");
    expect(used.textContent).toContain("Descuento ya utilizado");
    expect(none.querySelector("app-discount-chip")).toBeNull();
  });

  it("lists the league plans and blocks removing the ones in use, saying why", () => {
    const element: HTMLElement = setup().nativeElement;
    const [free, used] = Array.from(element.querySelectorAll("li"));
    const removeButton = (card: HTMLElement) =>
      card.querySelector<HTMLButtonElement>(".app-action-danger");

    expect(element.textContent).toContain("Planes de Liga A");
    expect(free.textContent).toContain("$399");
    expect(removeButton(free)?.disabled).toBe(false);
    // Disabled for assistive tech, but hoverable so its tooltip says why
    expect(removeButton(used)?.getAttribute("aria-disabled")).toBe("true");
  });

  it("says so when the league has no plans", () => {
    leaguePlans.set([]);

    expect(setup().nativeElement.textContent).toContain(
      "Esta liga todavía no tiene planes asignados.",
    );
  });

  it("removes a league plan only after confirming", () => {
    const component = setup().componentInstance;

    confirm.mockReturnValueOnce(of(undefined));
    component.remove(leaguePlan(1));
    expect(remove).not.toHaveBeenCalled();

    component.remove(leaguePlan(1));
    expect(remove).toHaveBeenCalledWith(3, 1);
    expect(notifySuccess).toHaveBeenCalledWith("leaguePlans.removed");
  });

  it("does not remove a league plan in use", () => {
    setup().componentInstance.remove(leaguePlan(1, 1));

    expect(confirm).not.toHaveBeenCalled();
  });

  it("reloads after saving from the form", () => {
    open.mockReturnValue({ afterClosed: () => of(leaguePlan(1)) });

    setup().componentInstance.openForm();

    expect(reload).toHaveBeenCalled();
    expect(notifySuccess).toHaveBeenCalledWith("leaguePlans.added");
  });
});
