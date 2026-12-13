import { createContext, useContext, useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type FormEvent, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { Link, NavLink, Outlet, useLocation } from 'react-router-dom';

import { SupportChat } from '../../components/public/SupportChat';
import { customerApkDownloadUrl, riderApkDownloadUrl } from '../../lib/appDownloadUrls';
import { money, publicWrsAssetUrl } from '../../lib/format';
import { applyDocumentPreview, previewForPath } from '../../lib/linkPreview';
import { sendGuestMessage } from '../../lib/supportChat';
import { supabase } from '../../lib/supabase';

const PHONE = {
  mobile: '0920-627-1104',
  mobileHref: 'tel:09206271104',
};
const EMAIL = 'info@watermarket.ph';
const FALLBACK_ADDRESS = 'Ilang-Ilang Road, Andagao, Kalibo, Aklan';

type StorePlace = {
  address: string;
  mapsUrl: string;
  mapEmbed: string;
};

function coordinate(value: unknown): number | null {
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  if (typeof value === 'string' && value.trim() !== '' && Number.isFinite(Number(value))) return Number(value);
  return null;
}

function storePlace(latitude: number | null, longitude: number | null, storeAddress: string | null): StorePlace {
  const address = storeAddress?.trim() || FALLBACK_ADDRESS;
  const pinned = latitude != null && longitude != null;
  const query = pinned ? `${latitude},${longitude}` : address;
  const encoded = encodeURIComponent(query);
  return {
    address,
    mapsUrl: `https://www.google.com/maps/search/?api=1&query=${encoded}`,
    mapEmbed: `https://maps.google.com/maps?q=${encoded}&z=17&output=embed`,
  };
}

const StorePlaceContext = createContext<StorePlace>(storePlace(null, null, null));

function useStorePlace() {
  return useContext(StorePlaceContext);
}
const HOURS = [
  { key: 'week', days: 'Monday – Saturday', open: 7, close: 19 },
  { key: 'sunday', days: 'Sunday', open: 8, close: 17 },
];

const PRODUCTS = [
  { to: '/water-refilling', label: 'Water refilling', icon: 'drop' as const },
  { to: '/ice-cubes', label: 'Ice cubes', icon: 'ice' as const },
  { to: '/laundry', label: 'Laundry', icon: 'shirt' as const },
];

const SERVICES = [
  {
    to: '/water-refilling',
    no: '01',
    label: 'Water refilling',
    note: 'Purified drinking water, refilled at the counter or delivered to your gate.',
    image: '/store2.png',
  },
  {
    to: '/ice-cubes',
    no: '02',
    label: 'Ice cubes',
    note: 'Bagged ice for sari-sari stores, events, and the cooler at home.',
    image: '/Ice.png',
  },
  {
    to: '/laundry',
    no: '03',
    label: 'Laundry',
    note: 'Wash, dry, and fold. Book a pickup and we bring it back clean.',
    image: '/laundry.avif',
  },
];

type GlyphName =
  | 'drop'
  | 'ice'
  | 'shirt'
  | 'phone'
  | 'rider'
  | 'truck'
  | 'calendar'
  | 'check'
  | 'pin'
  | 'mail'
  | 'clock'
  | 'arrow'
  | 'sun'
  | 'moon'
  | 'download'
  | 'chat'
  | 'lock'
  | 'home'
  | 'info'
  | 'grid'
  | 'chevron';

const GLYPHS: Record<GlyphName, ReactNode> = {
  drop: <path d="M12 3.2c2.8 3.6 5.2 6.4 5.2 9.2a5.2 5.2 0 11-10.4 0c0-2.8 2.4-5.6 5.2-9.2z" />,
  ice: (
    <>
      <path d="M8 4h8l4 6-8 10L4 10l4-6z" />
      <path d="M8 4l4 6 4-6M4 10h16M12 10v10" />
    </>
  ),
  shirt: <path d="M8 5l4 2 4-2 4 3-2 3v9H6V11L4 8l4-3z" />,
  phone: <path d="M5.5 4h3l1.8 4.6-2.3 1.5a11 11 0 005.9 5.9l1.5-2.3L20 15.5v3a1.9 1.9 0 01-2 1.9C10.5 20 4 13.5 3.6 6a1.9 1.9 0 011.9-2z" />,
  rider: (
    <>
      <circle cx="6.5" cy="17" r="2.4" />
      <circle cx="17.5" cy="17" r="2.4" />
      <path d="M6.5 17h4l2.2-5H16l2 5M10 12l1.5-4H16" />
    </>
  ),
  truck: (
    <>
      <path d="M3 7h11v8H3V7zM14 10h4l3 3v2h-7v-5z" />
      <circle cx="7" cy="17.5" r="1.6" />
      <circle cx="17" cy="17.5" r="1.6" />
    </>
  ),
  calendar: (
    <>
      <rect x="4" y="5" width="16" height="15" rx="2" />
      <path d="M8 3.5V7M16 3.5V7M4 10h16" />
    </>
  ),
  check: <path d="M5 12.5l4.2 4.2L19 7" />,
  pin: (
    <>
      <path d="M12 21s6-5.2 6-10a6 6 0 10-12 0c0 4.8 6 10 6 10z" />
      <circle cx="12" cy="11" r="2" />
    </>
  ),
  mail: (
    <>
      <rect x="3.5" y="5.5" width="17" height="13" rx="2" />
      <path d="M4 7l8 6 8-6" />
    </>
  ),
  home: (
    <>
      <path d="M4 10.5 12 4l8 6.5" />
      <path d="M6.5 9.8V20h11V9.8" />
    </>
  ),
  info: (
    <>
      <circle cx="12" cy="12" r="8" />
      <path d="M12 11v5M12 8h.01" />
    </>
  ),
  grid: (
    <>
      <rect x="4" y="4" width="6.5" height="6.5" rx="1.4" />
      <rect x="13.5" y="4" width="6.5" height="6.5" rx="1.4" />
      <rect x="4" y="13.5" width="6.5" height="6.5" rx="1.4" />
      <rect x="13.5" y="13.5" width="6.5" height="6.5" rx="1.4" />
    </>
  ),
  chevron: <path d="M6 9l6 6 6-6" />,
  clock: (
    <>
      <circle cx="12" cy="12" r="8" />
      <path d="M12 8v4.5L15 15" />
    </>
  ),
  arrow: <path d="M5 12h14M13 6l6 6-6 6" />,
  sun: (
    <>
      <circle cx="12" cy="12" r="4" />
      <path d="M12 2.5v2M12 19.5v2M2.5 12h2M19.5 12h2M5.3 5.3l1.4 1.4M17.3 17.3l1.4 1.4M5.3 18.7l1.4-1.4M17.3 6.7l1.4-1.4" />
    </>
  ),
  moon: <path d="M19.5 14.5A8 8 0 019.5 4.5a8 8 0 1010 10z" />,
  download: <path d="M12 4v11M7 10.5l5 5 5-5M5 20h14" />,
  chat: <path d="M5 18.5V6.5a2 2 0 012-2h10a2 2 0 012 2v8a2 2 0 01-2 2H9l-4 3z" />,
  lock: (
    <>
      <rect x="5" y="10.5" width="14" height="10" rx="2" />
      <path d="M8.5 10.5V7.5a3.5 3.5 0 017 0v3" />
    </>
  ),
};

function Glyph({ name }: { name: GlyphName }) {
  return (
    <svg
      className="wm-glyph"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.8}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
    >
      {GLYPHS[name]}
    </svg>
  );
}

