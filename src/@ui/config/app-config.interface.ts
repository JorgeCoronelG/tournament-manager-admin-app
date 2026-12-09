import { CSSValue } from "../interfaces/css-value.type";

export enum AppTheme {
  DEFAULT = "app-theme-default",
}

/** What the user picked. `SYSTEM` follows the device (`prefers-color-scheme`) */
export enum AppColorSchemePreference {
  SYSTEM = "system",
  LIGHT = "light",
  DARK = "dark",
}

/** The mode actually applied to the body, resolved from the preference */
export enum AppColorScheme {
  LIGHT = "light",
  DARK = "dark",
}

export interface AppConfig {
  name: string;
  bodyClass: string;
  direction: "ltr" | "rtl";
  style: {
    themeClassName: string;
    colorSchemePreference: AppColorSchemePreference;
    borderRadius: CSSValue;
    button: {
      borderRadius: CSSValue | undefined;
    };
  };
  sidenav: {
    title: string;
    imageUrl: string;
    showCollapsePin: boolean;
    user: {
      visible: boolean;
    };
    state: "expanded" | "collapsed";
  };
  toolbar: {
    fixed: boolean;
  };
  footer: {
    visible: boolean;
    fixed: boolean;
  };
}

export interface AppThemeProvider {
  name: string;
  className: string;
}
