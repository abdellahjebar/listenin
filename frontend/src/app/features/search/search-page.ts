import {
  afterNextRender,
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  ElementRef,
  inject,
  Injector,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { Title } from '@angular/platform-browser';
import { ActivatedRoute, Router, type ParamMap } from '@angular/router';
import { NgIcon, provideIcons } from '@ng-icons/core';
import { lucideSearch, lucideSearchX } from '@ng-icons/lucide';
import { HlmButtonImports } from '@spartan-ng/helm/button';
import { HlmComboboxImports } from '@spartan-ng/helm/combobox';
import { HlmEmptyImports } from '@spartan-ng/helm/empty';
import { HlmFieldImports } from '@spartan-ng/helm/field';
import { HlmInputImports } from '@spartan-ng/helm/input';
import { HlmInputGroupImports } from '@spartan-ng/helm/input-group';
import { HlmSkeletonImports } from '@spartan-ng/helm/skeleton';
import { HlmTabsImports } from '@spartan-ng/helm/tabs';
import { type MusicianCriteria, type MusicianPage, ProfilesApi } from '../../core/api/profiles-api';
import { type TrackSearchPage, TracksApi } from '../../core/api/tracks-api';
import {
  GENRE_LABELS,
  GENRE_OPTIONS,
  INSTRUMENT_LABELS,
  INSTRUMENT_OPTIONS,
} from '../../core/catalog/catalog';
import { PageLinks } from '../../shared/ui/page-links';
import { TrackPost } from '../discover/track-post';
import { MusicianCard } from './musician-card';

type Tab = 'musiciens' | 'morceaux';
type Results<T> =
  { kind: 'idle' } | { kind: 'loading' } | { kind: 'loaded'; page: T } | { kind: 'error' };

const PAGE_SIZE = 20;

/** Ce que l'adresse dit de la recherche : l'adresse est la seule source (partage, Retour). */
function readParams(params: ParamMap) {
  const page = Number(params.get('page') ?? 1);
  return {
    tab: (params.get('onglet') === 'morceaux' ? 'morceaux' : 'musiciens') as Tab,
    instrument: params.get('instrument'),
    genre: params.get('genre'),
    city: params.get('ville'),
    q: params.get('q'),
    page: Number.isInteger(page) && page > 0 ? page : 1,
  };
}

/**
 * « Rechercher » (stories 11, 12) : des musiciens par instrument, genre et ville, des morceaux
 * par les mots du titre. Les critères et la page vivent dans l'adresse.
 */
@Component({
  selector: 'app-search-page',
  imports: [
    FormsModule,
    NgIcon,
    HlmButtonImports,
    HlmComboboxImports,
    HlmEmptyImports,
    HlmFieldImports,
    HlmInputImports,
    HlmInputGroupImports,
    HlmSkeletonImports,
    HlmTabsImports,
    MusicianCard,
    PageLinks,
    TrackPost,
  ],
  providers: [provideIcons({ lucideSearch, lucideSearchX })],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <h1 class="mb-6 text-2xl font-display font-bold">Rechercher</h1>

    <hlm-tabs [tab]="params().tab" (tabActivated)="switchTab($event)">
      <hlm-tabs-list aria-label="Que chercher ?">
        <button hlmTabsTrigger="musiciens">Musiciens</button>
        <button hlmTabsTrigger="morceaux">Morceaux</button>
      </hlm-tabs-list>

      <div hlmTabsContent="musiciens" class="mt-4 flex flex-col gap-6">
        <form
          class="grid items-end gap-4 sm:grid-cols-[1fr_1fr_1fr_auto]"
          (submit)="searchMusicians($event)"
        >
          <hlm-field>
            <label hlmFieldLabel for="search-instrument">Instrument</label>
            <hlm-combobox
              autoHighlight
              [(value)]="instrument"
              [itemToString]="instrumentLabel"
              [filterOptions]="{ sensitivity: 'base' }"
            >
              <hlm-combobox-input
                inputId="search-instrument"
                placeholder="Tous"
                showClear
                clearAriaLabel="Effacer l'instrument"
                triggerAriaLabel="Afficher la liste des instruments"
              />
              <hlm-combobox-content *hlmComboboxPortal>
                <hlm-combobox-empty>Aucun résultat.</hlm-combobox-empty>
                <div hlmComboboxList>
                  @for (option of instruments; track option.code) {
                    <hlm-combobox-item [value]="option.code">{{ option.label }}</hlm-combobox-item>
                  }
                </div>
              </hlm-combobox-content>
            </hlm-combobox>
          </hlm-field>
          <hlm-field>
            <label hlmFieldLabel for="search-genre">Genre</label>
            <hlm-combobox
              autoHighlight
              [(value)]="genre"
              [itemToString]="genreLabel"
              [filterOptions]="{ sensitivity: 'base' }"
            >
              <hlm-combobox-input
                inputId="search-genre"
                placeholder="Tous"
                showClear
                clearAriaLabel="Effacer le genre"
                triggerAriaLabel="Afficher la liste des genres"
              />
              <hlm-combobox-content *hlmComboboxPortal>
                <hlm-combobox-empty>Aucun résultat.</hlm-combobox-empty>
                <div hlmComboboxList>
                  @for (option of genres; track option.code) {
                    <hlm-combobox-item [value]="option.code">{{ option.label }}</hlm-combobox-item>
                  }
                </div>
              </hlm-combobox-content>
            </hlm-combobox>
          </hlm-field>
          <hlm-field>
            <label hlmFieldLabel for="search-city">Ville</label>
            <input
              hlmInput
              id="search-city"
              name="city"
              autocomplete="address-level2"
              placeholder="Nice"
              [(ngModel)]="city"
            />
          </hlm-field>
          <button hlmBtn type="submit">
            <ng-icon name="lucideSearch" aria-hidden="true" />
            Rechercher
          </button>
        </form>
        @if (criteriaMissing()) {
          <p role="alert" class="text-destructive -mt-3 text-sm">
            Choisissez au moins un critère : instrument, genre ou ville.
          </p>
        }

        @switch (musicians().kind) {
          @case ('loading') {
            <div class="grid gap-3 sm:grid-cols-2" aria-hidden="true">
              @for (n of [1, 2, 3, 4]; track n) {
                <hlm-skeleton class="h-24 rounded-xl" />
              }
            </div>
          }
          @case ('error') {
            <p role="alert" class="text-destructive">La recherche n'a pas abouti. Réessayez.</p>
          }
          @case ('loaded') {
            @if (musicianPage(); as page) {
              <section aria-labelledby="musician-results" class="flex flex-col gap-4">
                <h2 id="musician-results" #results tabindex="-1" class="font-semibold outline-none">
                  {{ countLabel(page.total, 'musicien', 'musiciens') }}
                </h2>
                @if (page.items.length > 0) {
                  <ul class="grid gap-3 sm:grid-cols-2">
                    @for (musician of page.items; track musician.memberId) {
                      <li><app-musician-card [musician]="musician" /></li>
                    }
                  </ul>
                  <app-page-links
                    [page]="page.page"
                    [total]="page.total"
                    [pageSize]="page.pageSize"
                  />
                } @else {
                  <hlm-empty class="border">
                    <hlm-empty-header>
                      <hlm-empty-media variant="icon">
                        <ng-icon name="lucideSearchX" aria-hidden="true" />
                      </hlm-empty-media>
                      <h3 hlmEmptyTitle>Aucun musicien ne correspond</h3>
                      <p hlmEmptyDescription>Élargissez la recherche en retirant un critère.</p>
                    </hlm-empty-header>
                    @if (activeCriteria().length > 1) {
                      <hlm-empty-content class="flex-row flex-wrap justify-center">
                        @for (criterion of activeCriteria(); track criterion.param) {
                          <button
                            hlmBtn
                            variant="outline"
                            size="sm"
                            type="button"
                            (click)="widen(criterion.param)"
                          >
                            Retirer {{ criterion.label }}
                          </button>
                        }
                      </hlm-empty-content>
                    }
                  </hlm-empty>
                }
              </section>
            }
          }
        }
      </div>

      <div hlmTabsContent="morceaux" class="mt-4 flex flex-col gap-6">
        <form class="flex gap-2" role="search" (submit)="searchTracks($event)">
          <label for="search-q" class="sr-only">Mots du titre</label>
          <div hlmInputGroup class="flex-1">
            <div hlmInputGroupAddon>
              <ng-icon name="lucideSearch" aria-hidden="true" />
            </div>
            <input
              hlmInputGroupInput
              id="search-q"
              name="q"
              type="search"
              maxlength="100"
              placeholder="Blues du dimanche…"
              [(ngModel)]="query"
            />
          </div>
          <button hlmBtn type="submit">Rechercher</button>
        </form>

        @switch (tracks().kind) {
          @case ('loading') {
            <div class="flex flex-col gap-4" aria-hidden="true">
              @for (n of [1, 2]; track n) {
                <hlm-skeleton class="h-40 rounded-xl" />
              }
            </div>
          }
          @case ('error') {
            <p role="alert" class="text-destructive">La recherche n'a pas abouti. Réessayez.</p>
          }
          @case ('loaded') {
            @if (trackPage(); as page) {
              <section aria-labelledby="track-results" class="flex flex-col gap-4">
                <h2 id="track-results" #results tabindex="-1" class="font-semibold outline-none">
                  {{ countLabel(page.total, 'morceau', 'morceaux') }}
                </h2>
                @if (page.items.length > 0) {
                  @for (item of page.items; track item.track.id; let i = $index) {
                    <app-track-post
                      [item]="item"
                      [position]="(page.page - 1) * page.pageSize + i + 1"
                    />
                  }
                  <app-page-links
                    [page]="page.page"
                    [total]="page.total"
                    [pageSize]="page.pageSize"
                  />
                } @else {
                  <hlm-empty class="border">
                    <hlm-empty-header>
                      <hlm-empty-media variant="icon">
                        <ng-icon name="lucideSearchX" aria-hidden="true" />
                      </hlm-empty-media>
                      <h3 hlmEmptyTitle>Aucun morceau ne contient ces mots</h3>
                      <p hlmEmptyDescription>
                        La recherche porte sur des mots entiers : « blues » trouve « Blues du
                        dimanche », « blu » ne le trouve pas.
                      </p>
                    </hlm-empty-header>
                  </hlm-empty>
                }
              </section>
            }
          }
        }
      </div>
    </hlm-tabs>

    <p class="sr-only" aria-live="polite">{{ announcement() }}</p>
  `,
})
export default class SearchPage {
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  private readonly title = inject(Title);
  private readonly profiles = inject(ProfilesApi);
  private readonly tracksApi = inject(TracksApi);
  private readonly injector = inject(Injector);
  private readonly results = viewChild<ElementRef<HTMLElement>>('results');

  protected readonly instruments = INSTRUMENT_OPTIONS;
  protected readonly genres = GENRE_OPTIONS;
  protected readonly instrumentLabel = (code: string): string =>
    INSTRUMENT_LABELS[code as keyof typeof INSTRUMENT_LABELS] ?? code;
  protected readonly genreLabel = (code: string): string =>
    GENRE_LABELS[code as keyof typeof GENRE_LABELS] ?? code;

  private readonly rawParams = toSignal(this.route.queryParamMap, {
    initialValue: this.route.snapshot.queryParamMap,
  });
  protected readonly params = computed(() => readParams(this.rawParams()));

  // Champs du formulaire, recopiés depuis l'adresse à chaque changement.
  protected readonly instrument = signal<string | null>(null);
  protected readonly genre = signal<string | null>(null);
  protected readonly city = signal('');
  protected readonly query = signal('');
  protected readonly criteriaMissing = signal(false);

  protected readonly musicians = signal<Results<MusicianPage>>({ kind: 'idle' });
  protected readonly tracks = signal<Results<TrackSearchPage>>({ kind: 'idle' });
  protected readonly announcement = signal('');

  protected readonly musicianPage = computed(() => {
    const state = this.musicians();
    return state.kind === 'loaded' ? state.page : null;
  });
  protected readonly trackPage = computed(() => {
    const state = this.tracks();
    return state.kind === 'loaded' ? state.page : null;
  });

  /** Les critères en cours, pour proposer d'en retirer un quand rien ne correspond. */
  protected readonly activeCriteria = computed(() => {
    const p = this.params();
    return [
      p.instrument ? { param: 'instrument', label: "l'instrument" } : null,
      p.genre ? { param: 'genre', label: 'le genre' } : null,
      p.city ? { param: 'ville', label: 'la ville' } : null,
    ].filter((c) => c !== null);
  });

  /** Vrai quand la recherche vient d'un geste de l'utilisateur : le focus suit les résultats. */
  private focusAfterLoad = false;
  private request = 0;

  constructor() {
    effect(() => {
      const p = this.params();
      untracked(() => {
        this.instrument.set(p.instrument);
        this.genre.set(p.genre);
        this.city.set(p.city ?? '');
        this.query.set(p.q ?? '');
        this.title.setTitle(`Rechercher${p.page > 1 ? ` (page ${p.page})` : ''} · ListenIn`);
        void this.load(p);
      });
    });
  }

  private async load(p: ReturnType<typeof readParams>): Promise<void> {
    const request = ++this.request;
    if (p.tab === 'musiciens') {
      const criteria: MusicianCriteria = { instrument: p.instrument, genre: p.genre, city: p.city };
      if (!p.instrument && !p.genre && !p.city) {
        this.musicians.set({ kind: 'idle' });
        return;
      }
      this.musicians.set({ kind: 'loading' });
      try {
        const page = await this.profiles.search(criteria, p.page, PAGE_SIZE);
        if (request === this.request) {
          this.musicians.set({ kind: 'loaded', page });
          this.announce(this.countLabel(page.total, 'musicien', 'musiciens'));
        }
      } catch {
        if (request === this.request) {
          this.musicians.set({ kind: 'error' });
        }
      }
    } else {
      const q = p.q?.trim();
      if (!q) {
        this.tracks.set({ kind: 'idle' });
        return;
      }
      this.tracks.set({ kind: 'loading' });
      try {
        const page = await this.tracksApi.search(q, p.page, PAGE_SIZE);
        if (request === this.request) {
          this.tracks.set({ kind: 'loaded', page });
          this.announce(this.countLabel(page.total, 'morceau', 'morceaux'));
        }
      } catch {
        if (request === this.request) {
          this.tracks.set({ kind: 'error' });
        }
      }
    }
  }

  private announce(text: string): void {
    this.announcement.set(text);
    if (this.focusAfterLoad) {
      this.focusAfterLoad = false;
      afterNextRender(() => this.results()?.nativeElement.focus(), { injector: this.injector });
    }
  }

  protected countLabel(total: number, one: string, many: string): string {
    if (total === 0) {
      return `Aucun ${one} trouvé`;
    }
    return total === 1 ? `1 ${one} trouvé` : `${total} ${many} trouvés`;
  }

  private navigate(queryParams: Record<string, string | null>): void {
    this.focusAfterLoad = true;
    void this.router.navigate([], { relativeTo: this.route, queryParams });
  }

  protected switchTab(tab: string): void {
    const p = this.params();
    if (tab !== p.tab) {
      void this.router.navigate([], {
        relativeTo: this.route,
        queryParams: { onglet: tab === 'morceaux' ? 'morceaux' : null, page: null },
        queryParamsHandling: 'merge',
      });
    }
  }

  protected searchMusicians(event: Event): void {
    event.preventDefault();
    const city = this.city().trim();
    if (!this.instrument() && !this.genre() && !city) {
      this.criteriaMissing.set(true);
      return;
    }
    this.criteriaMissing.set(false);
    this.navigate({
      instrument: this.instrument(),
      genre: this.genre(),
      ville: city || null,
      q: this.params().q,
    });
  }

  protected searchTracks(event: Event): void {
    event.preventDefault();
    const q = this.query().trim();
    if (q) {
      const p = this.params();
      this.navigate({
        onglet: 'morceaux',
        q,
        instrument: p.instrument,
        genre: p.genre,
        ville: p.city,
      });
    }
  }

  /** Élargir : retirer un critère et relancer la recherche (story 11). */
  protected widen(param: string): void {
    this.focusAfterLoad = true;
    void this.router.navigate([], {
      relativeTo: this.route,
      queryParams: { [param]: null, page: null },
      queryParamsHandling: 'merge',
    });
  }
}
