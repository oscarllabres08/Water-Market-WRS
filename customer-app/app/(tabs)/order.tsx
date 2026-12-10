import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Image,
  Modal,
  Pressable,
  RefreshControl,
  ScrollView,
  TextInput,
  useWindowDimensions,
  View,
} from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect } from '@react-navigation/native';
import { useRouter } from 'expo-router';

import { useAuth } from '../../providers/AuthProvider';
import { useNotifications } from '../../providers/NotificationsProvider';
import { supabase } from '../../lib/supabase';
import { uniqueRealtimeChannelName } from '../../lib/supabaseRealtime';
import { imageUploadPresets, prepareImageForUpload } from '../../lib/prepareImageForUpload';
import { readPreparedImageBytes } from '../../lib/readPreparedImageBytes';
import { KeyboardAwareScrollView } from '../../ui/components/KeyboardAwareScrollView';
import { Screen } from '../../ui/components/Screen';
import { Card } from '../../ui/components/Card';
import { Text } from '../../ui/components/Text';
import { Button } from '../../ui/components/Button';
import { GradientPressable, PrimaryGradient } from '../../ui/components/PrimaryGradient';
import { TextField } from '../../ui/components/TextField';
import { Skeleton } from '../../ui/components/Skeleton';
import { NotificationsMenu } from '../../ui/components/NotificationsMenu';
import { IconButton } from '../../ui/components/IconButton';
import { InlineAlert } from '../../ui/components/InlineAlert';
import { PageHeader } from '../../ui/components/PageHeader';
import { readCurrentAddress } from '../../lib/currentAddress';
import type { ProductCategory } from '../../lib/deliveryFee';
import { downloadRemoteImage } from '../../lib/downloadRemoteImage';
import { theme } from '../../ui/theme';

/** Order screen accents — aligned with Zoda logo theme */
const ORDER_BLUE = theme.colors.primary;
const ORDER_BLUE_SOFT = theme.colors.bgTint;

type Product = {
  id: string;
  seller_id: string;
  name: string;
  price: number;
  is_available: boolean;
  image_url: string | null;
  category?: ProductCategory | null;
  sale_unit?: 'pc' | 'case' | null;
};

type CartLine = { product: Product; qty: number };
type SortMode = 'default' | 'name' | 'price_asc' | 'price_desc';
type BrowseTab = 'water' | 'ice' | 'bottled_water' | 'other';

const BROWSE_TABS: {
  id: BrowseTab;
  label: string;
  icon: keyof typeof Ionicons.glyphMap;
  title: string;
  intro: string;
  subtitle: string;
  empty: string;
  search: string;
}[] = [
  {
    id: 'water',
    label: 'Water refill',
    icon: 'water',
    title: 'Water refill',
    intro: 'Filled gallons, delivered to you.',
    subtitle: 'Purified Drinking Water',
    empty: 'No water refills yet. Check Ice, Bottled water, or Others.',
    search: 'Search water refills',
  },
  {
    id: 'ice',
    label: 'Ice',
    icon: 'snow',
    title: 'Ice',
    intro: 'Ice tubes and blocks, delivered cold.',
    subtitle: 'Ice',
    empty: 'No ice products yet. Check back soon.',
    search: 'Search ice products',
  },
  {
    id: 'bottled_water',
    label: 'Bottled water',
    icon: 'water-outline',
    title: 'Bottled water',
    intro: 'Bottles and cases you can order for delivery.',
    subtitle: 'Bottled water',
    empty: 'No bottled water yet. Check back soon.',
    search: 'Search bottled water',
  },
  {
    id: 'other',
    label: 'Others',
    icon: 'bag-outline',
    title: 'Others',
    intro: 'Supplies, add-ons, and more. Water refills, ice, and bottled water have their own categories.',
    subtitle: 'Other product',
    empty: 'No other products yet. Water refills, ice, and bottled water are in their own categories.',
    search: 'Search other products',
  },
];

const TAB_COPY = Object.fromEntries(BROWSE_TABS.map((tab) => [tab.id, tab])) as Record<
  BrowseTab,
  (typeof BROWSE_TABS)[number]
>;

const PREVIEW_TABS: BrowseTab[] = ['ice', 'bottled_water', 'other'];

function browseTabOf(p: Product): BrowseTab {
  const category = p.category ?? 'water';
  if (category === 'ice') return 'ice';
  if (category === 'bottled_water') return 'bottled_water';
  if (category === 'other') return 'other';
  return 'water';
}

type CheckoutWallet = {
  provider: string;
  account_name: string | null;
  account_number: string | null;
  qr_image_path: string | null;
};

type PaymentMethod = 'cod' | 'gcash' | 'maya';

function checkoutLocationHintColor(message: string) {
  const m = message.toLowerCase();
  if (message.includes('Location added') || m.includes('saved') || m.includes('successfully')) return theme.colors.success;
  if (
    m.includes('you can still') ||
    m.includes('continue with your address') ||
    m.includes('website') ||
    m.includes('check signal')
  )
    return theme.colors.muted;
  return theme.colors.danger;
}

function formatMoney(amount: number) {
  return `₱${amount.toFixed(2)}`;
}

function priceLabel(product: Product) {
  const amount = formatMoney(product.price);
  if (product.category !== 'bottled_water') return amount;
  return `${amount} / ${product.sale_unit === 'case' ? 'case' : 'pc'}`;
}

function applySort(list: Product[], mode: SortMode): Product[] {
  const next = [...list];
  if (mode === 'name') next.sort((a, b) => a.name.localeCompare(b.name));
  else if (mode === 'price_asc') next.sort((a, b) => a.price - b.price);
  else if (mode === 'price_desc') next.sort((a, b) => b.price - a.price);
  return next;
}

function filterBySearch(list: Product[], query: string): Product[] {
  const q = query.trim().toLowerCase();
  if (!q) return list;
  return list.filter((p) => p.name.toLowerCase().includes(q));
}

const CARD_RAISE = {
  shadowColor: theme.shadow.ink,
  shadowOpacity: 0.07,
  shadowRadius: 14,
  shadowOffset: { width: 0, height: 6 },
  elevation: 3,
};

