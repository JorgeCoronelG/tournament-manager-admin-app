import { TranslocoPipe } from "@jsverse/transloco";
import {
  Component,
  inject,
  ChangeDetectionStrategy,
  computed,
} from "@angular/core";
import { AppLayoutService } from "@ui/services/app-layout.service";
import { AppConfigService } from "@ui/config/app-config.service";
import { AppColorSchemePreference } from "@ui/config/app-config.interface";
import { LeagueSelectorComponent } from "./league-selector/league-selector.component";
import { MatIconModule } from "@angular/material/icon";
import { MatButtonModule } from "@angular/material/button";
import { MatTooltipModule } from "@angular/material/tooltip";
import { MatMenuModule } from "@angular/material/menu";
import { routeDataSignal } from "@ui/utils/route-data-signal";

const COLOR_SCHEME_OPTIONS = [
  {
    value: AppColorSchemePreference.SYSTEM,
    icon: "mat:brightness_auto",
    label: "toolbar.theme.system",
  },
  {
    value: AppColorSchemePreference.LIGHT,
    icon: "mat:light_mode",
    label: "toolbar.theme.light",
  },
  {
    value: AppColorSchemePreference.DARK,
    icon: "mat:dark_mode",
    label: "toolbar.theme.dark",
  },
] as const;

@Component({
  selector: "app-toolbar",
  templateUrl: "./toolbar.component.html",
  styleUrls: ["./toolbar.component.scss"],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    "[class.shadow-b]": "showShadow()",
  },
  imports: [
    TranslocoPipe,
    MatButtonModule,
    MatIconModule,
    MatMenuModule,
    MatTooltipModule,
    LeagueSelectorComponent,
  ],
})
export class ToolbarComponent {
  private readonly layoutService = inject(AppLayoutService);
  private readonly configService = inject(AppConfigService);

  readonly showShadow = routeDataSignal(
    (data) => data.toolbarShadowEnabled ?? false,
  );

  readonly colorSchemeOptions = COLOR_SCHEME_OPTIONS;
  /** The picked option, not the mode on screen: automatic keeps its own icon */
  readonly selectedColorScheme = computed(
    () =>
      COLOR_SCHEME_OPTIONS.find(
        (option) => option.value === this.configService.colorSchemePreference(),
      ) ?? COLOR_SCHEME_OPTIONS[0],
  );

  readonly isDesktop = this.layoutService.isDesktop;

  selectColorScheme(colorSchemePreference: AppColorSchemePreference): void {
    this.configService.updateConfig({ style: { colorSchemePreference } });
  }

  openSidenav(): void {
    this.layoutService.openSidenav();
  }
}
