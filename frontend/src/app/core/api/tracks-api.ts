import { HttpClient, type HttpEvent, HttpParams } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { firstValueFrom, type Observable } from 'rxjs';
import type { components } from './schema';

export type Track = components['schemas']['Track'];
export type TrackPage = components['schemas']['TrackPage'];

export interface TrackUpload {
  title: string;
  role: string;
  credits: string;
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

  /** Les pistes *membres* d'un musicien (F1 : jamais ses pistes privées). */
  listMemberTracks(memberId: string, page = 1, pageSize = 50): Promise<TrackPage> {
    const params = new HttpParams().set('page', page).set('pageSize', pageSize);
    return firstValueFrom(this.http.get<TrackPage>(`/api/profiles/${memberId}/tracks`, { params }));
  }
}

/** Adresse du son d'une piste : servie par l'API, après vérification des droits (SEC-6). */
export const trackAudioUrl = (trackId: string): string => `/api/tracks/${trackId}/audio`;