function hourLabel(hour: number) {
  return `${hour % 12 || 12} ${hour >= 12 ? 'PM' : 'AM'}`;
}

type StoreStatus = { open: boolean; label: string; sunday: boolean };

function readStoreStatus(): StoreStatus {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: 'Asia/Manila',
    weekday: 'short',
    hour: 'numeric',
    minute: 'numeric',
    hourCycle: 'h23',
  }).formatToParts(new Date());
  const part = (type: string) => parts.find((item) => item.type === type)?.value ?? '';
  const day = part('weekday');
  const time = Number(part('hour')) + Number(part('minute')) / 60;
  const sunday = day === 'Sun';
  const today = sunday ? HOURS[1] : HOURS[0];
  if (time >= today.open && time < today.close) {
    return { open: true, sunday, label: `Open now · until ${hourLabel(today.close)}` };
  }
  if (time < today.open) return { open: false, sunday, label: `Closed · opens ${hourLabel(today.open)}` };
  const tomorrow = day === 'Sat' ? HOURS[1] : HOURS[0];
  return { open: false, sunday, label: `Closed · opens ${hourLabel(tomorrow.open)} tomorrow` };
}

function useStoreStatus() {
  const [status, setStatus] = useState(readStoreStatus);
  useEffect(() => {
    const timer = setInterval(() => setStatus(readStoreStatus()), 60_000);
    return () => clearInterval(timer);
  }, []);
  return status;
}

function StatusLine({ status, place = true }: { status: StoreStatus; place?: boolean }) {
  return (
    <p className={`wm-status${status.open ? ' is-open' : ''}`}>
      <span className="wm-status-dot" aria-hidden />
      {status.label}
      {place ? <span className="wm-status-place">Andagao, Kalibo</span> : null}
    </p>
  );
}

function friendly(message: string | null) {
  if (!message) return null;
  if (/schema cache|does not exist|relation|could not find/i.test(message)) return null;
  return message;
}

function BookingDate({ value, onChange }: { value: string; onChange: (value: string) => void }) {
  const ref = useRef<HTMLInputElement>(null);
  const shown = value
    ? new Date(`${value}T00:00:00`).toLocaleDateString('en-PH', { weekday: 'short', month: 'short', day: 'numeric' })
    : 'Pick a day';

  function openCalendar() {
    const node = ref.current;
    if (!node) return;
    if (typeof node.showPicker === 'function') {
      try {
        node.showPicker();
        return;
      } catch {
        node.focus();
      }
    }
    node.focus();
  }

  return (
    <label className="wm-field">
      <span>Day</span>
      <span className={`wm-date-face${value ? '' : ' is-empty'}`}>
        <button type="button" className="wm-date-icon" aria-label="Open calendar" onClick={openCalendar}>
          <Glyph name="calendar" />
        </button>
        <span>{shown}</span>
        <input ref={ref} type="date" value={value} required onChange={(event) => onChange(event.target.value)} />
      </span>
    </label>
  );
}

function Stepper({
  value,
  onChange,
  min = 0,
  max,
  label,
}: {
  value: number;
  onChange: (value: number) => void;
  min?: number;
  max?: number | null;
  label: string;
}) {
  return (
    <div className="wm-stepper" role="group" aria-label={`${label} quantity`}>
      <button type="button" aria-label={`Fewer ${label}`} disabled={value <= min} onClick={() => onChange(value - 1)}>
        −
      </button>
      <output key={value} className="wm-pop" aria-live="polite">
        {value}
      </output>
      <button
        type="button"
        aria-label={`More ${label}`}
        disabled={max != null && value >= max}
        onClick={() => onChange(value + 1)}
      >
        +
      </button>
    </div>
  );
}

function Photo({ src, alt, lazy = false }: { src: string; alt: string; lazy?: boolean }) {
  return (
    <span className="wm-frame" data-parallax>
      <img src={src} alt={alt} loading={lazy ? 'lazy' : undefined} />
    </span>
  );
}

function SectionHead({ label, title, children }: { label: string; title: string; children?: ReactNode }) {
  return (
    <header className="wm-head">
      <p className="wm-label">{label}</p>
      <h2>{title}</h2>
      {children ? <p className="wm-head-note">{children}</p> : null}
    </header>
  );
}

function ServiceList() {
  return (
    <ol className="wm-services" data-stagger>
      {SERVICES.map((item) => (
        <li key={item.to}>
          <Link to={item.to} className="wm-service">
            <span className="wm-service-no">{item.no}</span>
            <span className="wm-service-text">
              <strong>{item.label}</strong>
              <small>{item.note}</small>
            </span>
            <span className="wm-service-photo">
              <img src={item.image} alt="" loading="lazy" />
            </span>
            <span className="wm-service-go">
              <Glyph name="arrow" />
            </span>
          </Link>
        </li>
      ))}
    </ol>
  );
}

function HoursList({ status }: { status: StoreStatus }) {
  return (
    <dl className="wm-hours">
      {HOURS.map((row) => {
        const today = (row.key === 'sunday') === status.sunday;
        return (
          <div key={row.key} className={today ? 'is-today' : undefined}>
            <dt>
              {row.days}
              {today ? <em>Today</em> : null}
            </dt>
            <dd>
              {hourLabel(row.open)} – {hourLabel(row.close)}
            </dd>
          </div>
        );
      })}
    </dl>
  );
}

function ContactRows() {
  const place = useStorePlace();
  return (
    <ul className="wm-rows" data-stagger>
      <li>
        <a href={PHONE.mobileHref}>
          <Glyph name="phone" />
          <span>
            <small>Mobile</small>
            <strong>{PHONE.mobile}</strong>
          </span>
          <em>Call</em>
        </a>
      </li>
      <li>
        <a href={place.mapsUrl} target="_blank" rel="noreferrer">
          <Glyph name="pin" />
          <span>
            <small>Station</small>
            <strong>{place.address}</strong>
          </span>
          <em>Map</em>
        </a>
      </li>
    </ul>
  );
}

function VisitBlock() {
  const status = useStoreStatus();
  return (
    <div className="wm-visit">
      <div className="wm-visit-hours">
        <StatusLine status={status} place={false} />
        <HoursList status={status} />
      </div>
      <ContactRows />
    </div>
  );
}

function ProductMenu({ sheet = false }: { sheet?: boolean }) {
  const location = useLocation();
  const current = PRODUCTS.some((item) => location.pathname === item.to);
  const [open, setOpen] = useState(current);

  useEffect(() => {
    setOpen(current);
  }, [current, location.pathname]);

  return (
    <div className={`wm-nav-drop${open ? ' is-open' : ''}${current ? ' is-current' : ''}`}>
      <button type="button" aria-expanded={open} onClick={() => setOpen((value) => !value)}>
        {sheet ? <Glyph name="grid" /> : null}
        Product & Services
        <Glyph name="chevron" />
      </button>
      <div className="wm-nav-drop-panel">
        <div className="wm-nav-drop-list">
          {PRODUCTS.map((item, index) => (
            <NavLink key={item.to} to={item.to} style={{ '--i': index } as CSSProperties}>
              <Glyph name={item.icon} />
              {item.label}
            </NavLink>
          ))}
        </div>
      </div>
    </div>
  );
}

type BarAction = { label: string; to?: string; href?: string };

function primaryAction(path: string): BarAction | null {
  if (path === '/ice-cubes' || path === '/laundry') return null;
  if (path === '/water-refilling') return { label: 'Get the app', href: '#apps' };
  return { label: 'Order water', to: '/water-refilling' };
}