export default function OrderScreen() {
  const router = useRouter();
  const { user, loading: authLoading } = useAuth();
  const { unreadCount } = useNotifications();
  const { width } = useWindowDimensions();
  const isTablet = width >= 768;
  /** Keep payment QR readable but avoid horizontal overflow on narrow phones. */
  const paymentQrDisplaySize = useMemo(() => Math.min(190, Math.max(140, width - 72)), [width]);

  const [sellerId, setSellerId] = useState<string | null>(null);
  const [products, setProducts] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const [qtyById, setQtyById] = useState<Record<string, number>>({});
  const [browseTab, setBrowseTab] = useState<BrowseTab>('water');
  const [productSearch, setProductSearch] = useState('');
  const [sortMode, setSortMode] = useState<SortMode>('default');
  const [sortModalOpen, setSortModalOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [step, setStep] = useState<'menu' | 'checkout'>('menu');

  const [customerName, setCustomerName] = useState('');
  const [deliveryAddress, setDeliveryAddress] = useState('');
  const [contactNumber, setContactNumber] = useState('');
  const [coords, setCoords] = useState<{ latitude: number; longitude: number } | null>(null);
  const [locationMessage, setLocationMessage] = useState<string | null>(null);
  const [locating, setLocating] = useState(false);
  const [profileDefaults, setProfileDefaults] = useState<{
    display_name?: string | null;
    phone?: string | null;
    address?: string | null;
    latitude?: number | null;
    longitude?: number | null;
  } | null>(null);
  const [notes, setNotes] = useState('');
  const [placing, setPlacing] = useState(false);
  const [placedOrderId, setPlacedOrderId] = useState<string | null>(null);
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('cod');
  const [checkoutWallets, setCheckoutWallets] = useState<CheckoutWallet[]>([]);
  const [paymentReference, setPaymentReference] = useState('');
  const [paymentAmount, setPaymentAmount] = useState('');
  const [paymentProofUri, setPaymentProofUri] = useState<string | null>(null);
  const [proofModalOpen, setProofModalOpen] = useState(false);
  const [proofImageOpen, setProofImageOpen] = useState(false);
  const [gcashQrModalOpen, setGcashQrModalOpen] = useState(false);
  const [gcashQrDownloading, setGcashQrDownloading] = useState(false);
  const [gcashQrHint, setGcashQrHint] = useState<string | null>(null);
  const loadProductsRef = useRef<(opts?: { silent?: boolean }) => Promise<void>>(async () => {});

  const loadProducts = useCallback(
    async ({ silent }: { silent?: boolean } = {}) => {
      let seller = sellerId ? { user_id: sellerId } : null;
      if (!silent) setLoading(true);
      setErr(null);
      try {
        if (!seller?.user_id) {
          // Products + orders use the workspace owner's user_id (rider-app `businessId`).
          // Picking any `role=seller` row can return staff and yields zero products + wrong notify recipient.
          const { data: ownerRow, error: ownerErr } = await supabase
            .from('profiles')
            .select('user_id')
            .eq('role', 'seller')
            .eq('seller_team_role', 'owner')
            .order('created_at', { ascending: true })
            .limit(1)
            .maybeSingle();
          if (ownerErr) throw ownerErr;
          let resolved = ownerRow?.user_id ?? null;
          if (!resolved) {
            const { data: fallbackRow, error: fallbackErr } = await supabase
              .from('profiles')
              .select('user_id')
              .eq('role', 'seller')
              .order('created_at', { ascending: true })
              .limit(1)
              .maybeSingle();
            if (fallbackErr) throw fallbackErr;
            resolved = fallbackRow?.user_id ?? null;
          }
          if (!resolved) throw new Error('No seller configured yet.');
          seller = { user_id: resolved };
          setSellerId(resolved);
        }

        const { data: prod, error: prodErr } = await supabase
          .from('products')
          .select('id,seller_id,name,price,is_available,image_url,category,sale_unit')
          .eq('seller_id', seller.user_id)
          .order('sort_order', { ascending: true })
          .order('created_at', { ascending: true });
        if (prodErr) throw prodErr;
        setProducts((prod ?? []) as Product[]);
      } catch (e) {
        const msg = e instanceof Error ? e.message : 'Failed to load products';
        setErr(msg);
      } finally {
        if (!silent) setLoading(false);
      }
    },
    [sellerId]
  );

  loadProductsRef.current = loadProducts;

  useEffect(() => {
    loadProducts();
  }, [loadProducts]);

  useFocusEffect(
    useCallback(() => {
      loadProducts({ silent: true });
      const interval = setInterval(() => {
        loadProducts({ silent: true });
      }, 2000);
      return () => clearInterval(interval);
    }, [loadProducts])
  );

  useEffect(() => {
    if (!sellerId) return;
    const channel = supabase
      .channel(uniqueRealtimeChannelName(`customer-products-${sellerId}`))
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'products', filter: `seller_id=eq.${sellerId}` },
        () => void loadProductsRef.current({ silent: true })
      )
      .subscribe();
    return () => {
      void supabase.removeChannel(channel);
    };
  }, [sellerId]);

  useEffect(() => {
    if (authLoading) return;
    const userId = user?.id;
    if (!userId) return;
    let alive = true;
    async function loadProfile() {
      const [{ data }, { data: lastOrder }] = await Promise.all([
        supabase
          .from('profiles')
          .select('display_name,phone,address,latitude,longitude')
          .eq('user_id', userId)
          .maybeSingle(),
        supabase
          .from('orders')
          .select('contact_number,delivery_address,latitude,longitude')
          .eq('customer_id', userId)
          .order('created_at', { ascending: false })
          .limit(1)
          .maybeSingle(),
      ]);
      if (!alive) return;
      const phone = (data?.phone ?? '').trim() || (lastOrder?.contact_number ?? '').trim();
      const addr = (data?.address ?? '').trim() || (lastOrder?.delivery_address ?? '').trim();
      const lat = typeof data?.latitude === 'number' ? data.latitude : lastOrder?.latitude;
      const lng = typeof data?.longitude === 'number' ? data.longitude : lastOrder?.longitude;
      const defaults = {
        display_name: data?.display_name ?? null,
        phone: phone || null,
        address: addr || null,
        latitude: typeof lat === 'number' && Number.isFinite(lat) ? lat : null,
        longitude: typeof lng === 'number' && Number.isFinite(lng) ? lng : null,
      };
      setProfileDefaults(defaults);
      const name = (defaults.display_name ?? '').trim();
      setCustomerName((prev) => (prev.trim() ? prev : name));
      setContactNumber((prev) => (prev.trim() ? prev : phone));
      setDeliveryAddress((prev) => (prev.trim() ? prev : addr));
    }
    loadProfile();
    return () => {
      alive = false;
    };
  }, [user, authLoading]);

  // Prefill checkout from profile only when fields are still empty — never overwrite what the customer typed
  // (e.g. profile says San Juan but they enter San Vicente for this order; seller must see San Vicente).
  useEffect(() => {
    if (step !== 'checkout') return;
    const name = (profileDefaults?.display_name ?? '').trim();
    const phone = (profileDefaults?.phone ?? '').trim();
    const addr = (profileDefaults?.address ?? '').trim();
    setCustomerName((prev) => (prev.trim() ? prev : name));
    setContactNumber((prev) => (prev.trim() ? prev : phone));
    setDeliveryAddress((prev) => (prev.trim() ? prev : addr));
  }, [step, profileDefaults]);

  useEffect(() => {
    if (step !== 'checkout' || coords) return;
    const lat = profileDefaults?.latitude;
    const lng = profileDefaults?.longitude;
    if (typeof lat === 'number' && typeof lng === 'number' && Number.isFinite(lat) && Number.isFinite(lng)) {
      setCoords({ latitude: lat, longitude: lng });
    }
  }, [step, profileDefaults, coords]);

  useEffect(() => {
    if (step !== 'checkout' || !sellerId) {
      setCheckoutWallets([]);
      return;
    }
    let cancelled = false;
    (async () => {
      const { data, error: rpcErr } = await supabase.rpc('get_seller_payment_wallets', { p_seller_id: sellerId });
      if (cancelled) return;
      if (rpcErr) {
        setCheckoutWallets([]);
        return;
      }
      const raw = data as unknown;
      let arr: CheckoutWallet[] = [];
      if (Array.isArray(raw)) arr = raw as CheckoutWallet[];
      else if (raw && typeof raw === 'object') arr = Object.values(raw) as CheckoutWallet[];
      setCheckoutWallets(arr);
    })();
    return () => {
      cancelled = true;
    };
  }, [step, sellerId]);

  useEffect(() => {
    const allow = new Set<PaymentMethod>(['cod', 'gcash']);
    for (const w of checkoutWallets) {
      if (w.provider === 'Maya') allow.add('maya');
    }
    setPaymentMethod((prev) => (allow.has(prev) ? prev : 'cod'));
  }, [checkoutWallets]);

  function publicImageUrl(pathOrUrl?: string | null) {
    if (!pathOrUrl) return null;
    if (pathOrUrl.startsWith('http')) return pathOrUrl;
    const { data } = supabase.storage.from('wrs-assets').getPublicUrl(pathOrUrl);
    return data.publicUrl;
  }

  async function pickPaymentProof() {
    setErr(null);
    try {
      const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!perm.granted) {
        setErr('Media library permission denied.');
        return;
      }
      const res = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images'],
        allowsEditing: true,
        quality: 0.85,
      });
      if (res.canceled) return;
      const asset = res.assets?.[0];
      if (!asset?.uri) return;
      setPaymentProofUri(asset.uri);
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Could not pick image.');
    }
  }

  async function uploadPaymentProofOrThrow(userId: string, localUri: string) {
    const prepared = await prepareImageForUpload(localUri, imageUploadPresets.proof);
    const objectPath = `payment-proofs/${userId}/${Date.now()}-${Math.random().toString(16).slice(2)}.jpg`;
    const bytes = await readPreparedImageBytes(prepared);
    const { error: upErr } = await supabase.storage.from('wrs-assets').upload(objectPath, bytes, {
      upsert: true,
      contentType: prepared.contentType,
    });
    if (upErr) throw new Error(upErr.message);
    return objectPath;
  }

  const cart = useMemo<CartLine[]>(() => {
    const lines: CartLine[] = [];
    for (const p of products) {
      const q = qtyById[p.id] ?? 0;
      if (q > 0) lines.push({ product: p, qty: q });
    }
    return lines;
  }, [products, qtyById]);

  const cartCount = useMemo(() => cart.reduce((n, l) => n + l.qty, 0), [cart]);

  const subtotal = useMemo(() => cart.reduce((sum, l) => sum + l.product.price * l.qty, 0), [cart]);
  const total = subtotal;

  const gcashWallet = useMemo(() => checkoutWallets.find((w) => w.provider === 'GCash'), [checkoutWallets]);
  const mayaWallet = useMemo(() => checkoutWallets.find((w) => w.provider === 'Maya'), [checkoutWallets]);
  const gcashQrUrl = useMemo(
    () => (gcashWallet?.qr_image_path ? publicImageUrl(gcashWallet.qr_image_path) : null),
    [gcashWallet?.qr_image_path]
  );

  async function downloadGcashQr() {
    if (!gcashQrUrl) return;
    setGcashQrDownloading(true);
    setGcashQrHint(null);
    const result = await downloadRemoteImage(gcashQrUrl, 'gcash-qr.jpg');
    setGcashQrDownloading(false);
    setGcashQrHint(result.message);
    if (!result.ok) setErr(result.message);
  }

  const productsByTab = useMemo(() => {
    const groups: Record<BrowseTab, Product[]> = { water: [], ice: [], bottled_water: [], other: [] };
    for (const p of products) groups[browseTabOf(p)].push(p);
    for (const key of Object.keys(groups) as BrowseTab[]) {
      groups[key] = filterBySearch(applySort(groups[key], sortMode), productSearch);
    }
    return groups;
  }, [products, sortMode, productSearch]);

  const waterProducts = productsByTab.water;

  const productSearchActive = productSearch.trim().length > 0;

  useEffect(() => {
    setQtyById((prev) => {
      let changed = false;
      const next: Record<string, number> = { ...prev };
      for (const [productId, qty] of Object.entries(prev)) {
        if (qty <= 0) continue;
        const p = products.find((x) => x.id === productId);
        if (!p || !p.is_available) {
          delete next[productId];
          changed = true;
        }
      }
      return changed ? next : prev;
    });
  }, [products]);

  function bump(productId: string, delta: number) {
    setQtyById((prev) => {
      const next = { ...prev };
      const current = next[productId] ?? 0;
      const v = Math.max(0, current + delta);
      if (v === 0) delete next[productId];
      else next[productId] = v;
      return next;
    });
  }

  async function placeOrder() {
    setPlacedOrderId(null);
    setErr(null);
    if (authLoading) return;
    if (!user) {
      setErr('Please login to place an order.');
      return;
    }
    if (!sellerId) {
      setErr('Seller is not configured yet.');
      return;
    }
    if (cart.length === 0) {
      setErr('Please add at least 1 product.');
      return;
    }
    if (!customerName.trim() || !contactNumber.trim()) {
      setErr('Please fill Name and Contact number.');
      return;
    }
    if (!deliveryAddress.trim()) {
      setErr('Enter your address, or tap Use Current Location, before placing the order.');
      return;
    }

    const allowedPay = new Set<PaymentMethod>(['cod', 'gcash']);
    for (const w of checkoutWallets) {
      if (w.provider === 'Maya') allowedPay.add('maya');
    }
    if (!allowedPay.has(paymentMethod)) {
      setErr('Choose a valid payment method.');
      return;
    }

    if (paymentMethod === 'gcash') {
      if (!paymentProofUri) {
        setErr('Please upload your GCash payment screenshot.');
        return;
      }
      const amount = Number.parseFloat(paymentAmount.replace(/,/g, ''));
      if (!paymentAmount.trim() || Number.isNaN(amount) || amount <= 0) {
        setErr('Please enter the amount you paid via GCash.');
        return;
      }
    }

    if (paymentMethod === 'maya') {
      if (!paymentReference.trim()) {
        setErr('Please enter your payment reference number.');
        return;
      }
      if (!paymentProofUri) {
        setErr(null);
        setProofModalOpen(true);
        return;
      }
    }

    setPlacing(true);
    try {
      const savedPhone = contactNumber.trim();
      const savedAddress = deliveryAddress.trim();
      const savedLat = coords?.latitude ?? profileDefaults?.latitude ?? null;
      const savedLng = coords?.longitude ?? profileDefaults?.longitude ?? null;
      const { data: savedProfile, error: profileErr } = await supabase
        .from('profiles')
        .update({
          phone: savedPhone,
          address: savedAddress,
          latitude: savedLat,
          longitude: savedLng,
        })
        .eq('user_id', user.id)
        .select('phone,address')
        .maybeSingle();
      if (profileErr) throw profileErr;
      if (!savedProfile) throw new Error('Could not save your contact number and address to your profile.');

      const proofPath =
        paymentMethod === 'gcash' || paymentMethod === 'maya'
          ? await uploadPaymentProofOrThrow(user.id, paymentProofUri!)
          : null;
      const { data: order, error: orderErr } = await supabase
        .from('orders')
        .insert({
          customer_id: user.id,
          seller_id: sellerId,
          customer_name: customerName.trim(),
          delivery_address: deliveryAddress.trim(),
          contact_number: savedPhone,
          latitude: savedLat,
          longitude: savedLng,
          delivery_fee: 0,
          delivery_distance_meters: null,
          notes: notes.trim() ? notes.trim() : null,
          status: 'pending',
          payment_method: paymentMethod,
          payment_due_date: null,
          credit_note: null,
          payment_settled: false,
          payment_reference:
            paymentMethod === 'gcash'
              ? paymentAmount.trim()
              : paymentMethod === 'maya'
                ? paymentReference.trim()
                : null,
          payment_proof_path: paymentMethod === 'gcash' || paymentMethod === 'maya' ? proofPath : null,
        })
        .select('id')
        .single();
      if (orderErr) throw orderErr;

      const rows = cart.map((l) => ({
        order_id: order.id,
        product_id: l.product.id,
        product_name: l.product.name,
        unit_price: l.product.price,
        quantity: l.qty,
      }));
      const { error: itemsErr } = await supabase.from('order_items').insert(rows);
      if (itemsErr) throw itemsErr;

      setProfileDefaults((prev) => ({
        ...(prev ?? {}),
        phone: savedPhone,
        address: savedAddress,
        latitude: savedLat,
        longitude: savedLng,
      }));
      setQtyById({});
      setCustomerName((profileDefaults?.display_name ?? '').trim());
      setDeliveryAddress(savedAddress);
      setContactNumber(savedPhone);
      setCoords(
        typeof savedLat === 'number' && typeof savedLng === 'number'
          ? { latitude: savedLat, longitude: savedLng }
          : null
      );
      setLocationMessage(null);
      setNotes('');
      setPaymentReference('');
      setPaymentAmount('');
      setPaymentProofUri(null);
      setPlacedOrderId(order.id);
      setStep('menu');
    } catch (e) {
      const msg = e instanceof Error ? e.message : 'Failed to place order';
      setErr(msg);
    } finally {
      setPlacing(false);
    }
  }

  async function useCurrentLocation() {
    if (locating) return;
    setLocationMessage(null);
    setLocating(true);
    try {
      const result = await readCurrentAddress();
      if (!result.ok) {
        setLocationMessage(result.error);
        return;
      }
      setCoords({ latitude: result.latitude, longitude: result.longitude });
      setDeliveryAddress(result.address);
      if (user) {
        const { error } = await supabase
          .from('profiles')
          .update({
            address: result.address,
            latitude: result.latitude,
            longitude: result.longitude,
          })
          .eq('user_id', user.id);
        if (error) {
          setLocationMessage(error.message);
          return;
        }
        setProfileDefaults((prev) => ({
          ...(prev ?? {}),
          address: result.address,
          latitude: result.latitude,
          longitude: result.longitude,
        }));
      }
      setLocationMessage('Address saved to your profile.');
    } finally {
      setLocating(false);
    }
  }

  function closeOrderSuccessModal() {
    setPlacedOrderId(null);
  }

  function goToMyOrders() {
    setPlacedOrderId(null);
    router.push('/(tabs)/profile/orders');
  }

  const scrollBottomPad =
    step === 'menu' && cart.length > 0 ? 120 : step === 'checkout' ? 80 : theme.spacing.xl;

  return (
    <Screen style={{ padding: 0 }} enter>
      <NotificationsMenu visible={notifOpen} onClose={() => setNotifOpen(false)} />

      <Modal visible={proofModalOpen} transparent animationType="fade" onRequestClose={() => setProofModalOpen(false)}>
        <Pressable
          onPress={() => setProofModalOpen(false)}
          style={{ flex: 1, backgroundColor: 'rgba(11,27,58,0.55)', justifyContent: 'center', padding: theme.spacing.md }}
        >
          <Pressable onPress={() => {}} style={{ width: '100%', maxWidth: 420, alignSelf: 'center' }}>
            <View
              style={{
                borderRadius: 18,
                backgroundColor: '#FFFFFF',
                borderWidth: 1,
                borderColor: theme.colors.border,
                padding: 16,
                ...CARD_RAISE,
              }}
            >
              <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, flex: 1 }}>
                  <View
                    style={{
                      width: 44,
                      height: 44,
                      borderRadius: 16,
                      backgroundColor: 'rgba(0,86,210,0.10)',
                      borderWidth: 1,
                      borderColor: 'rgba(0,86,210,0.18)',
                      alignItems: 'center',
                      justifyContent: 'center',
                    }}
                  >
                    <Ionicons name="cloud-upload-outline" size={22} color={ORDER_BLUE} />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text weight="extrabold" style={{ fontSize: 16 }}>
                      Payment proof required
                    </Text>
                    <Text variant="muted" style={{ marginTop: 3, lineHeight: 18 }}>
                      Please upload a screenshot of your GCash/Maya payment before placing the order.
                    </Text>
                  </View>
                </View>
                <Pressable onPress={() => setProofModalOpen(false)} hitSlop={12}>
                  <Ionicons name="close" size={22} color={theme.colors.muted} />
                </Pressable>
              </View>

              <View style={{ marginTop: 14, flexDirection: 'row', gap: 10 }}>
                <View style={{ flex: 1 }}>
                  <Button variant="ghost" title="Cancel" onPress={() => setProofModalOpen(false)} />
                </View>
                <View style={{ flex: 1 }}>
                  <Button
                    title="Upload proof"
                    leadingIcon={<Ionicons name="cloud-upload-outline" size={20} color="#FFFFFF" />}
                    onPress={() => {
                      setProofModalOpen(false);
                      void pickPaymentProof();
                    }}
                  />
                </View>
              </View>
            </View>
          </Pressable>
        </Pressable>
      </Modal>

      <Modal visible={proofImageOpen} transparent animationType="fade" onRequestClose={() => setProofImageOpen(false)}>
        <Pressable
          onPress={() => setProofImageOpen(false)}
          style={{ flex: 1, backgroundColor: 'rgba(11,27,58,0.55)', justifyContent: 'center', padding: theme.spacing.md }}
        >
          <Pressable onPress={() => {}} style={{ width: '100%', maxWidth: 420, alignSelf: 'center' }}>
            <View
              style={{
                borderRadius: 18,
                backgroundColor: '#FFFFFF',
                borderWidth: 1,
                borderColor: theme.colors.border,
                padding: 12,
                ...CARD_RAISE,
              }}
            >
              <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
                <Text weight="extrabold" style={{ fontSize: 16, flex: 1 }}>
                  Payment proof
                </Text>
                <Pressable onPress={() => setProofImageOpen(false)} hitSlop={12}>
                  <Ionicons name="close" size={22} color={theme.colors.muted} />
                </Pressable>
              </View>
              {paymentProofUri ? (
                <Image
                  source={{ uri: paymentProofUri }}
                  style={{
                    marginTop: 10,
                    width: '100%',
                    height: 360,
                    borderRadius: 14,
                    backgroundColor: '#fff',
                    borderWidth: 1,
                    borderColor: theme.colors.border,
                  }}
                  resizeMode="contain"
                />
              ) : (
                <View
                  style={{
                    marginTop: 10,
                    height: 220,
                    borderRadius: 14,
                    borderWidth: 1,
                    borderColor: theme.colors.border,
                    backgroundColor: 'rgba(11,27,58,0.03)',
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  <Ionicons name="image-outline" size={26} color={theme.colors.muted} />
                  <Text variant="muted" style={{ marginTop: 8 }}>
                    No proof uploaded
                  </Text>
                </View>
              )}
            </View>
          </Pressable>
        </Pressable>
      </Modal>

      <Modal visible={gcashQrModalOpen} transparent animationType="fade" onRequestClose={() => setGcashQrModalOpen(false)}>
        <Pressable
          onPress={() => setGcashQrModalOpen(false)}
          style={{ flex: 1, backgroundColor: 'rgba(11,27,58,0.55)', justifyContent: 'center', padding: theme.spacing.md }}
        >
          <Pressable onPress={() => {}} style={{ width: '100%', maxWidth: 420, alignSelf: 'center' }}>
            <View
              style={{
                borderRadius: 18,
                backgroundColor: '#FFFFFF',
                borderWidth: 1,
                borderColor: theme.colors.border,
                padding: 12,
                ...CARD_RAISE,
              }}
            >
              <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
                <Text weight="extrabold" style={{ fontSize: 16, flex: 1 }}>
                  GCash QR code
                </Text>
                <Pressable onPress={() => setGcashQrModalOpen(false)} hitSlop={12}>
                  <Ionicons name="close" size={22} color={theme.colors.muted} />
                </Pressable>
              </View>
              {gcashQrUrl ? (
                <Image
                  source={{ uri: gcashQrUrl }}
                  style={{
                    marginTop: 10,
                    width: '100%',
                    height: 360,
                    borderRadius: 14,
                    backgroundColor: '#fff',
                    borderWidth: 1,
                    borderColor: theme.colors.border,
                  }}
                  resizeMode="contain"
                />
              ) : null}
              {gcashQrHint ? (
                <Text variant="muted" style={{ marginTop: 10, fontSize: 12, lineHeight: 17, textAlign: 'center' }}>
                  {gcashQrHint}
                </Text>
              ) : null}
              <View style={{ marginTop: 12, gap: 8 }}>
                <Button
                  title={gcashQrDownloading ? 'Saving…' : 'Download QR code'}
                  leadingIcon={<Ionicons name="download-outline" size={20} color={theme.colors.onPrimary} />}
                  disabled={!gcashQrUrl || gcashQrDownloading}
                  onPress={() => void downloadGcashQr()}
                />
                <Button variant="ghost" title="Close" onPress={() => setGcashQrModalOpen(false)} />
              </View>
            </View>
          </Pressable>
        </Pressable>
      </Modal>

      <Modal visible={sortModalOpen} transparent animationType="fade" onRequestClose={() => setSortModalOpen(false)}>
        <Pressable
          onPress={() => setSortModalOpen(false)}
          style={{ flex: 1, backgroundColor: 'rgba(11,27,58,0.45)', justifyContent: 'flex-end', padding: theme.spacing.md }}
        >
          <Pressable onPress={() => {}} style={{ borderRadius: 20, backgroundColor: '#fff', overflow: 'hidden', borderWidth: 1, borderColor: theme.colors.border }}>
            <Text variant="h2" weight="extrabold" style={{ padding: 16, borderBottomWidth: 1, borderBottomColor: theme.colors.border }}>
              Sort products
            </Text>
            {(
              [
                { key: 'default' as SortMode, label: 'Default (store order)' },
                { key: 'name' as SortMode, label: 'Name A–Z' },
                { key: 'price_asc' as SortMode, label: 'Price · Low to high' },
                { key: 'price_desc' as SortMode, label: 'Price · High to low' },
              ] as const
            ).map((opt, i, arr) => (
              <Pressable
                key={opt.key}
                onPress={() => {
                  setSortMode(opt.key);
                  setSortModalOpen(false);
                }}
                style={{
                  paddingVertical: 14,
                  paddingHorizontal: 16,
                  borderBottomWidth: i < arr.length - 1 ? 1 : 0,
                  borderBottomColor: theme.colors.border,
                  backgroundColor: sortMode === opt.key ? ORDER_BLUE_SOFT : '#fff',
                }}
              >
                <Text weight="extrabold" style={{ color: sortMode === opt.key ? ORDER_BLUE : theme.colors.text }}>
                  {opt.label}
                </Text>
              </Pressable>
            ))}
          </Pressable>
        </Pressable>
      </Modal>

      <Modal visible={!!placedOrderId} transparent animationType="fade" onRequestClose={closeOrderSuccessModal}>
        <Pressable
          onPress={closeOrderSuccessModal}
          style={{
            flex: 1,
            backgroundColor: 'rgba(0,0,0,0.35)',
            justifyContent: 'center',
            padding: theme.spacing.md,
          }}
        >
          <Pressable
            onPress={() => {}}
            style={{
              borderRadius: theme.radius.xl,
              backgroundColor: theme.colors.card,
              borderWidth: 1,
              borderColor: theme.colors.border,
              padding: theme.spacing.lg,
              ...theme.shadow.card,
            }}
          >
            <View style={{ alignItems: 'center', marginBottom: theme.spacing.sm }}>
              <View
                style={{
                  width: 56,
                  height: 56,
                  borderRadius: 28,
                  backgroundColor: 'rgba(34,197,94,0.12)',
                  alignItems: 'center',
                  justifyContent: 'center',
                  marginBottom: theme.spacing.md,
                }}
              >
                <Ionicons name="checkmark-circle" size={32} color={theme.colors.success} />
              </View>
              <Text variant="h2" weight="extrabold" style={{ textAlign: 'center' }}>
                Order placed
              </Text>
              <Text variant="muted" style={{ textAlign: 'center', marginTop: 8 }}>
                Your order was sent to the seller. You can track it anytime under My orders.
              </Text>
              {placedOrderId ? (
                <Text variant="muted" weight="bold" style={{ textAlign: 'center', marginTop: 10 }}>
                  Order ID #{placedOrderId.slice(0, 8)}
                </Text>
              ) : null}
            </View>
            <Button title="View order" onPress={goToMyOrders} />
            <View style={{ height: theme.spacing.sm }} />
            <Button variant="ghost" title="Close" onPress={closeOrderSuccessModal} />
          </Pressable>
        </Pressable>
      </Modal>

      <View style={{ flex: 1 }}>
        <KeyboardAwareScrollView
          offset={72}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={async () => {
                setRefreshing(true);
                await loadProducts();
                setRefreshing(false);
              }}
            />
          }
          contentContainerStyle={{
            paddingHorizontal: theme.spacing.md,
            paddingTop: theme.spacing.md,
            paddingBottom: scrollBottomPad + 120,
          }}
        >
          {step === 'checkout' ? (
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, marginBottom: theme.spacing.md }}>
              <IconButton icon="arrow-back" accessibilityLabel="Back to menu" onPress={() => setStep('menu')} />
              <View style={{ flex: 1 }}>
                <Text variant="caption" weight="bold" style={{ color: theme.colors.primary, letterSpacing: 0.6, textTransform: 'uppercase' }}>
                  Review your order
                </Text>
                <Text variant="h1">Checkout</Text>
              </View>
            </View>
          ) : (
            <PageHeader
              title="Order"
              subtitle="What would you like to order today?"
              style={{ marginBottom: theme.spacing.md }}
              right={
                <IconButton icon="notifications-outline" accessibilityLabel="Notifications" badge={unreadCount} onPress={() => setNotifOpen(true)} />
              }
            />
          )}

          {step === 'menu' && !loading && !err ? (
            <View style={{ gap: 12, marginBottom: theme.spacing.lg }}>
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                nestedScrollEnabled
                style={{ flexGrow: 0, marginHorizontal: -theme.spacing.md }}
                contentContainerStyle={{
                  flexDirection: 'row',
                  gap: 10,
                  paddingHorizontal: theme.spacing.md,
                }}
              >
                {BROWSE_TABS.map((tab) => (
                  <CategoryPill
                    key={tab.id}
                    label={tab.label}
                    icon={tab.icon}
                    active={browseTab === tab.id}
                    onPress={() => setBrowseTab(tab.id)}
                  />
                ))}
              </ScrollView>
              <View
                style={{
                  backgroundColor: '#FFFFFF',
                  borderWidth: 1,
                  borderColor: theme.colors.border,
                  borderRadius: theme.radius.md,
                  paddingHorizontal: 14,
                  minHeight: 50,
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: 10,
                  ...theme.shadow.card,
                }}
              >
                <Ionicons name="search-outline" size={18} color={theme.colors.subtle} />
                <TextInput
                  value={productSearch}
                  onChangeText={setProductSearch}
                  placeholder={TAB_COPY[browseTab].search}
                  placeholderTextColor={theme.colors.subtle}
                  style={{ flex: 1, paddingVertical: 12, color: theme.colors.text, fontFamily: theme.font.regular, fontSize: 15, outlineStyle: 'none' } as any}
                  autoCorrect={false}
                  autoCapitalize="none"
                  returnKeyType="search"
                />
                {productSearch ? (
                  <Pressable
                    onPress={() => setProductSearch('')}
                    style={{
                      width: 32,
                      height: 32,
                      borderRadius: 12,
                      backgroundColor: 'rgba(0,114,240,0.08)',
                      borderWidth: 1,
                      borderColor: 'rgba(0,114,240,0.12)',
                      alignItems: 'center',
                      justifyContent: 'center',
                    }}
                  >
                    <Ionicons name="close" size={16} color={ORDER_BLUE} />
                  </Pressable>
                ) : null}
              </View>
            </View>
          ) : null}

          {loading ? (
            <View style={{ marginTop: 4 }}>
              <View style={{ gap: 10 }}>
                <Skeleton height={14} width="46%" radius={10} />
                <Skeleton height={12} width="74%" radius={10} />
                <View style={{ flexDirection: 'row', gap: 10, marginTop: 6 }}>
                  <Skeleton height={96} width={96} radius={16} />
                  <View style={{ flex: 1, gap: 10 }}>
                    <Skeleton height={14} width="64%" radius={10} />
                    <Skeleton height={12} width="52%" radius={10} />
                    <Skeleton height={12} width="40%" radius={10} />
                  </View>
                </View>
              </View>
            </View>
          ) : err ? (
            <InlineAlert
              title="Couldn't load products"
              message={err}
              style={{ marginTop: 4 }}
              action={<Button size="sm" variant="ghost" title="Try again" onPress={() => void loadProducts()} style={{ alignSelf: 'flex-start' }} />}
            />
          ) : null}

          {!loading && !err ? (
            <>
              {step === 'menu' ? (
                <>
                  {browseTab === 'water' ? (
                    <>
                      <View style={{ flexDirection: 'row', alignItems: 'center', marginBottom: 12 }}>
                        <View style={{ flex: 1 }}>
                          <Text style={{ fontSize: 17, fontFamily: theme.font.extrabold, color: theme.colors.text }}>{TAB_COPY.water.title}</Text>
                          <Text style={{ fontSize: 13, fontFamily: theme.font.semibold, color: theme.colors.muted, marginTop: 2 }}>
                            {TAB_COPY.water.intro}
                          </Text>
                        </View>
                        <Pressable
                          onPress={() => setSortModalOpen(true)}
                          style={{
                            flexDirection: 'row',
                            alignItems: 'center',
                            gap: 6,
                            paddingVertical: 8,
                            paddingHorizontal: 12,
                            borderRadius: 12,
                            backgroundColor: ORDER_BLUE_SOFT,
                            borderWidth: 1,
                            borderColor: 'rgba(0,86,210,0.2)',
                          }}
                        >
                          <Ionicons name="swap-vertical-outline" size={16} color={ORDER_BLUE} />
                          <Text weight="extrabold" style={{ fontSize: 12, color: ORDER_BLUE }}>
                            Sort
                          </Text>
                        </Pressable>
                      </View>

                      {waterProducts.length === 0 ? (
                        <Text variant="muted" style={{ marginBottom: 16 }}>
                          {productSearchActive
                            ? `No water refills match "${productSearch.trim()}".`
                            : products.length === 0
                              ? 'No products yet. The store may still be setting up catalog items, or products are marked unavailable.'
                              : TAB_COPY.water.empty}
                        </Text>
                      ) : (
                        <View style={{ gap: 14 }}>
                          {waterProducts.map((p) => (
                            <WaterProductCard
                              key={p.id}
                              product={p}
                              qty={qtyById[p.id] ?? 0}
                              imageUri={publicImageUrl(p.image_url)}
                              onBump={(d) => bump(p.id, d)}
                            />
                          ))}
                        </View>
                      )}

                      {!productSearchActive
                        ? PREVIEW_TABS.map((tab) =>
                            productsByTab[tab].length > 0 ? (
                              <View key={tab} style={{ marginTop: theme.spacing.xl }}>
                                <View style={{ flexDirection: 'row', alignItems: 'center', marginBottom: 12 }}>
                                  <Text style={{ flex: 1, fontSize: 17, fontFamily: theme.font.extrabold, color: theme.colors.text }}>
                                    {TAB_COPY[tab].title}
                                  </Text>
                                  <Pressable onPress={() => setBrowseTab(tab)} hitSlop={8}>
                                    <Text weight="extrabold" style={{ fontSize: 14, color: ORDER_BLUE }}>
                                      View all ›
                                    </Text>
                                  </Pressable>
                                </View>
                                <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 12, paddingRight: 8 }}>
                                  {productsByTab[tab].map((p) => (
                                    <OtherProductTile
                                      key={p.id}
                                      product={p}
                                      qty={qtyById[p.id] ?? 0}
                                      imageUri={publicImageUrl(p.image_url)}
                                      onBump={(d) => bump(p.id, d)}
                                    />
                                  ))}
                                </ScrollView>
                              </View>
                            ) : null
                          )
                        : null}
                    </>
                  ) : (
                    <>
                      <View style={{ flexDirection: 'row', alignItems: 'center', marginBottom: 12 }}>
                        <View style={{ flex: 1 }}>
                          <Text style={{ fontSize: 17, fontFamily: theme.font.extrabold, color: theme.colors.text }}>
                            {TAB_COPY[browseTab].title}
                          </Text>
                          <Text style={{ fontSize: 13, fontFamily: theme.font.semibold, color: theme.colors.muted, marginTop: 2 }}>
                            {TAB_COPY[browseTab].intro}
                          </Text>
                        </View>
                        <Pressable
                          onPress={() => setSortModalOpen(true)}
                          style={{
                            flexDirection: 'row',
                            alignItems: 'center',
                            gap: 6,
                            paddingVertical: 8,
                            paddingHorizontal: 12,
                            borderRadius: 12,
                            backgroundColor: ORDER_BLUE_SOFT,
                            borderWidth: 1,
                            borderColor: 'rgba(0,86,210,0.2)',
                          }}
                        >
                          <Ionicons name="swap-vertical-outline" size={16} color={ORDER_BLUE} />
                          <Text weight="extrabold" style={{ fontSize: 12, color: ORDER_BLUE }}>
                            Sort
                          </Text>
                        </Pressable>
                      </View>

                      {productsByTab[browseTab].length === 0 ? (
                        <Text variant="muted">
                          {productSearchActive
                            ? `No ${TAB_COPY[browseTab].title.toLowerCase()} products match "${productSearch.trim()}".`
                            : TAB_COPY[browseTab].empty}
                        </Text>
                      ) : (
                        <View style={{ gap: 14 }}>
                          {productsByTab[browseTab].map((p) => (
                            <WaterProductCard
                              key={p.id}
                              product={p}
                              qty={qtyById[p.id] ?? 0}
                              imageUri={publicImageUrl(p.image_url)}
                              onBump={(d) => bump(p.id, d)}
                              subtitle={TAB_COPY[browseTab].subtitle}
                            />
                          ))}
                        </View>
                      )}
                    </>
                  )}
                </>
              ) : (
                <Card style={{ marginTop: 4, borderRadius: 16, ...CARD_RAISE }}>
                  <Text variant="h2" weight="extrabold">
                    Checkout details
                  </Text>
                  <View style={{ marginTop: 10, gap: 10 }}>
                    <View style={{ flexDirection: isTablet ? 'row' : 'column', gap: 10 }}>
                      <View style={{ flex: 1 }}>
                        <TextField label="Name" value={customerName} onChangeText={setCustomerName} placeholder="Juan Dela Cruz" />
                      </View>
                      <View style={{ flex: 1 }}>
                        <TextField
                          label="Contact number"
                          value={contactNumber}
                          onChangeText={setContactNumber}
                          placeholder="09xx xxx xxxx"
                          inputMode="tel"
                        />
                      </View>
                    </View>

                    <View style={{ flexDirection: isTablet ? 'row' : 'column', gap: 10 }}>
                      <View style={{ flex: 1 }}>
                        <TextField
                          label="Address"
                          value={deliveryAddress}
                          onChangeText={setDeliveryAddress}
                          placeholder="House no., street, barangay, city"
                          multiline
                          numberOfLines={3}
                        />
                      </View>
                      <View style={{ flex: 1 }}>
                        <TextField
                          label="Instruction / landmark (optional)"
                          value={notes}
                          onChangeText={setNotes}
                          placeholder="Gate code, landmark, etc."
                          multiline
                          numberOfLines={3}
                          inputStyle={{ minHeight: 92 }}
                        />
                      </View>
                    </View>

                    <View style={{ gap: 8 }}>
                      <View style={{ alignSelf: 'flex-start' }}>
                        <Button
                          variant="ghost"
                          title={locating ? 'Getting location…' : coords ? 'Update current location' : 'Use Current Location'}
                          leadingIcon={
                            locating ? (
                              <ActivityIndicator size="small" color={theme.colors.danger} />
                            ) : (
                              <Ionicons name="location" size={20} color={theme.colors.danger} />
                            )
                          }
                          onPress={useCurrentLocation}
                          disabled={locating || placing}
                        />
                      </View>
                      {coords ? (
                        <View
                          style={{
                            paddingVertical: 8,
                            paddingHorizontal: 10,
                            borderRadius: 8,
                            backgroundColor: 'rgba(47,184,74,0.12)',
                          }}
                        >
                          <Text weight="semibold" style={{ color: theme.colors.success, fontSize: 13 }}>
                            Current location is already in use.
                          </Text>
                          <Text variant="muted" style={{ fontSize: 12, marginTop: 2 }}>
                            {deliveryAddress.trim() || 'Address saved from your current location.'}
                          </Text>
                        </View>
                      ) : (
                        <Text variant="muted" style={{ fontSize: 13, lineHeight: 18 }}>
                          Address is required. Type it, or tap Use Current Location to save it on your profile.
                        </Text>
                      )}
                    </View>
                    {locationMessage ? (
                      <Text weight="bold" style={{ color: checkoutLocationHintColor(locationMessage) }}>
                        {locationMessage}
                      </Text>
                    ) : null}

                    <View
                      style={{
                        marginTop: 10,
                        padding: 12,
                        borderRadius: 12,
                        backgroundColor: ORDER_BLUE_SOFT,
                        borderWidth: 1,
                        borderColor: 'rgba(0,86,210,0.18)',
                        gap: 6,
                      }}
                    >
                      <Text weight="extrabold" style={{ fontSize: 15 }}>
                        Order total
                      </Text>
                      <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginTop: 4 }}>
                        <Text weight="semibold">Subtotal</Text>
                        <Text weight="extrabold">{formatMoney(subtotal)}</Text>
                      </View>
                      <View
                        style={{
                          flexDirection: 'row',
                          justifyContent: 'space-between',
                          paddingTop: 6,
                          borderTopWidth: 1,
                          borderTopColor: 'rgba(0,86,210,0.15)',
                        }}
                      >
                        <Text weight="extrabold">Total</Text>
                        <Text weight="extrabold" style={{ color: ORDER_BLUE, fontSize: 16 }}>
                          {formatMoney(total)}
                        </Text>
                      </View>
                    </View>

                    <View style={{ height: 1, backgroundColor: theme.colors.border, marginVertical: 14 }} />

                    <Text weight="extrabold" style={{ fontSize: 17 }}>
                      Payment method
                    </Text>
                    <Text variant="muted" style={{ marginTop: 4, fontSize: 13 }}>
                      Pay with COD or GCash (upload payment screenshot and amount). Maya shows if the seller enabled it.
                    </Text>
                    <View style={{ marginTop: 12, gap: 10 }}>
                      <CheckoutPaymentOption
                        label="Cash on delivery (COD)"
                        description="Pay when you receive your order"
                        selected={paymentMethod === 'cod'}
                        onPress={() => setPaymentMethod('cod')}
                      />
                      <CheckoutPaymentOption
                        label="GCash"
                        description={
                          gcashWallet?.account_name
                            ? `Account: ${gcashWallet.account_name}`
                            : 'Pay via GCash — upload screenshot and amount'
                        }
                        selected={paymentMethod === 'gcash'}
                        onPress={() => setPaymentMethod('gcash')}
                      />
                      {mayaWallet ? (
                        <CheckoutPaymentOption
                          label="Maya"
                          description={
                            mayaWallet.account_name
                              ? `Account: ${mayaWallet.account_name}`
                              : 'Pay using Maya'
                          }
                          selected={paymentMethod === 'maya'}
                          onPress={() => setPaymentMethod('maya')}
                        />
                      ) : null}
                    </View>

                    {paymentMethod === 'gcash' ? (
                      <View
                        style={{
                          marginTop: 12,
                          padding: 12,
                          borderRadius: 14,
                          backgroundColor: ORDER_BLUE_SOFT,
                          borderWidth: 1,
                          borderColor: 'rgba(0,86,210,0.22)',
                        }}
                      >
                        <Text weight="extrabold">GCash payment</Text>
                        <Text variant="muted" style={{ marginTop: 6, fontSize: 13, lineHeight: 18 }}>
                          Send payment via GCash, then upload your screenshot and enter the amount paid.
                        </Text>
                        {gcashWallet ? (
                          <>
                            {gcashQrUrl ? (
                              <View style={{ alignItems: 'center', marginTop: 10 }}>
                                <Pressable
                                  onPress={() => {
                                    setGcashQrHint(null);
                                    setGcashQrModalOpen(true);
                                  }}
                                  style={({ pressed }) => ({
                                    opacity: pressed ? 0.92 : 1,
                                    position: 'relative',
                                  })}
                                >
                                  <Image
                                    source={{ uri: gcashQrUrl }}
                                    style={{
                                      width: paymentQrDisplaySize,
                                      height: paymentQrDisplaySize,
                                      borderRadius: 12,
                                      backgroundColor: '#fff',
                                      borderWidth: 1,
                                      borderColor: 'rgba(0,86,210,0.18)',
                                    }}
                                    resizeMode="contain"
                                  />
                                  <View
                                    style={{
                                      position: 'absolute',
                                      right: 8,
                                      bottom: 8,
                                      width: 28,
                                      height: 28,
                                      borderRadius: 14,
                                      backgroundColor: ORDER_BLUE,
                                      alignItems: 'center',
                                      justifyContent: 'center',
                                      borderWidth: 2,
                                      borderColor: '#FFFFFF',
                                    }}
                                  >
                                    <Ionicons name="expand-outline" size={14} color="#fff" />
                                  </View>
                                </Pressable>
                                <Text variant="muted" style={{ marginTop: 8, fontSize: 12, textAlign: 'center' }}>
                                  Tap QR to view full size or download
                                </Text>
                              </View>
                            ) : null}
                            <View style={{ marginTop: 12, gap: 6 }}>
                              {gcashWallet.account_name ? (
                                <Text weight="extrabold" style={{ fontSize: 15 }}>
                                  Acc name: <Text style={{ fontSize: 15 }}>{gcashWallet.account_name}</Text>
                                </Text>
                              ) : null}
                              {gcashWallet.account_number ? (
                                <Text weight="extrabold" style={{ fontSize: 15 }}>
                                  Acc no.: <Text style={{ fontSize: 15 }}>{gcashWallet.account_number}</Text>
                                </Text>
                              ) : null}
                            </View>
                          </>
                        ) : (
                          <Text variant="muted" style={{ marginTop: 10, fontSize: 12, lineHeight: 17 }}>
                            Seller GCash QR is not set up yet — pay using the store&apos;s GCash number if you have it.
                          </Text>
                        )}

                        <View style={{ marginTop: 12, gap: 10 }}>
                          <View style={{ gap: 10 }}>
                            <Button
                              variant="ghost"
                              title={paymentProofUri ? 'Change screenshot' : 'Upload screenshot'}
                              leadingIcon={<Ionicons name="cloud-upload-outline" size={20} color={theme.colors.text} />}
                              onPress={() => void pickPaymentProof()}
                              disabled={placing}
                            />
                            {!paymentProofUri ? (
                              <Text variant="muted" style={{ marginTop: -2, fontSize: 11 }}>
                                Required — upload your GCash payment screenshot
                              </Text>
                            ) : null}
                            {paymentProofUri ? (
                              <View
                                style={{
                                  marginTop: 2,
                                  padding: 12,
                                  borderRadius: 18,
                                  borderWidth: 1,
                                  borderColor: 'rgba(0,86,210,0.18)',
                                  backgroundColor: '#F5FAFE',
                                  flexDirection: 'row',
                                  gap: 12,
                                  alignItems: 'center',
                                }}
                              >
                                <Pressable
                                  onPress={() => setProofImageOpen(true)}
                                  style={({ pressed }) => ({
                                    width: 78,
                                    height: 78,
                                    borderRadius: 18,
                                    overflow: 'hidden',
                                    borderWidth: 1,
                                    borderColor: theme.colors.border,
                                    backgroundColor: '#fff',
                                    opacity: pressed ? 0.92 : 1,
                                  })}
                                >
                                  <Image source={{ uri: paymentProofUri }} style={{ width: '100%', height: '100%' }} resizeMode="cover" />
                                  <View
                                    style={{
                                      position: 'absolute',
                                      right: 6,
                                      bottom: 6,
                                      width: 22,
                                      height: 22,
                                      borderRadius: 11,
                                      backgroundColor: ORDER_BLUE,
                                      alignItems: 'center',
                                      justifyContent: 'center',
                                      borderWidth: 2,
                                      borderColor: '#FFFFFF',
                                    }}
                                  >
                                    <Ionicons name="search" size={12} color="#fff" />
                                  </View>
                                </Pressable>

                                <View style={{ flex: 1, minWidth: 0 }}>
                                  <View
                                    style={{
                                      alignSelf: 'flex-start',
                                      paddingVertical: 4,
                                      paddingHorizontal: 8,
                                      borderRadius: 999,
                                      borderWidth: 1,
                                      borderColor: 'rgba(0,86,210,0.22)',
                                      backgroundColor: 'rgba(0,86,210,0.10)',
                                    }}
                                  >
                                    <Text variant="chip" weight="extrabold" style={{ color: ORDER_BLUE }}>
                                      GCash
                                    </Text>
                                  </View>

                                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 10 }}>
                                    <Ionicons name="shield-checkmark-outline" size={16} color={ORDER_BLUE} />
                                    <Text variant="muted" style={{ fontSize: 12 }}>
                                      Tap image to view proof
                                    </Text>
                                  </View>
                                </View>
                              </View>
                            ) : null}
                          </View>
                          <TextField
                            label="Amount paid (required)"
                            value={paymentAmount}
                            onChangeText={setPaymentAmount}
                            placeholder="0.00"
                            keyboardType="decimal-pad"
                          />
                        </View>
                      </View>
                    ) : null}

                    {paymentMethod === 'maya' && mayaWallet ? (
                      <View
                        style={{
                          marginTop: 12,
                          padding: 12,
                          borderRadius: 14,
                          backgroundColor: ORDER_BLUE_SOFT,
                          borderWidth: 1,
                          borderColor: 'rgba(0,86,210,0.22)',
                        }}
                      >
                        <Text weight="extrabold">Maya payment details</Text>
                        {mayaWallet.qr_image_path && publicImageUrl(mayaWallet.qr_image_path) ? (
                          <View style={{ alignItems: 'center', marginTop: 10 }}>
                            <Image
                              source={{ uri: publicImageUrl(mayaWallet.qr_image_path)! }}
                              style={{
                                width: paymentQrDisplaySize,
                                height: paymentQrDisplaySize,
                                borderRadius: 12,
                                backgroundColor: '#fff',
                                borderWidth: 1,
                                borderColor: 'rgba(0,86,210,0.18)',
                              }}
                              resizeMode="contain"
                            />
                          </View>
                        ) : null}
                        <View style={{ marginTop: 12, gap: 6 }}>
                          {mayaWallet.account_name ? (
                            <Text weight="extrabold" style={{ fontSize: 15 }}>
                              Acc name: <Text style={{ fontSize: 15 }}>{mayaWallet.account_name}</Text>
                            </Text>
                          ) : null}
                          {mayaWallet.account_number ? (
                            <Text weight="extrabold" style={{ fontSize: 15 }}>
                              Acc no.: <Text style={{ fontSize: 15 }}>{mayaWallet.account_number}</Text>
                            </Text>
                          ) : null}
                        </View>

                        <View style={{ marginTop: 12, gap: 10 }}>
                          <TextField
                            label="Reference no. (required)"
                            value={paymentReference}
                            onChangeText={setPaymentReference}
                            placeholder="Enter the reference number from Maya"
                            autoCapitalize="none"
                          />
                          <View style={{ gap: 10 }}>
                            <Button
                              variant="ghost"
                              title={paymentProofUri ? 'Change payment proof' : 'Upload payment proof'}
                              leadingIcon={<Ionicons name="cloud-upload-outline" size={20} color={theme.colors.text} />}
                              onPress={() => void pickPaymentProof()}
                              disabled={placing}
                            />
                            {!paymentProofUri ? (
                              <Text variant="muted" style={{ marginTop: -2, fontSize: 11 }}>
                                Required
                              </Text>
                            ) : null}
                            {paymentProofUri ? (
                              <View style={{ alignItems: 'center' }}>
                                <Image
                                  source={{ uri: paymentProofUri }}
                                  style={{
                                    width: '100%',
                                    maxWidth: 260,
                                    height: 260,
                                    borderRadius: 12,
                                    backgroundColor: '#fff',
                                    borderWidth: 1,
                                    borderColor: theme.colors.border,
                                  }}
                                  resizeMode="contain"
                                />
                                <Text variant="muted" style={{ marginTop: 8, textAlign: 'center', fontSize: 12 }}>
                                  Preview of your payment proof.
                                </Text>
                              </View>
                            ) : null}
                          </View>
                        </View>
                      </View>
                    ) : null}

                    <View style={{ height: 1, backgroundColor: theme.colors.border, marginVertical: 8 }} />
                    <GradientPressable
                      onPress={placeOrder}
                      disabled={placing}
                      innerStyle={{ paddingVertical: 14, paddingHorizontal: 14 }}
                    >
                      <Text weight="extrabold" style={{ color: theme.colors.onPrimary, fontSize: 16 }}>
                        {placing ? 'Placing…' : 'Place order'}
                      </Text>
                    </GradientPressable>
                  </View>
                </Card>
              )}
            </>
          ) : null}
        </KeyboardAwareScrollView>

        {step === 'menu' && cart.length > 0 && !loading && !err ? (
          <View
            style={{
              position: 'absolute',
              left: theme.spacing.md,
              right: theme.spacing.md,
              bottom: theme.spacing.md,
              borderRadius: 16,
              overflow: 'hidden',
              paddingVertical: 12,
              paddingHorizontal: 14,
              flexDirection: 'row',
              alignItems: 'center',
              gap: 12,
              ...CARD_RAISE,
            }}
          >
            <PrimaryGradient />
            <View style={{ position: 'relative' }}>
              <View
                style={{
                  width: 44,
                  height: 44,
                  borderRadius: 22,
                  backgroundColor: 'rgba(255,255,255,0.2)',
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <Ionicons name="cart-outline" size={22} color="#fff" />
              </View>
              {cartCount > 0 ? (
                <View
                  style={{
                    position: 'absolute',
                    top: -4,
                    right: -4,
                    minWidth: 22,
                    height: 22,
                    borderRadius: 11,
                    backgroundColor: '#fff',
                    alignItems: 'center',
                    justifyContent: 'center',
                    paddingHorizontal: 6,
                    borderWidth: 2,
                    borderColor: theme.colors.primaryDark,
                  }}
                >
                  <Text weight="extrabold" style={{ fontSize: 11, color: theme.colors.primaryDark }}>
                    {cartCount > 99 ? '99+' : String(cartCount)}
                  </Text>
                </View>
              ) : null}
            </View>
            <View style={{ flex: 1 }}>
              <Text weight="extrabold" style={{ color: '#fff', fontSize: 15 }}>
                View Cart
              </Text>
              <Text style={{ color: 'rgba(255,255,255,0.88)', fontSize: 12, fontFamily: theme.font.semibold, marginTop: 2 }}>
                {cartCount} item{cartCount === 1 ? '' : 's'}
              </Text>
            </View>
            <View style={{ alignItems: 'flex-end' }}>
              <Text weight="extrabold" style={{ color: '#fff', fontSize: 16 }}>
                {formatMoney(total)}
              </Text>
              <Pressable
                onPress={() => setStep('checkout')}
                style={{
                  marginTop: 6,
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: 4,
                  backgroundColor: '#fff',
                  paddingVertical: 8,
                  paddingHorizontal: 12,
                  borderRadius: 12,
                }}
              >
                <Text weight="extrabold" style={{ color: theme.colors.primaryDark, fontSize: 13 }}>
                  Checkout
                </Text>
                <Ionicons name="chevron-forward" size={16} color={theme.colors.primaryDark} />
              </Pressable>
            </View>
          </View>
        ) : null}
      </View>
    </Screen>
  );
}

