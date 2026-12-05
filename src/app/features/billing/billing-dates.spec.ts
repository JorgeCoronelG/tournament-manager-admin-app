import { billingDate, monthLabel, shiftMonth } from "./billing-dates";

describe("billing dates", () => {
  it("moves between months across years", () => {
    expect(shiftMonth("2026-12", 1)).toBe("2027-01");
    expect(shiftMonth("2027-01", -1)).toBe("2026-12");
  });

  it("names the month and writes short dates", () => {
    expect(monthLabel("2026-12")).toBe("Diciembre de 2026");
    expect(billingDate("2026-12-03")).toBe("3 dic 2026");
  });
});
