import {
  AppColorSchemePreference,
  AppConfig,
  AppTheme,
} from "./app-config.interface";

/** The layout of the panel: the sidenav on the side and the toolbar on top */
const poseidon: AppConfig = {
  name: "Poseidon",
  bodyClass: "app-layout-poseidon",
  style: {
    themeClassName: AppTheme.DEFAULT,
    colorSchemePreference: AppColorSchemePreference.SYSTEM,
    borderRadius: {
      value: 0.5,
      unit: "rem",
    },
    button: {
      borderRadius: {
        value: 9999,
        unit: "px",
      },
    },
  },
  direction: "ltr",
  sidenav: {
    title: "Velto",
    imageUrl: "assets/img/logo/logo.png",
    showCollapsePin: true,
    user: {
      visible: true,
    },
    state: "expanded",
  },
  toolbar: {
    fixed: true,
  },
  footer: {
    visible: true,
    fixed: true,
  },
};

export const appConfigs = { poseidon };
