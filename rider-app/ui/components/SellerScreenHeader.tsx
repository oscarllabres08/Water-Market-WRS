import { PageHeader } from './PageHeader';
import { SellerNotificationsButton } from './SellerNotificationsButton';

export function SellerScreenHeader({
  title = 'WaterMarket',
  subtitle,
}: {
  title?: string;
  subtitle: string;
}) {
  if (title === 'WaterMarket') {
    return <PageHeader eyebrow="WaterMarket Rider" title={subtitle} right={<SellerNotificationsButton />} />;
  }
  return <PageHeader title={title} subtitle={subtitle} right={<SellerNotificationsButton />} />;
}