function CheckoutPaymentOption({
  label,
  description,
  selected,
  onPress,
}: {
  label: string;
  description: string;
  selected: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable
      onPress={onPress}
      style={{
        padding: 12,
        borderRadius: 14,
        borderWidth: 2,
        borderColor: selected ? ORDER_BLUE : '#E8EAED',
        backgroundColor: selected ? ORDER_BLUE_SOFT : '#fff',
      }}
    >
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
        <View
          style={{
            width: 22,
            height: 22,
            borderRadius: 11,
            borderWidth: 2,
            borderColor: selected ? ORDER_BLUE : theme.colors.muted,
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          {selected ? (
            <View
              style={{
                width: 12,
                height: 12,
                borderRadius: 6,
                overflow: 'hidden',
              }}
            >
              <PrimaryGradient />
            </View>
          ) : null}
        </View>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text weight="extrabold">{label}</Text>
          <Text variant="muted" style={{ fontSize: 12, marginTop: 2 }}>
            {description}
          </Text>
        </View>
      </View>
    </Pressable>
  );
}

function CategoryPill({
  label,
  icon,
  active,
  onPress,
}: {
  label: string;
  icon: keyof typeof Ionicons.glyphMap;
  active: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable
      onPress={onPress}
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 8,
        paddingVertical: 12,
        paddingHorizontal: 14,
        borderRadius: 14,
        borderWidth: 1,
        borderColor: active ? theme.colors.primaryDark : theme.colors.border,
        backgroundColor: active ? 'transparent' : theme.colors.card,
        overflow: 'hidden',
      }}
    >
      {active ? <PrimaryGradient /> : null}
      <Ionicons name={icon} size={18} color={active ? theme.colors.onPrimary : theme.colors.primaryDark} />
      <Text
        weight="extrabold"
        numberOfLines={1}
        style={{
          fontSize: 13,
          color: active ? theme.colors.onPrimary : theme.colors.primaryDark,
        }}
      >
        {label}
      </Text>
    </Pressable>
  );
}

