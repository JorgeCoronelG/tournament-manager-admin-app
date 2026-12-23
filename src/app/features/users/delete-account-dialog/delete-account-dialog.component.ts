import { HttpErrorResponse } from "@angular/common/http";
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  ElementRef,
  inject,
  signal,
  viewChild,
} from "@angular/core";
import { disabled, form, FormField } from "@angular/forms/signals";
import { MatButtonModule } from "@angular/material/button";
import {
  MAT_DIALOG_DATA,
  MatDialogModule,
  MatDialogRef,
} from "@angular/material/dialog";
import { MatFormFieldModule } from "@angular/material/form-field";
import { MatIconModule } from "@angular/material/icon";
import { MatInputModule } from "@angular/material/input";
import { MatProgressBarModule } from "@angular/material/progress-bar";
import { RouterLink } from "@angular/router";
import { TranslocoPipe, TranslocoService } from "@jsverse/transloco";
import { AppAvatarComponent } from "@ui/components/app-avatar/app-avatar.component";
import { resourceValue } from "../../../core/http/resource-value";
import { SnackbarService } from "../../../core/snackbar/snackbar.service";
import { ShortDatePipe } from "../../../shared/dates/short-date.pipe";
import { RoleNamePipe } from "../../../shared/role-name/role-name.pipe";
import { SpinnerComponent } from "../../../shared/spinner/spinner.component";
import { LeaguesListState } from "../../leagues/league.model";
import { AccountRoster, User } from "../user.model";
import { UsersApi } from "../users.api";

/** Something the deletion touches (a spot, a team, a match) and its tournament and league */
interface EffectItem {
  name: string;
  place: string;
  /** The place always goes under the name, never at its right */
  stacked?: boolean;
}

/** One consequence of the deletion and what it touches */
interface Effect {
  key: string;
  icon: string;
  title: string;
  detail?: string;
  items: EffectItem[];
  /** Stands out in amber */
  warning?: boolean;
}

/** Items of an effect shown before "Ver los N" */
const VISIBLE_ITEMS = 3;

/** To compare emails: case and spaces do not matter */
const normalized = (email: string): string =>
  email.replace(/\s/g, "").toLowerCase();

/**
 * Deletes a user's account for good. Shows first what the backend says would
 * happen and asks to type the user's email; an admin who still runs leagues
 * cannot be deleted. The user and the buttons stay in view while the rest
 * scrolls. Closes with `true` once the account is gone.
 */
@Component({
  selector: "app-delete-account-dialog",
  templateUrl: "./delete-account-dialog.component.html",
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    AppAvatarComponent,
    FormField,
    MatButtonModule,
    MatDialogModule,
    MatFormFieldModule,
    MatIconModule,
    MatInputModule,
    MatProgressBarModule,
    RoleNamePipe,
    RouterLink,
    SpinnerComponent,
    TranslocoPipe,
  ],
})
export class DeleteAccountDialogComponent {
  private readonly api = inject(UsersApi);
  private readonly dialogRef =
    inject<MatDialogRef<DeleteAccountDialogComponent, boolean>>(MatDialogRef);
  private readonly snackbar = inject(SnackbarService);
  private readonly transloco = inject(TranslocoService);
  private readonly shortDate = new ShortDatePipe();

  protected readonly user = inject<User>(MAT_DIALOG_DATA);
  protected readonly initials = [this.user.first_name, this.user.last_name]
    .map((name) => name.trim().charAt(0).toUpperCase())
    .join("");
  /** Only players have a birth date, a QR code and statistics */
  protected readonly isPlayer = this.user.roles.some(
    ({ code }) => code === "player",
  );
  /** What is erased: never a phone or a photo that the user did not have */
  protected readonly erased = [
    "name",
    "email",
    ...(this.user.phone ? ["phone"] : []),
    ...(this.user.photo_url ? ["photo"] : []),
    ...(this.isPlayer ? ["birthDate"] : []),
    ...(this.user.user_code ? ["userCode"] : []),
    ...(this.isPlayer ? ["qrCode"] : []),
  ]
    .map((key) => this.text(`erasedData.${key}`))
    .join(", ");
  /** Opens the leagues list with only the ones they run */
  protected readonly leaguesState: LeaguesListState = {
    admin: {
      id: this.user.id,
      first_name: this.user.first_name,
      last_name: this.user.last_name,
      email: this.user.email,
      status: this.user.status,
    },
  };
  protected readonly visibleItems = VISIBLE_ITEMS;

  protected readonly preview = this.api.accountDeletionPreview(this.user.id);
  private readonly implications = computed(() => resourceValue(this.preview));

  /** Leagues that need another admin first */
  protected readonly leagues = computed(
    () => this.implications()?.administered_leagues ?? [],
  );
  protected readonly blocked = computed(
    () => this.implications()?.can_delete === false,
  );

  protected readonly deleting = signal(false);
  protected readonly serverError = signal<string | null>(null);

  private readonly typed = signal({ email: "" });
  protected readonly confirmation = form(this.typed, (path) => {
    disabled(path.email, () => this.deleting());
  });
  protected readonly emailMatches = computed(
    () => normalized(this.typed().email) === normalized(this.user.email),
  );
  protected readonly canConfirm = computed(
    () =>
      this.implications()?.can_delete === true &&
      this.emailMatches() &&
      !this.deleting(),
  );

