import { Component } from "@angular/core";

@Component({
  selector: "app-breadcrumb",
  template: ` <ng-content /> `,
  styles: [],
  host: {
    class:
      "app-breadcrumb body-2 text-secondary leading-none hover:text-primary-600 dark:hover:text-primary-400 no-underline transition duration-400 ease-out-swift",
  },
})
export class AppBreadcrumbComponent {}
