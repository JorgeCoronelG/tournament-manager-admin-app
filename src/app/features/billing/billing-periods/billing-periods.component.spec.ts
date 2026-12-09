import { TestBed } from "@angular/core/testing";
import { provideTestI18n } from "../../../../testing/i18n";
import {
  BillingPeriodItem,
  BillingPeriodsComponent,
  BillingPeriodsVariant,
} from "./billing-periods.component";

describe("BillingPeriodsComponent", () => {
  const period = (changes: Partial<BillingPeriodItem> = {}) =>
    ({
      id: 1,
      number: 1,
      payment_status: "pending",
      discount: null,
      ...changes,
    }) as BillingPeriodItem;

  function setup(
    variant: BillingPeriodsVariant,
    periods: BillingPeriodItem[] = [period()],
  ) {
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({ providers: [provideTestI18n()] });
    TestBed.overrideComponent(BillingPeriodsComponent, {
      set: { template: "" },
    });
    const fixture = TestBed.createComponent(BillingPeriodsComponent);
    fixture.componentRef.setInput("periods", periods);
    fixture.componentRef.setInput("variant", variant);

    return fixture.componentInstance;
  }

  it.each(["pending", "no_charge"] as const)(
    "lets a %s saved period be adjusted",
    (status) => {
      expect(setup("month").canAdjust(period({ payment_status: status }))).toBe(
        true,
      );
    },
  );

  it("never lets a paid period be adjusted", () => {
    expect(setup("month").canAdjust(period({ payment_status: "paid" }))).toBe(
      false,
    );
  });

  it("does not adjust a period that is not saved yet", () => {
    const component = setup("tournament");

    expect(
      component.canAdjust(period({ id: undefined, payment_status: null })),
    ).toBe(false);
  });

  it.each(["upcoming", "league"] as const)(
    "does not adjust in the %s variant",
    (variant) => {
      expect(setup(variant).canAdjust(period())).toBe(false);
    },
  );

  it("gives the detail an actions column only if something can be adjusted", () => {
    expect(setup("tournament").columns()).toContain("actions");
    expect(
      setup("tournament", [
        period({ id: undefined, payment_status: null }),
      ]).columns(),
    ).not.toContain("actions");
  });

  it("pays pending periods and undoes paid ones, never in a league", () => {
    const component = setup("month");

    expect(component.canPay(period())).toBe(true);
    expect(component.canPay(period({ payment_status: "no_charge" }))).toBe(
      false,
    );
    expect(component.canUndo(period({ payment_status: "paid" }))).toBe(true);
    expect(component.columns()).toContain("select");
    expect(setup("upcoming").canPay(period())).toBe(false);
  });

  it("shows the reason only in the detail of the tournament", () => {
    expect(setup("tournament").showReason()).toBe(true);
    expect(setup("month").showReason()).toBe(false);
  });
});