  private readonly emailField = viewChild("emailField", {
    read: ElementRef<HTMLElement>,
  });
  /** The email field is further down: the footer says so */
  protected readonly emailBelow = signal(false);

  constructor() {
    effect((onCleanup) => {
      const field = this.emailField()?.nativeElement;

      if (!field) {
        this.emailBelow.set(false);
        return;
      }

      // Almost whole, because of the rounding of its height
      const observer = new IntersectionObserver(
        (entries) =>
          this.emailBelow.set((entries.at(-1)?.intersectionRatio ?? 1) < 0.9),
        { threshold: 0.9 },
      );

      observer.observe(field);
      onCleanup(() => observer.disconnect());
    });
  }

  /** Keys of the effects that show all their items */
  protected readonly expanded = signal<ReadonlySet<string>>(new Set());

  /** Only what applies to this user; the most delicate goes first */
  protected readonly effects = computed<Effect[]>(() => {
    const preview = this.implications();

    // While they run leagues only the leagues matter: nothing would happen yet
    if (!preview?.can_delete) {
      return [];
    }

    const effects: Effect[] = [];

    if (preview.stores_blocked_identity) {
      effects.push({
        ...this.described("blockedIdentity", "mat:gpp_bad"),
        warning: true,
      });
    }

    effects.push(
      ...[
        this.counted(
          "retained",
          "mat:lock",
          preview.retained_rosters.map(this.roster),
          this.text("retained.detail"),
        ),
        this.counted(
          "released",
          "mat:lock_open",
          preview.released_rosters.map(this.roster),
        ),
        this.counted(
          "teams",
          "mat:groups",
          preview.teams_without_manager.map(({ name, league }) => ({
            name,
            place: league ?? "",
          })),
          this.leagueNotice(preview.teams_without_manager),
        ),
        this.counted(
          "matches",
          "mat:sports",
          preview.matches_without_referee.map((match) => {
            const undecided = this.text("undecided");
            const date = match.match_datetime
              ? this.shortDate.transform(match.match_datetime, "time")
              : this.text("undated");

            return {
              name: `${match.home ?? undecided} vs ${match.away ?? undecided}`,
              // The date first: it is what the league looks for
              place: this.join(date, match.tournament, match.league),
              stacked: true,
            };
          }),
          this.leagueNotice(preview.matches_without_referee),
        ),
      ].filter(({ items }) => items.length > 0),
    );

    if (preview.cancelled_requests > 0) {
      effects.push({
        key: "requests",
        icon: "mat:event_busy",
        title: this.plural("requests", preview.cancelled_requests),
        items: [],
      });
    }

    if (preview.keeps_billing_records) {
      effects.push(this.described("keepsBilling", "mat:receipt_long"));
    }

    // A pending account never proved the email is theirs: the backend sends nothing
    if (this.user.status !== "pending") {
      effects.push({
        key: "email",
        icon: "mat:mail_outline",
        title: this.text("email"),
        items: [],
      });
    }

    return effects;
  });

  toggle(key: string): void {
    this.expanded.update((keys) => {
      const next = new Set(keys);

      if (!next.delete(key)) {
        next.add(key);
      }

      return next;
    });
  }

  confirm(): void {
    if (!this.canConfirm()) {
      return;
    }

    this.deleting.set(true);
    this.serverError.set(null);
    this.dialogRef.disableClose = true;

    this.api.deleteAccount(this.user.id).subscribe({
      next: () => this.dialogRef.close(true),
      error: (error: unknown) => {
        this.deleting.set(false);
        this.dialogRef.disableClose = false;
        this.serverError.set(this.snackbar.failureText(error));

        // Something changed since the preview (e.g. a league was assigned to them)
        if (error instanceof HttpErrorResponse && error.status === 422) {
          this.preview.reload();
        }
      },
    });
  }

  private readonly roster = ({
    team,
    tournament,
    league,
    jersey_number,
  }: AccountRoster): EffectItem => ({
    name: [team, this.text("jersey", { number: jersey_number })]
      .filter(Boolean)
      .join(", "),
    place: this.join(tournament, league),
  });

  /** An effect with a title and a detail: `<key>.title` and `<key>.detail` */
  private described(key: string, icon: string): Effect {
    return {
      key,
      icon,
      title: this.text(`${key}.title`),
      detail: this.text(`${key}.detail`),
      items: [],
    };
  }

  /** An effect with the number of items in its title */
  private counted(
    key: string,
    icon: string,
    items: EffectItem[],
    detail?: string,
  ): Effect {
    return {
      key,
      icon,
      title: this.plural(key, items.length),
      detail,
      items,
    };
  }

  /** Who is told: the admin of the league, or of each one when there are several */
  private leagueNotice(items: Array<{ league: string | null }>): string {
    const leagues = new Set(items.map(({ league }) => league));

    return this.text(leagues.size > 1 ? "leaguesNotice" : "leagueNotice");
  }

  private plural(key: string, count: number): string {
    return this.text(`${key}.${count === 1 ? "one" : "many"}`, { count });
  }

  private text(key: string, params?: Record<string, unknown>): string {
    return this.transloco.translate(`users.deleteAccount.${key}`, params);
  }

  private join(...parts: Array<string | null>): string {
    return parts.filter(Boolean).join(" · ");
  }
}
