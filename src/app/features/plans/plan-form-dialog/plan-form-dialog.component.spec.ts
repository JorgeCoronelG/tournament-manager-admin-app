import { HttpErrorResponse } from "@angular/common/http";
import { TestBed } from "@angular/core/testing";
import { MAT_DIALOG_DATA, MatDialogRef } from "@angular/material/dialog";
import { of, throwError } from "rxjs";
import { provideTestI18n } from "../../../../testing/i18n";
import { SnackbarService } from "../../../core/snackbar/snackbar.service";
import { Plan } from "../plan.model";
import { PlansApi } from "../plans.api";
import { PlanFormDialogComponent } from "./plan-form-dialog.component";

const existing: Plan = {
  id: 9,
  name: "Hasta 16 equipos",
  max_teams: 16,
  monthly_price: 399,
  is_active: true,
  in_use: false,
  leagues_count: 0,
  tournaments_count: 0,
  created_at: "2026-01-01T00:00:00.000Z",
};

describe("PlanFormDialogComponent", () => {
  const create = vi.fn();
  const update = vi.fn();
  const close = vi.fn();

  function setup(data: Plan | null = null) {
    TestBed.configureTestingModule({
      providers: [
        provideTestI18n(),
        { provide: PlansApi, useValue: { create, update } },
        { provide: MatDialogRef, useValue: { close } },
        { provide: MAT_DIALOG_DATA, useValue: data },
        {
          provide: SnackbarService,
          useValue: { error: vi.fn(), notifyFailure: vi.fn() },
        },
      ],
    });
    TestBed.overrideComponent(PlanFormDialogComponent, {
      set: { template: "" },
    });

    return TestBed.createComponent(PlanFormDialogComponent).componentInstance;
  }

  beforeEach(() => {
    create.mockReset().mockReturnValue(of(existing));
    update.mockReset().mockReturnValue(of(existing));
    close.mockReset();
  });

  it("requires the three fields", async () => {
    const component = setup();

    await component.save();

    expect(create).not.toHaveBeenCalled();
    expect(component.planForm.name().invalid()).toBe(true);
    expect(component.planForm.max_teams().invalid()).toBe(true);
    expect(component.planForm.monthly_price().invalid()).toBe(true);
  });

  it("rejects teams and prices the backend would not take", () => {
    const component = setup();
    const kinds = () => ({
      teams: component.planForm.max_teams().errors()[0]?.kind,
      price: component.planForm.monthly_price().errors()[0]?.kind,
    });

    component.planForm.max_teams().value.set(1);
    component.planForm.monthly_price().value.set(-1);
    expect(kinds()).toEqual({ teams: "min", price: "min" });

    component.planForm.max_teams().value.set(8.5);
    component.planForm.monthly_price().value.set(10.555);
    expect(kinds()).toEqual({ teams: "integer", price: "decimals" });
  });

  it("creates a plan and closes with it", async () => {
    const component = setup();
    component.planForm.name().value.set("  Hasta 16 equipos ");
    component.planForm.max_teams().value.set(16);
    component.planForm.monthly_price().value.set(399);

    await component.save();

    expect(create).toHaveBeenCalledWith({
      name: "Hasta 16 equipos",
      max_teams: 16,
      monthly_price: 399,
    });
    expect(close).toHaveBeenCalledWith({ action: "saved", plan: existing });
  });

  it("only sends the name of a plan in use, with its terms disabled", async () => {
    const component = setup({ ...existing, in_use: true });

    expect(component.planForm.max_teams().disabled()).toBe(true);
    expect(component.planForm.monthly_price().disabled()).toBe(true);

    component.planForm.name().value.set("Otro nombre");
    await component.save();

    expect(update).toHaveBeenCalledWith(9, { name: "Otro nombre" });
  });

  it("closes asking to duplicate", () => {
    setup({ ...existing, in_use: true }).duplicate();

    expect(close).toHaveBeenCalledWith({ action: "duplicate" });
  });

  it("puts the server's 422 on its field", async () => {
    update.mockReturnValue(
      throwError(
        () =>
          new HttpErrorResponse({
            status: 422,
            error: { error: { name: ["Ya existe un plan con ese nombre."] } },
          }),
      ),
    );
    const component = setup(existing);
    component.planForm.name().value.set("Repetido");

    await component.save();

    expect(component.errorText(component.planForm.name().errors())).toBe(
      "Ya existe un plan con ese nombre.",
    );
    expect(close).not.toHaveBeenCalled();
  });
});
