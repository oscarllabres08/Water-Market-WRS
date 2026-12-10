import { useEffect, useState } from 'react';
import { ScrollView, Switch } from 'react-native';

import { useAuth } from '../../../providers/AuthProvider';
import { supabase } from '../../../lib/supabase';
import { Screen } from '../../../ui/components/Screen';
import { Text } from '../../../ui/components/Text';
import { InlineAlert } from '../../../ui/components/InlineAlert';
import { ListGroup, ListRow } from '../../../ui/components/ListGroup';
import { theme } from '../../../ui/theme';

export default function NotificationsSettingsScreen() {
  const { user } = useAuth();
  const [notifEnabled, setNotifEnabled] = useState(true);
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [saving, setSaving] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    if (!user) return;
    let alive = true;
    (async () => {
      const { data, error } = await supabase
        .from('profiles')
        .select('notifications_enabled,notification_sound_enabled')
        .eq('user_id', user.id)
        .maybeSingle();
      if (!alive) return;
      if (error) setErr(error.message);
      setNotifEnabled((data as any)?.notifications_enabled ?? true);
      setSoundEnabled((data as any)?.notification_sound_enabled ?? true);
    })();
    return () => {
      alive = false;
    };
  }, [user?.id]);

  async function updatePrefs(next: { notifications_enabled?: boolean; notification_sound_enabled?: boolean }) {
    if (!user) return;
    setSaving(true);
    setErr(null);
    const { error } = await supabase.from('profiles').update(next).eq('user_id', user.id);
    if (error) setErr(error.message);
    setSaving(false);
  }

  return (
    <Screen style={{ padding: 0 }} safeAreaEdges={['left', 'right']}>
      <ScrollView contentContainerStyle={{ padding: theme.spacing.md, paddingBottom: theme.spacing.xl }}>
        <Text variant="muted" style={{ marginBottom: 12, paddingHorizontal: 4 }}>
          Choose how WaterMarket tells you about your orders.
        </Text>
        <ListGroup>
          <ListRow
            icon="notifications-outline"
            title="Receive notifications"
            subtitle="Pop-up when your order status changes"
            right={
              <PrefSwitch
                value={notifEnabled}
                disabled={saving}
                onChange={(v) => {
                  setNotifEnabled(v);
                  if (!v) setSoundEnabled(false);
                  updatePrefs({ notifications_enabled: v, notification_sound_enabled: v ? soundEnabled : false });
                }}
              />
            }
          />
          <ListRow
            icon="volume-high-outline"
            title="Notification sound"
            subtitle={notifEnabled ? 'Play a sound for new alerts' : 'Turn on notifications first'}
            right={
              <PrefSwitch
                value={soundEnabled}
                disabled={!notifEnabled || saving}
                onChange={(v) => {
                  setSoundEnabled(v);
                  updatePrefs({ notification_sound_enabled: v });
                }}
              />
            }
          />
        </ListGroup>

        {err ? <InlineAlert message={err} style={{ marginTop: 12 }} /> : null}
      </ScrollView>
    </Screen>
  );
}

function PrefSwitch({ value, disabled, onChange }: { value: boolean; disabled?: boolean; onChange: (v: boolean) => void }) {
  return (
    <Switch
      value={value}
      disabled={disabled}
      onValueChange={onChange}
      trackColor={{ false: 'rgba(11,26,51,0.14)', true: 'rgba(0,116,240,0.4)' }}
      thumbColor={value ? theme.colors.primary : '#fff'}
    />
  );
}

