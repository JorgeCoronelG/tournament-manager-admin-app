import { httpResource, HttpResourceRef } from "@angular/common/http";
import { computed, Signal } from "@angular/core";
import { PaginatedResponse } from "./paginated-response.model";
import { resourceValue } from "./resource-value";

/** What every paginated list sends: the page and the order */
export interface PageQuery {
  /** Zero-based page index (MatPaginator); the API's `page` starts at 1 */
  page: number;
  pageSize: number;
  /** Comma-separated fields, `-` prefix for descending. Empty: API default. */
  sort: string;
}

export interface PaginatedResource<
  T,
  R extends PaginatedResponse<T> = PaginatedResponse<T>,
> {
  resource: HttpResourceRef<R | undefined>;
  /** `undefined` until the first response */
  rows: Signal<T[] | undefined>;
  total: Signal<number>;
}

/**
 * Reads a page of a Laravel-style paginated endpoint and re-requests it
 * whenever `query` changes. `filterParams` maps the filters of `query` to the
 * API's params; return only the ones that have a value. `url` may return
 * `undefined` (e.g. no active league yet): the request waits until it has one.
 */
export function paginatedResource<
  T,
  Q extends PageQuery,
  R extends PaginatedResponse<T> = PaginatedResponse<T>,
>(
  url: () => string | undefined,
  query: Signal<Q>,
  filterParams: (query: Q) => Record<string, string | number>,
): PaginatedResource<T, R> {
  const resource = httpResource<R>(() => {
    const current = query();
    const requestUrl = url();

    if (requestUrl === undefined) {
      return undefined;
    }

    return {
      url: requestUrl,
      params: {
        page: current.page + 1,
        per_page: current.pageSize,
        ...(current.sort ? { sort: current.sort } : {}),
        ...filterParams(current),
      },
    };
  });

  const rows = computed(() => resourceValue(resource)?.data);
  const total = computed(() => resourceValue(resource)?.meta.total ?? 0);

  return { resource, rows, total };
}
