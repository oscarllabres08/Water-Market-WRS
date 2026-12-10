import { useEffect, useMemo } from 'react';
import { Pressable, View } from 'react-native';
import type { BottomTabBarProps } from '@react-navigation/bottom-tabs';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Animated, { interpolate, useAnimatedStyle, useSharedValue, withSpring } from 'react-native-reanimated';
import { Ionicons } from '@expo/vector-icons';

import { theme } from '../theme';
import { Text } from './Text';

type TabDef = {
  key: string;
  label: string;
  icon: keyof typeof Ionicons.glyphMap;
  iconActive: keyof typeof Ionicons.glyphMap;
};

const TABS: TabDef[] = [
  { key: 'orders', label: 'Orders', icon: 'receipt-outline', iconActive: 'receipt' },
  { key: 'delivery', label: 'Delivery', icon: 'navigate-outline', iconActive: 'navigate' },
  { key: 'profile', label: 'Profile', icon: 'person-outline', iconActive: 'person' },
];

/** Left → right tab order (Profile last = rightmost). */
const TAB_ROUTE_ORDER = ['orders', 'delivery', 'profile'] as const;

const PILL_W = 64;
const PILL_H = 32;

function normalizeRouteName(name: string) {
  return name.replace(/\/index$/, '');
}

function tabLabel(routeName: string, options: BottomTabBarProps['descriptors'][string]['options']) {
  const tb = options?.tabBarLabel;
  if (typeof tb === 'string' && tb.trim()) return tb;
  if (typeof options?.title === 'string' && options.title.trim()) return options.title;
  const key = normalizeRouteName(routeName);
  const fromTabs = TABS.find((t) => t.key === key)?.label;
  return fromTabs ?? key;
}

function TabButton({
  label,
  iconName,
  iconActiveName,
  isFocused,
  onPress,
}: {
  label: string;
  iconName: keyof typeof Ionicons.glyphMap;
  iconActiveName: keyof typeof Ionicons.glyphMap;
  isFocused: boolean;
  onPress: () => void;
}) {
  const focus = useSharedValue(isFocused ? 1 : 0);

  useEffect(() => {
    focus.value = withSpring(isFocused ? 1 : 0, { damping: 16, stiffness: 260, mass: 0.6 });
  }, [isFocused, focus]);

  const pillStyle = useAnimatedStyle(() => ({
    opacity: focus.value,
    transform: [{ scaleX: interpolate(focus.value, [0, 1], [0.5, 1]) }],
  }));

  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="tab"
      accessibilityState={{ selected: isFocused }}
      accessibilityLabel={label}
      style={{ flex: 1, alignItems: 'center', justifyContent: 'center', paddingVertical: 4, gap: 4 }}
    >
      <View style={{ width: PILL_W, height: PILL_H, alignItems: 'center', justifyContent: 'center' }}>
        <Animated.View
          pointerEvents="none"
          style={[
            {
              position: 'absolute',
              width: PILL_W,
              height: PILL_H,
              borderRadius: PILL_H / 2,
              backgroundColor: theme.colors.primarySoft,
            },
            pillStyle,
          ]}
        />
        <Ionicons
          name={isFocused ? iconActiveName : iconName}
          size={22}
          color={isFocused ? theme.colors.primary : theme.colors.subtle}
        />
      </View>
      <Text
        variant="caption"
        weight={isFocused ? 'bold' : 'semibold'}
        numberOfLines={1}
        style={{
          color: isFocused ? theme.colors.primary : theme.colors.tabInactiveLabel,
          textAlign: 'center',
          width: '100%',
          paddingHorizontal: 1,
        }}
      >
        {label}
      </Text>
    </Pressable>
  );
}

export function AnimatedTabBar({ state, descriptors, navigation }: BottomTabBarProps) {
  const insets = useSafeAreaInsets();

  const orderedRoutes = useMemo(() => {
    const order = [...TAB_ROUTE_ORDER];
    return [...state.routes]
      .filter((r) => order.includes(normalizeRouteName(r.name) as (typeof order)[number]))
      .sort((a, b) => {
        const ia = order.indexOf(normalizeRouteName(a.name) as (typeof order)[number]);
        const ib = order.indexOf(normalizeRouteName(b.name) as (typeof order)[number]);
        return ia - ib;
      });
  }, [state.routes]);

  const activeKey = state.routes[state.index]?.key;
  const focusedOptions = activeKey ? descriptors[activeKey]?.options : undefined;
  const hidden = (focusedOptions?.tabBarStyle as { display?: string } | undefined)?.display === 'none';
  if (hidden) return null;

  return (
    <View
      style={{
        backgroundColor: theme.colors.tabBar,
        borderTopLeftRadius: 22,
        borderTopRightRadius: 22,
        paddingHorizontal: 8,
        paddingTop: 8,
        paddingBottom: 8 + Math.max(insets.bottom, 0),
        ...theme.shadow.raised,
      }}
    >
      <View style={{ flexDirection: 'row', alignItems: 'center' }}>
        {orderedRoutes.map((route) => {
          const options = descriptors[route.key]?.options;
          const label = tabLabel(route.name, options);
          const isFocused = route.key === activeKey;

          const def =
            TABS.find((t) => t.key === normalizeRouteName(route.name)) ??
            TABS.find((t) => route.name === `${t.key}/index` || route.name.startsWith(`${t.key}/`));
          const iconName = def?.icon ?? 'ellipse-outline';
          const iconActiveName = def?.iconActive ?? iconName;

          const onPress = () => {
            const event = navigation.emit({
              type: 'tabPress',
              target: route.key,
              canPreventDefault: true,
            });
            if (!isFocused && !event.defaultPrevented) {
              navigation.navigate(route.name as never);
            }
          };

          return (
            <TabButton
              key={route.key}
              label={label}
              iconName={iconName}
              iconActiveName={iconActiveName}
              isFocused={isFocused}
              onPress={onPress}
            />
          );
        })}
      </View>
    </View>
  );
}
