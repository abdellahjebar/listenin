import { HttpClient, HttpParams } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import type { components } from './schema';

export type TrackComment = components['schemas']['Comment'];
export type CommentPage = components['schemas']['CommentPage'];

/** Commentaires d'une piste : /api/tracks/{trackId}/comments (story 15, ADR 0014). */
@Injectable({ providedIn: 'root' })
export class CommentsApi {
  private readonly http = inject(HttpClient);

  /** Les plus récents d'abord ; pour la suite, renvoyer le `nextCursor` reçu (ADR 0013). */
  list(trackId: string, before: string | null = null, limit = 20): Promise<CommentPage> {
    let params = new HttpParams().set('limit', limit);
    if (before) {
      params = params.set('before', before);
    }
    return firstValueFrom(
      this.http.get<CommentPage>(`/api/tracks/${trackId}/comments`, { params }),
    );
  }

  /** Publie un commentaire (A24) ; 429 au-delà de 30 par heure. */
  add(trackId: string, body: string): Promise<TrackComment> {
    return firstValueFrom(
      this.http.post<TrackComment>(`/api/tracks/${trackId}/comments`, { body }),
    );
  }

  /** Supprime un commentaire : son auteur ou le propriétaire de la piste (A26). */
  remove(trackId: string, commentId: string): Promise<void> {
    return firstValueFrom(this.http.delete<void>(`/api/tracks/${trackId}/comments/${commentId}`));
  }
}
