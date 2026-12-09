import { Routes } from "@angular/router";

export const myPlansRoutes: Routes = [
  {
    path: "",
    title: "myPlans.title",
    loadComponent: () =>
      import("./my-plans-page/my-plans-page.component").then(
        (m) => m.MyPlansPageComponent,
      ),
  },
];
