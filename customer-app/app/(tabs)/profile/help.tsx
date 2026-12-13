import { Linking, ScrollView, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';

import { Screen } from '../../../ui/components/Screen';
import { Text } from '../../../ui/components/Text';
import { ListGroup, ListRow } from '../../../ui/components/ListGroup';
import { SectionLabel } from '../../../ui/components/PageHeader';
import { theme } from '../../../ui/theme';

const STATION_NAME = 'WaterMarket';
const STATION_EMAIL = 'info@watermarket.ph';
const STATION_PHONE = '0920-627-1104';
const STATION_PHONE_HREF = 'tel:09206271104';
const STATION_ADDRESS = 'Ilang-Ilang Road, Andagao, Kalibo, Aklan';
const CONTACT_PAGE = 'https://watermarket.ph/contact';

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
            Reach the station any time. Tap to call, email, or open the contact page.
          </Text>
        </View>

        <SectionLabel style={{ marginTop: theme.spacing.md }}>Station</SectionLabel>
        <ListGroup>
          <ListRow icon="storefront-outline" title={STATION_NAME} subtitle="Water refilling station" />
          <ListRow
            icon="call-outline"
            title="Call"
            subtitle={STATION_PHONE}
            tint={theme.colors.successInk}
            tintBg={theme.colors.successSoft}
            onPress={() => void Linking.openURL(STATION_PHONE_HREF)}
          />
          <ListRow
            icon="mail-outline"
            title="Email"
            subtitle={STATION_EMAIL}
            onPress={() => void Linking.openURL(`mailto:${STATION_EMAIL}`)}
          />
          <ListRow
            icon="location-outline"
            title="Address"
            subtitle={STATION_ADDRESS}
            onPress={() =>
              void Linking.openURL(`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(STATION_ADDRESS)}`)
            }
          />
          <ListRow
            icon="globe-outline"
            title="Contact page"
            subtitle="watermarket.ph/contact"
            onPress={() => void Linking.openURL(CONTACT_PAGE)}
          />
        </ListGroup>
      </ScrollView>
    </Screen>
  );
}
