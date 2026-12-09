import { httpResource } from "@angular/common/http";
import { inject, Service } from "@angular/core";
import { LeagueContextService } from "../../core/league-context/league-context.service";
import { LeaguePlan } from "../leagues/league-plan.model";

/** The plans the active league has agreed. Read only. */
@Service()
export class MyPlansApi {
  private readonly context = inject(LeagueContextService);

  plans() {
    return httpResource<LeaguePlan[]>(() => this.context.leagueApi("/plans"));
  }
}