export function PublicLayout() {
  const location = useLocation();
  const [place, setPlace] = useState(() => storePlace(null, null, null));
  const [open, setOpen] = useState(false);
  const [hidden, setHidden] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const [dark, setDark] = useState(() => {
    try {
      return localStorage.getItem('watermarket-public-theme') === 'dark';
    } catch {
      return false;
    }
  });
  const action = primaryAction(location.pathname);

  function toggleDark() {
    setDark((value) => {
      const next = !value;
      try {
        localStorage.setItem('watermarket-public-theme', next ? 'dark' : 'light');
      } catch {
        /* ignore storage errors */
      }
      return next;
    });
  }

  useEffect(() => {
    let alive = true;
    type StoreRow = {
      user_id: string;
      latitude: number | null;
      longitude: number | null;
      store_address: string | null;
      seller_team_role: string | null;
      updated_at: string | null;
    };

    function apply(row: StoreRow | undefined) {
      if (!alive || !row) return;
      const latitude = coordinate(row.latitude);
      const longitude = coordinate(row.longitude);
      if (latitude == null && longitude == null && !row.store_address?.trim()) return;
      setPlace(storePlace(latitude, longitude, row.store_address));
    }

    void (async () => {
      const { data: rpcData, error: rpcError } = await supabase.rpc('public_store_location');
      if (!alive) return;
      if (!rpcError && rpcData && typeof rpcData === 'object') {
        const row = rpcData as { latitude?: unknown; longitude?: unknown; store_address?: string | null };
        apply({
          user_id: '',
          latitude: coordinate(row.latitude),
          longitude: coordinate(row.longitude),
          store_address: row.store_address ?? null,
          seller_team_role: 'owner',
          updated_at: null,
        });
        return;
      }

      const { data: sellers } = await supabase
        .from('profiles')
        .select('user_id,latitude,longitude,store_address,seller_team_role,updated_at')
        .eq('role', 'seller')
        .eq('seller_team_role', 'owner')
        .order('created_at', { ascending: true })
        .limit(1);
      if (!alive || !sellers?.length) return;
      apply(sellers[0] as StoreRow);
    })();

    return () => {
      alive = false;
    };
  }, []);

  useEffect(() => {
    setOpen(false);
    applyDocumentPreview(previewForPath(location.pathname));
  }, [location.pathname]);

  useEffect(() => {
    if (!open) return;
    const previous = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    function onKey(event: KeyboardEvent) {
      if (event.key === 'Escape') setOpen(false);
    }
    document.addEventListener('keydown', onKey);
    return () => {
      document.body.style.overflow = previous;
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  useLayoutEffect(() => {
    window.scrollTo(0, 0);
    document.documentElement.scrollTop = 0;
    document.body.scrollTop = 0;
  }, [location.pathname]);

  useEffect(() => {
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    let last = window.scrollY;
    let frame = 0;

    function update() {
      frame = 0;
      const y = window.scrollY;
      setScrolled(y > 8);
      if (Math.abs(y - last) > 6) {
        setHidden(y > last && y > 160);
        last = y;
      }
      if (reduce) return;
      const height = window.innerHeight;
      document.querySelectorAll<HTMLElement>('[data-parallax]').forEach((node) => {
        const rect = node.getBoundingClientRect();
        if (rect.bottom < -200 || rect.top > height + 200) return;
        const limit = rect.height * 0.05;
        const shift = Math.max(-limit, Math.min(limit, (rect.top + rect.height / 2 - height / 2) * -0.08));
        node.style.setProperty('--py', `${shift.toFixed(1)}px`);
      });
    }

    function onScroll() {
      if (!frame) frame = requestAnimationFrame(update);
    }

    update();
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onScroll);
    };
  }, [location.pathname]);

  useLayoutEffect(() => {
    document.querySelectorAll<HTMLElement>('.wm-public [data-stagger]').forEach((list) => {
      [...list.children].forEach((child, index) => (child as HTMLElement).style.setProperty('--i', String(index)));
    });
    const nodes = [...document.querySelectorAll<HTMLElement>('.wm-public [data-reveal]')];
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches || !('IntersectionObserver' in window)) return;
    nodes.forEach((node) => node.classList.add('wm-reveal'));
    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (!entry.isIntersecting) return;
          entry.target.classList.add('is-in');
          observer.unobserve(entry.target);
        });
      },
      { rootMargin: '0px 0px -8% 0px' }
    );
    nodes.forEach((node) => observer.observe(node));
    return () => observer.disconnect();
  }, [location.pathname]);

  return (
    <StorePlaceContext.Provider value={place}>
    <div className={`wm-public${dark ? ' is-dark' : ''}${action ? ' has-bar' : ''}`}>
      <header
        className={`wm-top${open ? ' is-open' : ''}${hidden && !open ? ' is-hidden' : ''}${scrolled ? ' is-scrolled' : ''}`}
      >
        <Link to="/" className="wm-brand" aria-label="WaterMarket home">
          <img className="wm-logo" src="/logo.png" alt="" />
          <span>
            <strong>WaterMarket</strong>
            <small>Andagao · Kalibo</small>
          </span>
        </Link>
        <nav className="wm-nav" aria-label="Main">
          <NavLink to="/" end>
            Home
          </NavLink>
          <NavLink to="/about">About</NavLink>
          <ProductMenu />
          <NavLink to="/contact">Contact</NavLink>
        </nav>
        <a className="wm-top-call" href={PHONE.mobileHref}>
          <Glyph name="phone" />
          {PHONE.mobile}
        </a>
        <button
          type="button"
          className="wm-icon-btn"
          aria-pressed={dark}
          aria-label={dark ? 'Switch to light mode' : 'Switch to dark mode'}
          onClick={toggleDark}
        >
          <span key={dark ? 'sun' : 'moon'} className="wm-theme-icon">
            <Glyph name={dark ? 'sun' : 'moon'} />
          </span>
        </button>
        <button
          type="button"
          className="wm-menu-btn"
          aria-expanded={open}
          aria-controls="wm-sheet"
          onClick={() => setOpen((value) => !value)}
        >
          <span>{open ? 'Close' : 'Menu'}</span>
          <i aria-hidden />
        </button>
      </header>

      <button
        type="button"
        className={`wm-sheet-backdrop${open ? ' is-open' : ''}`}
        aria-label="Close menu"
        tabIndex={open ? 0 : -1}
        onClick={() => setOpen(false)}
      />
      <div id="wm-sheet" className={`wm-sheet${open ? ' is-open' : ''}`} inert={!open} aria-hidden={!open}>
        <nav aria-label="Menu">
          <NavLink to="/" end style={{ '--i': 0 } as CSSProperties}>
            <Glyph name="home" />
            Home
          </NavLink>
          <NavLink to="/about" style={{ '--i': 1 } as CSSProperties}>
            <Glyph name="info" />
            About
          </NavLink>
          <ProductMenu sheet />
          <NavLink to="/contact" style={{ '--i': 3 } as CSSProperties}>
            <Glyph name="mail" />
            Contact
          </NavLink>
        </nav>
      </div>

      <Outlet />

      <footer className="wm-footer">
        <div className="wm-footer-brand">
          <img className="wm-logo" src="/logo.png" alt="" />
          <p>
            <strong>WaterMarket</strong>
            Water refilling, ice, and laundry from one station in Andagao, Kalibo.
          </p>
        </div>
        <div>
          <h3>Hours</h3>
          <p>
            Mon–Sat · 7 AM – 7 PM
            <br />
            Sun · 8 AM – 5 PM
          </p>
        </div>
        <div>
          <h3>Call</h3>
          <p>
            <a href={PHONE.mobileHref}>{PHONE.mobile}</a>
          </p>
        </div>
        <div>
          <h3>Find us</h3>
          <p>
            <a href={place.mapsUrl} target="_blank" rel="noreferrer">
              {place.address}
            </a>
          </p>
        </div>
        <p className="wm-footer-base">
          © {new Date().getFullYear()} WaterMarket · <a href={`mailto:${EMAIL}`}>{EMAIL}</a>
        </p>
      </footer>

      {action ? (
        <div className="wm-bar" role="navigation" aria-label="Quick actions">
          <a href={PHONE.mobileHref} className="wm-bar-icon">
            <Glyph name="phone" />
            <span>Call</span>
          </a>
          <a href={place.mapsUrl} target="_blank" rel="noreferrer" className="wm-bar-icon">
            <Glyph name="pin" />
            <span>Directions</span>
          </a>
          {action.to ? (
            <Link to={action.to} className="wm-btn">
              {action.label}
            </Link>
          ) : (
            <a href={action.href} className="wm-btn">
              {action.label}
            </a>
          )}
        </div>
      ) : null}
      <SupportChat lift={!!action} />
    </div>
    </StorePlaceContext.Provider>
  );
}

