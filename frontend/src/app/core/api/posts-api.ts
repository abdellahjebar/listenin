import { HttpClient, HttpParams } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import type { components } from './schema';

export type Post = components['schemas']['Post'];
export type PostPage = components['schemas']['PostPage'];
export type Musician = components['schemas']['Musician'];
export type DiscoverPostItem = components['schemas']['DiscoverPostItem'];

/** Publications de texte : /api/posts, /api/profiles/{id}/posts (story 17, ADR 0016). */
@Injectable({ providedIn: 'root' })
export class PostsApi {
  private readonly http = inject(HttpClient);

  /** Publier (A35) ; 429 au-delà de 10 par jour. */
  create(body: string): Promise<Post> {
    return firstValueFrom(this.http.post<Post>('/api/posts', { body }));
  }

  /** Modifier une de mes publications (A37) ; elle porte ensuite `editedAt`. */
  update(postId: string, body: string): Promise<Post> {
    return firstValueFrom(this.http.patch<Post>(`/api/posts/${postId}`, { body }));
  }

  /** Supprimer une de mes publications (A37), avec ses likes et commentaires. */
  remove(postId: string): Promise<void> {
    return firstValueFrom(this.http.delete<void>(`/api/posts/${postId}`));
  }

  /** Les publications d'un membre, les plus récentes d'abord (A36). */
  listByMember(memberId: string, before: string | null = null, limit = 10): Promise<PostPage> {
    let params = new HttpParams().set('limit', limit);
    if (before) {
      params = params.set('before', before);
    }
    return firstValueFrom(this.http.get<PostPage>(`/api/profiles/${memberId}/posts`, { params }));
  }
}
