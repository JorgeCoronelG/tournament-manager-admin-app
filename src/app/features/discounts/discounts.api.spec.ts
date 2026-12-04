import { provideHttpClient } from "@angular/common/http";
import {
  HttpTestingController,
  provideHttpClientTesting,
} from "@angular/common/http/testing";
import { signal } from "@angular/core";
import { TestBed } from "@angular/core/testing";
import { SettingsService } from "../../core/settings/settings.service";
import { DiscountsQuery } from "./discount.model";
import { DiscountsApi } from "./discounts.api";

describe("DiscountsApi", () => {
  let api: DiscountsApi;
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
    api = TestBed.inject(DiscountsApi);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it("sends the status filter as is_active and leaves empty filters out", () => {
    const query = signal<DiscountsQuery>({
      search: "",
      status: "inactive",
      page: 0,
      pageSize: 5,
      sort: "",
    });
    TestBed.runInInjectionContext(() => api.list(query));
    TestBed.tick();

    const request = http.expectOne((r) => r.url === "/discounts");

    expect(request.request.params.toString()).toBe(
      "page=1&per_page=5&is_active=false",
    );
    request.flush({ data: [], meta: { total: 0 } });
  });

  it("changes the status and duplicates through their own endpoints", () => {
    api.setStatus(4, false).subscribe();
    api.duplicate(4).subscribe();

    const status = http.expectOne("/discounts/4/status");
    expect(status.request.method).toBe("PATCH");
    expect(status.request.body).toEqual({ is_active: false });
    status.flush({});

    const copy = http.expectOne("/discounts/4/duplicate");
    expect(copy.request.method).toBe("POST");
    copy.flush({});
  });
});
