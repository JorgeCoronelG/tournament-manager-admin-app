import { signal } from "@angular/core";
import { ComponentFixture, TestBed } from "@angular/core/testing";
import { BreakpointObserver } from "@angular/cdk/layout";
import { HttpErrorResponse } from "@angular/common/http";
import { provideNativeDateAdapter } from "@angular/material/core";
import { MAT_DIALOG_DATA, MatDialogRef } from "@angular/material/dialog";
import { MatIconRegistry } from "@angular/material/icon";
import { FakeMatIconRegistry } from "@angular/material/icon/testing";
import { of, throwError } from "rxjs";
import { appConfigs } from "@ui/config/app-configs";
import { provideApp } from "@ui/app.provider";
import { provideTestI18n } from "../../../../testing/i18n";
import { FieldsApi } from "../../fields/fields.api";
import { Capacity, ScheduleConfig } from "../schedule-config.model";
import { ScheduleConfigApi } from "../schedule-config.api";
import {
  ScheduleConfigDialogComponent,
  ScheduleConfigDialogData,
} from "./schedule-config-dialog.component";

const CONFIG: ScheduleConfig = {
  schedule_start_date: "2026-12-01",
  windows: [
    {
      weekday: 6,
      field: { id: 1, name: "Cancha 1" },
      start_time: "08:00",
      end_time: "12:00",
    },
  ],
  blocks: [],
  match_duration_minutes: 60,
};

const CAPACITY: Capacity = {
  weeks: [],
  has_calendar: true,
  schedule_outdated: false,
  locked_outside_schedule: 2,
  matchdays: [
    {
      matchday: 1,
      week: 1,
      start_date: "2026-12-05",
      end_date: "2026-12-06",
      matches_required: 4,
      slots_configured: 3,
      slots_available: 3,
      deficit: 1,
    },
    {
      matchday: 2,
      week: 2,
      start_date: "2026-12-12",
      end_date: "2026-12-13",
      matches_required: 2,
      slots_configured: 4,
      slots_available: 4,
      deficit: 0,
    },
  ],
};

