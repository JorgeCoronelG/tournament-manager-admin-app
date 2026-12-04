import { discountDuration } from "./discount-duration";

describe("discountDuration", () => {
  it("tells one month, several months and the whole tournament apart", () => {
    expect(
      discountDuration({ duration_type: "months", duration_months: 1 }).key,
    ).toBe("discounts.duration.firstMonth");
    expect(
      discountDuration({ duration_type: "months", duration_months: 3 }),
    ).toEqual({
      key: "discounts.duration.firstMonths",
      params: { count: 3 },
    });
    expect(
      discountDuration({
        duration_type: "whole_tournament",
        duration_months: null,
      }).key,
    ).toBe("discounts.duration.whole");
  });
});
