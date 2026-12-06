import { httpResource } from "@angular/common/http";
import { inject, Service } from "@angular/core";
import { LeagueContextService } from "../../core/league-context/league-context.service";
import { LeagueUpcomingBilling } from "./my-billing.model";

/** What the active league will be charged. Read only. */
@Service()
export class MyBillingApi {
  private readonly context = inject(LeagueContextService);

  upcoming() {
    return httpResource<LeagueUpcomingBilling>(() =>
      this.context.leagueApi("/billing/upcoming"),
    );
  }
}
