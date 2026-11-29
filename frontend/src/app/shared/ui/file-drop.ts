import { Directive, output, signal } from '@angular/core';

/**
 * Zone où l'on peut lâcher un fichier : seulement le comportement du navigateur (événements de
 * glisser-déposer) ; l'apparence vient des composants Spartan qui la portent (Empty).
 * `data-dragging` est posé pendant qu'un fichier survole la zone.
 */
@Directive({
  selector: '[appFileDrop]',
  host: {
    '[attr.data-dragging]': 'dragging() ? "" : null',
    '(dragenter)': 'onEnter($event)',
    '(dragover)': 'onOver($event)',
    '(dragleave)': 'onLeave()',
    '(drop)': 'onDrop($event)',
  },
})
export class FileDrop {
  readonly fileDropped = output<File>();
  protected readonly dragging = signal(false);
  /** Les enfants de la zone émettent aussi entrée et sortie : on les compte. */
  private depth = 0;

  private carriesFiles(event: DragEvent): boolean {
    return Array.from(event.dataTransfer?.types ?? []).includes('Files');
  }

  protected onEnter(event: DragEvent): void {
    if (!this.carriesFiles(event)) {
      return;
    }
    event.preventDefault();
    this.depth++;
    this.dragging.set(true);
  }

  protected onOver(event: DragEvent): void {
    if (this.carriesFiles(event)) {
      // Sans cela, le navigateur ouvrirait le fichier au lieu de le donner à la zone.
      event.preventDefault();
    }
  }

  protected onLeave(): void {
    this.depth = Math.max(0, this.depth - 1);
    if (this.depth === 0) {
      this.dragging.set(false);
    }
  }

  protected onDrop(event: DragEvent): void {
    event.preventDefault();
    this.depth = 0;
    this.dragging.set(false);
    const file = event.dataTransfer?.files[0];
    if (file) {
      this.fileDropped.emit(file);
    }
  }
}