export function HomePage() {
  const status = useStoreStatus();
  return (
    <main className="wm-page">
      <section className="wm-hero">
        <div className="wm-hero-text">
          <StatusLine status={status} />
          <h1 aria-label="Clean water, cold ice, fresh laundry.">
            {['Clean water,', 'cold ice,', 'fresh laundry.'].map((line, index) => (
              <span key={line} className="wm-line" style={{ '--i': index } as CSSProperties} aria-hidden>
                <span className={index === 2 ? 'is-accent' : undefined}>{line}</span>
              </span>
            ))}
          </h1>
          <p className="wm-lead">
            One station on Ilang-Ilang Road for the three things every Kalibo home runs out of. Refill at the counter, or have it
            delivered.
          </p>
          <div className="wm-cta">
            <Link className="wm-btn" to="/water-refilling">
              Order water
            </Link>
            <Link className="wm-btn wm-btn-ghost" to="/ice-cubes">
              Order ice
            </Link>
          </div>
        </div>
        <figure className="wm-hero-photo">
          <Photo src="/store.png" alt="WaterMarket station with its blue delivery tricycle parked out front" />
          <figcaption>The station, Ilang-Ilang Road</figcaption>
        </figure>
      </section>

      <section className="wm-section" data-reveal>
        <SectionHead label="Services" title="Three services, one counter." />
        <ServiceList />
      </section>

      <section className="wm-feature" data-reveal>
        <figure>
          <Photo src="/store3.png" alt="WaterMarket delivery tricycles and ice truck lined up at the station" lazy />
        </figure>
        <div className="wm-feature-text">
          <p className="wm-label">Delivery</p>
          <h2>Our own tricycles. Our own ice truck.</h2>
          <p>
            Orders around Kalibo go out straight from the station, so your water and ice arrive the way they left the counter.
          </p>
          <Link className="wm-link" to="/about">
            About the station <Glyph name="arrow" />
          </Link>
        </div>
      </section>

      <section className="wm-section" data-reveal>
        <SectionHead label="Visit" title="Drop by, or call ahead." />
        <VisitBlock />
      </section>
    </main>
  );
}

const ABOUT_VALUES = [
  { title: 'Mission', text: 'Provide quality water, ice, and laundry services with dependable, friendly service.' },
  { title: 'Vision', text: 'Be the most trusted fresh-solutions provider in our community.' },
  { title: 'Values', text: 'Integrity, customer focus, quality, and service excellence.' },
  { title: 'Commitment', text: 'Your satisfaction is our priority, every day.' },
];

export function AboutPage() {
  return (
    <main className="wm-page">
      <section className="wm-intro">
        <p className="wm-label">About</p>
        <h1>A neighborhood station in Andagao, Kalibo.</h1>
        <p className="wm-lead">
          WaterMarket started with water refilling on Ilang-Ilang Road. Ice and laundry came next, for the same homes and
          businesses that already came to us for water.
        </p>
      </section>

      <figure className="wm-wide-photo" data-reveal>
        <Photo src="/store3.png" alt="WaterMarket delivery tricycles and ice truck parked in front of the station" lazy />
        <figcaption>The delivery fleet, parked at the station</figcaption>
      </figure>

      <section className="wm-section wm-split" data-reveal>
        <SectionHead label="What we stand for" title="Plain promises we can keep." />
        <dl className="wm-values" data-stagger>
          {ABOUT_VALUES.map((item, index) => (
            <div key={item.title}>
              <dt>
                <span>{String(index + 1).padStart(2, '0')}</span>
                {item.title}
              </dt>
              <dd>{item.text}</dd>
            </div>
          ))}
        </dl>
      </section>

      <section className="wm-section" data-reveal>
        <SectionHead label="Services" title="What you can get here." />
        <ServiceList />
      </section>

      <section className="wm-section" data-reveal>
        <SectionHead label="Visit" title="Find the station." />
        <VisitBlock />
      </section>
    </main>
  );
}

