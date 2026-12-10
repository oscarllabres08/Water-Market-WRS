import { useCallback, useState } from 'react';
import { Modal, Pressable, RefreshControl, ScrollView, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect } from '@react-navigation/native';
import { useRouter } from 'expo-router';

import { useAuth } from '../../providers/AuthProvider';
import { supabase } from '../../lib/supabase';
import { fetchCustomerLoyaltySummary, FREE_REFILL_POINTS } from '../../lib/customerLoyalty';
import { Screen } from '../../ui/components/Screen';
import { Card } from '../../ui/components/Card';
import { GradientCard } from '../../ui/components/GradientCard';
import { Text } from '../../ui/components/Text';
import { Button } from '../../ui/components/Button';
import { EmptyState } from '../../ui/components/EmptyState';
import { InlineAlert } from '../../ui/components/InlineAlert';
import { PageHeader, SectionLabel } from '../../ui/components/PageHeader';
import { theme } from '../../ui/theme';

const PRIMARY = theme.colors.primary;
const SOFT = theme.colors.bgTint;

type VoucherRow = {
  id: string;
  code: string;
  status: string;
  issued_at: string;
  expires_at: string;
  used_at: string | null;
};

function formatWhen(iso: string) {
  try {
    const d = new Date(iso);
    return d.toLocaleString('en-PH', {
      dateStyle: 'medium',
      timeStyle: 'short',
    });
  } catch {
    return iso;
  }
}

