import {
  billingDate,
  billingDateTime,
  monthLabel,
  shiftMonth,
} from "./billing-dates";

describe("billing dates", () => {
  it("moves between months across years", () => {
    expect(shiftMonth("2026-12", 1)).toBe("2027-01");
    expect(shiftMonth("2027-01", -1)).toBe("2026-12");
  });

  it("names the month and writes short dates", () => {
    expect(monthLabel("2026-12")).toBe("Diciembre de 2026");
    expect(billingDate("2026-12-03")).toBe("3 dic 2026");
  });

  it("writes a timestamp with its time of day", () => {
    const at = (hours: number) =>
      billingDateTime(new Date(2026, 11, 7, hours, 5).toISOString());

    expect(at(8)).toBe("7 dic 2026, 8:05 am");
    expect(at(0)).toBe("7 dic 2026, 12:05 am");
    expect(at(13)).toBe("7 dic 2026, 1:05 pm");
  });
});
