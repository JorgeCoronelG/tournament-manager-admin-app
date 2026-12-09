import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  OnInit,
  Injector,
  runInInjectionContext,
  signal,
  Signal,
} from "@angular/core";
import { FormField } from "@angular/forms/signals";
import { MatFormFieldModule } from "@angular/material/form-field";
import { MatIconModule } from "@angular/material/icon";
import { MatSelectModule } from "@angular/material/select";
import { TranslocoPipe } from "@jsverse/transloco";
import { resourceValue } from "../../../core/http/resource-value";
import { TournamentStatusChipComponent } from "../../tournaments/tournament-status-chip/tournament-status-chip.component";
import { BillingApi } from "../billing.api";
import { BillingTournament } from "../billing.model";
import { BillingFiltersState } from "./billing-filters";

/** The league selector and, with a league chosen, the tournament one */
@Component({
  selector: "app-billing-filters",
  templateUrl: "./billing-filters.component.html",
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: "contents" },
  imports: [
    FormField,
    MatFormFieldModule,
    MatIconModule,
    MatSelectModule,
    TournamentStatusChipComponent,
    TranslocoPipe,
  ],
})
export class BillingFiltersComponent implements OnInit {
  private readonly api = inject(BillingApi);
  private readonly injector = inject(Injector);

  readonly state = input.required<BillingFiltersState>();

  private readonly options = signal<Signal<BillingTournament[]>>(signal([]));
  readonly tournaments = computed(() => this.options()());

  /** Null while every tournament is chosen */
  readonly selectedTournament = computed(() => {
    const id = this.state().tournamentId();

    return this.tournaments().find((item) => item.id === id)?.name ?? null;
  });

  ngOnInit(): void {
    // The inputs are set by now, so the resource can follow the chosen league
    const resource = runInInjectionContext(this.injector, () =>
      this.api.tournaments(this.state().leagueId, () => this.state().ofLeague),
    );
    this.options.set(computed(() => resourceValue(resource) ?? []));
  }
}