export function ContactPage() {
  const status = useStoreStatus();
  const place = useStorePlace();
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [topic, setTopic] = useState('');
  const [message, setMessage] = useState('');
  const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setFormError(null);
    const body = [topic ? `Topic: ${topic}` : '', message.trim()].filter(Boolean).join('\n\n');
    try {
      await sendGuestMessage(body, { name, contact: phone });
      setSent(true);
      setMessage('');
    } catch (error) {
      const text = error instanceof Error ? error.message : 'Could not send.';
      setFormError(
        /support_|schema cache|does not exist/i.test(text) ? 'Messages are not available right now. Call the station instead.' : text
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="wm-page wm-contact">
      <header className="wm-contact-head">
        <h1>Contact</h1>
        <p>Call, visit, or send a message. Replies appear in the chat on this site.</p>
      </header>

      <div className="wm-contact-grid">
        <section className="wm-contact-info" aria-label="Station details">
          <StatusLine status={status} place={false} />
          <dl className="wm-contact-meta">
            <div>
              <dt>Phone</dt>
              <dd>
                <a href={PHONE.mobileHref}>{PHONE.mobile}</a>
                <span>
                  <a href={PHONE.mobileHref}>Call</a>
                  <a href={`sms:${PHONE.mobileHref.replace('tel:', '')}`}>Text</a>
                </span>
              </dd>
            </div>
            <div>
              <dt>Email</dt>
              <dd>
                <a href={`mailto:${EMAIL}`}>{EMAIL}</a>
              </dd>
            </div>
            <div>
              <dt>Address</dt>
              <dd>
                {place.address}
                <span>
                  <a href={place.mapsUrl} target="_blank" rel="noreferrer">
                    Directions
                  </a>
                </span>
              </dd>
            </div>
          </dl>
          <h2>Hours</h2>
          <HoursList status={status} />
        </section>

        <figure className="wm-map">
          <iframe
            title="Map of WaterMarket in Andagao, Kalibo"
            src={place.mapEmbed}
            loading="lazy"
            referrerPolicy="no-referrer-when-downgrade"
            allowFullScreen
          />
          <figcaption>
            <span>{place.address}</span>
            <a href={place.mapsUrl} target="_blank" rel="noreferrer">
              Open in Maps
            </a>
          </figcaption>
        </figure>
      </div>

      <div className="wm-contact-split">
        <section className="wm-contact-form" aria-labelledby="contact-message-title">
          <h2 id="contact-message-title">Send a message</h2>
          <p>This is delivered to the station. A reply comes back in the chat.</p>
          <form className="wm-form" onSubmit={(event) => void submit(event)}>
            {formError ? <p className="wm-form-error">{formError}</p> : null}
            <div className="wm-form-pair">
              <label className="wm-field">
                <span>Name</span>
                <input value={name} onChange={(event) => setName(event.target.value)} autoComplete="name" required />
              </label>
              <label className="wm-field">
                <span>Phone</span>
                <input
                  type="tel"
                  inputMode="tel"
                  value={phone}
                  onChange={(event) => setPhone(event.target.value)}
                  autoComplete="tel"
                  placeholder="09xx xxx xxxx"
                  required
                />
              </label>
            </div>
            <label className="wm-field">
              <span>Topic</span>
              <select value={topic} onChange={(event) => setTopic(event.target.value)}>
                <option value="">General question</option>
                <option>Water refilling</option>
                <option>Ice cubes</option>
                <option>Laundry</option>
                <option>Delivery</option>
                <option>Other</option>
              </select>
            </label>
            <label className="wm-field">
              <span>Message</span>
              <textarea value={message} onChange={(event) => setMessage(event.target.value)} rows={4} required />
            </label>
            <button className={`wm-btn${busy ? ' is-busy' : ''}`} type="submit" disabled={busy} aria-busy={busy}>
              {busy ? <span className="wm-spinner" aria-hidden /> : null}
              {busy ? 'Sending…' : 'Send message'}
            </button>
            {sent ? (
              <p className="wm-done" role="status">
                Message sent. The station received it and can reply in the chat.
              </p>
            ) : null}
          </form>
        </section>

        <section className="wm-contact-faq" aria-labelledby="contact-faq-title">
          <h2 id="contact-faq-title">Questions</h2>
          <div className="wm-faq">
            <details>
              <summary>How do I order water?</summary>
              <p>
                Download the customer app from the <Link to="/water-refilling">water page</Link>, or call the station.
              </p>
            </details>
            <details>
              <summary>How do I order ice or book laundry?</summary>
              <p>
                Open <Link to="/ice-cubes">Ice</Link> or <Link to="/laundry">Laundry</Link>, choose what you need, and enter
                the delivery address.
              </p>
            </details>
            <details>
              <summary>Where is the station?</summary>
              <p>{place.address}. Use the map above for directions.</p>
            </details>
          </div>
        </section>
      </div>
    </main>
  );
}

function ApkDownloadButton({
  href,
  filename,
  className,
  label,
}: {
  href: string;
  filename: string;
  className: string;
  label: string;
}) {
  const [loading, setLoading] = useState(false);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(
    () => () => {
      if (timerRef.current) clearTimeout(timerRef.current);
    },
    []
  );

  function startDownload() {
    if (loading) return;
    setLoading(true);
    const link = document.createElement('a');
    link.href = href;
    link.download = filename;
    link.rel = 'noopener';
    document.body.appendChild(link);
    link.click();
    link.remove();
    if (timerRef.current) clearTimeout(timerRef.current);
    timerRef.current = setTimeout(() => setLoading(false), 15_000);
  }

  return (
    <button
      type="button"
      className={`${className}${loading ? ' is-loading' : ''}`}
      disabled={loading}
      aria-busy={loading}
      onClick={startDownload}
    >
      {loading ? (
        <>
          <span className="wm-spinner" aria-hidden />
          Downloading…
        </>
      ) : (
        <>
          <Glyph name="download" /> {label}
        </>
      )}
    </button>
  );
}

export function WaterRefillingPage() {
  const [pinOpen, setPinOpen] = useState(false);
  const [pin, setPin] = useState('');
  const [downloadTicket, setDownloadTicket] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const pinModalRef = useRef<HTMLDivElement>(null);
  const pinActionsRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!pinOpen) return;
    const previous = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const modal = pinModalRef.current;
    const viewport = window.visualViewport;
    const place = () => {
      if (!modal || !viewport) return;
      modal.style.top = `${viewport.offsetTop}px`;
      modal.style.height = `${viewport.height}px`;
    };
    place();
    viewport?.addEventListener('resize', place);
    viewport?.addEventListener('scroll', place);
    return () => {
      document.body.style.overflow = previous;
      viewport?.removeEventListener('resize', place);
      viewport?.removeEventListener('scroll', place);
      if (modal) {
        modal.style.top = '';
        modal.style.height = '';
      }
    };
  }, [pinOpen]);

  async function verify(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    const { data, error: err } = await supabase.rpc('verify_seller_download_pin', { p_pin: pin });
    setBusy(false);
    if (err) {
      setError(friendly(err.message) ?? 'PIN check is not ready yet. Ask the store to finish database setup.');
      return;
    }
    if (data === true) {
      const ticket = await supabase.rpc('claim_rider_download_ticket', { p_pin: pin });
      if (ticket.error || typeof ticket.data !== 'string' || !ticket.data) {
        setError(ticket.error ? (friendly(ticket.error.message) ?? 'PIN download lock is not ready yet. Run the latest database update.') : 'That PIN is not correct.');
        return;
      }
      setDownloadTicket(ticket.data);
      setPinOpen(false);
    } else setError('That PIN is not correct.');
  }

  return (
    <main className="wm-page">
      <section className="wm-intro wm-intro-photo">
        <div>
          <p className="wm-label">01 · Water refilling</p>
          <h1>Purified water, refilled or delivered.</h1>
          <p className="wm-lead">
            Bring your container to the counter, or order from the WaterMarket app and a rider brings it to your gate.
          </p>
          <div className="wm-cta">
            <a className="wm-btn" href="#apps">
              Get the app
            </a>
            <Link className="wm-btn wm-btn-ghost" to="/contact">
              Contact the station
            </Link>
          </div>
        </div>
        <figure>
          <Photo src="/store2.png" alt="WaterMarket delivery tricycle parked at the station" />
        </figure>
      </section>

      <section id="apps" className="wm-section" data-reveal>
        <SectionHead label="Apps" title="Order from your phone.">
          Android only. The installer downloads straight from this page.
        </SectionHead>
        <div className="wm-apps" data-stagger>
          <article className="wm-app is-main">
            <div className="wm-app-top">
              <img src="/logo.png" alt="" width={56} height={56} />
              <div>
                <h3>Customer app</h3>
                <p>For households and stores</p>
              </div>
            </div>
            <ul className="wm-ticks">
              <li>
                <Glyph name="check" /> Order water and ice in a few taps
              </li>
              <li>
                <Glyph name="check" /> Saved address and order history
              </li>
              <li>
                <Glyph name="check" /> Pay with GCash or Maya
              </li>
              <li>
                <Glyph name="check" /> Follow your delivery live
              </li>
            </ul>
            <ApkDownloadButton
              className="wm-btn wm-btn-block"
              href={customerApkDownloadUrl()}
              filename="watermarket-customer.apk"
              label="Download for Android"
            />
          </article>

          <article className="wm-app">
            <div className="wm-app-top">
              <span className="wm-app-badge">
                <Glyph name="rider" />
              </span>
              <div>
                <h3>Rider app</h3>
                <p>WaterMarket staff only</p>
              </div>
            </div>
            <ul className="wm-ticks">
              <li>
                <Glyph name="check" /> Live order board and delivery map
              </li>
              <li>
                <Glyph name="check" /> Alerts for new orders
              </li>
              <li>
                <Glyph name="check" /> Needs the download PIN from WRS Settings
              </li>
            </ul>
            {downloadTicket ? (
              <ApkDownloadButton
                className="wm-btn wm-btn-dark wm-btn-block"
                href={riderApkDownloadUrl(downloadTicket)}
                filename="watermarket-rider.apk"
                label="Download rider app"
              />
            ) : (
              <button type="button" className="wm-btn wm-btn-ghost wm-btn-block" onClick={() => setPinOpen(true)}>
                <Glyph name="lock" /> Enter PIN to download
              </button>
            )}
          </article>
        </div>
      </section>

      {pinOpen
        ? createPortal(
            <div
              ref={pinModalRef}
              className="wm-modal"
              role="presentation"
              onClick={() => !busy && setPinOpen(false)}
            >
              <form
                className="wm-dialog"
                role="dialog"
                aria-modal="true"
                aria-labelledby="rider-pin-title"
                onClick={(event) => event.stopPropagation()}
                onSubmit={(event) => void verify(event)}
              >
                <h2 id="rider-pin-title">Unlock the rider app</h2>
                <p>For WaterMarket riders only. Ask the store owner for the download PIN.</p>
                <label className="wm-field">
                  <span>Download PIN</span>
                  <input
                    type="password"
                    inputMode="numeric"
                    enterKeyHint="done"
                    autoComplete="off"
                    value={pin}
                    onChange={(event) => setPin(event.target.value)}
                    onFocus={() => {
                      window.setTimeout(() => {
                        pinActionsRef.current?.scrollIntoView({ block: 'nearest' });
                      }, 280);
                    }}
                    autoFocus
                    required
                  />
                </label>
                {error ? <p className="wm-error">{error}</p> : null}
                <div ref={pinActionsRef} className="wm-dialog-actions">
                  <button type="button" className="wm-btn wm-btn-ghost" disabled={busy} onClick={() => setPinOpen(false)}>
                    Cancel
                  </button>
                  <button className="wm-btn" type="submit" disabled={busy}>
                    {busy ? 'Checking…' : 'Unlock'}
                  </button>
                </div>
              </form>
            </div>,
            document.querySelector('.wm-public') ?? document.body
          )
        : null}
    </main>
  );
}

