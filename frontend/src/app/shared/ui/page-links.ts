import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { HlmPaginationImports } from '@spartan-ng/helm/pagination';

/** Pages à montrer : la première, la dernière, et deux autour de la page en cours. */
export function visiblePages(current: number, last: number): (number | '…')[] {
  const pages = new Set(
    [1, last, current - 1, current, current + 1].filter((p) => p >= 1 && p <= last),
  );
  const sorted = [...pages].sort((a, b) => a - b);
  return sorted.flatMap((page, i) =>
    i > 0 && page - sorted[i - 1]! > 1 ? ['…' as const, page] : [page],
  );
}

/**
 * Pagination par de vrais liens (GOV.UK) : chaque page a son adresse (paramètre `page`), se
 * partage et s'ouvre dans un nouvel onglet. Rien n'est affiché s'il n'y a qu'une page.
 */
@Component({
  selector: 'app-page-links',
  imports: [HlmPaginationImports],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (lastPage() > 1) {
      <nav hlmPagination [aria-label]="label()">
        <ul hlmPaginationContent>
          @if (page() > 1) {
            <li hlmPaginationItem>
              <hlm-pagination-previous
                text="Précédente"
                aria-label="Page précédente"
                [link]="[]"
                [queryParams]="{ page: page() - 1 }"
                queryParamsHandling="merge"
              />
            </li>
          }
          @for (item of pages(); track $index) {
            <li hlmPaginationItem>
              @if (item === '…') {
                <span class="text-muted-foreground px-2" aria-hidden="true">…</span>
              } @else {
                <a
                  hlmPaginationLink
                  [link]="[]"
                  [queryParams]="{ page: item }"
                  queryParamsHandling="merge"
                  [isActive]="item === page()"
                  [attr.aria-label]="'Page ' + item"
                  >{{ item }}</a
                >
              }
            </li>
          }
          @if (page() < lastPage()) {
            <li hlmPaginationItem>
              <hlm-pagination-next
                text="Suivante"
                aria-label="Page suivante"
                [link]="[]"
                [queryParams]="{ page: page() + 1 }"
                queryParamsHandling="merge"
              />
            </li>
          }
        </ul>
      </nav>
    }
  `,
})
export class PageLinks {
  readonly page = input.required<number>();
  readonly total = input.required<number>();
  readonly pageSize = input.required<number>();
  readonly label = input('Pagination des résultats');

  protected readonly lastPage = computed(() =>
    Math.max(1, Math.ceil(this.total() / this.pageSize())),
  );
  protected readonly pages = computed(() => visiblePages(this.page(), this.lastPage()));
}
