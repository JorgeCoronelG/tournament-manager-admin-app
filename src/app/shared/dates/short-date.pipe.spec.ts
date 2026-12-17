import { ShortDatePipe } from "./short-date.pipe";

describe("ShortDatePipe", () => {
  const pipe = new ShortDatePipe();

  it("writes dates, timestamps and Date objects as the short date of Facturación", () => {
    expect(pipe.transform("2026-12-03")).toBe("3 dic 2026");
    expect(pipe.transform(new Date(2027, 0, 3))).toBe("3 ene 2027");
    expect(pipe.transform(new Date(2026, 11, 7, 8, 48).toISOString())).toBe(
      "7 dic 2026",
    );
    expect(pipe.transform(null)).toBe("");
  });

  it("adds the time when asked", () => {
    expect(
      pipe.transform(new Date(2026, 11, 7, 20, 5).toISOString(), "time"),
    ).toBe("7 dic 2026, 8:05 pm");
  });
});
