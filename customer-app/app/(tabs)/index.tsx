import { useCallback, useState, type ComponentProps } from 'react';
import { Image, Pressable, RefreshControl, ScrollView, useWindowDimensions, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useFocusEffect } from '@react-navigation/native';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import Animated, { FadeInDown, useAnimatedStyle, useSharedValue, withSpring } from 'react-native-reanimated';

import { supabase } from '../../lib/supabase';
import { useAuth } from '../../providers/AuthProvider';
import { useNotifications } from '../../providers/NotificationsProvider';
import { Screen } from '../../ui/components/Screen';
import { Card } from '../../ui/components/Card';
import { Text } from '../../ui/components/Text';
import { IconButton } from '../../ui/components/IconButton';
import { PrimaryGradient } from '../../ui/components/PrimaryGradient';
import { SectionLabel } from '../../ui/components/PageHeader';
import { StatusPill } from '../../ui/components/StatusPill';
import { NotificationsMenu } from '../../ui/components/NotificationsMenu';
import { orderStatusMeta } from '../../ui/orderStatus';
import { theme } from '../../ui/theme';

const heroImage = require('../../assets/store.png');

type IonIconName = ComponentProps<typeof Ionicons>['name'];

type ActiveOrder = {
  id: string;
  status: string;
  created_at: string;
  delivery_address: string | null;
};

const features: { icon: IonIconName; title: string; subtitle: string; wash: string; tint: string; ink: string }[] = [
  { icon: 'shield-checkmark-outline', title: 'Purified water', subtitle: 'Filtered and ready to drink.', wash: '#E7F2FF', tint: '#FFFFFF', ink: '#0074F0' },
  { icon: 'bicycle-outline', title: 'Fast delivery', subtitle: 'Brought to your door.', wash: '#E3F8FF', tint: '#FFFFFF', ink: '#0094C8' },
  { icon: 'pricetag-outline', title: 'Fair prices', subtitle: 'Good water, honest rates.', wash: '#E7F8EB', tint: '#FFFFFF', ink: '#1F8A37' },
  { icon: 'business-outline', title: 'Home & office', subtitle: 'Refills where you need them.', wash: '#EEF0FF', tint: '#FFFFFF', ink: '#3B4CC0' },
];

const steps = [
  { title: 'Choose a product', subtitle: 'Pick the water or ice you need.' },
  { title: 'Add quantity & details', subtitle: 'Set your address and contact.' },
  { title: 'Checkout', subtitle: 'Review, then confirm the order.' },
  { title: 'Track your order', subtitle: "We'll notify you at every step." },
];

function greeting() {
  const h = new Date().getHours();
  if (h < 12) return 'Good morning';
  if (h < 18) return 'Good afternoon';
  return 'Good evening';
}

