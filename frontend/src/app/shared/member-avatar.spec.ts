import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import axe from 'axe-core';
import { MemberAvatar, photoUrl } from './member-avatar';

@Component({
  imports: [MemberAvatar],
  template: `<app-member-avatar
    class="size-24"
    [memberId]="'a'.repeat(24)"
    name="Ada Lovelace"
    [photoVersion]="version()"
    [photoSize]="size()"
    [label]="label()"
  />`,
})
class Host {
  readonly version = signal<string | null>(null);
  readonly size = signal<96 | 256>(96);
  readonly label = signal('');
}

describe('MemberAvatar (photo ou initiales, ADR 0020)', () => {
  async function render() {
    const fixture = TestBed.createComponent(Host);
    await fixture.whenStable();
    return { fixture, root: fixture.nativeElement as HTMLElement };
  }

  it('l’adresse de la photo : la version, et la taille si ce n’est pas 96 px', () => {
    expect(photoUrl('m1', null)).toBeNull();
    expect(photoUrl('m1', 'v'.repeat(16))).toBe(`/api/profiles/m1/photo/${'v'.repeat(16)}`);
    expect(photoUrl('m1', 'v'.repeat(16), 256)).toBe(
      `/api/profiles/m1/photo/${'v'.repeat(16)}?size=256`,
    );
  });

  it('sans photo : les initiales, décoratives ; les classes vont à l’avatar lui-même', async () => {
    const { root } = await render();
    const avatar = root.querySelector('app-member-avatar')!;

    expect(avatar.getAttribute('data-slot')).toBe('avatar');
    expect(avatar.className).toContain('size-24');
    expect(avatar.querySelector('img')).toBeNull();
    expect(avatar.textContent?.trim()).toBe('AL');
    expect(avatar.querySelector('[data-slot="avatar-fallback"]')!.getAttribute('aria-hidden')).toBe(
      'true',
    );
  });

  it('avec photo : l’image à la bonne taille, chargée paresseusement, alt vide ou le nom', async () => {
    const { fixture, root } = await render();
    fixture.componentInstance.version.set('v'.repeat(16));
    fixture.componentInstance.size.set(256);
    await fixture.whenStable();

    const img = root.querySelector('img')!;
    expect(img.getAttribute('src')).toBe(
      `/api/profiles/${'a'.repeat(24)}/photo/${'v'.repeat(16)}?size=256`,
    );
    expect(img.getAttribute('loading')).toBe('lazy');
    expect(img.getAttribute('alt')).toBe('');

    fixture.componentInstance.label.set('Ada Lovelace');
    await fixture.whenStable();
    expect(img.getAttribute('alt')).toBe('Ada Lovelace');
  });

  it('ACC-1 : aucune violation axe', async () => {
    const { root } = await render();
    const result = await axe.run(root, { rules: { 'color-contrast': { enabled: false } } });
    expect(result.violations).toEqual([]);
  });
});
