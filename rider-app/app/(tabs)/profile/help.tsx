import { Linking, ScrollView, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';

import { Screen } from '../../../ui/components/Screen';
import { Text } from '../../../ui/components/Text';
import { ListGroup, ListRow } from '../../../ui/components/ListGroup';
import { SectionLabel } from '../../../ui/components/PageHeader';
import { theme } from '../../../ui/theme';

const SUPPORT_NAME = 'Oscar Jomer Llabres';
const SUPPORT_EMAIL = 'oscarllabres0@gmail.com';
const SUPPORT_PHONE = '+63 953 338 9238';

export default function HelpCenterScreen() {
  return (
    <Screen style={{ padding: 0 }} safeAreaEdges={['left', 'right']}>
      <ScrollView contentContainerStyle={{ padding: theme.spacing.md, paddingBottom: theme.spacing.xl }}>
        <View style={{ alignItems: 'center', paddingVertical: 12 }}>
          <View
            style={{
              width: 64,
              height: 64,
              borderRadius: 32,
              backgroundColor: theme.colors.primarySoft,
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <Ionicons name="help-buoy" size={30} color={theme.colors.primary} />
          </View>
          <Text variant="h2" style={{ marginTop: 12 }}>
            How can we help?
          </Text>
          <Text variant="muted" style={{ marginTop: 4, textAlign: 'center' }}>
            Reach developer support any time. Tap to call or email.
          </Text>
        </View>

        <SectionLabel style={{ marginTop: theme.spacing.md }}>Contact support</SectionLabel>
        <ListGroup>
          <ListRow icon="person-outline" title={SUPPORT_NAME} subtitle="Developer" />
          <ListRow
            icon="mail-outline"
            title="Email"
            subtitle={SUPPORT_EMAIL}
            onPress={() => void Linking.openURL(`mailto:${SUPPORT_EMAIL}`)}
          />
          <ListRow
            icon="call-outline"
            title="Call"
            subtitle={SUPPORT_PHONE}
            tint={theme.colors.successInk}
            tintBg={theme.colors.successSoft}
            onPress={() => void Linking.openURL(`tel:${SUPPORT_PHONE.replace(/\s+/g, '')}`)}
          />
        </ListGroup>
      </ScrollView>
    </Screen>
  );
}
