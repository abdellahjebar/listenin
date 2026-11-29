import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  linkedSignal,
  signal,
} from '@angular/core';
import { NgIcon, provideIcons } from '@ng-icons/core';
import { lucideHeart } from '@ng-icons/lucide';
import { toast } from '@spartan-ng/brain/sonner';
import { HlmButtonImports } from '@spartan-ng/helm/button';
import { InteractionsApi, type TargetType } from '../../core/api/interactions-api';

/** Ce que le bouton affiche et vise : une piste ou une publication. */
export interface LikeTarget {
  id: string;
  /** Pour le nom accessible : le titre de la piste, ou « la publication de … ». */
  title: string;
  likeCount: number;
  likedByMe: boolean;
}

/**
 * « J'aime » sur une piste ou une publication (stories 14 et 17, ADR 0014, 0016). L'écran change aussitôt, puis l'appel part ;
 * s'il échoue, l'écran revient à l'état précédent. Un clic pendant un appel est ignoré : pas
 * d'allers-retours avec le serveur. Disposition inspirée de la rangée d'actions de « X Post »
 * (shadcn-labs, MIT), sans reprise de code.
 */
@Component({
  selector: 'app-like-button',
  imports: [NgIcon, HlmButtonImports],
  providers: [provideIcons({ lucideHeart })],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <button
      hlmBtn
      variant="ghost"
      size="sm"
      type="button"
      class="tabular-nums data-[liked=true]:[&_svg]:fill-current"
      [attr.data-liked]="liked()"
      [class.text-primary]="liked()"
      [class.text-muted-foreground]="!liked()"
      [attr.aria-pressed]="liked()"
      [attr.aria-label]="label()"
      [attr.aria-busy]="pending() || null"
      (click)="toggle()"
    >
      <ng-icon name="lucideHeart" aria-hidden="true" class="transition-transform active:scale-90" />
      <span aria-hidden="true">{{ count() }}</span>
    </button>
  `,
})
export class LikeButton {
  private readonly api = inject(InteractionsApi);

  readonly target = input.required<LikeTarget>();
  readonly type = input<TargetType>('track');

  /** L'état affiché : celui du serveur, puis celui du dernier clic. */
  protected readonly liked = linkedSignal(() => this.target().likedByMe);
  protected readonly count = linkedSignal(() => this.target().likeCount);
  protected readonly pending = signal(false);

  /** Nom accessible : l'action, la piste et le compteur ; l'état est porté par aria-pressed. */
  protected readonly label = computed(() => `J'aime « ${this.target().title} », ${this.count()}`);

  protected async toggle(): Promise<void> {
    if (this.pending()) {
      return;
    }
    const liked = this.liked();
    const count = this.count();
    this.liked.set(!liked);
    this.count.set(Math.max(0, count + (liked ? -1 : 1)));
    this.pending.set(true);
    try {
      const { id } = this.target();
      await (liked ? this.api.unlike(this.type(), id) : this.api.like(this.type(), id));
    } catch {
      this.liked.set(liked);
      this.count.set(count);
      toast("Votre j'aime n'a pas pu être enregistré", {
        description: 'Réessayez dans un instant.',
      });
    } finally {
      this.pending.set(false);
    }
  }
}
