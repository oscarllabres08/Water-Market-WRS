import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { FlatList, Image, Pressable, TextInput, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';

import { supabase } from '../../../lib/supabase';
import { uniqueRealtimeChannelName } from '../../../lib/supabaseRealtime';
import {
  containerLabelsForCustomer,
  joinContainerIds,
  recordContainerReturn,
} from '../../../lib/containerReturn';
import { publicWrsAssetUrl } from '../../../lib/publicAssetUrl';
import { useAuth } from '../../../providers/AuthProvider';
import { Screen } from '../../../ui/components/Screen';
import { Card } from '../../../ui/components/Card';
import { Text } from '../../../ui/components/Text';
import { InlineAlert } from '../../../ui/components/InlineAlert';
import { GradientPressable } from '../../../ui/components/PrimaryGradient';
import { theme } from '../../../ui/theme';

type CustomerListRow = {
  id: string;
  name: string;
  phone: string;
  avatarPath: string | null;
  orderCount: number;
  outstanding: number;
  identifierNotes: string | null;
};

export default function ProfileCustomersListScreen() {
  const router = useRouter();
  const { businessId } = useAuth();
  const [rows, setRows] = useState<CustomerListRow[]>([]);
  const [query, setQuery] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const loadRef = useRef<() => Promise<void>>(async () => {});

  const load = useCallback(async () => {
    if (!businessId) return;
    setLoading(true);
    setError(null);

    const [ordersRes, customersRes, salesRes, savedRes, hiddenRes, hiddenPosRes] = await Promise.all([
      supabase
        .from('orders')
        .select('customer_id,customer_name,contact_number')
        .eq('seller_id', businessId)
        .order('created_at', { ascending: false })
        .limit(1200),
      supabase
        .from('profiles')
        .select('user_id,display_name,phone,avatar_path')
        .eq('role', 'customer')
        .order('created_at', { ascending: false })
        .limit(400),
      supabase.from('pos_sales').select('customer_name').eq('seller_id', businessId).limit(1200),
      supabase.from('seller_pos_customers').select('display_name').eq('seller_id', businessId),
      supabase.from('seller_hidden_customers').select('customer_id').eq('seller_id', businessId),
      supabase.from('seller_hidden_pos_customers').select('customer_name_key').eq('seller_id', businessId),
    ]);

    if (ordersRes.error) {
      setError(ordersRes.error.message);
      setRows([]);
      setLoading(false);
      return;
    }

    const orders = ordersRes.data;
    const customers = customersRes.data;
    if (customersRes.error) setError(customersRes.error.message);

    type Agg = {
      id: string;
      name: string;
      phone: string;
      avatarPath: string | null;
      orderCount: number;
      outstanding: number;
      identifierNotes: string | null;
    };

    const byId = new Map<string, Agg>();

    for (const p of (customers ?? []) as {
      user_id: string;
      display_name: string | null;
      phone: string | null;
      avatar_path: string | null;
    }[]) {
      byId.set(p.user_id, {
        id: p.user_id,
        name: (p.display_name ?? 'Customer').trim() || 'Customer',
        phone: (p.phone ?? '').trim(),
        avatarPath: p.avatar_path ?? null,
        orderCount: 0,
        outstanding: 0,
        identifierNotes: null,
      });
    }

    const nameToId = new Map<string, string>();
    for (const row of byId.values()) {
      const key = row.name.trim().replace(/\s+/g, ' ').toLowerCase();
      if (key) nameToId.set(key, row.id);
    }

    function addNamedCustomer(rawName: string | null | undefined, phone = '') {
      const name = (rawName ?? '').trim().replace(/\s+/g, ' ');
      const key = name.toLowerCase();
      if (!key || key === 'walk-in' || key === 'customer') return;
      const existingId = nameToId.get(key);
      if (existingId) {
        const existing = byId.get(existingId);
        if (!existing) return;
        byId.set(existingId, {
          ...existing,
          phone: existing.phone || phone.trim(),
          orderCount: existing.orderCount + 1,
        });
        return;
      }
      const id = `walkin-${encodeURIComponent(name)}`;
      const existing = byId.get(id);
      byId.set(id, {
        id,
        name,
        phone: phone.trim() || existing?.phone || '',
        avatarPath: null,
        orderCount: (existing?.orderCount ?? 0) + 1,
        outstanding: existing?.outstanding ?? 0,
        identifierNotes: existing?.identifierNotes ?? null,
      });
      nameToId.set(key, id);
    }

    for (const o of (orders ?? []) as { customer_id: string | null; customer_name: string; contact_number: string }[]) {
      if (typeof o.customer_id === 'string' && o.customer_id) {
        const existing = byId.get(o.customer_id) ?? {
          id: o.customer_id,
          name: (o.customer_name ?? 'Customer').trim() || 'Customer',
          phone: (o.contact_number ?? '').trim(),
          avatarPath: null,
          orderCount: 0,
          outstanding: 0,
          identifierNotes: null,
        };
        byId.set(o.customer_id, {
          ...existing,
          name: existing.name || (o.customer_name ?? 'Customer'),
          phone: existing.phone || (o.contact_number ?? ''),
          orderCount: existing.orderCount + 1,
        });
        const key = existing.name.trim().replace(/\s+/g, ' ').toLowerCase();
        if (key) nameToId.set(key, o.customer_id);
      } else {
        addNamedCustomer(o.customer_name, o.contact_number ?? '');
      }
    }

    for (const sale of (salesRes.data ?? []) as { customer_name: string | null }[]) {
      addNamedCustomer(sale.customer_name);
    }
    for (const saved of (savedRes.data ?? []) as { display_name: string | null }[]) {
      const name = (saved.display_name ?? '').trim();
      const key = name.replace(/\s+/g, ' ').toLowerCase();
      if (!key || nameToId.has(key)) continue;
      addNamedCustomer(name);
      const row = byId.get(nameToId.get(key) ?? '');
      if (row && row.orderCount > 0) byId.set(row.id, { ...row, orderCount: row.orderCount - 1 });
    }

    const hiddenIds = new Set(((hiddenRes.data ?? []) as { customer_id: string }[]).map((row) => row.customer_id));
    const hiddenNames = new Set(
      ((hiddenPosRes.data ?? []) as { customer_name_key: string }[]).map((row) => row.customer_name_key.trim().toLowerCase())
    );

    const { data: balances, error: balErr } = await supabase
      .from('seller_customer_container_balance')
      .select('customer_id,outstanding_count,identifier_notes')
      .eq('seller_id', businessId);

    if (balErr) setError(balErr.message);

    for (const b of (balances ?? []) as {
      customer_id: string;
      outstanding_count: number;
      identifier_notes: string | null;
    }[]) {
      const row = byId.get(b.customer_id);
      if (!row) continue;
      const outstanding = Math.max(0, b.outstanding_count ?? 0);
      byId.set(b.customer_id, {
        ...row,
        outstanding,
        identifierNotes: outstanding > 0 ? (b.identifier_notes ?? '').trim() || null : null,
      });
    }

    const { data: posBalances } = await supabase
      .from('seller_pos_container_balance')
      .select('customer_name_key,display_name,outstanding_count,identifier_notes')
      .eq('seller_id', businessId)
      .gt('outstanding_count', 0);

    for (const b of (posBalances ?? []) as {
      customer_name_key: string;
      display_name: string | null;
      outstanding_count: number;
      identifier_notes: string | null;
    }[]) {
      const key = (b.customer_name_key ?? '').trim().toLowerCase();
      if (!key) continue;
      const count = Math.max(0, b.outstanding_count ?? 0);
      if (count < 1) continue;
      const display = (b.display_name ?? '').trim() || key;
      let row = [...byId.values()].find((entry) => entry.name.trim().replace(/\s+/g, ' ').toLowerCase() === key);
      if (!row) {
        const id = `walkin-${encodeURIComponent(display)}`;
        row = {
          id,
          name: display,
          phone: '',
          avatarPath: null,
          orderCount: 0,
          outstanding: 0,
          identifierNotes: null,
        };
        byId.set(id, row);
      }
      const notes = (b.identifier_notes ?? '').trim();
      const mergedNotes = [row.identifierNotes, notes].filter(Boolean).join('; ');
      byId.set(row.id, {
        ...row,
        outstanding: row.outstanding + count,
        identifierNotes: mergedNotes || null,
      });
    }

    const list = Array.from(byId.values()).filter((r) => {
      if (typeof r.id !== 'string' || r.id.length === 0) return false;
      if (hiddenIds.has(r.id)) return false;
      if (hiddenNames.has(r.name.trim().replace(/\s+/g, ' ').toLowerCase())) return false;
      return true;
    });
    list.sort((a, b) => {
      if (b.outstanding !== a.outstanding) return b.outstanding - a.outstanding;
      if (b.orderCount !== a.orderCount) return b.orderCount - a.orderCount;
      return a.name.localeCompare(b.name);
    });

    setRows(list);
    setLoading(false);
  }, [businessId]);

  loadRef.current = load;

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    if (!businessId) return;
    const refresh = () => {
      void loadRef.current();
    };
    const ch = supabase
      .channel(uniqueRealtimeChannelName(`profile-customers-${businessId}`))
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'seller_customer_container_balance', filter: `seller_id=eq.${businessId}` },
        refresh
      )
      .on('postgres_changes', { event: '*', schema: 'public', table: 'orders', filter: `seller_id=eq.${businessId}` }, refresh)
      .subscribe();
    return () => {
      void supabase.removeChannel(ch);
    };
  }, [businessId]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return rows;
    return rows.filter(
      (r) =>
        r.name.toLowerCase().includes(q) ||
        r.phone.toLowerCase().includes(q) ||
        (r.identifierNotes ?? '').toLowerCase().includes(q)
    );
  }, [rows, query]);

  return (
    <Screen safeAreaEdges={['left', 'right']}>
      <FlatList
        data={filtered}
        keyExtractor={(c) => c.id}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ paddingBottom: theme.spacing.xl }}
        ItemSeparatorComponent={() => <View style={{ height: theme.spacing.sm }} />}
        ListHeaderComponent={
          <View style={{ gap: theme.spacing.sm, marginBottom: theme.spacing.sm }}>
            <Text variant="muted" weight="semibold">
              All store customers — tap container chips to return borrowed gallons.
            </Text>

            <View
              style={{
                backgroundColor: '#FFFFFF',
                borderWidth: 1,
                borderColor: theme.colors.border,
                borderRadius: 14,
                paddingHorizontal: 12,
                paddingVertical: 10,
                flexDirection: 'row',
                alignItems: 'center',
                gap: 10,
              }}
            >
              <Ionicons name="search-outline" size={18} color={theme.colors.muted} />
              <TextInput
                value={query}
                onChangeText={setQuery}
                placeholder="Search name, phone, container #…"
                placeholderTextColor="rgba(106,122,149,0.9)"
                style={{ flex: 1, color: theme.colors.text, fontFamily: theme.font.bold }}
              />
            </View>

            {error ? <InlineAlert message={error} /> : null}
            {loading ? <Text variant="muted">Loading…</Text> : null}
          </View>
        }
        renderItem={({ item }) => (
          <BorrowedCustomerCard item={item} businessId={businessId} onChanged={() => void load()} />
        )}
        ListEmptyComponent={
          loading ? null : (
            <Card>
              <Text variant="muted" weight="semibold">
                No customers yet. Online and walk-in customers appear here.
              </Text>
            </Card>
          )
        }
      />
    </Screen>
  );
}

