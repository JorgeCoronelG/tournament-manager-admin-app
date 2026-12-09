import { HttpErrorResponse } from "@angular/common/http";
import { TestBed } from "@angular/core/testing";
import { MAT_DIALOG_DATA, MatDialogRef } from "@angular/material/dialog";
import { of, throwError } from "rxjs";
import { provideTestI18n } from "../../../../testing/i18n";
import { SnackbarService } from "../../../core/snackbar/snackbar.service";
import { BillingChanges } from "../billing-changes";
import { BillingApi } from "../billing.api";
import { BillingPaymentDialogComponent } from "./billing-payment-dialog.component";

describe("BillingPaymentDialogComponent", () => {
  const pay = vi.fn();
  const close = vi.fn();
  const notifySuccess = vi.fn();
  const periods = [11, 21].map((id) => ({
    id,
    number: 1,
    amount: 199.5,
    tournamentName: `Torneo ${id}`,
    leagueName: "Liga 01",
  }));

  function setup() {
    TestBed.configureTestingModule({
      providers: [
        provideTestI18n(),
        { provide: MAT_DIALOG_DATA, useValue: periods },
        { provide: MatDialogRef, useValue: { close } },
        { provide: BillingApi, useValue: { pay } },
        {
          provide: SnackbarService,
          useValue: { notifySuccess, failureText: () => "No se marcó" },
        },
      ],
    });
    TestBed.overrideComponent(BillingPaymentDialogComponent, {
      set: { template: "" },
    });

    return TestBed.createComponent(BillingPaymentDialogComponent)
      .componentInstance;
  }

  beforeEach(() => {
    vi.clearAllMocks();
    pay.mockReturnValue(of([]));
  });

  it("needs a method and a date that is not in the future", () => {
    const component = setup();

    expect(component.total).toBe(399);
    expect(component.paymentForm().invalid()).toBe(true);
    component.paymentForm.method().value.set("cash");
    expect(component.paymentForm().invalid()).toBe(false);
    component.paymentForm.paidOn().value.set(new Date(2099, 0, 1));
    expect(component.paymentForm.paidOn().errors()[0].kind).toBe("future");
  });

  it("sends the local day and no note when it is blank", async () => {
    const component = setup();
    const changes = TestBed.inject(BillingChanges);
    component.paymentForm.method().value.set("transfer");
    component.paymentForm.paidOn().value.set(new Date(2026, 0, 5, 23, 59));
    component.paymentForm.note().value.set("   ");

    await component.save();

    expect(pay).toHaveBeenCalledWith({
      period_ids: [11, 21],
      paid_on: "2026-01-05",
      method: "transfer",
      note: null,
    });
    expect(changes.payments()).toBe(1);
    expect(notifySuccess).toHaveBeenCalledWith("billing.payment.savedMany");
    expect(close).toHaveBeenCalledWith(true);
  });

  it("stays open and names the periods the backend refused", async () => {
    pay.mockReturnValue(
      throwError(
        () =>
          new HttpErrorResponse({
            status: 422,
            error: {
              error: { message: "No se marcó", invalid_period_ids: [21] },
            },
          }),
      ),
    );
    const component = setup();
    component.paymentForm.method().value.set("cash");

    await component.save();

    expect(component.serverError()).toBe("No se marcó");
    expect(component.affected().map((period) => period.id)).toEqual([21]);
    expect(TestBed.inject(BillingChanges).revision()).toBe(1);
    expect(close).not.toHaveBeenCalled();
  });
});
