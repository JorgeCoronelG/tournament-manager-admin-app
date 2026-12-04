import { provideHttpClient } from "@angular/common/http";
import {
  HttpTestingController,
  provideHttpClientTesting,
} from "@angular/common/http/testing";
import { TestBed } from "@angular/core/testing";
import { SettingsService } from "../../core/settings/settings.service";
import { LeaguePlansApi } from "./league-plans.api";

describe("LeaguePlansApi", () => {
  let api: LeaguePlansApi;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        {
          provide: SettingsService,
          useValue: { authApi: (path: string) => path },
        },
      ],
    });
    api = TestBed.inject(LeaguePlansApi);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it("asks the selector only for active plans", () => {
    TestBed.runInInjectionContext(() => api.activePlans());
    TestBed.tick();

    const request = http.expectOne((r) => r.url === "/plans");

    expect(request.request.params.get("is_active")).toBe("true");
    request.flush({ data: [] });
  });

  it("writes under the league's plans, updating only the quantity", () => {
    api.create(3, { plan_id: 2, quantity: 4, discount_id: 1 }).subscribe();
    api.update(3, 7, { quantity: 5, discount_id: null }).subscribe();
    api.remove(3, 7).subscribe();

    http.expectOne({ method: "POST", url: "/leagues/3/plans" }).flush({});
    const update = http.expectOne({
      method: "PUT",
      url: "/leagues/3/plans/7",
    });
    expect(update.request.body).toEqual({ quantity: 5, discount_id: null });
    update.flush({});
    http.expectOne({ method: "DELETE", url: "/leagues/3/plans/7" }).flush(null);
  });
});
