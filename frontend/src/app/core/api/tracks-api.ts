import { HttpClient, type HttpEvent, HttpParams } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { firstValueFrom, type Observable } from 'rxjs';
import type { components } from './schema';

export type Track = components['schemas']['Track'];
export type TrackPage = components['schemas']['TrackPage'];
export type TrackUpdate = components['schemas']['TrackUpdate'];
export type DiscoverPage = components['schemas']['DiscoverPage'];
/** Un élément du fil : une piste ou une publication (ADR 0016). */
export type DiscoverItem = DiscoverPage['items'][number];
export type DiscoverTrackItem = Extract<DiscoverItem, { kind: 'track' }>;
/** Une piste et son musicien (recherche, et pistes du fil). */
export type TrackItem = components['schemas']['TrackItem'];
export type TrackSearchPage = components['schemas']['TrackSearchPage'];

export interface TrackUpload {
  title: string;
  role: string;
  credits: string;
  caption: string;
  peaks: number[] | null;
  file: File;
}

/** Pistes : /api/tracks et /api/profiles/{id}/tracks (stories 5 à 9). */
@Injectable({ providedIn: 'root' })
export class TracksApi {
  private readonly http = inject(HttpClient);

  /** Mes pistes, privées comprises (A9). */
  listMine(page = 1, pageSize = 50): Promise<TrackPage> {
    const params = new HttpParams().set('page', page).set('pageSize', pageSize);
    return firstValueFrom(this.http.get<TrackPage>('/api/tracks/mine', { params }));
  }

  /**
   * Dépose une piste (A8) et rapporte la progression de l'envoi. Se désabonner annule l'envoi.
   * Sans pics (décodage impossible sur l'appareil), le lecteur montrera une barre (ADR 0012).
   */
  upload(upload: TrackUpload): Observable<HttpEvent<Track>> {
    const body = new FormData();
    body.set('title', upload.title);
    body.set('role', upload.role);
    body.set('credits', upload.credits);
    body.set('caption', upload.caption);
    body.set('attestation', 'true');
    if (upload.peaks) {
      body.set('peaks', JSON.stringify(upload.peaks));
    }
    // Le fichier en dernier : le serveur lit les champs avant le son.
    body.set('file', upload.file, upload.file.name);
    return this.http.post<Track>('/api/tracks', body, {
      reportProgress: true,
      observe: 'events',
    });
  }

  /** Modifie une de mes pistes : titre, rôle, crédits ou visibilité (A10, A12). */
  update(trackId: string, changes: TrackUpdate): Promise<Track> {
    return firstValueFrom(this.http.patch<Track>(`/api/tracks/${trackId}`, changes));
  }

  /** Supprime une de mes pistes et son fichier (A11). */
  remove(trackId: string): Promise<void> {
    return firstValueFrom(this.http.delete<void>(`/api/tracks/${trackId}`));
  }

  /**
   * « Découvrir » : les pistes *membres* de tous, les plus récentes d'abord (story 10). Pour la
   * suite, renvoyer le `nextCursor` reçu (ADR 0013).
   */
  discover(before: string | null = null, limit = 20): Promise<DiscoverPage> {
    let params = new HttpParams().set('limit', limit);
    if (before) {
      params = params.set('before', before);
    }
    return firstValueFrom(this.http.get<DiscoverPage>('/api/tracks/discover', { params }));
  }

  /** Pistes *membres* dont le titre contient ces mots (story 12) ; mots entiers. */
  search(q: string, page = 1, pageSize = 20): Promise<TrackSearchPage> {
    const params = new HttpParams().set('q', q).set('page', page).set('pageSize', pageSize);
    return firstValueFrom(this.http.get<TrackSearchPage>('/api/tracks/search', { params }));
  }

  /** Aimer une piste que l'on peut voir ; sans effet si c'est déjà fait (story 14, A21). */
  like(trackId: string): Promise<void> {
    return firstValueFrom(this.http.put<void>(`/api/tracks/${trackId}/like`, null));
  }

  /** Retirer son like ; sans effet si la piste n'était pas aimée. */
  unlike(trackId: string): Promise<void> {
    return firstValueFrom(this.http.delete<void>(`/api/tracks/${trackId}/like`));
  }

  /** Les pistes *membres* d'un musicien (F1 : jamais ses pistes privées). */
  listMemberTracks(memberId: string, page = 1, pageSize = 50): Promise<TrackPage> {
    const params = new HttpParams().set('page', page).set('pageSize', pageSize);
    return firstValueFrom(this.http.get<TrackPage>(`/api/profiles/${memberId}/tracks`, { params }));
  }
}

/** Adresse du son d'une piste : servie par l'API, après vérification des droits (SEC-6). */
export const trackAudioUrl = (trackId: string): string => `/api/tracks/${trackId}/audio`;
