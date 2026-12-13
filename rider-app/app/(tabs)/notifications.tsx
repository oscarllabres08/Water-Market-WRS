import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Alert, Pressable, RefreshControl, ScrollView, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useFocusEffect } from '@react-navigation/native';
import { Ionicons } from '@expo/vector-icons';

import { navigateFromSellerNotification } from '../../lib/notificationNavigation';
import { supabase } from '../../lib/supabase';
import { uniqueRealtimeChannelName } from '../../lib/supabaseRealtime';
import { useAuth } from '../../providers/AuthProvider';
import { useNotifications } from '../../providers/NotificationsProvider';
import { Screen } from '../../ui/components/Screen';
import { Card } from '../../ui/components/Card';
import { Text } from '../../ui/components/Text';
import { Button } from '../../ui/components/Button';
import { EmptyState } from '../../ui/components/EmptyState';
import { InlineAlert } from '../../ui/components/InlineAlert';
import { PageHeader } from '../../ui/components/PageHeader';
import { theme } from '../../ui/theme';

type NotifRow = {
  id: string;
  kind: string;
  title: string;
  body: string;
  created_at: string;
  read_at: string | null;
  data: Record<string, unknown> | null;
  order_id: string | null;
};

function timeLabel(iso: string) {
  try {
    return new Date(iso).toLocaleString();
  } catch {
    return iso;
  }
}

export default function NotificationsScreen() {
  const router = useRouter();
  const { user } = useAuth();
  const { refresh, unreadCount } = useNotifications();
  const [rows, setRows] = useState<NotifRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const loadRef = useRef<() => Promise<void>>(async () => {});

  const load = useCallback(async () => {
    if (!user) return;
    setErr(null);
    setLoading(true);
    const { data, error } = await supabase
      .from('notifications')
      .select('id,kind,title,body,created_at,read_at,data,order_id')
      .eq('recipient_id', user.id)
      .neq('kind', 'support_chat')
      .order('created_at', { ascending: false })
      .limit(50);
    if (error) setErr(error.message);
    setRows((data ?? []) as NotifRow[]);
    setLoading(false);
  }, [user]);

  loadRef.current = load;

  useFocusEffect(
    useCallback(() => {
      void load();
      void refresh();
    }, [load, refresh])
  );

  useEffect(() => {
    if (!user?.id) return;
    const ch = supabase
      .channel(uniqueRealtimeChannelName(`seller-notifs-tab-${user.id}`))
      .on('postgres_changes', { event: '*', schema: 'public', table: 'notifications', filter: `recipient_id=eq.${user.id}` }, () =>
        void loadRef.current()
      )
      .subscribe();
    return () => {
      void supabase.removeChannel(ch);
    };
  }, [user?.id]);

  const localUnread = useMemo(() => rows.filter((r) => !r.read_at).length, [rows]);

  async function markRead(id: string) {
    if (!user) return false;
    const now = new Date().toISOString();
    const { error } = await supabase.from('notifications').update({ read_at: now }).eq('id', id).eq('recipient_id', user.id);
    if (error) {
      Alert.alert('Could not mark as read', error.message);
      return false;
    }
    setRows((prev) => prev.map((r) => (r.id === id ? { ...r, read_at: now } : r)));
    await refresh();
    return true;
  }

  async function clearAll() {
    if (!user) return;
    const { error } = await supabase.from('notifications').delete().eq('recipient_id', user.id);
    if (error) setErr(error.message);
    setRows([]);
    await refresh();
  }

  async function onRefresh() {
    setRefreshing(true);
    await load();
    await refresh();
    setRefreshing(false);
  }

  return (
    <Screen>
      <PageHeader
        title="Notifications"
        subtitle={localUnread || unreadCount ? `${Math.max(localUnread, unreadCount)} unread` : 'All caught up'}
        right={rows.length > 0 ? <Button variant="ghost" size="sm" title="Clear all" onPress={() => void clearAll()} /> : undefined}
      />

      {err ? <InlineAlert message={err} style={{ marginTop: 10 }} /> : null}

      <ScrollView
        style={{ marginTop: theme.spacing.md }}
        contentContainerStyle={{ paddingBottom: theme.spacing.xl, gap: 10 }}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => void onRefresh()} />}
      >
        {loading ? (
          <View style={{ paddingVertical: 32, alignItems: 'center' }}>
            <ActivityIndicator color={theme.colors.primary} />
          </View>
        ) : null}
        {!loading && rows.length === 0 ? (
          <Card>
            <EmptyState
              icon="notifications-off-outline"
              title="No notifications yet"
              message="New customer orders and updates from the admin site appear here in realtime."
            />
          </Card>
        ) : null}

        {rows.map((n) => (
          <Pressable
            key={n.id}
            onPress={async () => {
              const ok = await markRead(n.id);
              if (!ok) return;
              navigateFromSellerNotification(router, {
                order_id: n.order_id,
                kind: n.kind,
                data: n.data ?? undefined,
              });
            }}
            style={({ pressed }) => ({
              padding: 14,
              borderRadius: theme.radius.lg,
              borderWidth: 1,
              borderColor: n.read_at ? theme.colors.border : 'rgba(0,116,240,0.25)',
              backgroundColor: n.read_at ? '#FFFFFF' : 'rgba(0,116,240,0.05)',
              opacity: pressed ? 0.88 : 1,
            })}
          >
            <View style={{ flexDirection: 'row', gap: 12 }}>
              <View
                style={{
                  width: 40,
                  height: 40,
                  borderRadius: 12,
                  backgroundColor: n.read_at ? theme.colors.surfaceMuted : theme.colors.primarySoft,
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <Ionicons
                  name={n.read_at ? 'notifications-outline' : 'notifications'}
                  size={20}
                  color={n.read_at ? theme.colors.subtle : theme.colors.primary}
                />
              </View>
              <View style={{ flex: 1 }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                  <Text weight={n.read_at ? 'semibold' : 'extrabold'} style={{ flex: 1 }}>
                    {n.title}
                  </Text>
                  {n.read_at ? null : <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: theme.colors.primary }} />}
                </View>
                <Text variant="muted" style={{ marginTop: 2 }}>
                  {n.body}
                </Text>
                <Text variant="caption" style={{ marginTop: 6 }}>
                  {timeLabel(n.created_at)}
                </Text>
              </View>
            </View>
          </Pressable>
        ))}
      </ScrollView>
    </Screen>
  );
}
