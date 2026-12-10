import { useEffect, useMemo, useState } from 'react';
import { Pressable, RefreshControl, ScrollView, View } from 'react-native';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';

import { useAuth } from '../../../providers/AuthProvider';
import { supabase } from '../../../lib/supabase';
import { Screen } from '../../../ui/components/Screen';
import { Card } from '../../../ui/components/Card';
import { Text } from '../../../ui/components/Text';
import { Skeleton } from '../../../ui/components/Skeleton';
import { Button } from '../../../ui/components/Button';
import { EmptyState } from '../../../ui/components/EmptyState';
import { InlineAlert } from '../../../ui/components/InlineAlert';
import { SectionLabel } from '../../../ui/components/PageHeader';
import { StatusPill } from '../../../ui/components/StatusPill';
import { orderStatusMeta } from '../../../ui/orderStatus';
import { theme } from '../../../ui/theme';

type OrderRow = {
  id: string;
  status: string;
  created_at: string;
  customer_name: string;
  delivery_address: string;
};

type OrderFilter = 'all' | 'active' | 'delivered';

const PAGE_SIZE = 10;

export default function MyOrdersScreen() {
  const router = useRouter();
  const { user, loading: authLoading } = useAuth();
  const [rows, setRows] = useState<OrderRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [filter, setFilter] = useState<OrderFilter>('all');
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE);

  async function load() {
    if (authLoading) return;
    if (!user) return;
    setErr(null);
    setLoading(true);
    const { data, error } = await supabase
      .from('orders')
      .select('id,status,created_at,customer_name,delivery_address')
      .eq('customer_id', user.id)
      .order('created_at', { ascending: false });
    if (error) setErr(error.message);
    setRows((data ?? []) as OrderRow[]);
    setLoading(false);
  }

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.id, authLoading]);

  const active = useMemo(() => rows.filter((r) => r.status !== 'delivered'), [rows]);
  const delivered = useMemo(() => rows.filter((r) => r.status === 'delivered'), [rows]);
  const filtered = useMemo(() => {
    if (filter === 'active') return active;
    if (filter === 'delivered') return delivered;
    return rows;
  }, [active, delivered, filter, rows]);
  const shown = filtered.slice(0, visibleCount);
  const hasMore = filtered.length > shown.length;
  const shownActive = shown.filter((r) => r.status !== 'delivered');
  const shownDelivered = shown.filter((r) => r.status === 'delivered');

  return (
    <Screen style={{ padding: 0 }} safeAreaEdges={['left', 'right']}>
      <ScrollView
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={async () => {
              setRefreshing(true);
              await load();
              setRefreshing(false);
            }}
          />
        }
        contentContainerStyle={{ padding: theme.spacing.md, paddingBottom: theme.spacing.xl }}
      >
        <View
          style={{
            flexDirection: 'row',
            padding: 4,
            borderRadius: theme.radius.md,
            backgroundColor: theme.colors.card,
            borderWidth: 1,
            borderColor: theme.colors.border,
          }}
        >
          {(
            [
              { key: 'all' as const, label: 'All' },
              { key: 'active' as const, label: 'Active' },
              { key: 'delivered' as const, label: 'Delivered' },
            ] as const
          ).map((opt) => {
            const selected = filter === opt.key;
            const count = opt.key === 'all' ? rows.length : opt.key === 'active' ? active.length : delivered.length;
            return (
              <Pressable
                key={opt.key}
                accessibilityRole="tab"
                accessibilityState={{ selected }}
                onPress={() => {
                  setFilter(opt.key);
                  setVisibleCount(PAGE_SIZE);
                }}
                style={{
                  flex: 1,
                  flexDirection: 'row',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: 6,
                  paddingVertical: 9,
                  borderRadius: 11,
                  backgroundColor: selected ? theme.colors.primary : 'transparent',
                }}
              >
                <Text weight="bold" style={{ color: selected ? '#fff' : theme.colors.muted, fontSize: 14 }}>
                  {opt.label}
                </Text>
                {!loading ? (
                  <View
                    style={{
                      minWidth: 20,
                      paddingHorizontal: 5,
                      borderRadius: 999,
                      backgroundColor: selected ? 'rgba(255,255,255,0.24)' : theme.colors.surfaceMuted,
                      alignItems: 'center',
                    }}
                  >
                    <Text variant="caption" weight="bold" style={{ color: selected ? '#fff' : theme.colors.muted }}>
                      {count}
                    </Text>
                  </View>
                ) : null}
              </Pressable>
            );
          })}
        </View>

        {err ? <InlineAlert message={err} style={{ marginTop: theme.spacing.md }} /> : null}

        {loading ? (
          <View style={{ marginTop: theme.spacing.md, gap: 10 }}>
            <Skeleton height={96} width="100%" radius={20} />
            <Skeleton height={96} width="100%" radius={20} />
            <Skeleton height={96} width="100%" radius={20} />
          </View>
        ) : filtered.length === 0 ? (
          <Card style={{ marginTop: theme.spacing.md }}>
            <EmptyState
              icon={filter === 'delivered' ? 'checkmark-done-outline' : 'receipt-outline'}
              title={filter === 'delivered' ? 'No deliveries yet' : filter === 'active' ? 'No active orders' : 'No orders yet'}
              message={
                filter === 'delivered'
                  ? 'Completed orders will show up here.'
                  : 'Your orders will appear here once you place one.'
              }
              action={
                filter === 'delivered' ? undefined : (
                  <Button title="Order water" onPress={() => router.push('/(tabs)/order')} style={{ alignSelf: 'stretch' }} />
                )
              }
            />
          </Card>
        ) : (
          <>
            {shownActive.length > 0 ? (
              <>
                <SectionLabel style={{ marginTop: theme.spacing.md }}>{`In progress · ${active.length}`}</SectionLabel>
                <View style={{ gap: 10 }}>
                  {shownActive.map((o) => (
                    <OrderRowCard key={o.id} row={o} onPress={() => router.push(`/order/${o.id}`)} />
                  ))}
                </View>
              </>
            ) : null}
            {shownDelivered.length > 0 ? (
              <>
                <SectionLabel style={{ marginTop: theme.spacing.md }}>{`Delivered · ${delivered.length}`}</SectionLabel>
                <View style={{ gap: 10 }}>
                  {shownDelivered.map((o) => (
                    <OrderRowCard key={o.id} row={o} onPress={() => router.push(`/order/${o.id}`)} />
                  ))}
                </View>
              </>
            ) : null}
          </>
        )}

        {!loading && hasMore ? (
          <Button
            variant="ghost"
            title="Show more"
            onPress={() => setVisibleCount((count) => count + PAGE_SIZE)}
            style={{ marginTop: theme.spacing.md }}
          />
        ) : null}
      </ScrollView>
    </Screen>
  );
}