type CurrentPin = { latitude: number; longitude: number; address: string };

function readPosition(options: PositionOptions): Promise<GeolocationPosition> {
  return new Promise((resolve, reject) => {
    navigator.geolocation.getCurrentPosition(resolve, reject, options);
  });
}

function locationError(err: unknown, fallback: string) {
  const code = typeof err === 'object' && err && 'code' in err ? (err as { code: number }).code : 0;
  if (code === 1) return 'Allow location access so we can fill your address.';
  if (code === 2) return 'Location is unavailable. Turn on GPS or location services, then try again.';
  if (code === 3) return 'Location timed out. Try again in an open area.';
  return fallback;
}

function uniqueParts(parts: Array<string | null | undefined>) {
  return parts
    .map((part) => (part ?? '').trim())
    .filter((part, index, all) => part && all.findIndex((item) => item.toLowerCase() === part.toLowerCase()) === index);
}

async function reverseAddress(latitude: number, longitude: number): Promise<string> {
  try {
    const response = await fetch(
      `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${latitude}&lon=${longitude}&addressdetails=1`,
      { headers: { Accept: 'application/json', 'Accept-Language': 'en' } }
    );
    if (response.ok) {
      const data = (await response.json()) as { display_name?: string; address?: Record<string, string> };
      const place = data.address ?? {};
      const parts = uniqueParts([
        place.house_number,
        place.road,
        place.suburb || place.neighbourhood || place.village || place.quarter,
        place.city || place.town || place.municipality,
        place.state,
      ]);
      if (parts.length > 0) return parts.join(', ');
      if (data.display_name) return data.display_name;
    }
  } catch {
    // Use the city lookup when the street service is unavailable.
  }
  try {
    const response = await fetch(
      `https://api.bigdatacloud.net/data/reverse-geocode-client?latitude=${latitude}&longitude=${longitude}&localityLanguage=en`
    );
    if (response.ok) {
      const data = (await response.json()) as { locality?: string; city?: string; principalSubdivision?: string };
      const parts = uniqueParts([data.locality, data.city, data.principalSubdivision]);
      if (parts.length > 0) return parts.join(', ');
    }
  } catch {
    // The pin is still saved when the street name cannot be looked up.
  }
  return `${latitude.toFixed(5)}, ${longitude.toFixed(5)}`;
}

async function readCurrentPlace(): Promise<CurrentPin> {
  if (!window.isSecureContext) {
    throw new Error('Location only works on a secure connection. Open the site with https.');
  }
  if (!navigator.geolocation) throw new Error('This browser cannot read your location.');
  let position: GeolocationPosition;
  try {
    position = await readPosition({ enableHighAccuracy: false, timeout: 10000, maximumAge: 0 });
  } catch (err) {
    const code = typeof err === 'object' && err && 'code' in err ? (err as { code: number }).code : 0;
    if (code === 1) throw new Error(locationError(err, 'Allow location access so we can fill your address.'));
    try {
      position = await readPosition({ enableHighAccuracy: true, timeout: 20000, maximumAge: 0 });
    } catch (retry) {
      throw new Error(locationError(retry, 'Could not get your current location.'));
    }
  }
  const latitude = position.coords.latitude;
  const longitude = position.coords.longitude;
  return { latitude, longitude, address: await reverseAddress(latitude, longitude) };
}

function AddressFields({
  label,
  address,
  setAddress,
  landmark,
  setLandmark,
  coords,
  locating,
  onLocate,
}: {
  label: string;
  address: string;
  setAddress: (value: string) => void;
  landmark: string;
  setLandmark: (value: string) => void;
  coords: { latitude: number; longitude: number } | null;
  locating: boolean;
  onLocate: () => void;
}) {
  return (
    <>
      <div className="wm-field">
        <span>{label}</span>
        <input
          value={address}
          onChange={(event) => setAddress(event.target.value)}
          placeholder="House no., street, barangay"
          autoComplete="street-address"
          aria-label={label}
          required
        />
        <button className="wm-locate" type="button" onClick={onLocate} disabled={locating}>
          <Glyph name="pin" />
          {locating ? 'Finding you…' : coords ? 'Pinned · update location' : 'Use my current location'}
        </button>
      </div>
      <label className="wm-field">
        <span>
          Landmark <i>optional</i>
        </span>
        <textarea
          value={landmark}
          onChange={(event) => setLandmark(event.target.value)}
          placeholder="Gate color, nearby store, how to find the house"
          rows={2}
          maxLength={240}
        />
      </label>
    </>
  );
}

type IceProduct = {
  id: string;
  name: string;
  price: number;
  stock_quantity: number | null;
  image_url: string | null;
};