function WaterProductCard({
  product: p,
  qty,
  imageUri,
  onBump,
  subtitle = 'Purified Drinking Water',
}: {
  product: Product;
  qty: number;
  imageUri: string | null;
  onBump: (delta: number) => void;
  subtitle?: string;
}) {
  return (
    <View
      style={{
        borderRadius: 18,
        backgroundColor: '#fff',
        borderWidth: 1.5,
        borderColor: qty > 0 ? ORDER_BLUE : '#EEF1F4',
        ...CARD_RAISE,
        opacity: p.is_available ? 1 : 0.55,
      }}
    >
      <View style={{ flexDirection: 'row', gap: 14, padding: 14 }}>
        <View
          style={{
            width: 80,
            height: 80,
            borderRadius: 14,
            overflow: 'hidden',
            backgroundColor: '#F0F4FA',
            alignItems: 'center',
            justifyContent: 'center',
            flexShrink: 0,
          }}
        >
          {imageUri ? (
            <Image source={{ uri: imageUri }} style={{ width: '100%', height: '100%' }} resizeMode="cover" />
          ) : (
            <Ionicons name="water-outline" size={30} color={ORDER_BLUE} />
          )}
        </View>
        <View style={{ flex: 1, minWidth: 0, justifyContent: 'center', gap: 4 }}>
          <Text weight="extrabold" style={{ fontSize: 16, lineHeight: 21, color: theme.colors.text }}>
            {p.name}
          </Text>
          <Text style={{ fontSize: 13, lineHeight: 18, fontFamily: theme.font.semibold, color: theme.colors.muted }}>
            {subtitle}
          </Text>
          {!p.is_available ? (
            <View
              style={{
                alignSelf: 'flex-start',
                marginTop: 2,
                paddingHorizontal: 8,
                paddingVertical: 2,
                borderRadius: 999,
                backgroundColor: '#F1F3F6',
              }}
            >
              <Text weight="extrabold" style={{ fontSize: 11, lineHeight: 15, color: theme.colors.muted }}>
                Unavailable
              </Text>
            </View>
          ) : null}
        </View>
      </View>
      <View
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 12,
          paddingHorizontal: 14,
          paddingVertical: 12,
          borderTopWidth: 1,
          borderTopColor: '#F0F2F5',
        }}
      >
        <Text weight="extrabold" style={{ flexShrink: 1, fontSize: 18, lineHeight: 24, color: ORDER_BLUE }}>
          {priceLabel(p)}
        </Text>
        <QuantityControl qty={qty} disabled={!p.is_available} onDelta={onBump} />
      </View>
    </View>
  );
}

