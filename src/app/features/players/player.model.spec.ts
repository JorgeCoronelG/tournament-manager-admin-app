import { formatBirthDate } from "./player.model";

describe("player model", () => {
  it("writes the birth date as the short date of Facturación", () => {
    expect(formatBirthDate("2000-05-15")).toBe("15 may 2000");
    expect(formatBirthDate("1999-01-01")).toBe("1 ene 1999");
  });
});