export default function RewardsTabScreen() {
  const router = useRouter();
  const { user, loading: authLoading } = useAuth();
  const [sellerId, setSellerId] = useState<string | null>(null);
  const [canRedeemSegment, setCanRedeemSegment] = useState(false);
  const [points, setPoints] = useState(0);
  const [vouchers, setVouchers] = useState<VoucherRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [redeeming, setRedeeming] = useState(false);
  const [resultOpen, setResultOpen] = useState(false);
  const [lastCode, setLastCode] = useState<string | null>(null);
  const [lastExpires, setLastExpires] = useState<string | null>(null);
  const [loyaltyProgramActive, setLoyaltyProgramActive] = useState(true);

  const load = useCallback(async () => {
    if (authLoading || !user) return;
    setErr(null);
    setLoading(true);
    try {
      const summary = await fetchCustomerLoyaltySummary(supabase, user.id);
      const canRedeem = summary.balanceRows.some((r) => r.points_balance >= FREE_REFILL_POINTS);
      setCanRedeemSegment(canRedeem);
      setSellerId(summary.redeemSellerId);
      setPoints(summary.totalPoints);
      if (!summary.redeemSellerId && summary.totalPoints === 0) {
        throw new Error('No seller configured.');
      }

      if (summary.redeemSellerId) {
        const { data: storeProf } = await supabase
          .from('profiles')
          .select('loyalty_points_active')
          .eq('user_id', summary.redeemSellerId)
          .maybeSingle();
        setLoyaltyProgramActive(storeProf?.loyalty_points_active === true);
      } else {
        setLoyaltyProgramActive(false);
      }

      const { data: vrows, error: vErr } = await supabase
        .from('loyalty_vouchers')
        .select('id,code,status,issued_at,expires_at,used_at')
        .eq('customer_id', user.id)
        .order('issued_at', { ascending: false });
      if (vErr) throw vErr;
      setVouchers((vrows ?? []) as VoucherRow[]);
    } catch (e) {
      const msg = e instanceof Error ? e.message : 'Failed to load rewards';
      setErr(
        msg.includes('loyalty_balances') || msg.includes('schema cache')
          ? `${msg}\n\nRun supabase/migrations/0001_wrs_baseline.sql once in Supabase.`
          : msg
      );
    } finally {
      setLoading(false);
    }
  }, [authLoading, user?.id]);

  useFocusEffect(
    useCallback(() => {
      if (!authLoading && user) void load();
    }, [authLoading, user?.id, load])
  );

  async function onRedeem() {
    if (!user || !sellerId) return;
    setErr(null);
    setRedeeming(true);
    try {
      const { data, error: rErr } = await supabase.rpc('customer_redeem_loyalty_voucher', {
        p_seller_id: sellerId,
      });
      if (rErr) throw rErr;
      const raw = data as { ok?: boolean; error?: string; code?: string; expires_at?: string };
      if (!raw?.ok) {
        if (raw?.error === 'insufficient_points') {
          setErr(`You need at least ${FREE_REFILL_POINTS} points in one store balance to redeem.`);
        } else if (raw?.error === 'loyalty_inactive') {
          setErr('The store has paused loyalty redemptions for now. Your points are saved.');
        } else {
          setErr('Could not redeem. Try again.');
        }
        return;
      }
      setLastCode(raw.code ?? null);
      setLastExpires(raw.expires_at ?? null);
      setResultOpen(true);
      await load();
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Redeem failed');
    } finally {
      setRedeeming(false);
    }
  }

  if (!user) {
    return (
      <Screen style={{ padding: theme.spacing.md }} enter>
        <PageHeader title="Vouchers" subtitle="Earn points, redeem free refills." />
        <Card style={{ marginTop: theme.spacing.md }}>
          <EmptyState
            icon="ticket-outline"
            title="Log in to earn rewards"
            message="Earn points on eligible products from online deliveries, then redeem vouchers for a free refill at the store."
            action={<Button title="Log in / Register" onPress={() => router.push('/(auth)/sign-in')} style={{ alignSelf: 'stretch' }} />}
          />
        </Card>
      </Screen>
    );
  }

  const progressPct = Math.min(100, (points / FREE_REFILL_POINTS) * 100);

  return (
    <Screen style={{ padding: 0 }} enter>
      <Modal visible={resultOpen} transparent animationType="fade" onRequestClose={() => setResultOpen(false)}>
        <Pressable
          onPress={() => setResultOpen(false)}
          style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.4)', justifyContent: 'center', padding: theme.spacing.md }}
        >
          <Pressable
            onPress={() => {}}
            style={{
              borderRadius: theme.radius.xl,
              backgroundColor: '#fff',
              padding: theme.spacing.lg,
              borderWidth: 1,
              borderColor: theme.colors.border,
            }}
          >
            <Text variant="h2" weight="extrabold">
              Your voucher code
            </Text>
            <Text variant="muted" style={{ marginTop: 8 }}>
              Show this code at the store when you get your refill. Valid for 3 days — redeem only when you're ready so it
              doesn't expire.
            </Text>
            {lastCode ? (
              <View
                style={{
                  marginTop: 16,
                  padding: 14,
                  borderRadius: 14,
                  backgroundColor: SOFT,
                  borderWidth: 1,
                  borderColor: 'rgba(0,86,210,0.25)',
                }}
              >
                <Text weight="extrabold" style={{ fontSize: 22, letterSpacing: 1, color: PRIMARY }}>
                  {lastCode}
                </Text>
                {lastExpires ? (
                  <Text variant="muted" style={{ marginTop: 8 }}>
                    Expires: {formatWhen(lastExpires)}
                  </Text>
                ) : null}
              </View>
            ) : null}
            <View style={{ marginTop: 16 }}>
              <Button title="Done" onPress={() => setResultOpen(false)} />
            </View>
          </Pressable>
        </Pressable>
      </Modal>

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
        contentContainerStyle={{ padding: theme.spacing.md, paddingTop: 8, paddingBottom: theme.spacing.xl * 2 }}
      >
        <PageHeader title="Vouchers" subtitle="Earn points on deliveries, redeem free refills." />

        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 12 }}>
          {['Online deliveries only', "Utang doesn't earn", '1 unit = 1 point'].map((rule) => (
            <View
              key={rule}
              style={{
                paddingHorizontal: 10,
                paddingVertical: 5,
                borderRadius: 999,
                backgroundColor: theme.colors.card,
                borderWidth: 1,
                borderColor: theme.colors.border,
              }}
            >
              <Text variant="caption" weight="semibold" style={{ color: theme.colors.muted }}>
                {rule}
              </Text>
            </View>
          ))}
        </View>

        {err ? <InlineAlert message={err} style={{ marginTop: 12 }} /> : null}

        {!loading && !loyaltyProgramActive ? (
          <InlineAlert
            tone="warning"
            title="Loyalty promo is paused"
            message="The store is not awarding new points or redemptions right now. Your balance is saved — check back later."
            style={{ marginTop: 12 }}
          />
        ) : null}

        <GradientCard style={{ marginTop: 16 }}>
          <View style={{ flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', gap: 12 }}>
            <View style={{ flex: 1 }}>
              <Text variant="muted" weight="bold" style={{ color: 'rgba(255,255,255,0.82)', fontSize: 12 }}>
                Your points
              </Text>
              <Text style={{ fontSize: 42, fontFamily: theme.font.extrabold, color: '#fff', marginTop: 4 }}>
                {loading ? '—' : points}
              </Text>
              <Text weight="semibold" style={{ color: 'rgba(255,255,255,0.88)', marginTop: 10, fontSize: 13, lineHeight: 18 }}>
                {FREE_REFILL_POINTS} pts = 1 voucher for a free container refill • Show code at the store
              </Text>
            </View>
            <View
              style={{
                width: 48,
                height: 48,
                borderRadius: 16,
                backgroundColor: 'rgba(255,255,255,0.14)',
                borderWidth: 1,
                borderColor: 'rgba(255,255,255,0.22)',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <Ionicons name="ribbon" size={26} color="#fff" />
            </View>
          </View>

          <View style={{ marginTop: 14, height: 8, borderRadius: 4, backgroundColor: 'rgba(255,255,255,0.22)', overflow: 'hidden' }}>
            <View
              style={{
                width: `${progressPct}%` as `${number}%`,
                height: '100%',
                backgroundColor: 'rgba(255,255,255,0.95)',
              }}
            />
          </View>

          <View style={{ marginTop: 18 }}>
            <Pressable
              onPress={onRedeem}
              disabled={redeeming || loading || !canRedeemSegment || !sellerId || !loyaltyProgramActive}
              style={{
                paddingVertical: 14,
                borderRadius: 14,
                backgroundColor:
                  redeeming || loading || !canRedeemSegment || !sellerId || !loyaltyProgramActive
                    ? 'rgba(255,255,255,0.35)'
                    : '#fff',
                alignItems: 'center',
              }}
            >
              <Text weight="extrabold" style={{ fontSize: 15, color: PRIMARY }}>
                {redeeming ? 'Redeeming…' : `Redeem ${FREE_REFILL_POINTS} points`}
              </Text>
            </Pressable>
          </View>

          {!canRedeemSegment && !loading ? (
            <View
              style={{
                marginTop: 10,
                paddingVertical: 8,
                paddingHorizontal: 10,
                borderRadius: 8,
                backgroundColor: 'rgba(6, 21, 63, 0.72)',
              }}
            >
              <Text weight="semibold" style={{ fontSize: 13, lineHeight: 18, color: '#fff' }}>
                Need {FREE_REFILL_POINTS} pts in one store balance to redeem.
              </Text>
            </View>
          ) : null}
        </GradientCard>

        <SectionLabel style={{ marginTop: 24 }}>My vouchers</SectionLabel>
        <Text variant="muted" style={{ marginBottom: 12, paddingHorizontal: 4 }}>
          Active vouchers expire 3 days after you redeem. Used codes stay listed for reference.
        </Text>

        {vouchers.length === 0 && !loading ? (
          <Card>
            <EmptyState
              icon="ticket-outline"
              title="No vouchers yet"
              message="When a delivered order includes loyalty-eligible products (not utang), you earn points toward a free refill."
            />
          </Card>
        ) : (
          <View style={{ gap: 10 }}>
            {vouchers.map((v) => {
              const expired =
                v.status === 'expired' || (v.status === 'active' && new Date(v.expires_at).getTime() < Date.now());
              const used = v.status === 'used';
              const label = used ? 'Used' : expired ? 'Expired' : 'Ready to use';
              const ink = used ? theme.colors.muted : expired ? theme.colors.danger : theme.colors.successInk;
              const inkBg = used ? theme.colors.surfaceMuted : expired ? theme.colors.dangerSoft : theme.colors.successSoft;
              const live = !used && !expired;
              return (
                <View
                  key={v.id}
                  style={{
                    flexDirection: 'row',
                    borderRadius: theme.radius.xl,
                    backgroundColor: theme.colors.card,
                    borderWidth: 1,
                    borderColor: live ? 'rgba(47,184,74,0.35)' : theme.colors.border,
                    overflow: 'hidden',
                    opacity: live ? 1 : 0.8,
                    ...theme.shadow.card,
                  }}
                >
                  <View style={{ width: 64, alignItems: 'center', justifyContent: 'center', backgroundColor: inkBg }}>
                    <Ionicons name={used ? 'checkmark-done' : expired ? 'time-outline' : 'gift'} size={24} color={ink} />
                  </View>
                  <View style={{ width: 1, backgroundColor: theme.colors.border }} />
                  <View style={{ flex: 1, padding: 14, gap: 2 }}>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                      <Text weight="extrabold" style={{ fontSize: 17, letterSpacing: 1, flex: 1, color: live ? theme.colors.navyDeep : theme.colors.muted }}>
                        {v.code}
                      </Text>
                      <View style={{ paddingHorizontal: 8, paddingVertical: 3, borderRadius: 999, backgroundColor: inkBg }}>
                        <Text variant="caption" weight="bold" style={{ color: ink }}>
                          {label}
                        </Text>
                      </View>
                    </View>
                    <Text variant="caption" style={{ marginTop: 4 }}>
                      Issued {formatWhen(v.issued_at)}
                    </Text>
                    <Text variant="caption" style={{ color: live ? theme.colors.warningInk : theme.colors.subtle }}>
                      Expires {formatWhen(v.expires_at)}
                    </Text>
                    {v.used_at ? <Text variant="caption">Verified at store {formatWhen(v.used_at)}</Text> : null}
                  </View>
                </View>
              );
            })}
          </View>
        )}
      </ScrollView>
    </Screen>
  );
}
