import { HttpClient, HttpParams } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import type { components } from './schema';

export type Conversation = components['schemas']['Conversation'];
export type ConversationPage = components['schemas']['ConversationPage'];
export type ChatMessage = components['schemas']['Message'];
export type MessagePage = components['schemas']['MessagePage'];
export type ConversationStart = components['schemas']['ConversationStart'];
export type UnreadCounts = components['schemas']['UnreadCounts'];
export type MemberSummary = components['schemas']['MemberSummary'];
export type Box = 'inbox' | 'requests' | 'ignored';

/** Messagerie : /api/conversations, /api/blocks (story 16, ADR 0015). */
@Injectable({ providedIn: 'root' })
export class MessagingApi {
  private readonly http = inject(HttpClient);

  list(box: Box, before: string | null = null, limit = 20): Promise<ConversationPage> {
    let params = new HttpParams().set('box', box).set('limit', limit);
    if (before) {
      params = params.set('before', before);
    }
    return firstValueFrom(this.http.get<ConversationPage>('/api/conversations', { params }));
  }

  unread(): Promise<UnreadCounts> {
    return firstValueFrom(this.http.get<UnreadCounts>('/api/conversations/unread'));
  }

  get(conversationId: string): Promise<Conversation> {
    return firstValueFrom(this.http.get<Conversation>(`/api/conversations/${conversationId}`));
  }

  /** Ma conversation avec ce membre ; 404 s'il n'y en a pas. */
  withMember(memberId: string): Promise<Conversation> {
    return firstValueFrom(this.http.get<Conversation>(`/api/profiles/${memberId}/conversation`));
  }

  messages(conversationId: string, before: string | null = null, limit = 30): Promise<MessagePage> {
    let params = new HttpParams().set('limit', limit);
    if (before) {
      params = params.set('before', before);
    }
    return firstValueFrom(
      this.http.get<MessagePage>(`/api/conversations/${conversationId}/messages`, { params }),
    );
  }

  /** Premier message à un membre : ouvre une demande, ou écrit dans la conversation existante. */
  writeTo(memberId: string, body: string): Promise<ConversationStart> {
    return firstValueFrom(
      this.http.post<ConversationStart>('/api/conversations', { memberId, body }),
    );
  }

  send(conversationId: string, body: string): Promise<ChatMessage> {
    return firstValueFrom(
      this.http.post<ChatMessage>(`/api/conversations/${conversationId}/messages`, { body }),
    );
  }

  accept(conversationId: string): Promise<void> {
    return firstValueFrom(
      this.http.post<void>(`/api/conversations/${conversationId}/accept`, null),
    );
  }

  ignore(conversationId: string): Promise<void> {
    return firstValueFrom(
      this.http.post<void>(`/api/conversations/${conversationId}/ignore`, null),
    );
  }

  markRead(conversationId: string): Promise<void> {
    return firstValueFrom(this.http.post<void>(`/api/conversations/${conversationId}/read`, null));
  }

  /** Les membres que j'ai bloqués. */
  blocks(): Promise<MemberSummary[]> {
    return firstValueFrom(this.http.get<components['schemas']['BlockList']>('/api/blocks')).then(
      (list) => list.items,
    );
  }

  block(memberId: string): Promise<void> {
    return firstValueFrom(this.http.put<void>(`/api/blocks/${memberId}`, null));
  }

  unblock(memberId: string): Promise<void> {
    return firstValueFrom(this.http.delete<void>(`/api/blocks/${memberId}`));
  }
}
