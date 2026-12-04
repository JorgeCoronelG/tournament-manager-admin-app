import { HttpErrorResponse } from "@angular/common/http";
import { TestBed } from "@angular/core/testing";
import { MAT_DIALOG_DATA, MatDialogRef } from "@angular/material/dialog";
import { of, throwError } from "rxjs";
import { provideTestI18n } from "../../../../testing/i18n";
import { SnackbarService } from "../../../core/snackbar/snackbar.service";
import { Discount } from "../discount.model";
import { DiscountsApi } from "../discounts.api";
import { DiscountFormDialogComponent } from "./discount-form-dialog.component";

const existing: Discount = {
  id: 9,
  name: "Primer torneo",
  percentage: 50,
  duration_type: "months",
  duration_months: 1,
  is_active: true,
  in_use: false,
  plans_count: 0,
  tournaments_count: 0,
  created_at: "2026-01-01T00:00:00.000Z",
};

describe("DiscountFormDialogComponent", () => {
  const create = vi.fn();
  const update = vi.fn();
  const close = vi.fn();

  function setup(data: Discount | null = null) {
    TestBed.configureTestingModule({
      providers: [
        provideTestI18n(),
        { provide: DiscountsApi, useValue: { create, update } },
        { provide: MatDialogRef, useValue: { close } },
        { provide: MAT_DIALOG_DATA, useValue: data },
        {
          provide: SnackbarService,
          useValue: { error: vi.fn(), notifyFailure: vi.fn() },
        },
      ],
    });
    TestBed.overrideComponent(DiscountFormDialogComponent, {
      set: { template: "" },
    });

    return TestBed.createComponent(DiscountFormDialogComponent)
      .componentInstance;
  }

  beforeEach(() => {
    create.mockReset().mockReturnValue(of(existing));
    update.mockReset().mockReturnValue(of(existing));
    close.mockReset();
  });

  it("rejects values the backend would not take", () => {
    const component = setup();
    const percentage = component.discountForm.percentage();
    const months = component.discountForm.duration_months();

    percentage.value.set(0);
    months.value.set(61);
    expect(percentage.errors()[0]?.kind).toBe("min");
    expect(months.errors()[0]?.kind).toBe("max");

    percentage.value.set(10.555);
    months.value.set(1.5);
    expect(percentage.errors()[0]?.kind).toBe("decimals");
    expect(months.errors()[0]?.kind).toBe("integer");
  });

  it("creates a discount for the first months", async () => {
    const component = setup();
    component.discountForm.name().value.set(" Primer torneo ");
    component.discountForm.percentage().value.set(50);
    await component.save();
    expect(create).not.toHaveBeenCalled();

    component.discountForm.duration_months().value.set(3);
    await component.save();

    expect(create).toHaveBeenCalledWith({
      name: "Primer torneo",
      percentage: 50,
      duration_type: "months",
      duration_months: 3,
    });
    expect(close).toHaveBeenCalledWith({
      action: "saved",
      discount: existing,
    });
  });

  it("sends no months for the whole tournament", async () => {
    const component = setup();
    component.discountForm.name().value.set("Siempre");
    component.discountForm.percentage().value.set(12.5);
    component.discountForm.duration_type().value.set("whole_tournament");

    await component.save();

    expect(create).toHaveBeenCalledWith({
      name: "Siempre",
      percentage: 12.5,
      duration_type: "whole_tournament",
    });
  });

  it("only sends the name of a discount in use, with its terms disabled", async () => {
    const component = setup({ ...existing, in_use: true });

    expect(component.discountForm.percentage().disabled()).toBe(true);
    expect(component.discountForm.duration_type().disabled()).toBe(true);
    expect(component.discountForm.duration_months().disabled()).toBe(true);

    component.discountForm.name().value.set("Otro nombre");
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
            error: {
              error: { name: ["Ya existe un descuento con ese nombre."] },
            },
          }),
      ),
    );
    const component = setup(existing);
    component.discountForm.name().value.set("Repetido");

    await component.save();

    expect(component.errorText(component.discountForm.name().errors())).toBe(
      "Ya existe un descuento con ese nombre.",
    );
    expect(close).not.toHaveBeenCalled();
  });
});
