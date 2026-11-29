import { HttpClient, HttpParams } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import type { components } from './schema';

export type TargetType = components['schemas']['InteractionTarget']['type'];
export type TrackComment = components['schemas']['Comment'];
export type CommentPage = components['schemas']['CommentPage'];

const base = (type: TargetType, id: string) =>
  `/api/${type === 'track' ? 'tracks' : 'posts'}/${id}`;

/**
 * Likes et commentaires d'une piste ou d'une publication (stories 14, 15, 17 ; ADR 0014, 0016) :
 * mêmes routes sous /api/tracks/{id} et /api/posts/{id}.
 */
@Injectable({ providedIn: 'root' })
export class InteractionsApi {
  private readonly http = inject(HttpClient);

  /** Aimer ; sans effet si c'est déjà fait (A21, A38). */
  like(type: TargetType, id: string): Promise<void> {
    return firstValueFrom(this.http.put<void>(`${base(type, id)}/like`, null));
  }

  /** Retirer son like ; sans effet s'il n'y en avait pas. */
  unlike(type: TargetType, id: string): Promise<void> {
    return firstValueFrom(this.http.delete<void>(`${base(type, id)}/like`));
  }

  /** Les commentaires, les plus récents d'abord ; pour la suite, renvoyer le `nextCursor` reçu. */
  comments(
    type: TargetType,
    id: string,
    before: string | null = null,
    limit = 20,
  ): Promise<CommentPage> {
    let params = new HttpParams().set('limit', limit);
    if (before) {
      params = params.set('before', before);
    }
    return firstValueFrom(this.http.get<CommentPage>(`${base(type, id)}/comments`, { params }));
  }

  /** Commenter (A24, A38) ; 429 au-delà de 30 par heure. */
  addComment(type: TargetType, id: string, body: string): Promise<TrackComment> {
    return firstValueFrom(this.http.post<TrackComment>(`${base(type, id)}/comments`, { body }));
  }

  /** Supprimer un commentaire : son auteur, ou l'auteur du contenu (A26, A38). */
  removeComment(type: TargetType, id: string, commentId: string): Promise<void> {
    return firstValueFrom(this.http.delete<void>(`${base(type, id)}/comments/${commentId}`));
  }
}
