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
  const activeDiscounts = vi.fn();

  function setup(editing: LeaguePlan | null = null) {
    TestBed.configureTestingModule({
      providers: [
        provideTestI18n(),
        {
          provide: LeaguePlansApi,
          useValue: { create, update, activePlans, activeDiscounts },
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
    activeDiscounts.mockReset().mockReturnValue({
      hasValue: () => true,
      value: signal({ data: [{ id: 4, name: "Otro" }] }),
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

    expect(create).toHaveBeenCalledWith(3, {
      plan_id: 2,
      quantity: 4,
      discount_id: null,
    });
    expect(close).toHaveBeenCalledWith(leaguePlan);
  });

  it("changes the quantity, never below the occupied ones", async () => {
    const component = setup(leaguePlan);
    component.leaguePlanForm.quantity().value.set(1);

    await component.save();

    expect(update).not.toHaveBeenCalled();
    expect(
      component.errorText(component.leaguePlanForm.quantity().errors()),
    ).toBe("No puede ser menor a los torneos en uso (2).");

    component.leaguePlanForm.quantity().value.set(2);
    await component.save();

    expect(update).toHaveBeenCalledWith(3, 7, {
      quantity: 2,
      discount_id: null,
    });
    expect(activePlans).not.toHaveBeenCalled();
  });

  it("keeps the agreed discount as an option and warns before restarting its count", async () => {
    const component = setup({
      ...leaguePlan,
      discount: {
        id: 1,
        name: "Primer torneo",
        percentage: 50,
        duration_type: "months",
        duration_months: 1,
      },
      discount_uses: 1,
    });

    expect(component.discounts().map(({ id }) => id)).toEqual([1, 4]);
    expect(component.restartsCount()).toBe(false);

    component.leaguePlanForm.discount_id().value.set(4);
    expect(component.restartsCount()).toBe(true);
    await component.save();

    expect(update).toHaveBeenCalledWith(3, 7, { quantity: 5, discount_id: 4 });
  });

  it("says a new discount applies to the next tournament only with tournaments in use", () => {
    const component = setup(leaguePlan);
    expect(component.appliesToNext()).toBe(false);

    component.leaguePlanForm.discount_id().value.set(4);
    expect(component.appliesToNext()).toBe(true);
    expect(component.noRoomForNext()).toBe(false);

    component.leaguePlanForm.quantity().value.set(leaguePlan.occupied);
    expect(component.noRoomForNext()).toBe(true);
  });

  it("does not say it when no tournament uses the league plan", () => {
    const component = setup({ ...leaguePlan, occupied: 0, available: 5 });
    component.leaguePlanForm.discount_id().value.set(4);

    expect(component.appliesToNext()).toBe(false);
  });

  const agreed = {
    id: 1,
    name: "Primer torneo 50%",
    percentage: 50,
    duration_type: "months" as const,
    duration_months: 1,
  };
  const NONE = 0;
  const A = 1;
  const B = 2;

  // [case, has A, uses, occupied, chosen, notice, no free place]
  it.each([
    [1, true, 1, 1, [B], "restart", false],
    [2, true, 0, 0, [B], null, false],
    [3, true, 1, 1, [NONE], "removed", false],
    [4, true, 1, 1, [A], null, false],
    [5, false, 0, 1, [A], "next", false],
    [6, false, 0, 2, [A], "next", true],
    [7, false, 0, 0, [A], null, false],
    [8, true, 1, 1, [B, A], null, false],
  ] as const)(
    "case %i: shows the notice that corresponds to the discount chosen",
    (_case, hasA, uses, occupied, choices, notice, noRoom) => {
      const component = setup({
        ...leaguePlan,
        quantity: 2,
        occupied,
        available: 2 - occupied,
        discount: hasA ? agreed : null,
        discount_uses: uses,
      });

      for (const choice of choices) {
        component.leaguePlanForm.discount_id().value.set(choice);
      }

      expect(component.notice()).toBe(notice);

      if (notice === "next") {
        expect(component.noRoomForNext()).toBe(noRoom);
      }
    },
  );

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
