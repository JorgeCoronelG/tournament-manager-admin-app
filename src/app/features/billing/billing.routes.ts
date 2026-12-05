import { Routes } from "@angular/router";

export const billingRoutes: Routes = [
  {
    path: "",
    title: "billing.title",
    loadComponent: () =>
      import("./billing-page/billing-page.component").then(
        (m) => m.BillingPageComponent,
      ),
  },
  {
    path: "proximos",
    title: "billing.upcoming.title",
    loadComponent: () =>
      import("./upcoming-page/upcoming-page.component").then(
        (m) => m.UpcomingPageComponent,
      ),
  },
];
