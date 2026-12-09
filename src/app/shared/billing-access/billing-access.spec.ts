import { HttpErrorResponse } from "@angular/common/http";
import { isBillingOverdue } from "../../core/http/billing-overdue";

describe("isBillingOverdue", () => {
  const error = (status: number, code: string) =>
    new HttpErrorResponse({ status, error: { error: { code } } });

  it("is only the 403 with that code", () => {
    expect(isBillingOverdue(error(403, "billing_overdue"))).toBe(true);
    expect(isBillingOverdue(error(403, "other"))).toBe(false);
    expect(isBillingOverdue(error(422, "billing_overdue"))).toBe(false);
    expect(isBillingOverdue(new Error("x"))).toBe(false);
  });
});