export default function HomeScreen() {
  const router = useRouter();
  const { width } = useWindowDimensions();
  const { user } = useAuth();
  const { unreadCount } = useNotifications();
  const [notifOpen, setNotifOpen] = useState(false);
  const [activeOrder, setActiveOrder] = useState<ActiveOrder | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const openOrder = () => router.push('/(tabs)/order');

  const displayName =
    (typeof user?.user_metadata?.display_name === 'string' ? user.user_metadata.display_name : '').trim().split(/\s+/)[0] ||
    'there';
  const heroWidth = Math.max(0, width - theme.spacing.md * 2);
  const heroHeight = Math.round(Math.min(heroWidth, 720) * 0.58);

  const loadActiveOrder = useCallback(async () => {
    if (!user) return;
    const { data } = await supabase
      .from('orders')
      .select('id,status,created_at,delivery_address')
      .eq('customer_id', user.id)
      .not('status', 'in', '(delivered,cancelled)')
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle();
    setActiveOrder((data ?? null) as ActiveOrder | null);
  }, [user?.id]);

  useFocusEffect(
    useCallback(() => {
      void loadActiveOrder();
    }, [loadActiveOrder])
  );

  return (
    <Screen style={{ padding: 0 }} enter>
      <NotificationsMenu visible={notifOpen} onClose={() => setNotifOpen(false)} />
      <ScrollView
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            tintColor={theme.colors.primary}
            colors={[theme.colors.primary]}
            onRefresh={async () => {
              setRefreshing(true);
              await loadActiveOrder();
              setRefreshing(false);
            }}
          />
        }
        contentContainerStyle={{ padding: theme.spacing.md, paddingTop: 8, paddingBottom: theme.spacing.xl + 8, gap: 18 }}
      >
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text variant="muted" style={{ fontSize: 14 }}>
              {greeting()},
            </Text>
            <Text variant="h1" numberOfLines={1}>
              {displayName} 👋
            </Text>
          </View>
          <IconButton icon="notifications-outline" accessibilityLabel="Notifications" badge={unreadCount} onPress={() => setNotifOpen(true)} />
        </View>

        <Animated.View entering={FadeInDown.duration(380)}>
          <Pressable
            onPress={openOrder}
            accessibilityRole="button"
            accessibilityLabel="Order water now"
            style={({ pressed }) => ({
              borderRadius: 24,
              overflow: 'hidden',
              backgroundColor: '#F4F9FF',
              borderWidth: 1,
              borderColor: '#D6E8FA',
              ...theme.shadow.card,
              transform: [{ scale: pressed ? 0.99 : 1 }],
            })}
          >
            <Image
              source={heroImage}
              resizeMode="cover"
              accessibilityIgnoresInvertColors
              style={{ width: '100%', height: heroHeight, backgroundColor: '#D7E8F6' }}
            />
            <View style={{ padding: 18, gap: 4 }}>
              <View
                style={{
                  alignSelf: 'flex-start',
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: 5,
                  paddingHorizontal: 10,
                  paddingVertical: 4,
                  borderRadius: 999,
                  backgroundColor: theme.colors.bgTint,
                }}
              >
                <Ionicons name="water" size={12} color={theme.colors.primary} />
                <Text variant="caption" weight="bold" style={{ color: theme.colors.primaryDark }}>
                  Doorstep refilling
                </Text>
              </View>
              <Text weight="extrabold" style={{ color: theme.colors.navyDeep, fontSize: 22, lineHeight: 28, marginTop: 8 }}>
                Pure water, delivered to you
              </Text>
              <Text variant="muted" style={{ fontSize: 14, lineHeight: 20 }}>
                Safe, clean refills for home and office.
              </Text>
              <View
                style={{
                  marginTop: 14,
                  flexDirection: 'row',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: 8,
                  height: 48,
                  borderRadius: 14,
                  overflow: 'hidden',
                }}
              >
                <PrimaryGradient />
                <Text weight="bold" style={{ color: theme.colors.onPrimary, fontSize: 15 }}>
                  Order now
                </Text>
                <Ionicons name="arrow-forward" size={18} color={theme.colors.onPrimary} />
              </View>
            </View>
          </Pressable>
        </Animated.View>

        {activeOrder ? <ActiveOrderCard order={activeOrder} onPress={() => router.push(`/order/${activeOrder.id}`)} /> : null}

        <View>
          <SectionLabel>Why WaterMarket</SectionLabel>
          <View style={{ gap: 10 }}>
            <View style={{ flexDirection: 'row', gap: 10 }}>
              <MiniFeature {...features[0]} onPress={openOrder} />
              <MiniFeature {...features[1]} onPress={openOrder} />
            </View>
            <View style={{ flexDirection: 'row', gap: 10 }}>
              <MiniFeature {...features[2]} onPress={openOrder} />
              <MiniFeature {...features[3]} onPress={openOrder} />
            </View>
          </View>
        </View>

        <View>
          <SectionLabel>How it works</SectionLabel>
          <Card style={{ paddingVertical: 18 }}>
            {steps.map((item, i) => (
              <StepRow key={item.title} index={i + 1} last={i === steps.length - 1} {...item} />
            ))}
            <Pressable
              onPress={openOrder}
              style={({ pressed }) => ({
                marginTop: 14,
                flexDirection: 'row',
                alignItems: 'center',
                justifyContent: 'center',
                gap: 6,
                paddingVertical: 12,
                borderRadius: theme.radius.md,
                backgroundColor: pressed ? 'rgba(0,116,240,0.16)' : theme.colors.primarySoft,
              })}
            >
              <Text weight="bold" style={{ color: theme.colors.primary }}>
                Start your order
              </Text>
              <Ionicons name="arrow-forward" size={16} color={theme.colors.primary} />
            </Pressable>
          </Card>
        </View>
      </ScrollView>
    </Screen>
  );
}

