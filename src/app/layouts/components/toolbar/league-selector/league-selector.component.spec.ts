import { signal, WritableSignal } from "@angular/core";
import { TestBed } from "@angular/core/testing";
import { MatIconRegistry } from "@angular/material/icon";
import { FakeMatIconRegistry } from "@angular/material/icon/testing";
import { provideRouter } from "@angular/router";
import { provideTestI18n } from "../../../../../testing/i18n";
import { LeagueContextService } from "../../../../core/league-context/league-context.service";
import { MyLeague } from "../../../../core/league-context/my-league.model";
import { Role } from "../../../../core/auth/role.model";
import { CurrentUserService } from "../../../../core/user/current-user.service";
import { LeagueSelectorComponent } from "./league-selector.component";

const leagues = (count: number): MyLeague[] =>
  Array.from({ length: count }, (_, i) => ({
    id: i + 1,
    name: `Liga ${i + 1}`,
  }));

const SELECT = "mat-select";
const OPTION = "mat-option";

describe("LeagueSelectorComponent", () => {
  const select = vi.fn();
  const reload = vi.fn();
  const clear = vi.fn();

  let list: WritableSignal<MyLeague[]>;
  let active: WritableSignal<MyLeague | null>;
  let loading: WritableSignal<boolean>;
  let failure: WritableSignal<unknown>;

  async function setup(...roles: Role[]) {
    TestBed.configureTestingModule({
      providers: [
        provideTestI18n(),
        provideRouter([]),
        { provide: MatIconRegistry, useClass: FakeMatIconRegistry },
        {
          provide: LeagueContextService,
          useValue: {
            leagues: list,
            activeLeague: active,
            isLoading: loading,
            error: failure,
            allInactive: signal(false),
            disabled: signal(false),
            select,
            reload,
            clear,
          },
        },
      ],
    });
    TestBed.inject(CurrentUserService).setUser({
      id: 1,
      name: "Ada",
      role: "",
      roles,
      avatarUrl: null,
    });

    const fixture = TestBed.createComponent(LeagueSelectorComponent);
    fixture.detectChanges();
    // mat-select picks its option once its content settles
    await fixture.whenStable();
    fixture.detectChanges();

    return fixture;
  }

  const open = (fixture: Awaited<ReturnType<typeof setup>>): void => {
    fixture.nativeElement.querySelector(".mat-mdc-select-trigger").click();
    fixture.detectChanges();
  };

  const text = (fixture: Awaited<ReturnType<typeof setup>>): string =>
    fixture.nativeElement.textContent.replace(/\s+/g, " ").trim();

  beforeEach(() => {
    select.mockReset();
    reload.mockReset();
    clear.mockReset();
    list = signal(leagues(3));
    active = signal<MyLeague | null>(list()[1]);
    loading = signal(false);
    failure = signal<unknown>(undefined);
  });

  it("renders nothing without the capability", async () => {
    const fixture = await setup("referee");

    expect(text(fixture)).toBe("");
    expect(fixture.nativeElement.querySelector("button")).toBeNull();
  });

  it("shows the active league on a menu button", async () => {
    const fixture = await setup("league_admin");
    const button = fixture.nativeElement.querySelector(SELECT);

    expect(button.textContent).toContain("Liga 2");
    expect(button.getAttribute("aria-label")).toBe(
      "Liga activa: Liga 2. Cambiar de liga",
    );
  });

  it("cuts a long league name at 15 characters with an ellipsis, keeping the full one in the title", async () => {
    const long = "Liga West Jazmyneview"; // 21 characters
    active.set({ id: 2, name: long });
    const fixture = await setup("league_admin");
    const label = fixture.nativeElement.querySelector(
      `${SELECT} mat-select-trigger span[title]`,
    );

    expect(label.textContent.trim()).toBe("Liga West Jazmy…");
    expect(label.getAttribute("title")).toBe(long);
    expect(
      fixture.nativeElement.querySelector(SELECT).getAttribute("aria-label"),
    ).toContain(long);
  });

  it("does not cut a name of up to 15 characters", async () => {
    active.set({ id: 2, name: "Liga 123456789A" }); // exactly 15
    const fixture = await setup("league_admin");

    expect(fixture.nativeElement.querySelector(SELECT).textContent).toContain(
      "Liga 123456789A",
    );
    expect(
      fixture.nativeElement.querySelector(SELECT).textContent,
    ).not.toContain("…");
  });

  it("asks to choose when there are several leagues and none is active", async () => {
    active.set(null);
    const fixture = await setup("league_admin");

    expect(text(fixture)).toContain("Selecciona una liga");
  });

  it("switches league from the list, marking the active one", async () => {
    const fixture = await setup("league_admin");
    open(fixture);

    const items = document.querySelectorAll<HTMLElement>(OPTION);
    expect(items).toHaveLength(3);
    expect(items[1].getAttribute("aria-selected")).toBe("true");

    items[2].click();
    expect(select).toHaveBeenCalledWith(3);
  });

  it("lets the superadmin go back to every league from the list", async () => {
    const fixture = await setup("superadmin");
    open(fixture);

    const items = document.querySelectorAll<HTMLElement>(OPTION);
    expect(items).toHaveLength(4);
    expect(items[0].textContent).toContain("Todas las ligas");

    items[0].click();
    expect(clear).toHaveBeenCalled();
    expect(select).not.toHaveBeenCalled();
  });

  it("shows every league as selected for the superadmin with none active", async () => {
    active.set(null);
    const fixture = await setup("superadmin");

    expect(fixture.nativeElement.querySelector(SELECT).textContent).toContain(
      "Todas las ligas",
    );
    open(fixture);
    expect(
      document.querySelectorAll(OPTION)[0].getAttribute("aria-selected"),
    ).toBe("true");
  });

  it("keeps the active league on the selector while a search hides it", async () => {
    list.set(leagues(10));
    const fixture = await setup("league_admin");
    open(fixture);

    const input = document.querySelector<HTMLInputElement>(
      "input[type=search]",
    ) as HTMLInputElement;
    input.value = "liga 10";
    input.dispatchEvent(new Event("input"));
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector(SELECT).textContent).toContain(
      "Liga 2",
    );
  });

  it("clears the selection with the button next to the selector", async () => {
    const fixture = await setup("league_admin");
    const button = fixture.nativeElement.querySelector(
      "button[aria-label='Limpiar liga']",
    );

    button.click();

    expect(clear).toHaveBeenCalled();
  });

  it("offers no clear button when none is active", async () => {
    active.set(null);
    const fixture = await setup("league_admin");

    expect(
      fixture.nativeElement.querySelector("button[aria-label='Limpiar liga']"),
    ).toBeNull();
  });

  it("filters a long list with the search box", async () => {
    list.set(leagues(10));
    const fixture = await setup("league_admin");
    open(fixture);
    fixture.detectChanges();

    const input = document.querySelector<HTMLInputElement>(
      "input[type=search]",
    ) as HTMLInputElement;
    input.value = "liga 10";
    input.dispatchEvent(new Event("input"));
    fixture.detectChanges();

    const items = document.querySelectorAll(OPTION);
    expect(items).toHaveLength(1);
    expect(items[0].textContent).toContain("Liga 10");
  });

  it("has no search box for a short list", async () => {
    const fixture = await setup("league_admin");
    open(fixture);
    fixture.detectChanges();

    expect(document.querySelector("input[type=search]")).toBeNull();
  });

  it("shows a single league as plain text, without a menu", async () => {
    list.set(leagues(1));
    active.set(list()[0]);
    const fixture = await setup("league_admin");

    expect(text(fixture)).toContain("Liga 1");
    expect(fixture.nativeElement.querySelector("button")).toBeNull();
  });

  it("shows the loading state", async () => {
    list.set([]);
    active.set(null);
    loading.set(true);
    const fixture = await setup("league_admin");

    expect(fixture.nativeElement.querySelector("app-spinner")).not.toBeNull();
  });

  it("shows the error and retries", async () => {
    list.set([]);
    active.set(null);
    failure.set(new Error("boom"));
    const fixture = await setup("league_admin");

    expect(fixture.nativeElement.querySelector("[role=alert]")).not.toBeNull();
    fixture.nativeElement.querySelector("button").click();
    expect(reload).toHaveBeenCalled();
  });

  it("tells a league admin without leagues to contact the administrator", async () => {
    list.set([]);
    active.set(null);
    const fixture = await setup("league_admin");

    expect(text(fixture)).toContain(
      "Aún no tienes ligas asignadas, contacta al administrador",
    );
    expect(fixture.nativeElement.querySelector("a")).toBeNull();
  });

  it("sends the superadmin without leagues to create one", async () => {
    list.set([]);
    active.set(null);
    const fixture = await setup("superadmin");

    expect(fixture.nativeElement.querySelector("a").getAttribute("href")).toBe(
      "/dashboard/ligas",
    );
  });
});
