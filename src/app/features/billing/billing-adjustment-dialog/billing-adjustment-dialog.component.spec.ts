import { TestBed } from "@angular/core/testing";
import { MAT_DIALOG_DATA, MatDialogRef } from "@angular/material/dialog";
import { of, throwError } from "rxjs";
import { provideTestI18n } from "../../../../testing/i18n";
import { SnackbarService } from "../../../core/snackbar/snackbar.service";
import { ConfirmDialogService } from "../../../shared/confirm-dialog/confirm-dialog.service";
import { BillingChanges } from "../billing-changes";
import { BillingApi } from "../billing.api";
import {
  BillingAdjustmentData,
  BillingAdjustmentDialogComponent,
} from "./billing-adjustment-dialog.component";

describe("BillingAdjustmentDialogComponent", () => {
  const adjust = vi.fn();
  const removeAdjustment = vi.fn();
  const close = vi.fn();
  const confirm = vi.fn();
  const notifySuccess = vi.fn();
  const tournament = vi.fn();

  const planned: BillingAdjustmentData = {
    tournament: { id: 7, name: "Torneo 07" },
    leagueName: "Liga 01",
    period: {
      id: 31,
      number: 2,
      starts_on: "2026-09-03",
      ends_on: "2026-10-02",
      list_price: 399,
      amount: 199.5,
      discount: { name: "Primer torneo", percentage: 50 },
      adjustment: null,
    },
  };

  const adjusted: BillingAdjustmentData = {
    ...planned,
    period: {
      ...planned.period,
      discount: { name: "Ajuste manual", percentage: 25 },
      amount: 299.25,
      adjustment: {
        reason: "Cortesía del club",
        adjusted_by: { id: 1, name: "Ada Lovelace" },
        adjusted_at: "2026-09-10T15:30:00.000Z",
        original: {
          discount_name: "Primer torneo",
          discount_percentage: 50,
          discount_amount: 199.5,
          amount: 199.5,
        },
      },
    },
  };

  function setup(data: BillingAdjustmentData = planned) {
    TestBed.configureTestingModule({
      providers: [
        provideTestI18n(),
        { provide: MAT_DIALOG_DATA, useValue: data },
        { provide: MatDialogRef, useValue: { close } },
        {
          provide: BillingApi,
          useValue: { adjust, removeAdjustment, tournament },
        },
        { provide: ConfirmDialogService, useValue: { confirm } },
        {
          provide: SnackbarService,
          useValue: { notifySuccess, failureText: () => "Ya está pagado" },
        },
      ],
    });
    TestBed.overrideComponent(BillingAdjustmentDialogComponent, {
      set: { template: "" },
    });

    return TestBed.createComponent(BillingAdjustmentDialogComponent)
      .componentInstance;
  }

  const fill = (
    component: BillingAdjustmentDialogComponent,
    percentage: number | null,
    reason: string,
  ) => {
    component.adjustForm.percentage().value.set(percentage);
    component.adjustForm.reason().value.set(reason);
  };

  beforeEach(() => {
    vi.clearAllMocks();
    adjust.mockReturnValue(of({}));
    removeAdjustment.mockReturnValue(of({}));
    confirm.mockReturnValue(of(true));
    tournament.mockReturnValue({
      hasValue: () => true,
      value: () => ({
        discount: {
          name: "Primer torneo",
          percentage: 50,
          duration_type: "months",
          duration_months: 1,
        },
      }),
    });
  });

  describe("validation", () => {
    it("asks for both fields", () => {
      const component = setup();

      expect(component.adjustForm().invalid()).toBe(true);
      fill(component, 10, "Cortesía");
      expect(component.adjustForm().invalid()).toBe(false);
    });

    it.each([-1, 100.01, 101])("rejects the percentage %s", (value) => {
      const component = setup();
      fill(component, value, "Cortesía");

      expect(component.adjustForm.percentage().errors()[0].kind).toBe("range");
    });

    it("accepts 0, 100 and two decimals, never three", () => {
      const component = setup();

      for (const value of [0, 100, 33.33]) {
        fill(component, value, "Cortesía");
        expect(component.adjustForm().invalid()).toBe(false);
      }

      fill(component, 12.345, "Cortesía");
      expect(component.adjustForm.percentage().errors()[0].kind).toBe(
        "decimals",
      );
    });

    it("needs a reason of 5 to 500 characters, without counting spaces around", () => {
      const component = setup();

      fill(component, 10, "  abc  ");
      expect(component.adjustForm.reason().errors()[0].kind).toBe("minLength");

      fill(component, 10, "a".repeat(501));
      expect(component.adjustForm.reason().errors()[0].kind).toBe("maxLength");

      fill(component, 10, "a".repeat(500));
      expect(component.adjustForm().invalid()).toBe(false);
      expect(component.reasonLength()).toBe(500);
    });
  });

  describe("preview", () => {
    it("computes the amounts like the backend", () => {
      const component = setup();

      fill(component, 50, "Cortesía");
      expect(component.preview()).toEqual({ amount: 199.5, discount: 199.5 });

      fill(component, 33.33, "Cortesía");
      expect(component.preview()).toEqual({ amount: 266.01, discount: 132.99 });

      fill(component, 100, "Cortesía");
      expect(component.preview()).toEqual({ amount: 0, discount: 399 });

      fill(component, 0, "Cortesía");
      expect(component.preview()).toEqual({ amount: 399, discount: 0 });
    });

    it("has none while the percentage cannot be saved", () => {
      const component = setup();

      expect(component.preview()).toBeNull();
      fill(component, 120, "Cortesía");
      expect(component.preview()).toBeNull();
    });
  });

  it("takes the discount of the plan as the one replaced", () => {
    expect(setup().planDiscount).toBe(50);
    TestBed.resetTestingModule();
    expect(setup(adjusted).planDiscount).toBe(50);
    TestBed.resetTestingModule();
    expect(
      setup({ ...planned, period: { ...planned.period, discount: null } })
        .planDiscount,
    ).toBeNull();
  });

  describe("saving", () => {
    it("sends the percentage and the trimmed reason, then tells and closes", async () => {
      const component = setup();
      const notify = vi.spyOn(TestBed.inject(BillingChanges), "notify");
      fill(component, 25, "  Cortesía del club  ");

      await component.save();

      expect(adjust).toHaveBeenCalledWith(7, 31, {
        percentage: 25,
        reason: "Cortesía del club",
      });
      expect(notify).toHaveBeenCalledOnce();
      expect(notifySuccess).toHaveBeenCalledWith("billing.adjustment.saved");
      expect(close).toHaveBeenCalledWith(true);
    });

    it("sends nothing while the form is invalid", async () => {
      const component = setup();
      fill(component, 120, "Cortesía");

      await component.save();

      expect(adjust).not.toHaveBeenCalled();
    });

    it("stays open with what the backend said, and tells the screens to read again", async () => {
      adjust.mockReturnValue(throwError(() => new Error("422")));
      const component = setup();
      const notify = vi.spyOn(TestBed.inject(BillingChanges), "notify");
      fill(component, 25, "Cortesía del club");

      await component.save();

      expect(component.serverError()).toBe("Ya está pagado");
      expect(notify).toHaveBeenCalledOnce();
      expect(close).not.toHaveBeenCalled();
    });
  });

  describe("an adjusted period", () => {
    it("opens with its percentage and reason", () => {
      const component = setup(adjusted);

      expect(component.adjustForm.percentage().value()).toBe(25);
      expect(component.adjustForm.reason().value()).toBe("Cortesía del club");
      expect(component.adjustForm().invalid()).toBe(false);
    });

    it("keeps Save disabled until something changes", () => {
      const component = setup(adjusted);

      expect(component.unchanged()).toBe(true);
      fill(component, 25, "Cortesía del club  ");
      expect(component.unchanged()).toBe(true);
      fill(component, 30, "Cortesía del club");
      expect(component.unchanged()).toBe(false);
    });

    it("names only the percentage while the duration is unknown", () => {
      tournament.mockReturnValue({ hasValue: () => false });

      expect(setup(adjusted).planDiscountText()).toBe("50%");
    });

    it("says the price it goes back to and warns when it will not be charged", async () => {
      const original = adjusted.period.adjustment!.original;
      const free = (discount_percentage: number | null, amount: number) => ({
        ...adjusted,
        period: {
          ...adjusted.period,
          adjustment: {
            ...adjusted.period.adjustment!,
            original: { ...original, discount_percentage, amount },
          },
        },
      });
      confirm.mockReturnValue(of(false));

      await setup(free(null, 399)).remove();
      expect(confirm).toHaveBeenLastCalledWith({
        width: "480px",
        key: "billing.adjustment.remove",
        params: { from: "$299.25", to: "$399.00" },
      });
      expect(tournament).not.toHaveBeenCalled();

      TestBed.resetTestingModule();
      await setup(free(100, 0)).remove();
      expect(confirm).toHaveBeenLastCalledWith(
        expect.objectContaining({
          warningKey: "billing.adjustment.zeroWarning",
        }),
      );
    });

    it("removes the adjustment once confirmed", async () => {
      const component = setup(adjusted);
      const notify = vi.spyOn(TestBed.inject(BillingChanges), "notify");

      await component.remove();

      expect(confirm).toHaveBeenCalledWith({
        width: "480px",
        key: "billing.adjustment.removeToPlan",
        params: {
          from: "$299.25",
          to: "$199.50",
          discount: "50% el primer mes",
        },
      });
      expect(removeAdjustment).toHaveBeenCalledWith(7, 31);
      expect(notify).toHaveBeenCalledOnce();
      expect(notifySuccess).toHaveBeenCalledWith("billing.adjustment.removed");
      expect(close).toHaveBeenCalledWith(true);
    });

    it("keeps it when the confirmation is declined", async () => {
      confirm.mockReturnValue(of(false));

      await setup(adjusted).remove();

      expect(removeAdjustment).not.toHaveBeenCalled();
      expect(close).not.toHaveBeenCalled();
    });

    it("stays open when the backend refuses to remove it", async () => {
      removeAdjustment.mockReturnValue(throwError(() => new Error("422")));
      const component = setup(adjusted);

      await component.remove();

      expect(component.serverError()).toBe("Ya está pagado");
      expect(component.removing()).toBe(false);
      expect(close).not.toHaveBeenCalled();
    });
  });
});
