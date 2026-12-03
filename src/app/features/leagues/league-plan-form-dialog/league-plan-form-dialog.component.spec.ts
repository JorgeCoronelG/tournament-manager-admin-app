import { HttpErrorResponse } from "@angular/common/http";
import { signal } from "@angular/core";
import { TestBed } from "@angular/core/testing";
import { MAT_DIALOG_DATA, MatDialogRef } from "@angular/material/dialog";
import { of, throwError } from "rxjs";
import { provideTestI18n } from "../../../../testing/i18n";
import { SnackbarService } from "../../../core/snackbar/snackbar.service";
import { LeaguePlan } from "../league-plan.model";
import { LeaguePlansApi } from "../league-plans.api";
import { LeaguePlanFormDialogComponent } from "./league-plan-form-dialog.component";

const leaguePlan: LeaguePlan = {
  id: 7,
  league_id: 3,
  plan_id: 2,
  plan_name: "Hasta 16 equipos",
  max_teams: 16,
  monthly_price: 399,
  quantity: 5,
  occupied: 2,
  available: 3,
  created_at: "2026-01-01T00:00:00.000Z",
};

describe("LeaguePlanFormDialogComponent", () => {
  const create = vi.fn();
  const update = vi.fn();
  const close = vi.fn();
  const activePlans = vi.fn();

  function setup(editing: LeaguePlan | null = null) {
    TestBed.configureTestingModule({
      providers: [
        provideTestI18n(),
        {
          provide: LeaguePlansApi,
          useValue: { create, update, activePlans },
        },
        { provide: MatDialogRef, useValue: { close } },
        {
          provide: MAT_DIALOG_DATA,
          useValue: { leagueId: 3, leagueName: "Liga A", leaguePlan: editing },
        },
        {
          provide: SnackbarService,
          useValue: { error: vi.fn(), failureText: () => "Falló" },
        },
      ],
    });
    TestBed.overrideComponent(LeaguePlanFormDialogComponent, {
      set: { template: "" },
    });

    return TestBed.createComponent(LeaguePlanFormDialogComponent)
      .componentInstance;
  }

  const failure = (error: unknown) =>
    throwError(() => new HttpErrorResponse({ status: 422, error: { error } }));

  beforeEach(() => {
    create.mockReset().mockReturnValue(of(leaguePlan));
    update.mockReset().mockReturnValue(of(leaguePlan));
    close.mockReset();
    activePlans.mockReset().mockReturnValue({
      hasValue: () => true,
      value: signal({ data: [] }),
    });
  });

  it("requires a plan and a whole quantity of at least one", async () => {
    const component = setup();
    component.leaguePlanForm.quantity().value.set(0);

    await component.save();

    expect(create).not.toHaveBeenCalled();
    expect(component.leaguePlanForm.plan_id().invalid()).toBe(true);
    expect(component.leaguePlanForm.quantity().errors()[0].kind).toBe("min");

    component.leaguePlanForm.quantity().value.set(1.5);
    expect(component.leaguePlanForm.quantity().errors()[0].kind).toBe(
      "integer",
    );
  });

  it("assigns the plan with its quantity", async () => {
    const component = setup();
    component.leaguePlanForm.plan_id().value.set(2);
    component.leaguePlanForm.quantity().value.set(4);

    await component.save();

    expect(create).toHaveBeenCalledWith(3, { plan_id: 2, quantity: 4 });
    expect(close).toHaveBeenCalledWith(leaguePlan);
  });

  it("only changes the quantity, never below the occupied ones", async () => {
    const component = setup(leaguePlan);
    component.leaguePlanForm.quantity().value.set(1);

    await component.save();

    expect(update).not.toHaveBeenCalled();
    expect(
      component.errorText(component.leaguePlanForm.quantity().errors()),
    ).toBe("No puede ser menor a los torneos en uso (2).");

    component.leaguePlanForm.quantity().value.set(2);
    await component.save();

    expect(update).toHaveBeenCalledWith(3, 7, 2);
    expect(activePlans).not.toHaveBeenCalled();
  });

  it("puts a 422 on its field", async () => {
    update.mockReturnValue(failure({ quantity: ["Cantidad no válida."] }));
    const component = setup(leaguePlan);
    component.leaguePlanForm.quantity().value.set(9);

    await component.save();

    expect(
      component.errorText(component.leaguePlanForm.quantity().errors()),
    ).toBe("Cantidad no válida.");
  });

  it("shows a general failure inside the dialog", async () => {
    create.mockReturnValue(failure("El plan está inactivo."));
    const component = setup();
    component.leaguePlanForm.plan_id().value.set(2);

    await component.save();

    expect(component.formError()).toBe("Falló");
    expect(close).not.toHaveBeenCalled();
  });
});
