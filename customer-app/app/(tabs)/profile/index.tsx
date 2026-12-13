import type { ComponentProps } from 'react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Image, Pressable, RefreshControl, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { useFocusEffect } from '@react-navigation/native';
import * as ImagePicker from 'expo-image-picker';
import { LinearGradient } from 'expo-linear-gradient';
import { readCurrentAddress } from '../../../lib/currentAddress';
import { useAuth } from '../../../providers/AuthProvider';
import { useNotifications } from '../../../providers/NotificationsProvider';
import { supabase } from '../../../lib/supabase';
import { imageUploadPresets, prepareImageForUpload } from '../../../lib/prepareImageForUpload';
import { readPreparedImageBytes } from '../../../lib/readPreparedImageBytes';
import { KeyboardAwareScrollView } from '../../../ui/components/KeyboardAwareScrollView';
import { Screen } from '../../../ui/components/Screen';
import { Card } from '../../../ui/components/Card';
import { Text } from '../../../ui/components/Text';
import { TextField } from '../../../ui/components/TextField';
import { Button } from '../../../ui/components/Button';
import { NotificationsMenu } from '../../../ui/components/NotificationsMenu';
import { Skeleton } from '../../../ui/components/Skeleton';
import { LogoutConfirmModal } from '../../../ui/components/LogoutConfirmModal';
import { EmptyState } from '../../../ui/components/EmptyState';
import { IconButton } from '../../../ui/components/IconButton';
import { InlineAlert } from '../../../ui/components/InlineAlert';
import { ListGroup, ListRow } from '../../../ui/components/ListGroup';
import { PageHeader, SectionLabel } from '../../../ui/components/PageHeader';
import { theme } from '../../../ui/theme';

type ProfileRow = {
  display_name: string | null;
  username: string | null;
  phone: string | null;
  address: string | null;
  latitude: number | null;
  longitude: number | null;
  avatar_path: string | null;
};

function usernameFromAccount(username: string | null | undefined, email: string | null | undefined): string {
  const saved = (username ?? '').trim();
  if (saved) return saved;
  const [local, domain] = (email ?? '').split('@');
  if ((domain === 'customer.watermarket.ph' || domain === 'customer.waterchaste.app') && local) return local;
  return '';
}

