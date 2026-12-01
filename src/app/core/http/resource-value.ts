import { Resource } from "@angular/core";

/**
 * The value of a resource, or `undefined` while it has none. Use it instead of
 * `value()`: that one throws `ResourceValueError` while the resource is in
 * error, and `?.` does not help, since it only covers `undefined`.
 */
export function resourceValue<T>(ref: Resource<T | undefined>): T | undefined {
  return ref.hasValue() ? ref.value() : undefined;
}