function QuantityControl({
  qty,
  disabled,
  onDelta,
}: {
  qty: number;
  disabled: boolean;
  onDelta: (d: number) => void;
}) {
  if (qty === 0) {
    return (
      <Pressable
        onPress={() => onDelta(1)}
        disabled={disabled}
        accessibilityRole="button"
        accessibilityLabel="Add to cart"
        style={({ pressed }) => ({
          flexDirection: 'row',
          alignItems: 'center',
          gap: 6,
          paddingHorizontal: 18,
          height: 40,
          borderRadius: 999,
          backgroundColor: disabled ? theme.colors.border : ORDER_BLUE,
          transform: [{ scale: pressed ? 0.96 : 1 }],
        })}
      >
        <Ionicons name="add" size={18} color="#fff" />
        <Text weight="extrabold" style={{ fontSize: 14, lineHeight: 18, color: '#fff' }}>
          Add
        </Text>
      </Pressable>
    );
  }
  return (
    <View
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        height: 40,
        borderRadius: 999,
        backgroundColor: ORDER_BLUE_SOFT,
        borderWidth: 1,
        borderColor: 'rgba(0,86,210,0.2)',
        opacity: disabled ? 0.5 : 1,
      }}
    >
      <Pressable
        onPress={() => onDelta(-1)}
        disabled={disabled}
        hitSlop={4}
        accessibilityLabel="Remove one"
        style={{ width: 40, height: 40, alignItems: 'center', justifyContent: 'center' }}
      >
        <Ionicons name={qty === 1 ? 'trash-outline' : 'remove'} size={18} color={ORDER_BLUE} />
      </Pressable>
      <Text weight="extrabold" style={{ minWidth: 24, textAlign: 'center', fontSize: 15, lineHeight: 20, color: theme.colors.text }}>
        {qty}
      </Text>
      <Pressable
        onPress={() => onDelta(1)}
        disabled={disabled}
        hitSlop={4}
        accessibilityLabel="Add one"
        style={{
          width: 40,
          height: 40,
          borderRadius: 20,
          alignItems: 'center',
          justifyContent: 'center',
          backgroundColor: ORDER_BLUE,
        }}
      >
        <Ionicons name="add" size={18} color="#fff" />
      </Pressable>
    </View>
  );
}

