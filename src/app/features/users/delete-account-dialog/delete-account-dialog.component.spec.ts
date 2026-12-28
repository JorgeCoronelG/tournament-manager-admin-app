import { HttpErrorResponse } from "@angular/common/http";
import { signal } from "@angular/core";
import { TestBed } from "@angular/core/testing";
import { MAT_DIALOG_DATA, MatDialogRef } from "@angular/material/dialog";
import { MatIconRegistry } from "@angular/material/icon";
import { FakeMatIconRegistry } from "@angular/material/icon/testing";
import { provideRouter, Router } from "@angular/router";
import { of, Subject, throwError } from "rxjs";
import { provideTestI18n } from "../../../../testing/i18n";
import { AccountDeletionPreview } from "../user.model";
import { UsersApi } from "../users.api";
import { DeleteAccountDialogComponent } from "./delete-account-dialog.component";

const PREVIEW: AccountDeletionPreview = {
  can_delete: true,
  administered_leagues: [],
  open_billing: [],
  keeps_billing_records: false,
  retained_rosters: [],
  released_rosters: [],
  cancelled_requests: 0,
  teams_without_manager: [],
  matches_without_referee: [],
  stores_blocked_identity: false,
};

const texts = (root: ParentNode, selector: string) =>
  Array.from(root.querySelectorAll(selector)).map((el) =>
    el.textContent?.trim(),
  );
const titles = (host: HTMLElement) =>
  texts(host, "section > ul > li p.font-semibold");
const items = (host: HTMLElement) =>
  Array.from(host.querySelectorAll("section li li")).map((li) =>
    texts(li, "span"),
  );

