import { addMonths, searchable } from "./sanction.model";

describe("sanction model", () => {
  it("adds months without going over the end of the month", () => {
    expect(addMonths("2026-12-13", 2)).toBe("2027-02-13");
    expect(addMonths("2026-01-31", 1)).toBe("2026-02-28");
    expect(addMonths("2028-01-31", 1)).toBe("2028-02-29");
    expect(addMonths("2026-10-31", 14)).toBe("2027-12-31");
  });

  it("ignores accents and case when searching", () => {
    expect(searchable("Óscar PEÑA")).toBe("oscar pena");
  });
});
