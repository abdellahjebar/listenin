import { HttpClient, HttpParams } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import type { components } from './schema';

export type Track = components['schemas']['Track'];
export type TrackPage = components['schemas']['TrackPage'];

/** Pistes : /api/tracks et /api/profiles/{id}/tracks (stories 5 à 9). */
@Injectable({ providedIn: 'root' })
export class TracksApi {
  private readonly http = inject(HttpClient);

  /** Les pistes *membres* d'un musicien (F1 : jamais ses pistes privées). */
  listMemberTracks(memberId: string, page = 1, pageSize = 50): Promise<TrackPage> {
    const params = new HttpParams().set('page', page).set('pageSize', pageSize);
    return firstValueFrom(this.http.get<TrackPage>(`/api/profiles/${memberId}/tracks`, { params }));
  }
}

/** Adresse du son d'une piste : servie par l'API, après vérification des droits (SEC-6). */
export const trackAudioUrl = (trackId: string): string => `/api/tracks/${trackId}/audio`;