describe("DeleteAccountDialogComponent", () => {
  const deleteAccount = vi.fn();
  const reload = vi.fn();
  const close = vi.fn();

  function setup(
    preview: Partial<AccountDeletionPreview> | null,
    {
      error,
      loading = false,
      role = "player",
      status = "active",
      phone = null,
      photo_url = null,
    }: {
      error?: unknown;
      loading?: boolean;
      role?: string;
      status?: string;
      phone?: string | null;
      photo_url?: string | null;
    } = {},
  ) {
    const dialogRef = { close, disableClose: false };

    TestBed.configureTestingModule({
      providers: [
        provideTestI18n(),
        provideRouter([]),
        { provide: MatIconRegistry, useClass: FakeMatIconRegistry },
        { provide: MatDialogRef, useValue: dialogRef },
        {
          provide: MAT_DIALOG_DATA,
          useValue: {
            id: 7,
            first_name: "Ana",
            last_name: "Pérez",
            email: "ana@example.com",
            phone,
            photo_url,
            user_code: "ABCD2345",
            status,
            roles: [{ id: 5, code: role, name: "Jugador" }],
          },
        },
        {
          provide: UsersApi,
          useValue: {
            deleteAccount,
            accountDeletionPreview: () => ({
              isLoading: signal(loading),
              error: signal(error),
              hasValue: () => preview !== null,
              value: signal(preview && { ...PREVIEW, ...preview }),
              reload,
            }),
          },
        },
      ],
    });

    const fixture = TestBed.createComponent(DeleteAccountDialogComponent);
    fixture.detectChanges();
    const host: HTMLElement = fixture.nativeElement;

    return {
      fixture,
      host,
      dialogRef,
      /** Types in the confirmation field */
      type: (email: string) => {
        const input = host.querySelector("input") as HTMLInputElement;
        input.value = email;
        input.dispatchEvent(new Event("input"));
        fixture.detectChanges();
      },
      confirm: () =>
        Array.from(host.querySelectorAll("button")).find(
          (button) => button.type === "submit",
        ),
    };
  }

  /** Tells how much of the email field is in view */
  let emailVisible: (ratio: number) => void;

  beforeEach(() => {
    // jsdom has no IntersectionObserver
    vi.stubGlobal(
      "IntersectionObserver",
      class {
        observe = vi.fn();
        disconnect = vi.fn();

        constructor(notify: (entries: unknown[]) => void) {
          emailVisible = (ratio) => notify([{ intersectionRatio: ratio }]);
        }
      },
    );
    deleteAccount.mockReset().mockReturnValue(of(undefined));
    reload.mockReset();
    close.mockReset();
  });

  afterEach(() => vi.unstubAllGlobals());

  it("says it cannot be undone and leaves out what does not apply", () => {
    const { host } = setup({});

    expect(host.textContent).toContain("Ana Pérez");
    expect(host.textContent).toContain("no se puede deshacer");
    expect(host.textContent).toContain(
      "nombre, correo, fecha de nacimiento, clave, código QR y datos de acceso.",
    );
    expect(host.textContent).toContain("aparecerá como «Usuario eliminado»");
    expect(host.querySelector("header")?.textContent).toContain("Jugador");
    expect(titles(host)).toEqual(["Le enviaremos un correo de confirmación"]);
  });

  it("lists what happens to rosters, teams, matches and the blocked email", () => {
    const { host } = setup({
      retained_rosters: [
        {
          tournament: "Apertura",
          league: "Norte",
          team: "Águilas",
          jersey_number: 9,
        },
      ],
      cancelled_requests: 2,
      teams_without_manager: [{ id: 1, name: "Búhos", league: "Norte" }],
      matches_without_referee: [
        {
          id: 1,
          match_datetime: null,
          home: "Águilas",
          away: null,
          tournament: "Apertura",
          league: "Norte",
        },
      ],
      stores_blocked_identity: true,
    });

    // The ban goes first
    expect(titles(host)).toEqual([
      "Tiene un veto o una sanción vigente",
      "Su lugar sigue ocupado en 1 torneo en curso",
      "1 equipo se queda sin delegado",
      "1 partido se queda sin árbitro",
      "Se cancelan 2 solicitudes de plantilla",
      "Le enviaremos un correo de confirmación",
    ]);
    expect(items(host)).toEqual([
      ["Águilas, dorsal 9", "Apertura · Norte"],
      ["Búhos", "Norte"],
      ["Águilas vs Por definir", "Sin fecha · Apertura · Norte"],
    ]);
  });

  it.each(["manager", "referee", "league_admin"])(
    "leaves out what only players have for a %s",
    (role) => {
      const { host } = setup({}, { role });

      expect(host.textContent).toContain(
        "Se borran su nombre, correo, clave y datos de acceso.",
      );
      expect(host.textContent).not.toContain("código QR");
      expect(host.textContent).not.toContain("estadísticas");
    },
  );

  it("mentions the phone and the photo only when the user has them", () => {
    const { host } = setup(
      {},
      { role: "referee", phone: "5511112222", photo_url: "/ana.webp" },
    );

    expect(host.textContent).toContain(
      "Se borran su nombre, correo, teléfono, foto, clave y datos de acceso.",
    );
  });

  it("does not promise an email to a pending account", () => {
    const { host, confirm, type } = setup({}, { status: "pending" });

    expect(host.textContent).not.toContain("correo de confirmación");
    expect(host.querySelector("section")).toBeNull();
    type("ana@example.com");
    expect(confirm()?.disabled).toBe(false);
  });

  it("tells one league from several in the notice to their admins", () => {
    const teams = (...leagues: string[]) => ({
      teams_without_manager: leagues.map((league, id) => ({
        id,
        name: `Equipo ${id}`,
        league,
      })),
    });

    const one = setup(teams("Norte", "Norte"));
    expect(one.host.textContent).toContain("al administrador de la liga.");

    TestBed.resetTestingModule();
    const several = setup(teams("Norte", "Sur"));
    expect(several.host.textContent).toContain(
      "al administrador de cada liga.",
    );
  });

  it("counts the tournaments and shows three until asked for all", () => {
    const { fixture, host } = setup({
      released_rosters: Array.from({ length: 6 }, (_, i) => ({
        tournament: "Clausura",
        league: `Liga ${i + 1}`,
        team: "Tigres",
        jersey_number: i + 1,
      })),
    });
    const toggle = () =>
      host.querySelector("button[aria-expanded]") as HTMLButtonElement;

    expect(titles(host)[0]).toBe(
      "Se libera su lugar en 6 torneos en planeación",
    );
    expect(items(host)).toHaveLength(3);
    expect(toggle().textContent).toContain("Ver los 6");

    toggle().click();
    fixture.detectChanges();
    expect(items(host)).toHaveLength(6);
    expect(items(host)[5]).toEqual(["Tigres, dorsal 6", "Clausura · Liga 6"]);
    expect(toggle().textContent).toContain("Ver menos");
  });

  it("needs the user's email, whatever its case and spaces", () => {
    const { confirm, type, fixture } = setup({});
    expect(confirm()?.disabled).toBe(true);

    type("otra@example.com");
    expect(confirm()?.disabled).toBe(true);
    fixture.componentInstance.confirm();
    expect(deleteAccount).not.toHaveBeenCalled();

    type(" ANA@Example.com ");
    expect(confirm()?.disabled).toBe(false);
  });

  describe("an admin who still runs leagues", () => {
    const leagues = (...names: string[]): Partial<AccountDeletionPreview> => ({
      can_delete: false,
      administered_leagues: names.map((name, id) => ({ id, name })),
      keeps_billing_records: true,
      open_billing: [
        {
          tournament: { id: 1, name: "Apertura" },
          league: names[0],
          pending_periods: 1,
          open_periods: 1,
        },
      ],
    });

    it("sees only the reason and the league to reassign", () => {
      const { host, confirm } = setup(leagues("Liga Norte"), {
        role: "league_admin",
      });

      expect(confirm()).toBeUndefined();
      expect(host.querySelector("input")).toBeNull();
      expect(host.querySelector("header")?.textContent).toContain(
        "Administrador de liga",
      );
      expect(host.querySelector("[role=status]")?.textContent).toContain(
        "Está a cargo de una liga. Primero asigna a otra persona.",
      );
      expect(texts(host, "h3")).toEqual(["Liga por reasignar"]);
      expect(texts(host, "section li span")).toEqual(["Liga Norte"]);
      expect(host.textContent).toContain("Edita la liga y cambia");
      expect(host.textContent).not.toContain("Apertura");
      expect(host.textContent).not.toContain("correo de confirmación");
    });

    it("sees every league when there are several", () => {
      const { host } = setup(leagues("Liga Norte", "Liga Sur"));

      expect(host.querySelector("[role=status]")?.textContent).toContain(
        "Está a cargo de 2 ligas. Primero asigna a otra persona en cada una.",
      );
      expect(texts(host, "h3")).toEqual(["Ligas por reasignar"]);
      expect(texts(host, "section li span")).toEqual([
        "Liga Norte",
        "Liga Sur",
      ]);
      expect(host.textContent).toContain("Edita cada liga y cambia");
    });

    it("can go to their leagues from the footer", () => {
      const { host } = setup(leagues("Liga Norte"));
      const navigate = vi
        .spyOn(TestBed.inject(Router), "navigateByUrl")
        .mockResolvedValue(true);
      const link = host.querySelector<HTMLAnchorElement>("footer a");

      expect(link?.textContent?.trim()).toBe("Ir a Ligas");
      expect(link?.getAttribute("href")).toBe("/dashboard/ligas");
      expect(host.querySelectorAll("a")).toHaveLength(1);

      link?.click();
      expect(navigate.mock.calls[0][1]?.state).toMatchObject({
        admin: { id: 7, first_name: "Ana", last_name: "Pérez" },
      });
    });
  });

  it("says that the billing stays when an admin has no leagues left", () => {
    const { host } = setup({ keeps_billing_records: true });

    expect(titles(host)).toEqual([
      "La facturación de las ligas se conserva",
      "Le enviaremos un correo de confirmación",
    ]);
    expect(host.textContent).toContain(
      "Los pagos, ajustes y periodos no se borran.",
    );
  });

  it("points to the email field only while it is out of view", () => {
    const { fixture, host } = setup({});
    const hint = () => host.querySelector("footer")?.textContent;
    expect(hint()).not.toContain("Confirma al final");

    emailVisible(0);
    fixture.detectChanges();
    expect(hint()).toContain("Confirma al final");

    emailVisible(1);
    fixture.detectChanges();
    expect(hint()).not.toContain("Confirma al final");
  });

  it("cannot confirm before the preview arrives, nor when it fails", () => {
    const loading = setup(null, { loading: true });
    expect(loading.host.querySelector("input")).toBeNull();
    expect(loading.confirm()?.disabled).toBe(true);

    TestBed.resetTestingModule();
    const failed = setup(null, { error: new Error("boom") });
    expect(failed.confirm()?.disabled).toBe(true);
    failed.host
      .querySelector<HTMLButtonElement>("[role=alert] button")
      ?.click();
    expect(reload).toHaveBeenCalled();
  });

  it("deletes once, without closing meanwhile, and closes with true", () => {
    const request = new Subject<void>();
    deleteAccount.mockReturnValue(request);
    const { fixture, host, confirm, type, dialogRef } = setup({});

    type("ana@example.com");
    confirm()?.click();
    fixture.detectChanges();
    fixture.componentInstance.confirm();

    expect(deleteAccount).toHaveBeenCalledExactlyOnceWith(7);
    expect(confirm()?.disabled).toBe(true);
    expect(confirm()?.textContent).toContain("Eliminando");
    expect(host.querySelector("input")?.disabled).toBe(true);
    expect(dialogRef.disableClose).toBe(true);
    expect(close).not.toHaveBeenCalled();

    request.next();
    expect(close).toHaveBeenCalledWith(true);
  });

  it("shows a refusal inside the dialog and checks the preview again", () => {
    deleteAccount.mockReturnValue(
      throwError(
        () =>
          new HttpErrorResponse({
            status: 422,
            error: {
              code: 422,
              error: { message: "Administra una liga.", leagues: [] },
            },
          }),
      ),
    );
    const { fixture, host, confirm, type, dialogRef } = setup({});

    type("ana@example.com");
    confirm()?.click();
    fixture.detectChanges();

    expect(host.querySelector("[role=alert]")?.textContent).toContain(
      "Administra una liga.",
    );
    expect(reload).toHaveBeenCalled();
    expect(close).not.toHaveBeenCalled();
    expect(dialogRef.disableClose).toBe(false);
  });
});
