import { ChangeDetectionStrategy, Component } from '@angular/core';
import { NotificationList } from './notification-list';

/** /notifications : la liste en pleine page, sur mobile surtout (la cloche de la barre). */
@Component({
  selector: 'app-notifications-page',
  imports: [NotificationList],
  changeDetection: ChangeDetectionStrategy.OnPush,
  // Toute la hauteur sous la barre, comme Messages : la liste défile, jamais la page.
  host: {
    class:
      'mx-auto flex h-[calc(100svh-11.5rem-1px-env(safe-area-inset-bottom))] min-h-96 w-full max-w-2xl flex-col md:h-[calc(100svh-7.5rem-1px)]',
  },
  template: `
    <app-notification-list variant="page" class="-mx-3 min-h-0 flex-1">
      <h1 listTitle class="font-display text-2xl font-bold">Notifications</h1>
    </app-notification-list>
  `,
})
export default class NotificationsPage {}
