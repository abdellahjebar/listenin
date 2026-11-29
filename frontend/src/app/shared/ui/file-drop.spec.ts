import { Component } from '@angular/core';
import { type ComponentFixture, TestBed } from '@angular/core/testing';
import { FileDrop } from './file-drop';

@Component({
  imports: [FileDrop],
  template: `<div appFileDrop (fileDropped)="dropped.push($event)"><span>zone</span></div>`,
})
class Host {
  readonly dropped: File[] = [];
}

/** jsdom n'a pas DragEvent avec dataTransfer : on en fabrique un. */
function drag(type: string, types: string[], files: File[] = []): Event {
  const event = new Event(type, { bubbles: true, cancelable: true });
  Object.defineProperty(event, 'dataTransfer', { value: { types, files } });
  return event;
}

describe('FileDrop (zone où lâcher un fichier)', () => {
  let fixture: ComponentFixture<Host>;
  let zone: HTMLElement;

  beforeEach(async () => {
    await TestBed.configureTestingModule({ imports: [Host] }).compileComponents();
    fixture = TestBed.createComponent(Host);
    await fixture.whenStable();
    zone = (fixture.nativeElement as HTMLElement).querySelector('[appFileDrop]')!;
  });

  async function fire(event: Event, target: Element = zone): Promise<Event> {
    target.dispatchEvent(event);
    await fixture.whenStable();
    return event;
  }

  it('un fichier qui survole marque la zone, jusqu’à ce qu’il en sorte', async () => {
    await fire(drag('dragenter', ['Files']));
    expect(zone.hasAttribute('data-dragging')).toBe(true);

    // Entrer dans un enfant puis en sortir ne retire pas la marque.
    await fire(drag('dragenter', ['Files']), zone.querySelector('span')!);
    await fire(drag('dragleave', ['Files']), zone.querySelector('span')!);
    expect(zone.hasAttribute('data-dragging')).toBe(true);

    await fire(drag('dragleave', ['Files']));
    expect(zone.hasAttribute('data-dragging')).toBe(false);
  });

  it('lâcher : le fichier est transmis et la page ne l’ouvre pas', async () => {
    const file = new File(['son'], 'morceau.mp3');

    const event = await fire(drag('drop', ['Files'], [file]));

    expect(fixture.componentInstance.dropped).toEqual([file]);
    expect(event.defaultPrevented).toBe(true);
    expect(zone.hasAttribute('data-dragging')).toBe(false);
  });

  it('un texte glissé n’est pas un fichier : rien ne se passe', async () => {
    const event = await fire(drag('dragover', ['text/plain']));

    expect(event.defaultPrevented).toBe(false);
    expect(zone.hasAttribute('data-dragging')).toBe(false);
  });
});