function ActiveOrderCard({ order, onPress }: { order: ActiveOrder; onPress: () => void }) {
  const meta = orderStatusMeta(order.status);
  const progress = Math.max(0, meta.step) / 4;
  return (
    <Animated.View entering={FadeInDown.duration(360)}>
      <Pressable
        onPress={onPress}
        accessibilityRole="button"
        accessibilityLabel={`Track your order, status ${meta.label}`}
        style={({ pressed }) => ({
          borderRadius: theme.radius.xl,
          backgroundColor: theme.colors.card,
          borderWidth: 1,
          borderColor: theme.colors.border,
          padding: 16,
          opacity: pressed ? 0.92 : 1,
          ...theme.shadow.card,
        })}
      >
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
          <View
            style={{
              width: 44,
              height: 44,
              borderRadius: 14,
              backgroundColor: meta.bg,
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <Ionicons name={meta.icon} size={22} color={meta.ink} />
          </View>
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text variant="caption" weight="bold" style={{ color: theme.colors.muted, textTransform: 'uppercase', letterSpacing: 0.5 }}>
              Active order
            </Text>
            <Text variant="h2" numberOfLines={1}>
              {meta.label}
            </Text>
          </View>
          <StatusPill status={order.status} />
        </View>
        <View style={{ height: 6, borderRadius: 3, backgroundColor: theme.colors.surfaceMuted, marginTop: 14, overflow: 'hidden' }}>
          <LinearGradient
            colors={theme.gradient.primary}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 0 }}
            style={{ width: `${Math.max(progress, 0.08) * 100}%`, height: '100%', borderRadius: 3 }}
          />
        </View>
        <View style={{ flexDirection: 'row', alignItems: 'center', marginTop: 12, gap: 6 }}>
          <Ionicons name="location-outline" size={14} color={theme.colors.subtle} />
          <Text variant="muted" numberOfLines={1} style={{ flex: 1 }}>
            {order.delivery_address?.trim() || 'Delivery address'}
          </Text>
          <Text weight="bold" style={{ color: theme.colors.primary, fontSize: 14 }}>
            Track
          </Text>
          <Ionicons name="chevron-forward" size={16} color={theme.colors.primary} />
        </View>
      </Pressable>
    </Animated.View>
  );
}

function MiniFeature({
  icon,
  title,
  subtitle,
  wash,
  tint,
  ink,
  onPress,
}: {
  icon: IonIconName;
  title: string;
  subtitle: string;
  wash: string;
  tint: string;
  ink: string;
  onPress: () => void;
}) {
  const scale = useSharedValue(1);
  const anim = useAnimatedStyle(() => ({ transform: [{ scale: scale.value }] }));

  return (
    <Animated.View style={[{ flex: 1 }, anim]}>
      <Pressable
        onPress={onPress}
        onPressIn={() => {
          scale.value = withSpring(0.96, { damping: 16, stiffness: 320 });
        }}
        onPressOut={() => {
          scale.value = withSpring(1, { damping: 14, stiffness: 260 });
        }}
        style={{
          borderRadius: theme.radius.lg,
          padding: 14,
          backgroundColor: wash,
          borderWidth: 0,
          gap: 8,
          minHeight: 128,
          ...theme.shadow.card,
        }}
      >
        <View style={{ width: 38, height: 38, borderRadius: 12, backgroundColor: tint, alignItems: 'center', justifyContent: 'center' }}>
          <Ionicons name={icon} size={19} color={ink} />
        </View>
        <Text weight="bold" style={{ color: ink, fontSize: 15 }} numberOfLines={2}>
          {title}
        </Text>
        <Text variant="muted" style={{ fontSize: 12, lineHeight: 17 }} numberOfLines={3}>
          {subtitle}
        </Text>
      </Pressable>
    </Animated.View>
  );
}

function StepRow({ index, title, subtitle, last }: { index: number; title: string; subtitle: string; last: boolean }) {
  return (
    <View style={{ flexDirection: 'row', gap: 14 }}>
      <View style={{ alignItems: 'center' }}>
        <LinearGradient
          colors={theme.gradient.primary}
          style={{ width: 30, height: 30, borderRadius: 15, alignItems: 'center', justifyContent: 'center' }}
        >
          <Text weight="extrabold" style={{ color: '#FFFFFF', fontSize: 13, lineHeight: 16 }}>
            {index}
          </Text>
        </LinearGradient>
        {last ? null : <View style={{ width: 2, flex: 1, minHeight: 18, backgroundColor: theme.colors.borderStrong, marginVertical: 4 }} />}
      </View>
      <View style={{ flex: 1, paddingBottom: last ? 0 : 14, paddingTop: 4 }}>
        <Text weight="bold" style={{ color: theme.colors.navyDeep }}>
          {title}
        </Text>
        <Text variant="muted" style={{ marginTop: 1 }}>
          {subtitle}
        </Text>
      </View>
    </View>
  );
}