function OtherProductTile({
  product: p,
  qty,
  imageUri,
  onBump,
}: {
  product: Product;
  qty: number;
  imageUri: string | null;
  onBump: (delta: number) => void;
}) {
  const w = 176;
  return (
    <View
      style={{
        width: w,
        padding: 12,
        borderRadius: 16,
        backgroundColor: '#fff',
        borderWidth: 1,
        borderColor: '#EEF1F4',
        ...CARD_RAISE,
        opacity: p.is_available ? 1 : 0.55,
      }}
    >
      <View
        style={{
          width: '100%',
          aspectRatio: 1,
          borderRadius: 12,
          overflow: 'hidden',
          backgroundColor: '#F0F4FA',
          marginBottom: 10,
        }}
      >
        {imageUri ? (
          <Image source={{ uri: imageUri }} style={{ width: '100%', height: '100%' }} resizeMode="cover" />
        ) : null}
      </View>
      <Text weight="extrabold" style={{ fontSize: 13, lineHeight: 18, color: theme.colors.text }}>
        {p.name}
      </Text>
      <Text weight="extrabold" style={{ fontSize: 14, color: ORDER_BLUE, marginTop: 4 }}>
        {priceLabel(p)}
      </Text>
      <View style={{ marginTop: 10, alignItems: 'flex-start' }}>
        <QuantityControl qty={qty} disabled={!p.is_available} onDelta={onBump} />
      </View>
    </View>
  );
}