function BorrowedCustomerCard({
  item,
  businessId,
  onChanged,
}: {
  item: CustomerListRow;
  businessId: string | null;
  onChanged: () => void;
}) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [selected, setSelected] = useState<Set<string>>(() => new Set());
  const [actionError, setActionError] = useState<string | null>(null);

  const labels = useMemo(
    () => containerLabelsForCustomer(item.identifierNotes, item.outstanding),
    [item.identifierNotes, item.outstanding]
  );

  const avatarUri = publicWrsAssetUrl(item.avatarPath);

  function toggleSelected(label: string) {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(label)) next.delete(label);
      else next.add(label);
      return next;
    });
  }

  async function runReturn(quantity: number, labelsToReturn: string[]) {
    if (!businessId || busy || quantity < 1) {
      if (!businessId) {
        setActionError('Store workspace not loaded. Try signing in again.');
      }
      return;
    }

    setActionError(null);

    const real = labelsToReturn.filter((label) => !label.startsWith('#'));
    const unlabeled = labelsToReturn.length - real.length;

    setBusy(true);
    try {
      if (real.length > 0) {
        const coded = await recordContainerReturn(supabase, {
          customerId: item.id,
          customerName: item.name,
          quantity: real.length,
          containerNumbers: joinContainerIds(real),
        });
        if (!coded.ok) {
          setActionError(coded.message);
          return;
        }
      }
      if (unlabeled < 1) {
        setSelected(new Set());
        onChanged();
        return;
      }
      const result = await recordContainerReturn(supabase, {
        customerId: item.id,
        customerName: item.name,
        quantity: unlabeled,
        containerNumbers: null,
      });

      if (!result.ok) {
        setActionError(result.message);
        return;
      }

      setSelected(new Set());
      onChanged();
    } finally {
      setBusy(false);
    }
  }

  function onChipPress(label: string) {
    if (busy) return;
    toggleSelected(label);
  }

  return (
    <Card>
      <Pressable
        onPress={() => {
          if (!item.id) return;
          router.push({
            pathname: '/customer/[customerKey]',
            params: item.id.startsWith('walkin-')
              ? { customerKey: item.id, source: 'walkin', name: item.name, phone: item.phone }
              : { customerKey: item.id },
          });
        }}
      >
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
          <View
            style={{
              width: 44,
              height: 44,
              borderRadius: 14,
              overflow: 'hidden',
              backgroundColor: 'rgba(245,158,11,0.12)',
              borderWidth: 1,
              borderColor: 'rgba(245,158,11,0.35)',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            {avatarUri ? (
              <Image source={{ uri: avatarUri }} style={{ width: '100%', height: '100%' }} resizeMode="cover" />
            ) : (
              <Ionicons name="cube-outline" size={20} color={theme.colors.warning} />
            )}
          </View>
          <View style={{ flex: 1 }}>
            <Text weight="extrabold">{item.name}</Text>
            {item.phone ? (
              <Text variant="muted" style={{ marginTop: 2 }}>
                {item.phone}
              </Text>
            ) : null}
            {item.outstanding > 0 ? (
              <Text weight="bold" style={{ marginTop: 6, color: theme.colors.warning }}>
                {item.outstanding} borrowed
              </Text>
            ) : (
              <Text variant="muted" weight="semibold" style={{ marginTop: 6 }}>
                No borrowed containers · {item.orderCount} order{item.orderCount === 1 ? '' : 's'}
              </Text>
            )}
          </View>
          <Ionicons name="chevron-forward" size={18} color={theme.colors.muted} />
        </View>
      </Pressable>

      {item.outstanding > 0 ? (
      <View style={{ marginTop: 12, flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        {labels.map((label) => {
          const isOn = selected.has(label);
          return (
            <Pressable
              key={label}
              disabled={busy}
              onPress={() => onChipPress(label)}
              style={{
                paddingVertical: 8,
                paddingHorizontal: 12,
                borderRadius: 12,
                borderWidth: 1,
                borderColor: isOn ? theme.colors.primary : 'rgba(245,158,11,0.45)',
                backgroundColor: isOn ? 'rgba(0,114,240,0.12)' : 'rgba(245,158,11,0.10)',
                flexDirection: 'row',
                alignItems: 'center',
                gap: 6,
                opacity: busy ? 0.55 : 1,
              }}
            >
              <Ionicons
                name={isOn ? 'checkbox' : 'square-outline'}
                size={16}
                color={isOn ? theme.colors.primary : theme.colors.muted}
              />
              <Text weight="extrabold" style={{ color: isOn ? theme.colors.primary : theme.colors.text }}>
                {label}
              </Text>
            </Pressable>
          );
        })}
      </View>
      ) : null}

      {actionError ? (
        <InlineAlert message={actionError} style={{ marginTop: 8 }} />
      ) : null}

      {item.outstanding > 0 ? (
      <View style={{ marginTop: 12, gap: 8 }}>
        {selected.size > 0 ? (
          <GradientPressable
            disabled={busy}
            onPress={() => void runReturn(selected.size, Array.from(selected))}
            innerStyle={{ paddingVertical: 12, paddingHorizontal: 14 }}
          >
            <Text weight="extrabold" style={{ color: theme.colors.onPrimary }}>
              {busy ? 'Saving…' : `Return selected (${selected.size})`}
            </Text>
          </GradientPressable>
        ) : null}
        {selected.size > 0 ? (
          <Pressable
            disabled={busy}
            onPress={() => void runReturn(item.outstanding, labels)}
            style={{
              paddingVertical: 12,
              borderRadius: 14,
              backgroundColor: theme.colors.card,
              borderWidth: 1.5,
              borderColor: theme.colors.primaryDark,
              alignItems: 'center',
              opacity: busy ? 0.6 : 1,
            }}
          >
            <Text weight="extrabold" style={{ color: theme.colors.primaryDark }}>
              {busy ? 'Saving…' : 'Return all'}
            </Text>
          </Pressable>
        ) : (
          <GradientPressable
            disabled={busy}
            onPress={() => void runReturn(item.outstanding, labels)}
            innerStyle={{ paddingVertical: 12, paddingHorizontal: 14 }}
          >
            <Text weight="extrabold" style={{ color: theme.colors.onPrimary }}>
              {busy ? 'Saving…' : 'Return all'}
            </Text>
          </GradientPressable>
        )}
      </View>
      ) : null}
    </Card>
  );
}
