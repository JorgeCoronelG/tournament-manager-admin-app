import { TestBed } from "@angular/core/testing";
import { appConfigs } from "./app-configs";
import { AppColorSchemePreference } from "./app-config.interface";
import { AppConfigService } from "./app-config.service";
import { APP_CONFIG, APP_THEMES } from "./config.token";

const { SYSTEM, LIGHT, DARK } = AppColorSchemePreference;

/** A `prefers-color-scheme: dark` query that the test can change */
function fakeSystem(dark: boolean) {
  const listeners = new Set<() => void>();
  const query = {
    matches: dark,
    addEventListener: (_: string, listener: () => void) =>
      listeners.add(listener),
    removeEventListener: (_: string, listener: () => void) =>
      listeners.delete(listener),
  };
  // The CDK also asks `matchMedia` for the breakpoints
  vi.stubGlobal("matchMedia", (media: string) =>
    media.includes("prefers-color-scheme")
      ? query
      : {
          matches: false,
          addListener: () => undefined,
          removeListener: () => undefined,
        },
  );

  return {
    listeners,
    set(value: boolean) {
      query.matches = value;
      listeners.forEach((listener) => listener());
      TestBed.tick();
    },
  };
}

function createService(): AppConfigService {
  TestBed.configureTestingModule({
    providers: [
      { provide: APP_CONFIG, useValue: appConfigs.poseidon },
      {
        provide: APP_THEMES,
        useValue: [{ name: "Default", className: "app-theme-default" }],
      },
    ],
  });
  const service = TestBed.inject(AppConfigService);
  TestBed.tick();

  return service;
}

function select(
  service: AppConfigService,
  colorSchemePreference: AppColorSchemePreference,
): void {
  service.updateConfig({ style: { colorSchemePreference } });
  TestBed.tick();
}

function storedPreference(): unknown {
  return JSON.parse(localStorage.getItem("app.preferences.v1") ?? "null")?.style
    .colorSchemePreference;
}

describe("AppConfigService color scheme", () => {
  const classes = () => document.body.classList;

  beforeEach(() => {
    localStorage.clear();
    document.body.className = "";
  });

  afterEach(() => vi.unstubAllGlobals());

  it.each([
    [SYSTEM, false, "light"],
    [SYSTEM, true, "dark"],
    [LIGHT, false, "light"],
    [LIGHT, true, "light"],
    [DARK, false, "dark"],
    [DARK, true, "dark"],
  ])("resolves %s with a dark system = %s", (preference, dark, expected) => {
    fakeSystem(dark);
    const service = createService();

    select(service, preference);

    expect(service.colorScheme()).toBe(expected);
    expect(classes().contains(expected)).toBe(true);
    expect(classes().contains(expected === "dark" ? "light" : "dark")).toBe(
      false,
    );
  });

  it("starts on automatic and saves it as such", () => {
    fakeSystem(true);
    const service = createService();

    expect(service.colorSchemePreference()).toBe(SYSTEM);
    expect(storedPreference()).toBe("system");
  });

  it("follows the system live only while on automatic", () => {
    const system = fakeSystem(false);
    const service = createService();

    system.set(true);
    expect(classes().contains("dark")).toBe(true);

    select(service, LIGHT);
    system.set(false);
    system.set(true);
    expect(classes().contains("light")).toBe(true);
    expect(classes().contains("dark")).toBe(false);

    select(service, SYSTEM);
    expect(classes().contains("dark")).toBe(true);
    system.set(false);
    expect(classes().contains("light")).toBe(true);
  });

  it("saves the picked preference and restores it", () => {
    fakeSystem(false);
    select(createService(), DARK);
    expect(storedPreference()).toBe("dark");

    TestBed.resetTestingModule();

    expect(createService().colorSchemePreference()).toBe(DARK);
  });

  it("stops listening to the system when destroyed", () => {
    const system = fakeSystem(false);
    createService();
    expect(system.listeners.size).toBe(1);

    TestBed.resetTestingModule();

    expect(system.listeners.size).toBe(0);
  });
});