describe("ScheduleConfigDialogComponent", () => {
  const save = vi.fn();
  let fixture: ComponentFixture<ScheduleConfigDialogComponent>;

  function setup(
    mobile: boolean,
    data: Partial<ScheduleConfigDialogData> = {},
    config: ScheduleConfig = CONFIG,
  ) {
    const resource = <T>(value: T) => ({
      hasValue: () => true,
      value: () => value,
      isLoading: signal(false),
      error: signal(undefined),
      reload: vi.fn(),
    });
    TestBed.configureTestingModule({
      providers: [
        provideTestI18n(),
        provideNativeDateAdapter(),
        provideApp({ config: appConfigs.poseidon, availableThemes: [] }),
        { provide: MatIconRegistry, useClass: FakeMatIconRegistry },
        {
          provide: BreakpointObserver,
          useValue: {
            observe: (q: string) =>
              of({ matches: mobile && q.includes("599"), breakpoints: {} }),
            isMatched: (q: string) => mobile && q.includes("599"),
          },
        },
        {
          provide: ScheduleConfigApi,
          useValue: {
            config: () => resource(config),
            save,
            capacity: () => resource(CAPACITY),
            previewCapacity: () => of(CAPACITY),
          },
        },
        {
          provide: FieldsApi,
          useValue: {
            list: () => ({
              rows: signal([{ id: 1, name: "Cancha 1" }]),
              resource: { isLoading: signal(false) },
            }),
          },
        },
        { provide: MatDialogRef, useValue: { close: vi.fn() } },
        {
          provide: MAT_DIALOG_DATA,
          useValue: {
            tournamentId: 1,
            matchDuration: 60,
            tournamentStartDate: "2026-12-01",
            ...data,
          },
        },
      ],
    });

    fixture = TestBed.createComponent(ScheduleConfigDialogComponent);
    fixture.detectChanges();

    return fixture.nativeElement as HTMLElement;
  }

  it("on phones the capacity is a card per matchday, not a table", () => {
    const host = setup(true);

    expect(host.querySelector("table")).toBeNull();
    const cards = [...host.querySelectorAll("li")];
    expect(cards).toHaveLength(2);
    expect(cards[0].textContent).toContain("Partidos");
    expect(cards[0].textContent).toContain("Déficit");
    // amber with a deficit, green without it
    expect(cards[0].querySelector("dd.text-amber-800")?.textContent).toContain(
      "1",
    );
    expect(cards[1].querySelector("dd.text-green-800")?.textContent).toContain(
      "0",
    );
  });

  it("on desktop the capacity stays a table", () => {
    const host = setup(false);

    expect(host.querySelector("table")).not.toBeNull();
    expect(host.querySelectorAll("dl")).toHaveLength(0);
  });

  it("on phones writes the hints the tooltips carry on desktop", () => {
    const text = setup(true).textContent ?? "";

    expect(text).toContain("Define los horarios generales de cada día");
    expect(text).toContain("Restablecer al horario general del día");
    expect(text).toContain("Estos partidos conservarán su horario");
  });

  it("on desktop leaves the hints in tooltips", () => {
    const text = setup(false).textContent ?? "";

    expect(text).not.toContain("Define los horarios generales de cada día");
    expect(text).not.toContain("Restablecer al horario general del día");
  });

  it("on phones the buttons that were icons carry their text", () => {
    const host = setup(true);
    const buttons = [...host.querySelectorAll("button")].map((b) =>
      b.textContent?.trim(),
    );

    expect(buttons).toEqual(
      expect.arrayContaining([
        "Agregar día",
        "Agregar bloqueo",
        "Calcular capacidad",
      ]),
    );
  });

  describe("calendar start date", () => {
    const startInput = (host: HTMLElement) =>
      host.querySelector("input[aria-readonly]") as HTMLInputElement;
    const START = { tournamentStartDate: "2026-11-15" };

    it("shows the backend's date and says it cannot precede the tournament", () => {
      const host = setup(false, START);

      expect(fixture.componentInstance.model().start_date).toEqual(
        new Date(2026, 11, 1),
      );
      expect(host.querySelector("mat-hint")?.textContent?.trim()).toBe(
        "No puede ser anterior a la fecha de inicio del torneo (15 nov 2026).",
      );
    });

    it("falls back to the tournament's start date", () => {
      setup(false, START, { ...CONFIG, schedule_start_date: null });

      expect(fixture.componentInstance.model().start_date).toEqual(
        new Date(2026, 10, 15),
      );
    });

    it("does not allow days before the tournament starts in the datepicker", async () => {
      const host = setup(false, START, {
        ...CONFIG,
        schedule_start_date: "2026-11-20",
      });

      startInput(host).click();
      fixture.detectChanges();
      await fixture.whenStable();

      const days = [
        ...document.querySelectorAll<HTMLButtonElement>(
          ".mat-calendar-body-cell",
        ),
      ];
      const disabled = (day: number) =>
        days[day - 1].getAttribute("aria-disabled") === "true";

      expect(disabled(14)).toBe(true);
      expect(disabled(15)).toBe(false);
      document.querySelector(".cdk-overlay-container")?.replaceChildren();
    });

    it("does not require a date to save", () => {
      setup(false, START);
      const component = fixture.componentInstance;

      component.model.update((model) => ({ ...model, start_date: null }));

      expect(component.valid()).toBe(true);
    });

    it("shows the backend's 422 on the field until the date changes", async () => {
      const message =
        "La fecha de inicio del calendario no puede ser anterior a la fecha de inicio del torneo.";
      save.mockReturnValue(
        throwError(
          () =>
            new HttpErrorResponse({
              status: 422,
              error: {
                code: 422,
                error: { schedule_start_date: [message] },
              },
            }),
        ),
      );
      const host = setup(false, START);
      const component = fixture.componentInstance;

      await component.save();
      fixture.detectChanges();

      expect(host.querySelector("mat-error")?.textContent?.trim()).toBe(
        message,
      );
      expect(host.querySelector("mat-hint")).toBeNull();
      expect(component.errors()).toEqual([]);

      component.scheduleForm.start_date().value.set(new Date(2026, 11, 2));
      fixture.detectChanges();

      expect(host.querySelector("mat-error")).toBeNull();
    });
  });
});
