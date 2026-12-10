import type { ComponentProps } from 'react';
import type { Ionicons } from '@expo/vector-icons';

import { theme } from './theme';

type StatusMeta = {
  label: string;
  ink: string;
  bg: string;
  icon: ComponentProps<typeof Ionicons>['name'];
  /** 0–4 progress through the delivery flow; -1 for cancelled. */
  step: number;
};

const META: Record<string, StatusMeta> = {
  pending: { label: 'Pending', ink: theme.colors.warningInk, bg: theme.colors.warningSoft, icon: 'time-outline', step: 0 },
  confirmed: { label: 'Confirmed', ink: theme.colors.primary, bg: theme.colors.primarySoft, icon: 'checkmark-done-outline', step: 1 },
  preparing: { label: 'Preparing', ink: theme.colors.primary, bg: theme.colors.primarySoft, icon: 'flask-outline', step: 2 },
  on_the_way: { label: 'On the way', ink: '#0094C8', bg: theme.colors.accentSoft, icon: 'bicycle-outline', step: 3 },
  delivered: { label: 'Delivered', ink: theme.colors.successInk, bg: theme.colors.successSoft, icon: 'checkmark-circle-outline', step: 4 },
  cancelled: { label: 'Cancelled', ink: theme.colors.danger, bg: theme.colors.dangerSoft, icon: 'close-circle-outline', step: -1 },
};

export function orderStatusMeta(status: string): StatusMeta {
  return (
    META[status] ?? {
      label: status.replace(/_/g, ' ').replace(/^\w/, (c) => c.toUpperCase()),
      ink: theme.colors.muted,
      bg: theme.colors.surfaceMuted,
      icon: 'ellipse-outline',
      step: 0,
    }
  );
}

export function isActiveOrderStatus(status: string) {
  return status !== 'delivered' && status !== 'cancelled';
}
