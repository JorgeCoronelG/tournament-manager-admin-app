import { AppColorSchemePreference, AppConfig } from "./app-config.interface";
import { CSSValue } from "../interfaces/css-value.type";

// `src/color-scheme-init.js` also reads this key and `style.colorSchemePreference`
const STORAGE_KEY = "app.preferences.v1";

/**
 * The subset of the config that is remembered between visits.
 * Everything else (titles, sidenav options, ...) always comes from the code, so
 * changing a default does not get shadowed by stale stored values.
 */
export interface AppPreferences {
  direction: AppConfig["direction"];
  style: {
    themeClassName: string;
    colorSchemePreference: AppColorSchemePreference;
    borderRadius: CSSValue;
    /** `null` means "inherit the layout's button radius" */
    buttonBorderRadius: CSSValue | null;
  };
  toolbarFixed: boolean;
  footer: { visible: boolean; fixed: boolean };
}

export function toPreferences(config: AppConfig): AppPreferences {
  return {
    direction: config.direction,
    style: {
      themeClassName: config.style.themeClassName,
      colorSchemePreference: config.style.colorSchemePreference,
      borderRadius: config.style.borderRadius,
      buttonBorderRadius: config.style.button.borderRadius ?? null,
    },
    toolbarFixed: config.toolbar.fixed,
    footer: { visible: config.footer.visible, fixed: config.footer.fixed },
  };
}

export function applyPreferences(
  base: AppConfig,
  preferences: AppPreferences,
): AppConfig {
  return {
    ...base,
    direction: preferences.direction,
    style: {
      ...base.style,
      themeClassName: preferences.style.themeClassName,
      colorSchemePreference: preferences.style.colorSchemePreference,
      borderRadius: preferences.style.borderRadius,
      button: {
        borderRadius: preferences.style.buttonBorderRadius ?? undefined,
      },
    },
    toolbar: { ...base.toolbar, fixed: preferences.toolbarFixed },
    footer: { ...base.footer, ...preferences.footer },
  };
}

export function readPreferences(
  validThemes: readonly string[],
): AppPreferences | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    const value: unknown = raw ? JSON.parse(raw) : null;

    return isPreferences(value)
      ? withValidTheme(withColorSchemePreference(value), validThemes)
      : null;
  } catch {
    return null;
  }
}

export function writePreferences(preferences: AppPreferences): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(preferences));
  } catch {
    // Storage can be unavailable (private mode, quota): preferences just won't persist
  }
}

/** A theme that no longer exists becomes the default, keeping the rest */
function withValidTheme(
  preferences: AppPreferences,
  validThemes: readonly string[],
): AppPreferences {
  return validThemes.includes(preferences.style.themeClassName)
    ? preferences
    : {
        ...preferences,
        style: { ...preferences.style, themeClassName: validThemes[0] },
      };
}

/**
 * Preferences saved before the automatic mode have `colorScheme` instead. It is
 * ignored on purpose (everybody starts on automatic) and the rest is kept.
 */
function withColorSchemePreference({
  style,
  ...preferences
}: AppPreferences): AppPreferences {
  const stored = style.colorSchemePreference;

  return {
    ...preferences,
    style: {
      themeClassName: style.themeClassName,
      colorSchemePreference: Object.values(AppColorSchemePreference).includes(
        stored,
      )
        ? stored
        : AppColorSchemePreference.SYSTEM,
      borderRadius: style.borderRadius,
      buttonBorderRadius: style.buttonBorderRadius,
    },
  };
}

function isCssValue(value: unknown): value is CSSValue {
  const css = value as CSSValue | null;

  return !!css && typeof css.value === "number" && typeof css.unit === "string";
}

function isPreferences(value: unknown): value is AppPreferences {
  const p = value as AppPreferences | null;

  return (
    !!p &&
    (p.direction === "ltr" || p.direction === "rtl") &&
    !!p.style &&
    typeof p.style.themeClassName === "string" &&
    isCssValue(p.style.borderRadius) &&
    (p.style.buttonBorderRadius === null ||
      isCssValue(p.style.buttonBorderRadius)) &&
    typeof p.toolbarFixed === "boolean" &&
    !!p.footer &&
    typeof p.footer.visible === "boolean" &&
    typeof p.footer.fixed === "boolean"
  );
}
