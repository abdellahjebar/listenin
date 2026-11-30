import { HttpClient, HttpParams } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import type { components } from './schema';

export type AppNotification = components['schemas']['Notification'];
export type NotificationPage = components['schemas']['NotificationPage'];

/** Notifications : /api/notifications (story 18, ADR 0019). */
@Injectable({ providedIn: 'root' })
export class NotificationsApi {
  private readonly http = inject(HttpClient);

  list(unreadOnly = false, before: string | null = null, limit = 20): Promise<NotificationPage> {
    let params = new HttpParams().set('filter', unreadOnly ? 'unread' : 'all').set('limit', limit);
    if (before) {
      params = params.set('before', before);
    }
    return firstValueFrom(this.http.get<NotificationPage>('/api/notifications', { params }));
  }

  unseen(): Promise<number> {
    return firstValueFrom(this.http.get<{ count: number }>('/api/notifications/unseen')).then(
      (r) => r.count,
    );
  }

  /** Ouverture du panneau : le badge se vide. */
  markSeen(): Promise<void> {
    return firstValueFrom(this.http.post<void>('/api/notifications/seen', null));
  }

  markRead(id: string): Promise<void> {
    return firstValueFrom(this.http.post<void>(`/api/notifications/${id}/read`, null));
  }

  markAllRead(): Promise<void> {
    return firstValueFrom(this.http.post<void>('/api/notifications/read-all', null));
  }
}
