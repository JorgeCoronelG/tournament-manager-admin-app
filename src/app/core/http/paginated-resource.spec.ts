import { provideHttpClient } from "@angular/common/http";
import {
  HttpTestingController,
  provideHttpClientTesting,
  TestRequest,
} from "@angular/common/http/testing";
import { ApplicationRef, signal } from "@angular/core";
import { TestBed } from "@angular/core/testing";
import { PageQuery, paginatedResource } from "./paginated-resource";

describe("paginatedResource", () => {
  const page = {
    data: [{ id: 1 }],
    meta: { total: 1 },
  };

  async function setup() {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    const http = TestBed.inject(HttpTestingController);
    const list = TestBed.runInInjectionContext(() =>
      paginatedResource<{ id: number }, PageQuery>(
        () => "/items",
        signal({ page: 0, pageSize: 5, sort: "" }),
        () => ({}),
      ),
    );

    /** Answers the pending request and waits for the resource to take it */
    const answer = async (reply: (request: TestRequest) => void) => {
      TestBed.tick();
      reply(http.expectOne((request) => request.url === "/items"));
      await TestBed.inject(ApplicationRef).whenStable();
    };

    return { list, answer };
  }

  it.each([
    [
      "an HTTP 500",
      (request: TestRequest) =>
        request.flush("boom", { status: 500, statusText: "Server Error" }),
    ],
    [
      "a network failure",
      (request: TestRequest) => request.error(new ProgressEvent("error")),
    ],
  ])("has no rows and does not throw after %s", async (_, fail) => {
    const { list, answer } = await setup();

    await answer(fail);

    expect(list.resource.error()).toBeDefined();
    expect(list.rows()).toBeUndefined();
    expect(list.total()).toBe(0);

    list.resource.reload();
    await answer((request) => request.flush(page));

    expect(list.resource.error()).toBeUndefined();
    expect(list.rows()).toEqual(page.data);
    expect(list.total()).toBe(1);
  });
});