export default function ProfileIndexScreen() {
  const router = useRouter();
  const { user, loading: authLoading, signOut } = useAuth();
  const { unreadCount } = useNotifications();
  const [notifOpen, setNotifOpen] = useState(false);

  const [profile, setProfile] = useState<ProfileRow | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const [saving, setSaving] = useState(false);
  const [savedMsg, setSavedMsg] = useState<string | null>(null);
  const [editing, setEditing] = useState(false);

  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [address, setAddress] = useState('');
  const [coords, setCoords] = useState<{ latitude: number; longitude: number } | null>(null);
  const [locating, setLocating] = useState(false);
  const [locationMsg, setLocationMsg] = useState<string | null>(null);
  const [avatarPath, setAvatarPath] = useState<string | null>(null);
  const [avatarStamp, setAvatarStamp] = useState(0);
  const [loggingOut, setLoggingOut] = useState(false);
  const [logoutModalOpen, setLogoutModalOpen] = useState(false);
  const loadedOnce = useRef(false);

  async function load() {
    if (authLoading) return;
    if (!user) return;
    const userId = user.id;

    setErr(null);
    if (!loadedOnce.current) setLoading(true);

    const { data: prof, error: pErr } = await supabase
      .from('profiles')
      .select('display_name,username,phone,address,latitude,longitude,avatar_path')
      .eq('user_id', userId)
      .maybeSingle();
    if (pErr) setErr(pErr.message);
    const p = (prof ?? null) as ProfileRow | null;

    const nextName = (p?.display_name ?? '').trim().replace(/\s+/g, ' ');
    let nextPhone = (p?.phone ?? '').trim();
    let nextAddr = (p?.address ?? '').trim();
    let nextLat = p?.latitude ?? null;
    let nextLng = p?.longitude ?? null;
    if (!nextPhone || !nextAddr) {
      const { data: lastOrder } = await supabase
        .from('orders')
        .select('contact_number,delivery_address,latitude,longitude')
        .eq('customer_id', userId)
        .order('created_at', { ascending: false })
        .limit(1)
        .maybeSingle();
      const orderPhone = (lastOrder?.contact_number ?? '').trim();
      const orderAddress = (lastOrder?.delivery_address ?? '').trim();
      const patch: { phone?: string; address?: string; latitude?: number | null; longitude?: number | null } = {};
      if (!nextPhone && orderPhone) {
        nextPhone = orderPhone;
        patch.phone = orderPhone;
      }
      if (!nextAddr && orderAddress) {
        nextAddr = orderAddress;
        patch.address = orderAddress;
        if (typeof lastOrder?.latitude === 'number' && typeof lastOrder?.longitude === 'number') {
          nextLat = lastOrder.latitude;
          nextLng = lastOrder.longitude;
          patch.latitude = lastOrder.latitude;
          patch.longitude = lastOrder.longitude;
        }
      }
      if (p && Object.keys(patch).length > 0) {
        p.phone = nextPhone || p.phone;
        p.address = nextAddr || p.address;
        p.latitude = nextLat;
        p.longitude = nextLng;
        await supabase.from('profiles').update(patch).eq('user_id', userId);
      }
    }
    setProfile(p);
    setName(nextName);
    setPhone(nextPhone);
    setAddress(nextAddr);
    setCoords(nextLat != null && nextLng != null ? { latitude: nextLat, longitude: nextLng } : null);
    setAvatarPath(p?.avatar_path ?? null);

    loadedOnce.current = true;
    setLoading(false);
  }

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.id, authLoading]);

  useFocusEffect(
    useCallback(() => {
      if (editing || saving) return;
      void load();
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [user?.id, authLoading, editing, saving])
  );

  const hasChanges = useMemo(() => {
    const baseName = (profile?.display_name ?? '').trim();
    const basePhone = (profile?.phone ?? '').trim();
    const baseAddress = (profile?.address ?? '').trim();
    const baseLat = profile?.latitude ?? null;
    const baseLng = profile?.longitude ?? null;
    const baseAvatar = profile?.avatar_path ?? null;
    const nextLat = coords?.latitude ?? null;
    const nextLng = coords?.longitude ?? null;
    const nextAvatar = avatarPath ?? null;
    return (
      name.trim() !== baseName ||
      phone.trim() !== basePhone ||
      address.trim() !== baseAddress ||
      nextLat !== baseLat ||
      nextLng !== baseLng ||
      nextAvatar !== baseAvatar
    );
  }, [profile, name, phone, address, coords, avatarPath]);

  async function saveProfile() {
    if (!user) return;
    setErr(null);
    setSavedMsg(null);
    setSaving(true);
    const savedName = name.trim().replace(/\s+/g, ' ');
    const savedPhone = phone.trim();
    const { data, error } = await supabase
      .from('profiles')
      .update({
        display_name: savedName || null,
        phone: savedPhone || null,
        address: address.trim() ? address.trim() : null,
        latitude: coords?.latitude ?? null,
        longitude: coords?.longitude ?? null,
        avatar_path: avatarPath ?? null,
      })
      .eq('user_id', user.id)
      .select('display_name,username,phone,address,latitude,longitude,avatar_path')
      .maybeSingle();
    if (error || !data) {
      setErr(error?.message || 'Could not save your profile. Try again.');
    } else {
      const saved = data as ProfileRow;
      setProfile(saved);
      setName((saved.display_name ?? '').trim().replace(/\s+/g, ' '));
      setPhone((saved.phone ?? '').trim());
      setAddress((saved.address ?? '').trim());
      setCoords(
        saved.latitude != null && saved.longitude != null
          ? { latitude: saved.latitude, longitude: saved.longitude }
          : null
      );
      setAvatarPath(saved.avatar_path ?? null);
      setErr(null);
      setSavedMsg('Saved successfully.');
    }
    setSaving(false);
  }

  async function useCurrentLocation() {
    if (!user) return;
    setLocationMsg(null);
    setLocating(true);
    try {
      const result = await readCurrentAddress();
      if (!result.ok) {
        setLocationMsg(result.error);
        return;
      }
      setCoords({ latitude: result.latitude, longitude: result.longitude });
      setAddress(result.address);
      const { error } = await supabase
        .from('profiles')
        .update({
          address: result.address,
          latitude: result.latitude,
          longitude: result.longitude,
        })
        .eq('user_id', user.id);
      if (error) {
        setLocationMsg(error.message);
        return;
      }
      setProfile((prev) =>
        prev
          ? { ...prev, address: result.address, latitude: result.latitude, longitude: result.longitude }
          : prev
      );
      setLocationMsg('Address saved to your profile.');
    } finally {
      setLocating(false);
    }
  }

  function publicImageUrl(pathOrUrl?: string | null) {
    if (!pathOrUrl) return null;
    if (pathOrUrl.startsWith('http')) return pathOrUrl;
    const { data } = supabase.storage.from('wrs-assets').getPublicUrl(pathOrUrl);
    return data.publicUrl;
  }

  async function pickAvatar() {
    if (!user) return;
    setErr(null);
    setSavedMsg(null);
    try {
      const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!perm.granted) {
        setErr('Media library permission denied.');
        return;
      }
      const res = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images'],
        allowsEditing: true,
        aspect: [1, 1],
        quality: 0.85,
      });
      if (res.canceled) return;
      const asset = res.assets?.[0];
      if (!asset?.uri) return;

      setSaving(true);
      const prepared = await prepareImageForUpload(asset.uri, imageUploadPresets.avatar);
      const objectPath = `avatars/customer-${user.id}.jpg`;
      const bytes = await readPreparedImageBytes(prepared);

      const { error: upErr } = await supabase.storage.from('wrs-assets').upload(objectPath, bytes, {
        upsert: true,
        contentType: prepared.contentType,
        cacheControl: '60',
      });
      if (upErr) throw new Error(upErr.message);

      const { error: profErr } = await supabase.from('profiles').update({ avatar_path: objectPath }).eq('user_id', user.id);
      if (profErr) throw profErr;

      setAvatarPath(objectPath);
      setAvatarStamp(Date.now());
      setProfile((prev) => (prev ? { ...prev, avatar_path: objectPath } : prev));
      setSavedMsg('Profile photo saved.');
    } catch (e) {
      const msg = e instanceof Error ? e.message : 'Failed to upload avatar';
      setErr(msg);
    } finally {
      setSaving(false);
    }
  }

  const shownAvatarUri = (() => {
    const base = publicImageUrl(avatarPath);
    if (!base) return null;
    return avatarStamp ? `${base}?v=${avatarStamp}` : base;
  })();

  return (
    <Screen style={{ padding: 0 }} enter>
      <LogoutConfirmModal
        visible={logoutModalOpen}
        onDismiss={() => {
          if (!loggingOut) setLogoutModalOpen(false);
        }}
        busy={loggingOut}
        onConfirm={async () => {
          setLoggingOut(true);
          try {
            await signOut();
            setLogoutModalOpen(false);
          } finally {
            setLoggingOut(false);
          }
        }}
      />
      <NotificationsMenu visible={notifOpen} onClose={() => setNotifOpen(false)} />
      <KeyboardAwareScrollView
        offset={72}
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
        contentContainerStyle={{ padding: theme.spacing.md, paddingBottom: theme.spacing.xl + 120 }}
      >
        <PageHeader
          title="Profile"
          subtitle="Your details, address, and orders."
          right={
            <IconButton icon="notifications-outline" accessibilityLabel="Notifications" badge={unreadCount} onPress={() => setNotifOpen(true)} />
          }
        />

        {!user ? (
          <Card style={{ marginTop: theme.spacing.md }}>
            <EmptyState
              icon="person-circle-outline"
              title="You're not logged in"
              message="Log in to see your profile, saved address, and orders."
              action={<Button title="Log in / Register" onPress={() => router.push('/(auth)/sign-in')} style={{ alignSelf: 'stretch' }} />}
            />
          </Card>
        ) : (
          <>
            <Card style={{ marginTop: theme.spacing.md, padding: 0, overflow: 'hidden' }}>
              {loading ? (
                <View style={{ gap: 10, padding: theme.spacing.md }}>
                  <Skeleton height={14} width="40%" radius={10} />
                  <Skeleton height={44} width="100%" radius={14} />
                  <Skeleton height={44} width="100%" radius={14} />
                  <Skeleton height={64} width="100%" radius={14} />
                </View>
              ) : (
                <View>
                  <LinearGradient
                    colors={['rgba(0,183,245,0.18)', 'rgba(0,116,240,0.06)']}
                    start={{ x: 0, y: 0 }}
                    end={{ x: 1, y: 1 }}
                    style={{
                      flexDirection: 'row',
                      alignItems: 'center',
                      gap: 14,
                      padding: theme.spacing.md,
                    }}
                  >
                    <Pressable
                      onPress={pickAvatar}
                      style={{
                        width: 76,
                        height: 76,
                        borderRadius: 38,
                        borderWidth: 3,
                        borderColor: '#fff',
                        backgroundColor: 'rgba(0,116,240,0.12)',
                        alignItems: 'center',
                        justifyContent: 'center',
                        overflow: 'hidden',
                      }}
                    >
                      {shownAvatarUri ? (
                        <Image source={{ uri: shownAvatarUri }} style={{ width: 76, height: 76 }} resizeMode="cover" />
                      ) : (
                        <Text weight="semibold" style={{ color: theme.colors.primary, fontSize: 28 }}>
                          {(name.trim()[0] ?? 'C').toUpperCase()}
                        </Text>
                      )}
                      <View
                        style={{
                          position: 'absolute',
                          right: 2,
                          bottom: 2,
                          width: 22,
                          height: 22,
                          borderRadius: 11,
                          backgroundColor: theme.colors.primary,
                          alignItems: 'center',
                          justifyContent: 'center',
                        }}
                      >
                        <Ionicons name="camera" size={12} color="#fff" />
                      </View>
                    </Pressable>

                    <View style={{ flex: 1, minWidth: 0 }}>
                      <Text weight="semibold" style={{ fontSize: 18, lineHeight: 24 }}>
                        {name.trim().replace(/\s+/g, ' ') || 'Customer'}
                      </Text>
                      <View style={{ flexDirection: 'row', alignItems: 'center', marginTop: 6, gap: 8 }}>
                        <View
                          style={{
                            flexShrink: 1,
                            paddingHorizontal: 8,
                            paddingVertical: 3,
                            borderRadius: 999,
                            backgroundColor: 'rgba(255,255,255,0.8)',
                          }}
                        >
                          <Text variant="chip" numberOfLines={1} style={{ color: theme.colors.primaryDark }}>
                            @{usernameFromAccount(profile?.username, user.email) || 'username'}
                          </Text>
                        </View>
                        <Pressable
                          onPress={() => {
                            setErr(null);
                            setSavedMsg(null);
                            setEditing((v) => !v);
                          }}
                          style={{
                            marginLeft: 'auto',
                            flexDirection: 'row',
                            alignItems: 'center',
                            gap: 4,
                            paddingHorizontal: 12,
                            paddingVertical: 7,
                            borderRadius: 999,
                            backgroundColor: editing ? theme.colors.primary : '#fff',
                          }}
                        >
                          <Ionicons name={editing ? 'checkmark' : 'create-outline'} size={14} color={editing ? '#fff' : theme.colors.primary} />
                          <Text weight="bold" style={{ color: editing ? '#fff' : theme.colors.primary, fontSize: 13 }}>
                            {editing ? 'Done' : 'Edit'}
                          </Text>
                        </Pressable>
                      </View>
                      <Pressable
                        accessibilityRole="button"
                        accessibilityLabel="Change profile photo"
                        disabled={saving}
                        onPress={() => void pickAvatar()}
                        style={{ alignSelf: 'flex-start', marginTop: 8, paddingVertical: 2 }}
                      >
                        <Text weight="semibold" style={{ color: theme.colors.primary, fontSize: 13 }}>
                          {saving ? 'Uploading photo…' : 'Change photo'}
                        </Text>
                      </Pressable>
                    </View>
                  </LinearGradient>

                  {!editing && (err || savedMsg) ? (
                    <InlineAlert
                      tone={err ? 'error' : 'success'}
                      message={(err || savedMsg) as string}
                      style={{ marginHorizontal: theme.spacing.md, marginTop: 12 }}
                    />
                  ) : null}

                  {!editing ? (
                    <View style={{ padding: theme.spacing.md, gap: 12 }}>
                      <ProfileInfo icon="person-outline" label="Complete name" value={name.trim() || 'Not added yet'} />
                      <ProfileInfo
                        icon="at-outline"
                        label="Username"
                        value={usernameFromAccount(profile?.username, user.email) || 'Not set'}
                      />
                      <ProfileInfo icon="call-outline" label="Contact number" value={phone.trim() || 'Not added yet'} />
                      <ProfileInfo
                        icon="location-outline"
                        label="Address"
                        value={address.trim() || 'No address yet. Add one before you order.'}
                      />
                    </View>
                  ) : (
                    <View style={{ padding: theme.spacing.md, gap: 10 }}>
                      <Text variant="muted">Update only what you need. Username stays the same.</Text>
                      <TextField label="Complete name" icon="person-outline" value={name} onChangeText={setName} placeholder="Juan Dela Cruz" />
                      <TextField
                        label="Username"
                        icon="at-outline"
                        value={usernameFromAccount(profile?.username, user.email) || '—'}
                        editable={false}
                      />
                      <TextField
                        label="Contact number"
                        icon="call-outline"
                        value={phone}
                        onChangeText={setPhone}
                        placeholder="09xx xxx xxxx"
                        inputMode="tel"
                      />
                      <TextField
                        label="Address"
                        icon="location-outline"
                        value={address}
                        onChangeText={setAddress}
                        placeholder="House no., street, barangay, city"
                        multiline
                        numberOfLines={3}
                        inputStyle={{ height: 72, textAlignVertical: 'top' } as any}
                      />

                      <Pressable
                        onPress={useCurrentLocation}
                        disabled={locating || saving}
                        style={{
                          alignSelf: 'flex-start',
                          flexDirection: 'row',
                          alignItems: 'center',
                          gap: 6,
                          paddingVertical: 7,
                          paddingHorizontal: 12,
                          borderRadius: 999,
                          backgroundColor: 'rgba(0,183,245,0.14)',
                          opacity: locating || saving ? 0.6 : 1,
                        }}
                      >
                        {locating ? (
                          <ActivityIndicator size="small" color={theme.colors.primary} />
                        ) : (
                          <Ionicons name="locate-outline" size={15} color={theme.colors.primary} />
                        )}
                        <Text weight="semibold" style={{ color: theme.colors.primary, fontSize: 13 }}>
                          {locating ? 'Finding location…' : 'Use current location'}
                        </Text>
                      </Pressable>
                      <Text variant="chip" style={{ color: theme.colors.muted }}>
                        {coords && address.trim()
                          ? address.trim()
                          : coords
                            ? 'Location pin saved'
                            : 'No location saved yet'}
                      </Text>
                      {locationMsg ? <InlineAlert tone="info" message={locationMsg} /> : null}

                      {err ? <InlineAlert message={err} /> : null}
                      {savedMsg ? <InlineAlert tone="success" message={savedMsg} /> : null}

                        <Button
                          title={saving ? 'Saving…' : 'Save changes'}
                        loading={saving}
                        disabled={!hasChanges}
                          onPress={saveProfile}
                        style={{ marginTop: 4 }}
                        />
                    </View>
                  )}
                </View>
              )}
            </Card>

            <SectionLabel style={{ marginTop: theme.spacing.lg }}>Activity</SectionLabel>
            <ListGroup>
              <ListRow
                title="My orders"
                subtitle="Track active orders and see past deliveries"
                icon="receipt-outline"
                onPress={() => router.push('/(tabs)/profile/orders')}
              />
              <ListRow
                title="Vouchers"
                subtitle="Points and free refill codes"
                icon="ticket-outline"
                tint={theme.colors.successInk}
                tintBg={theme.colors.successSoft}
                onPress={() => router.push('/(tabs)/rewards')}
              />
            </ListGroup>

            <SectionLabel style={{ marginTop: theme.spacing.lg }}>Settings</SectionLabel>
            <ListGroup>
              <ListRow
                title="Account settings"
                subtitle="Change your password"
                icon="settings-outline"
                onPress={() => router.push('/(tabs)/profile/account-settings')}
              />
              <ListRow
                title="Notifications"
                subtitle="Alerts and sounds"
                icon="notifications-outline"
                onPress={() => router.push('/(tabs)/profile/notifications')}
              />
            </ListGroup>

            <SectionLabel style={{ marginTop: theme.spacing.lg }}>Support</SectionLabel>
            <ListGroup>
              <ListRow
                title="Chat support"
                subtitle="Message the station"
                icon="chatbubbles-outline"
                tint={theme.colors.primary}
                tintBg={theme.colors.primarySoft}
                onPress={() => router.push('/(tabs)/profile/support')}
              />
              <ListRow title="Help Center" icon="help-circle-outline" onPress={() => router.push('/(tabs)/profile/help')} />
              <ListRow title="Terms & Conditions" icon="document-text-outline" onPress={() => router.push('/legal/terms')} />
              <ListRow title="Privacy Policy" icon="shield-checkmark-outline" onPress={() => router.push('/legal/privacy')} />
            </ListGroup>

            <ListGroup style={{ marginTop: theme.spacing.lg }}>
              <ListRow
                title={loggingOut ? 'Logging out…' : 'Log out'}
                icon="log-out-outline"
                destructive
                onPress={loggingOut ? undefined : () => setLogoutModalOpen(true)}
              />
            </ListGroup>
          </>
        )}
      </KeyboardAwareScrollView>
    </Screen>
  );
}

type IonIconName = ComponentProps<typeof Ionicons>['name'];

function ProfileInfo({ icon, label, value }: { icon: IonIconName; label: string; value: string }) {
  return (
    <View style={{ flexDirection: 'row', gap: 10, alignItems: 'flex-start' }}>
      <View
        style={{
          width: 32,
          height: 32,
          borderRadius: 10,
          backgroundColor: 'rgba(0,116,240,0.08)',
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        <Ionicons name={icon} size={16} color={theme.colors.primary} />
      </View>
      <View style={{ flex: 1 }}>
        <Text variant="chip" style={{ color: theme.colors.muted }}>
          {label}
        </Text>
        <Text weight="semibold" style={{ marginTop: 1, lineHeight: 20 }}>
          {value}
        </Text>
      </View>
    </View>
  );
}