function formatOrderDate(iso: string) {
  try {
    return new Date(iso).toLocaleString('en-PH', { dateStyle: 'medium', timeStyle: 'short' });
  } catch {
    return iso;
  }
}

function OrderRowCard({ row, onPress }: { row: OrderRow; onPress: () => void }) {
  const meta = orderStatusMeta(row.status);
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`Order from ${formatOrderDate(row.created_at)}, ${meta.label}`}
      style={({ pressed }) => ({
        flexDirection: 'row',
        alignItems: 'center',
        gap: 12,
        borderWidth: 1,
        borderColor: theme.colors.border,
        borderRadius: theme.radius.xl,
        backgroundColor: theme.colors.card,
        padding: 14,
        opacity: pressed ? 0.9 : 1,
        ...theme.shadow.card,
      })}
    >
      <View style={{ width: 44, height: 44, borderRadius: 14, backgroundColor: meta.bg, alignItems: 'center', justifyContent: 'center' }}>
        <Ionicons name={meta.icon} size={21} color={meta.ink} />
      </View>
      <View style={{ flex: 1, minWidth: 0, gap: 3 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <Text weight="bold" numberOfLines={1} style={{ flex: 1 }}>
            {row.customer_name || 'Order'}
          </Text>
          <StatusPill status={row.status} />
        </View>
        <Text variant="caption">{formatOrderDate(row.created_at)}</Text>
        {row.delivery_address ? (
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
            <Ionicons name="location-outline" size={12} color={theme.colors.subtle} />
            <Text variant="caption" numberOfLines={1} style={{ flex: 1, color: theme.colors.muted }}>
              {row.delivery_address}
            </Text>
          </View>
        ) : null}
      </View>
      <Ionicons name="chevron-forward" size={18} color={theme.colors.subtle} />
    </Pressable>
  );
}