export function IceCubesPage() {
  const [products, setProducts] = useState<IceProduct[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [qty, setQty] = useState<Record<string, number>>({});
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [address, setAddress] = useState('');
  const [landmark, setLandmark] = useState('');
  const [coords, setCoords] = useState<{ latitude: number; longitude: number } | null>(null);
  const [locating, setLocating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [orderId, setOrderId] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    void supabase
      .from('products')
      .select('id,name,price,stock_quantity,image_url')
      .eq('category', 'ice')
      .eq('is_available', true)
      .order('sort_order')
      .then(({ data, error: err }) => {
        if (err) setError(friendly(err.message));
        setProducts((data ?? []) as IceProduct[]);
        setLoaded(true);
      });
  }, []);

  const lines = useMemo(
    () =>
      products
        .filter((product) => (qty[product.id] ?? 0) > 0)
        .map((product) => {
          const quantity = qty[product.id];
          const price = Number(product.price);
          return { product, quantity, price, line: price * quantity };
        }),
    [products, qty]
  );
  const chosen = useMemo(
    () => lines.map((line) => ({ product_id: line.product.id, quantity: line.quantity })),
    [lines]
  );
  const orderTotal = lines.reduce((sum, line) => sum + line.line, 0);
  const itemCount = lines.reduce((sum, line) => sum + line.quantity, 0);

  function changeQty(id: string, next: number) {
    const product = products.find((item) => item.id === id);
    const cap = product?.stock_quantity;
    const quantity = cap == null ? Math.max(0, next) : Math.min(Math.max(0, next), Math.max(cap, 0));
    setQty((current) => ({ ...current, [id]: quantity }));
  }

  function useCurrentLocation() {
    setLocating(true);
    setError(null);
    void readCurrentPlace()
      .then((place) => {
        setCoords({ latitude: place.latitude, longitude: place.longitude });
        setAddress(place.address);
      })
      .catch((err: unknown) => {
        setError(err instanceof Error ? err.message : 'Could not get your current location.');
      })
      .finally(() => setLocating(false));
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    const order = {
      p_customer_name: name,
      p_contact_number: phone,
      p_delivery_address: address,
      p_landmark: landmark.trim(),
      p_notes: '',
      p_items: chosen,
    };
    let result = await supabase.rpc('create_public_ice_order', {
      ...order,
      p_latitude: coords?.latitude ?? null,
      p_longitude: coords?.longitude ?? null,
    });
    if (result.error && coords && /could not find the function|schema cache|PGRST202/i.test(result.error.message)) {
      result = await supabase.rpc('create_public_ice_order', {
        ...order,
        p_notes: `pin:${coords.latitude},${coords.longitude}`,
      });
    }
    const { data, error: err } = result;
    setBusy(false);
    if (err) {
      setError(friendly(err.message) ?? 'Ice ordering is not open yet. The station still needs the database update.');
      return;
    }
    setOrderId((data as { order_id?: string } | null)?.order_id ?? 'saved');
    document.getElementById('ice-order')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  function orderAgain() {
    setOrderId(null);
    setQty({});
    setLandmark('');
    setError(null);
  }

  return (
    <main className="wm-page wm-shop">
      <section className="wm-intro wm-intro-compact">
        <p className="wm-label">02 · Ice cubes</p>
        <h1>Ice, bagged and delivered cold.</h1>
        <p className="wm-lead">Pick what you need, tell us where to bring it, and we'll take it from there.</p>
      </section>

      <div className="wm-shop-grid">
        <section aria-labelledby="ice-list-title">
          <h2 id="ice-list-title" className="wm-list-title">
            Choose your ice
          </h2>
          {!loaded ? (
            <ul className="wm-items" aria-busy="true">
              {[0, 1, 2].map((key) => (
                <li key={key} className="wm-item is-skeleton" />
              ))}
            </ul>
          ) : products.length === 0 ? (
            <div className="wm-empty-state">
              <p>{error ?? 'Ice products will show here once the station lists them.'}</p>
              <Link className="wm-link" to="/contact">
                Contact the station <Glyph name="arrow" />
              </Link>
            </div>
          ) : (
            <ul className="wm-items">
              {products.map((product, index) => {
                const src = publicWrsAssetUrl(supabase, product.image_url);
                const count = qty[product.id] ?? 0;
                const out = product.stock_quantity != null && product.stock_quantity <= 0;
                return (
                  <li
                    key={product.id}
                    className={`wm-item wm-enter${count > 0 ? ' is-picked' : ''}${out ? ' is-out' : ''}`}
                    style={{ '--i': index } as CSSProperties}
                  >
                    <span className="wm-item-photo">{src ? <img src={src} alt="" /> : <Glyph name="ice" />}</span>
                    <span className="wm-item-text">
                      <strong>{product.name}</strong>
                      <span>{out ? 'Out of stock' : money(Number(product.price))}</span>
                    </span>
                    {count === 0 ? (
                      <button type="button" className="wm-add" disabled={out} onClick={() => changeQty(product.id, 1)}>
                        Add
                      </button>
                    ) : (
                      <Stepper
                        value={count}
                        max={product.stock_quantity}
                        label={product.name}
                        onChange={(next) => changeQty(product.id, next)}
                      />
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        {loaded && products.length === 0 ? null : (
        <form id="ice-order" className="wm-checkout" onSubmit={(event) => void submit(event)}>
          {orderId ? (
            <div className="wm-success">
              <span className="wm-success-mark">
                <Glyph name="check" />
              </span>
              <h2>Order received</h2>
              <p>We'll update you on your order using the number you left.</p>
              <button type="button" className="wm-btn wm-btn-ghost wm-btn-block" onClick={orderAgain}>
                Order again
              </button>
            </div>
          ) : (
            <>
              <h2>Delivery details</h2>
              <div className="wm-summary" aria-live="polite">
                {lines.length === 0 ? (
                  <p className="wm-muted">Nothing added yet. Tap Add on an item to start.</p>
                ) : (
                  <ul>
                    {lines.map(({ product, quantity, line }) => (
                      <li key={product.id}>
                        <span>
                          {quantity} × {product.name}
                        </span>
                        <b>{money(line)}</b>
                      </li>
                    ))}
                  </ul>
                )}
                <p className="wm-summary-total">
                  <span>Total</span>
                  <strong>{money(orderTotal)}</strong>
                </p>
              </div>
              <label className="wm-field">
                <span>Your name</span>
                <input value={name} onChange={(event) => setName(event.target.value)} autoComplete="name" required />
              </label>
              <label className="wm-field">
                <span>Mobile number</span>
                <input
                  type="tel"
                  value={phone}
                  onChange={(event) => setPhone(event.target.value)}
                  placeholder="09xx xxx xxxx"
                  inputMode="tel"
                  autoComplete="tel"
                  required
                />
              </label>
              <AddressFields
                label="Deliver to"
                address={address}
                setAddress={setAddress}
                landmark={landmark}
                setLandmark={setLandmark}
                coords={coords}
                locating={locating}
                onLocate={useCurrentLocation}
              />
              {error && products.length > 0 ? <p className="wm-error">{error}</p> : null}
              <button className="wm-btn wm-btn-block" type="submit" disabled={busy || chosen.length === 0}>
                {busy ? 'Sending…' : chosen.length === 0 ? 'Add ice to order' : `Place order · ${money(orderTotal)}`}
              </button>
            </>
          )}
        </form>
        )}
      </div>

      {!orderId && itemCount > 0 ? (
        <div className="wm-cartbar">
          <span>
            <small>
              {itemCount} {itemCount === 1 ? 'item' : 'items'}
            </small>
            <strong key={orderTotal} className="wm-pop">
              {money(orderTotal)}
            </strong>
          </span>
          <a className="wm-btn" href="#ice-order">
            Checkout
          </a>
        </div>
      ) : null}
    </main>
  );
}

type LaundryService = { id: string; name: string; price: number; unit_label: string };

function laundryPrice(price: number, unit: string) {
  const clean = unit.replace(/^per\s+/i, '');
  const amount = Number.isInteger(price) ? `₱${price}` : money(price);
  return `${amount} / ${clean}`;
}

export function LaundryPublicPage() {
  const [services, setServices] = useState<LaundryService[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [serviceId, setServiceId] = useState('');
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [address, setAddress] = useState('');
  const [landmark, setLandmark] = useState('');
  const [coords, setCoords] = useState<{ latitude: number; longitude: number } | null>(null);
  const [locating, setLocating] = useState(false);
  const [date, setDate] = useState('');
  const [time, setTime] = useState('');
  const [qty, setQty] = useState(1);
  const [error, setError] = useState<string | null>(null);
  const [bookingId, setBookingId] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    void supabase
      .from('laundry_services')
      .select('id,name,price,unit_label')
      .eq('is_available', true)
      .order('sort_order')
      .then(({ data, error: err }) => {
        if (err) setError(friendly(err.message));
        setServices((data ?? []) as LaundryService[]);
        setLoaded(true);
      });
  }, []);

  const selected = services.find((service) => service.id === serviceId) ?? null;
  const unit = selected ? selected.unit_label.replace(/^per\s+/i, '') : 'kg / pc';

  function useCurrentLocation() {
    setLocating(true);
    setError(null);
    void readCurrentPlace()
      .then((place) => {
        setCoords({ latitude: place.latitude, longitude: place.longitude });
        setAddress(place.address);
      })
      .catch((err: unknown) => {
        setError(err instanceof Error ? err.message : 'Could not get your current location.');
      })
      .finally(() => setLocating(false));
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!serviceId) {
      setError('Select a service.');
      return;
    }
    const scheduled = new Date(`${date}T${time}`);
    if (Number.isNaN(scheduled.getTime())) {
      setError('Choose a date and time.');
      return;
    }
    setBusy(true);
    setError(null);
    const booking = {
      p_customer_name: name,
      p_contact_number: phone,
      p_address: address,
      p_scheduled_for: scheduled.toISOString(),
      p_notes: landmark.trim(),
      p_items: [{ service_id: serviceId, quantity: qty }],
    };
    let result = await supabase.rpc('create_public_laundry_booking', {
      ...booking,
      p_latitude: coords?.latitude ?? null,
      p_longitude: coords?.longitude ?? null,
    });
    if (result.error && coords && /could not find the function|schema cache|PGRST202/i.test(result.error.message)) {
      result = await supabase.rpc('create_public_laundry_booking', {
        ...booking,
        p_notes: [landmark.trim(), `pin:${coords.latitude},${coords.longitude}`].filter(Boolean).join('\n'),
      });
    }
    const { data, error: err } = result;
    setBusy(false);
    if (err) {
      setError(friendly(err.message) ?? 'Laundry booking is not open yet. The station still needs the database update.');
      return;
    }
    setBookingId((data as { booking_id?: string } | null)?.booking_id ?? 'saved');
    document.getElementById('laundry-order')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  return (
    <main className="wm-page wm-shop">
      <section className="wm-intro wm-intro-compact">
        <p className="wm-label">03 · Laundry</p>
        <h1>Wash, dry, fold. We pick it up.</h1>
        <p className="wm-lead">Choose a service, set a pickup time, and we'll bring your clothes back clean and folded.</p>
      </section>

      <div className="wm-shop-grid">
        <section aria-labelledby="laundry-list-title">
          <h2 id="laundry-list-title" className="wm-list-title">
            Choose a service
          </h2>
          {!loaded ? (
            <ul className="wm-items" aria-busy="true">
              {[0, 1, 2].map((key) => (
                <li key={key} className="wm-item is-skeleton" />
              ))}
            </ul>
          ) : services.length === 0 ? (
            <div className="wm-empty-state">
              <p>{error ?? 'Laundry services will show here once the station lists them.'}</p>
              <Link className="wm-link" to="/contact">
                Contact the station <Glyph name="arrow" />
              </Link>
            </div>
          ) : (
            <ul className="wm-items" role="radiogroup" aria-labelledby="laundry-list-title">
              {services.map((service, index) => {
                const picked = serviceId === service.id;
                return (
                  <li key={service.id} className="wm-enter" style={{ '--i': index } as CSSProperties}>
                    <button
                      type="button"
                      role="radio"
                      aria-checked={picked}
                      className={`wm-item wm-item-pick${picked ? ' is-picked' : ''}`}
                      onClick={() => {
                        setServiceId(service.id);
                        setQty((current) => Math.max(1, current));
                      }}
                    >
                      <span className="wm-radio" aria-hidden />
                      <span className="wm-item-text">
                        <strong>{service.name}</strong>
                        <span>{service.unit_label}</span>
                      </span>
                      <b className="wm-item-price">{laundryPrice(Number(service.price), service.unit_label)}</b>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        {loaded && services.length === 0 ? null : (
        <form id="laundry-order" className="wm-checkout" onSubmit={(event) => void submit(event)}>
          {bookingId ? (
            <div className="wm-success">
              <span className="wm-success-mark">
                <Glyph name="check" />
              </span>
              <h2>Pickup booked</h2>
              <p>The laundry team can see your booking now. Need to change it? Message the station.</p>
            </div>
          ) : (
            <>
              <h2>Book a pickup</h2>
              <label className="wm-field">
                <span>Service</span>
                <select value={serviceId} onChange={(event) => setServiceId(event.target.value)} required disabled={services.length === 0}>
                  <option value="">{services.length === 0 ? 'No services listed yet' : 'Choose a service'}</option>
                  {services.map((service) => (
                    <option key={service.id} value={service.id}>
                      {service.name} · {laundryPrice(Number(service.price), service.unit_label)}
                    </option>
                  ))}
                </select>
              </label>
              <div className="wm-field wm-field-inline">
                <span>Estimated amount ({unit})</span>
                <Stepper value={qty} min={1} max={50} label={unit} onChange={setQty} />
              </div>
              <div className="wm-form-pair">
                <BookingDate value={date} onChange={setDate} />
                <label className="wm-field">
                  <span>Time</span>
                  <input type="time" value={time} onChange={(event) => setTime(event.target.value)} required />
                </label>
              </div>
              <AddressFields
                label="Pick up from"
                address={address}
                setAddress={setAddress}
                landmark={landmark}
                setLandmark={setLandmark}
                coords={coords}
                locating={locating}
                onLocate={useCurrentLocation}
              />
              <div className="wm-form-pair">
                <label className="wm-field">
                  <span>Your name</span>
                  <input value={name} onChange={(event) => setName(event.target.value)} autoComplete="name" required />
                </label>
                <label className="wm-field">
                  <span>Mobile number</span>
                  <input
                    type="tel"
                    value={phone}
                    onChange={(event) => setPhone(event.target.value)}
                    placeholder="09xx xxx xxxx"
                    inputMode="tel"
                    autoComplete="tel"
                    required
                  />
                </label>
              </div>
              {error && services.length > 0 ? <p className="wm-error">{error}</p> : null}
              <button className="wm-btn wm-btn-block" type="submit" disabled={busy || services.length === 0}>
                {busy ? 'Sending…' : 'Confirm pickup'}
              </button>
            </>
          )}
        </form>
        )}
      </div>

      {!bookingId && selected ? (
        <div className="wm-cartbar">
          <span>
            <small>
              {qty} {unit}
            </small>
            <strong>{selected.name}</strong>
          </span>
          <a className="wm-btn" href="#laundry-order">
            Book pickup
          </a>
        </div>
      ) : null}
    </main>
  );
}
