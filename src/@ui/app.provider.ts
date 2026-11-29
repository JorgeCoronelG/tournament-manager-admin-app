import {
  EnvironmentProviders,
  inject,
  provideEnvironmentInitializer,
  Provider,
} from "@angular/core";
import {
  MAT_DIALOG_DEFAULT_OPTIONS,
  MatDialogConfig,
} from "@angular/material/dialog";
import {
  MAT_FORM_FIELD_DEFAULT_OPTIONS,
  MatFormFieldDefaultOptions,
} from "@angular/material/form-field";
import {
  MAT_TOOLTIP_DEFAULT_OPTIONS,
  MatTooltipDefaultOptions,
} from "@angular/material/tooltip";
import { AppSplashScreenService } from "@ui/services/app-splash-screen.service";
import { AppLayoutService } from "@ui/services/app-layout.service";
import { AppPlatformService } from "@ui/services/app-platform.service";
import { AppConfigService } from "@ui/config/app-config.service";
import { AppConfig, AppThemeProvider } from "@ui/config/app-config.interface";
import { APP_CONFIG, APP_THEMES } from "@ui/config/config.token";

export function provideApp(options: {
  config: AppConfig;
  availableThemes: AppThemeProvider[];
}): Array<Provider | EnvironmentProviders> {
  return [
    {
      provide: APP_CONFIG,
      useValue: options.config,
    },
    {
      provide: APP_THEMES,
      useValue: options.availableThemes,
    },
    {
      provide: MAT_FORM_FIELD_DEFAULT_OPTIONS,
      useValue: {
        appearance: "outline",
      } satisfies MatFormFieldDefaultOptions,
    },
    {
      // Dialogs never exceed the viewport; on phones they fill it (see _dialog.scss)
      provide: MAT_DIALOG_DEFAULT_OPTIONS,
      // Start from Material's own defaults (role, backdrop, focus...): the token replaces them
      useFactory: (): MatDialogConfig => ({
        ...new MatDialogConfig(),
        maxWidth: "calc(100vw - 32px)",
        maxHeight: "calc(100dvh - 32px)",
      }),
    },
    {
      // Tooltips go above their element across the whole app
      provide: MAT_TOOLTIP_DEFAULT_OPTIONS,
      useValue: {
        position: "above",
        showDelay: 0,
        hideDelay: 0,
        touchendHideDelay: 1500,
      } satisfies MatTooltipDefaultOptions,
    },
    provideEnvironmentInitializer(() => {
      inject(AppSplashScreenService);
    }),
    provideEnvironmentInitializer(() => {
      inject(AppLayoutService);
    }),
    provideEnvironmentInitializer(() => {
      inject(AppPlatformService);
    }),
    // Applies the theme and color scheme on every route, also the public ones
    provideEnvironmentInitializer(() => {
      inject(AppConfigService);
    }),
  ];
}
