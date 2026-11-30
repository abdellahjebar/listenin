import { HttpClient, HttpParams } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import type { components } from './schema';

export type Profile = components['schemas']['Profile'];
export type ProfileUpdate = components['schemas']['ProfileUpdate'];
export type Musician = components['schemas']['Musician'];
export type ProfileStats = components['schemas']['ProfileStats'];
export type MusicianPage = components['schemas']['MusicianPage'];

/** Critères de recherche de musiciens ; au moins un (story 11). */
export interface MusicianCriteria {
  instrument?: string | null;
  genre?: string | null;
  city?: string | null;
}

/** Profils : /api/profiles (stories 3, 4, 5). */
@Injectable({ providedIn: 'root' })
export class ProfilesApi {
  private readonly http = inject(HttpClient);

  getMine(): Promise<Profile> {
    return firstValueFrom(this.http.get<Profile>('/api/profiles/me'));
  }

  /** Ma photo (ADR 0020) : le serveur la vérifie et la ré-encode ; renvoie sa nouvelle version. */
  setPhoto(photo: Blob, fileName: string): Promise<string> {
    const body = new FormData();
    body.append('photo', photo, fileName);
    return firstValueFrom(
      this.http.put<{ photoVersion: string }>('/api/profiles/me/photo', body),
    ).then((result) => result.photoVersion);
  }

  removePhoto(): Promise<void> {
    return firstValueFrom(this.http.delete<void>('/api/profiles/me/photo'));
  }

  saveMine(update: ProfileUpdate): Promise<Profile> {
    return firstValueFrom(this.http.put<Profile>('/api/profiles/me', update));
  }

  /** Les musiciens qui remplissent tous ces critères, par pages (story 11). */
  search(criteria: MusicianCriteria, page = 1, pageSize = 20): Promise<MusicianPage> {
    let params = new HttpParams().set('page', page).set('pageSize', pageSize);
    for (const [name, value] of Object.entries(criteria)) {
      if (value) {
        params = params.set(name, value);
      }
    }
    return firstValueFrom(this.http.get<MusicianPage>('/api/profiles/search', { params }));
  }

  get(memberId: string): Promise<Profile> {
    return firstValueFrom(this.http.get<Profile>(`/api/profiles/${memberId}`));
  }

  /** Ses chiffres, tels que les voient les autres membres (F1 : sans les pistes privées). */
  stats(memberId: string): Promise<ProfileStats> {
    return firstValueFrom(this.http.get<ProfileStats>(`/api/profiles/${memberId}/stats`));
  }
}
