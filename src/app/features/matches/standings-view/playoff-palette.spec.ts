import { StandingPlayoff } from "../match.model";
import { colorByPriority, PLAYOFF_PALETTE } from "./playoff-palette";

const COLORS = [
  "indigo",
  "taupe",
  "orange",
  "cyan",
  "purple",
  "teal",
  "lime",
  "fuchsia",
];

const playoff = (priority: number): StandingPlayoff => ({
  id: priority * 10,
  name: `Liguilla ${priority}`,
  priority,
  positions: `${priority}`,
});

describe("PLAYOFF_PALETTE", () => {
  it("uses 600 in light and 400 in dark, in a fixed order", () => {
    expect(PLAYOFF_PALETTE.map(({ bar, chip }) => ({ bar, chip }))).toEqual(
      COLORS.map((color) => ({
        bar: `bg-${color}-600 dark:bg-${color}-400`,
        chip: `bg-${color}-600/10 dark:bg-${color}-400/25`,
      })),
    );
  });

  it("keeps the exported image always in light", () => {
    expect(
      PLAYOFF_PALETTE.map(({ barLight, chipLight }) => ({
        barLight,
        chipLight,
      })),
    ).toEqual(
      COLORS.map((color) => ({
        barLight: `bg-${color}-600`,
        chipLight: `bg-${color}-100`,
      })),
    );
  });
});

describe("colorByPriority", () => {
  it("gives the colours by priority, whatever the order received", () => {
    const result = colorByPriority([playoff(3), playoff(1), playoff(2)]);

    expect(result.map((item) => item.playoff.priority)).toEqual([1, 2, 3]);
    expect(result.map((item) => item.color)).toEqual(
      PLAYOFF_PALETTE.slice(0, 3),
    );
  });

  it("starts over after the last colour", () => {
    const result = colorByPriority(
      Array.from({ length: 9 }, (_, index) => playoff(index + 1)),
    );

    expect(result[8].color).toBe(PLAYOFF_PALETTE[0]);
  });
});
