import { useState } from 'react';

import { useNotifications } from '../../providers/NotificationsProvider';
import { IconButton } from './IconButton';
import { NotificationsMenu } from './NotificationsMenu';

export function SellerNotificationsButton() {
  const { unreadCount } = useNotifications();
  const [open, setOpen] = useState(false);

  return (
    <>
      <NotificationsMenu visible={open} onClose={() => setOpen(false)} />
      <IconButton icon="notifications-outline" accessibilityLabel="Notifications" badge={unreadCount} onPress={() => setOpen(true)} />
    </>
  );
}
