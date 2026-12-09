import { appConfigs } from "./app-configs";
import { AppColorSchemePreference } from "./app-config.interface";
import {
  applyPreferences,
  readPreferences,
  toPreferences,
  writePreferences,
} from "./app-config-storage";

describe("app config storage", () => {
  const themes = ["app-theme-default"];
  const config = appConfigs.poseidon;

  beforeEach(() => localStorage.clear());

  it("round-trips the preferences", () => {
    writePreferences(
      toPreferences({
        ...config,
        direction: "rtl",
        style: {
          ...config.style,
          colorSchemePreference: AppColorSchemePreference.DARK,
          button: { borderRadius: undefined },
        },
      }),
    );

    const applied = applyPreferences(config, readPreferences(themes)!);

    expect(applied.direction).toBe("rtl");
    expect(applied.style.colorSchemePreference).toBe(
      AppColorSchemePreference.DARK,
    );
    expect(applied.style.button.borderRadius).toBeUndefined();
  });

  it("ignores the old color scheme and keeps the other preferences", () => {
    localStorage.setItem(
      "app.preferences.v1",
      JSON.stringify({
        ...toPreferences(config),
        style: {
          themeClassName: "app-theme-default",
          colorScheme: "dark",
          borderRadius: { value: 1, unit: "rem" },
          buttonBorderRadius: null,
        },
        footer: { visible: false, fixed: false },
      }),
    );

    const restored = readPreferences(themes);

    expect(restored?.style).toEqual({
      themeClassName: "app-theme-default",
      colorSchemePreference: AppColorSchemePreference.SYSTEM,
      borderRadius: { value: 1, unit: "rem" },
      buttonBorderRadius: null,
    });
    expect(restored?.footer).toEqual({ visible: false, fixed: false });
  });

  it("keeps the light or dark choice of a removed theme and layout", () => {
    const stored = toPreferences(config);
    localStorage.setItem(
      "app.preferences.v1",
      JSON.stringify({
        ...stored,
        id: "hermes",
        style: {
          ...stored.style,
          themeClassName: "app-theme-teal",
          colorSchemePreference: "dark",
        },
      }),
    );

    const restored = readPreferences(themes);

    expect(restored?.style.themeClassName).toBe("app-theme-default");
    expect(restored?.style.colorSchemePreference).toBe(
      AppColorSchemePreference.DARK,
    );
  });

  it("keeps everything else coming from the code", () => {
    const applied = applyPreferences(config, toPreferences(config));

    expect(applied.sidenav).toEqual(config.sidenav);
    expect(applied.bodyClass).toBe(config.bodyClass);
  });

  it("ignores missing or corrupt values", () => {
    expect(readPreferences(themes)).toBeNull();

    localStorage.setItem("app.preferences.v1", "{not json");
    expect(readPreferences(themes)).toBeNull();
  });
});
