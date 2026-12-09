import { signal } from "@angular/core";
import { TestBed } from "@angular/core/testing";
import { MyBillingApi } from "../../my-billing/my-billing.api";
import { NextChargeCardComponent } from "./next-charge-card.component";

describe("NextChargeCardComponent", () => {
  it("counts only the tournaments that will pay", () => {
    const value = signal({
      data: [{ amount: 399 }, { amount: 0 }],
      totals: { total_amount: 399, count: 2 },
    });
    TestBed.configureTestingModule({
      providers: [
        {
          provide: MyBillingApi,
          useValue: {
            upcoming: () => ({
              value,
              hasValue: () => true,
              error: () => undefined,
              isLoading: () => false,
            }),
          },
        },
      ],
    });
    TestBed.overrideComponent(NextChargeCardComponent, {
      set: { template: "" },
    });
    const component = TestBed.createComponent(
      NextChargeCardComponent,
    ).componentInstance;

    expect(component.total()).toBe(399);
    expect(component.charged()).toBe(1);
  });
});
