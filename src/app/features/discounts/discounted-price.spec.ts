import { discountedPrice } from "./discounted-price";

describe("discountedPrice", () => {
  const discount = {
    name: "Primer torneo",
    percentage: 20,
    duration_type: "months" as const,
    duration_months: 2,
  };

  it("takes the percentage off, rounded to cents", () => {
    expect(discountedPrice(499, discount)).toEqual({
      price: 399.2,
      free: false,
      durationKey: {
        key: "discounts.durationColumn.firstMonths",
        params: { count: 2 },
      },
    });
  });

  it("is free only with 100% for the whole tournament", () => {
    const all = { ...discount, percentage: 100 };

    expect(discountedPrice(499, all).free).toBe(false);
    expect(
      discountedPrice(499, {
        ...all,
        duration_type: "whole_tournament",
        duration_months: null,
      }).free,
    ).toBe(true);
  });
});
