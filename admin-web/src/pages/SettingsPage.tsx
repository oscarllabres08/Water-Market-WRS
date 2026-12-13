import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Link, useSearchParams } from 'react-router-dom';

import { PasswordInput } from '../components/PasswordInput';
import { SettingsSection } from '../components/SettingsSection';
import { ModulePageHeader } from '../components/ModulePageHeader';
import { useAuth } from '../auth/AuthProvider';
import { useNotifications } from '../notifications/NotificationsProvider';
import { lookupStreetAddress } from '../lib/readCurrentPlace';
import { supabase } from '../lib/supabase';

function SettingsToggle({
  label,
  description,
  checked,
  disabled,
  onChange,
}: {
  label: string;
  description: string;
  checked: boolean;
  disabled?: boolean;
  onChange: (next: boolean) => void;
}) {
  return (
    <div className="settings-toggle-row">
      <div className="settings-toggle-copy">
        <strong>{label}</strong>
        <p>{description}</p>
      </div>
      <label className={`loyalty-toggle settings-toggle${checked ? ' loyalty-toggle--on' : ''}`}>
        <input
          type="checkbox"
          checked={checked}
          disabled={disabled}
          onChange={(e) => onChange(e.target.checked)}
          aria-label={label}
        />
        <span className="loyalty-toggle-track" aria-hidden />
        <span className="loyalty-toggle-label">{checked ? 'On' : 'Off'}</span>
      </label>
    </div>
  );
}

const CLEAR_HISTORY_CONFIRM_PHRASE = 'DELETE ALL HISTORY';

export function SettingsPage() {
  const { user, businessId, isStoreOwner } = useAuth();
  const [params] = useSearchParams();
  const sectionParam = params.get('section');
  const section = sectionParam === 'account' || sectionParam === 'notifications' ? sectionParam : 'general';
  const {
    notificationsEnabled,
    soundEnabled,
    prefsLoading,
    prefsSaving,
    updateNotificationPrefs,
  } = useNotifications();

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [passwordSaving, setPasswordSaving] = useState(false);
  const [passwordError, setPasswordError] = useState<string | null>(null);
  const [passwordSuccess, setPasswordSuccess] = useState<string | null>(null);

  const [downloadPinConfigured, setDownloadPinConfigured] = useState(false);
  const [downloadPinLoading, setDownloadPinLoading] = useState(true);
  const [downloadPin, setDownloadPin] = useState('');
  const [downloadPinConfirm, setDownloadPinConfirm] = useState('');
  const [downloadPinPassword, setDownloadPinPassword] = useState('');
  const [downloadPinSaving, setDownloadPinSaving] = useState(false);
  const [downloadPinError, setDownloadPinError] = useState<string | null>(null);
  const [downloadPinSuccess, setDownloadPinSuccess] = useState<string | null>(null);

  const [clearConfirmText, setClearConfirmText] = useState('');
  const [clearPassword, setClearPassword] = useState('');
  const [clearBusy, setClearBusy] = useState(false);
  const [clearError, setClearError] = useState<string | null>(null);
  const [clearSuccess, setClearSuccess] = useState<string | null>(null);

  const [storeLatitude, setStoreLatitude] = useState<number | null>(null);
  const [storeLongitude, setStoreLongitude] = useState<number | null>(null);
  const [storeAddress, setStoreAddress] = useState('');
  const [storeLocationLoading, setStoreLocationLoading] = useState(true);
  const [storeLocating, setStoreLocating] = useState(false);
  const [storeLocationError, setStoreLocationError] = useState<string | null>(null);
  const [storeLocationSuccess, setStoreLocationSuccess] = useState<string | null>(null);

  const onNotifToggle = useCallback(
    (enabled: boolean) => {
      void updateNotificationPrefs({
        notifications_enabled: enabled,
        notification_sound_enabled: enabled ? soundEnabled : false,
      });
    },
    [soundEnabled, updateNotificationPrefs]
  );

  const onSoundToggle = useCallback(
    (enabled: boolean) => {
      void updateNotificationPrefs({ notification_sound_enabled: enabled });
    },
    [updateNotificationPrefs]
  );

  useEffect(() => {
    setPasswordError(null);
    setPasswordSuccess(null);
  }, [currentPassword, newPassword, confirmPassword]);

  useEffect(() => {
    setDownloadPinError(null);
  }, [downloadPin, downloadPinConfirm, downloadPinPassword]);

  useEffect(() => {
    setClearError(null);
    setClearSuccess(null);
  }, [clearConfirmText, clearPassword]);

  const loadDownloadPinStatus = useCallback(async () => {
    if (!businessId) {
      setDownloadPinConfigured(false);
      setDownloadPinLoading(false);
      return;
    }
    setDownloadPinLoading(true);
    const { data, error } = await supabase
      .from('profiles')
      .select('seller_download_pin')
      .eq('user_id', businessId)
      .maybeSingle();
    if (error) {
      setDownloadPinError(error.message);
      setDownloadPinConfigured(false);
    } else {
      setDownloadPinConfigured(!!String(data?.seller_download_pin ?? '').trim());
    }
    setDownloadPinLoading(false);
  }, [businessId]);

  useEffect(() => {
    void loadDownloadPinStatus();
  }, [loadDownloadPinStatus]);

  const loadStoreLocation = useCallback(async () => {
    if (!businessId) {
      setStoreLocationLoading(false);
      return;
    }
    setStoreLocationLoading(true);
    const { data, error } = await supabase
      .from('profiles')
      .select('latitude,longitude,store_address')
      .eq('user_id', businessId)
      .maybeSingle();
    if (error) {
      setStoreLocationError(error.message);
    } else {
      setStoreLatitude(typeof data?.latitude === 'number' ? data.latitude : null);
      setStoreLongitude(typeof data?.longitude === 'number' ? data.longitude : null);
      setStoreAddress(String(data?.store_address ?? ''));
    }
    setStoreLocationLoading(false);
  }, [businessId]);

  useEffect(() => {
    void loadStoreLocation();
  }, [loadStoreLocation]);

  async function useCurrentStoreLocation() {
    if (!businessId) {
      setStoreLocationError('Missing store account.');
      return;
    }
    if (!navigator.geolocation) {
      setStoreLocationError('This browser cannot read your location.');
      return;
    }
    setStoreLocating(true);
    setStoreLocationError(null);
    setStoreLocationSuccess(null);
    try {
      const position = await new Promise<GeolocationPosition>((resolve, reject) => {
        navigator.geolocation.getCurrentPosition(resolve, reject, {
          enableHighAccuracy: true,
          timeout: 20000,
          maximumAge: 0,
        });
      });
      const latitude = position.coords.latitude;
      const longitude = position.coords.longitude;
      const address = await lookupStreetAddress(latitude, longitude);
      const { data: saved, error } = await supabase.rpc('seller_save_store_location', {
        p_latitude: latitude,
        p_longitude: longitude,
        p_address: address,
      });
      if (error) {
        throw new Error(
          /seller_save_store_location|schema cache|does not exist/i.test(error.message)
            ? 'Location save is not ready yet. Run supabase/migrations/0030_public_store_location.sql in the Supabase SQL Editor, then try again.'
            : error.message
        );
      }
      const result = saved as { ok?: boolean; message?: string } | null;
      if (result && result.ok === false) {
        throw new Error(result.message ?? 'The store location was not saved.');
      }
      setStoreLatitude(latitude);
      setStoreLongitude(longitude);
      setStoreAddress(address);
      setStoreLocationSuccess('Store location saved. Routes to customers start from here.');
    } catch (err) {
      const geo = err as GeolocationPositionError;
      if (typeof geo?.code === 'number') {
        setStoreLocationError(geo.code === 1 ? 'Location permission was denied.' : 'Could not get your current location.');
      } else {
        setStoreLocationError(err instanceof Error ? err.message : 'Could not save the store location.');
      }
    } finally {
      setStoreLocating(false);
    }
  }

  async function onSetDownloadPin(e: FormEvent) {
    e.preventDefault();
    if (!user?.email) {
      setDownloadPinError('Missing account email.');
      return;
    }
    setDownloadPinError(null);
    setDownloadPinSuccess(null);

    if (!downloadPin || !downloadPinConfirm || !downloadPinPassword) {
      setDownloadPinError('Please fill in all fields.');
      return;
    }
    if (downloadPin.length < 4) {
      setDownloadPinError('PIN must be at least 4 characters.');
      return;
    }
    if (downloadPin.length > 32) {
      setDownloadPinError('PIN must be at most 32 characters.');
      return;
    }
    if (downloadPin !== downloadPinConfirm) {
      setDownloadPinError('PIN and confirm PIN do not match.');
      return;
    }

    setDownloadPinSaving(true);
    const { error: verifyError } = await supabase.auth.signInWithPassword({
      email: user.email,
      password: downloadPinPassword,
    });
    if (verifyError) {
      setDownloadPinError('Account password is incorrect.');
      setDownloadPinSaving(false);
      return;
    }

    const { error: pinError } = await supabase.rpc('set_seller_download_pin', {
      p_new_pin: downloadPin.trim(),
    });
    if (pinError) {
      setDownloadPinError(pinError.message);
      setDownloadPinSaving(false);
      return;
    }

    setDownloadPin('');
    setDownloadPinConfirm('');
    setDownloadPinPassword('');
    setDownloadPinConfigured(true);
    setDownloadPinSuccess('Download PIN saved successfully. You can use it now on the seller app download page.');
    setDownloadPinSaving(false);
    void loadDownloadPinStatus();
  }

  async function onChangePassword(e: FormEvent) {
    e.preventDefault();
    if (!user?.email) {
      setPasswordError('Missing account email.');
      return;
    }
    setPasswordError(null);
    setPasswordSuccess(null);

    if (!currentPassword || !newPassword || !confirmPassword) {
      setPasswordError('Please fill in all password fields.');
      return;
    }
    if (newPassword.length < 6) {
      setPasswordError('New password must be at least 6 characters.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setPasswordError('New password and confirm password do not match.');
      return;
    }

    setPasswordSaving(true);
    const { error: verifyError } = await supabase.auth.signInWithPassword({
      email: user.email,
      password: currentPassword,
    });
    if (verifyError) {
      setPasswordError('Current password is incorrect.');
      setPasswordSaving(false);
      return;
    }

    const { error: updateError } = await supabase.auth.updateUser({ password: newPassword });
    if (updateError) {
      setPasswordError(updateError.message);
      setPasswordSaving(false);
      return;
    }

    setCurrentPassword('');
    setNewPassword('');
    setConfirmPassword('');
    setPasswordSuccess('Password updated successfully.');
    setPasswordSaving(false);
  }

  async function onClearSalesHistory(e: FormEvent) {
    e.preventDefault();
    if (!user?.email) {
      setClearError('Missing account email.');
      return;
    }
    setClearError(null);
    setClearSuccess(null);

    if (clearConfirmText.trim() !== CLEAR_HISTORY_CONFIRM_PHRASE) {
      setClearError(`Type exactly "${CLEAR_HISTORY_CONFIRM_PHRASE}" to confirm.`);
      return;
    }
    if (!clearPassword.trim()) {
      setClearError('Enter your admin password.');
      return;
    }

    setClearBusy(true);
    const { error: verifyError } = await supabase.auth.signInWithPassword({
      email: user.email,
      password: clearPassword,
    });
    if (verifyError) {
      setClearError('Account password is incorrect.');
      setClearBusy(false);
      return;
    }

    const { data: raw, error: rpcError } = await supabase.rpc('owner_clear_store_sales_history');
    if (rpcError) {
      const hint = rpcError.message.includes('owner_clear_store_sales_history')
        ? ' Run supabase/migrations/0001_wrs_baseline.sql in the Supabase SQL Editor.'
        : '';
      setClearError(rpcError.message + hint);
      setClearBusy(false);
      return;
    }

    const res = raw as {
      ok?: boolean;
      deleted_orders?: number;
      deleted_pos_sales?: number;
    } | null;
    if (res?.ok !== true) {
      setClearError('Could not clear history.');
      setClearBusy(false);
      return;
    }

    setClearConfirmText('');
    setClearPassword('');
    setClearSuccess(
      `Cleared: ${res.deleted_orders ?? 0} online order(s), ${res.deleted_pos_sales ?? 0} POS sale(s). Products, inventory, and expenses were not changed.`
    );
    setClearBusy(false);
  }

  return (
    <div className="settings-page">
      <ModulePageHeader
        title={section === 'account' ? 'Account Settings' : section === 'notifications' ? 'Notification' : 'General Settings'}
        subtitle={
          section === 'account'
            ? 'Change the password for this store owner account.'
            : section === 'notifications'
              ? 'Choose which alerts and sounds this dashboard plays.'
              : 'Store tools, staff access, and the rider download PIN.'
        }
      />

      {section === 'general' ? (
        <div className="settings-shortcuts">
          <Link to="/wrs-management/staff" className="station-action">
            <span>
              <strong>Staff management</strong>
              <small>Approve rider accounts for this station</small>
            </span>
            <span aria-hidden>→</span>
          </Link>
          <Link to="/wrs-management/ewallet" className="station-action">
            <span>
              <strong>E-wallet</strong>
              <small>GCash and payment QR used at the store</small>
            </span>
            <span aria-hidden>→</span>
          </Link>
        </div>
      ) : null}

      {section === 'notifications' ? (
      <SettingsSection
        title="Notification settings"
        subtitle="Pop-ups and sound for new orders and activity"
        defaultOpen
        icon={
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" aria-hidden>
            <path
              d="M18 8a6 6 0 10-12 0c0 7-3 9-3 9h18s-3-2-3-9M13.7 21a2 2 0 01-3.4 0"
              stroke="currentColor"
              strokeWidth="1.8"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
        }
      >
        {prefsLoading ? <p className="muted-block">Loading preferences…</p> : null}
        <SettingsToggle
          label="Receive notifications"
          description="Show pop-ups when new orders, deliveries, and other store activity arrive."
          checked={notificationsEnabled}
          disabled={prefsLoading || prefsSaving}
          onChange={onNotifToggle}
        />
        <div className="settings-divider" />
        <SettingsToggle
          label="Notification sound"
          description="Play a sound when a new notification appears in the admin panel."
          checked={soundEnabled}
          disabled={!notificationsEnabled || prefsLoading || prefsSaving}
          onChange={onSoundToggle}
        />
        {prefsSaving ? <p className="muted-block settings-saving-hint">Saving…</p> : null}
      </SettingsSection>
      ) : null}

      {section === 'account' ? (
      <SettingsSection
        title="Account settings"
        subtitle="Change your login password"
        defaultOpen
        icon={
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" aria-hidden>
            <circle cx="12" cy="8" r="3.5" stroke="currentColor" strokeWidth="1.8" />
            <path d="M5 20c0-3.9 3.1-7 7-7s7 3.1 7 7" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
          </svg>
        }
      >
        <p className="muted-block settings-account-email">
          Signed in as <strong>{user?.email ?? '—'}</strong>
        </p>
        {passwordError ? <p className="error-text module-alert">{passwordError}</p> : null}
        {passwordSuccess ? <p className="success-text module-alert">{passwordSuccess}</p> : null}
        <form className="settings-password-form" onSubmit={(e) => void onChangePassword(e)}>
          <div className="field">
            <label htmlFor="current-password">Current password</label>
            <PasswordInput
              id="current-password"
              autoComplete="current-password"
              placeholder="Enter current password"
              value={currentPassword}
              onChange={(e) => setCurrentPassword(e.target.value)}
            />
          </div>
          <div className="settings-form-grid">
            <div className="field">
              <label htmlFor="new-password">New password</label>
              <PasswordInput
                id="new-password"
                autoComplete="new-password"
                placeholder="Min. 6 characters"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
              />
            </div>
            <div className="field">
              <label htmlFor="confirm-password">Confirm new password</label>
              <PasswordInput
                id="confirm-password"
                autoComplete="new-password"
                placeholder="Confirm new password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
              />
            </div>
          </div>
          <button type="submit" className="btn btn-primary btn-sm" disabled={passwordSaving}>
            {passwordSaving ? 'Updating…' : 'Change password'}
          </button>
        </form>
      </SettingsSection>
      ) : null}

      {section === 'general' ? (
      <div className="settings-board">
      <div className="settings-board-main">
      <section className="settings-store-card">
        <div className="settings-store-main">
          <span className="settings-section-icon" aria-hidden>
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none">
              <path d="M12 21s7-6.2 7-11a7 7 0 10-14 0c0 4.8 7 11 7 11z" stroke="currentColor" strokeWidth="1.8" />
              <circle cx="12" cy="10" r="2.2" stroke="currentColor" strokeWidth="1.8" />
            </svg>
          </span>
          <div className="settings-store-copy">
            <strong>Store location</strong>
            <p>
              {storeLocationLoading
                ? 'Loading store location…'
                : storeLatitude != null && storeLongitude != null
                  ? storeAddress || `${storeLatitude.toFixed(5)}, ${storeLongitude.toFixed(5)}`
                  : 'No pin yet. Routes still use the station address.'}
            </p>
          </div>
        </div>
        <button type="button" className="btn btn-primary btn-sm" disabled={storeLocating || storeLocationLoading} onClick={() => void useCurrentStoreLocation()}>
          {storeLocating ? 'Getting location…' : 'Use current location'}
        </button>
        {storeLocationError ? <p className="error-text module-alert settings-store-note">{storeLocationError}</p> : null}
        {storeLocationSuccess ? <p className="success-text module-alert settings-store-note">{storeLocationSuccess}</p> : null}
      </section>
      <SettingsSection
        title="Seller app download PIN"
        subtitle="PIN required on the public download page to unlock the Seller app APK"
        icon={
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" aria-hidden>
            <rect x="5" y="11" width="14" height="10" rx="2" stroke="currentColor" strokeWidth="1.8" />
            <path
              d="M8 11V8a4 4 0 118 0v3"
              stroke="currentColor"
              strokeWidth="1.8"
              strokeLinecap="round"
            />
          </svg>
        }
      >
        {downloadPinLoading ? <p className="muted-block">Loading PIN status…</p> : null}
        {!downloadPinLoading ? (
          <p className="muted-block settings-account-email">
            Status:{' '}
            <strong>{downloadPinConfigured ? 'PIN is set' : 'No PIN set yet — seller download stays locked'}</strong>
          </p>
        ) : null}
        <p className="muted-block settings-pin-hint">
          Single-store download page — only this admin PIN is checked. No store code needed on the download site.
        </p>
        {downloadPinError ? <p className="error-text module-alert">{downloadPinError}</p> : null}
        {downloadPinSuccess ? <p className="success-text module-alert">{downloadPinSuccess}</p> : null}
        <form className="settings-password-form" onSubmit={(e) => void onSetDownloadPin(e)}>
          <div className="settings-form-grid">
            <div className="field">
              <label htmlFor="download-pin">Set PIN to download seller app</label>
              <PasswordInput
                id="download-pin"
                autoComplete="new-password"
                placeholder="Min. 4 characters"
                value={downloadPin}
                onChange={(e) => setDownloadPin(e.target.value)}
                maxLength={32}
              />
            </div>
            <div className="field">
              <label htmlFor="download-pin-confirm">Confirm PIN</label>
              <PasswordInput
                id="download-pin-confirm"
                autoComplete="new-password"
                placeholder="Confirm new PIN"
                value={downloadPinConfirm}
                onChange={(e) => setDownloadPinConfirm(e.target.value)}
                maxLength={32}
              />
            </div>
          </div>
          <div className="field">
            <label htmlFor="download-pin-password">Enter account password to verify it&apos;s you</label>
            <PasswordInput
              id="download-pin-password"
              autoComplete="current-password"
              placeholder="Your admin login password"
              value={downloadPinPassword}
              onChange={(e) => setDownloadPinPassword(e.target.value)}
            />
          </div>
          <button type="submit" className="btn btn-primary btn-sm" disabled={downloadPinSaving}>
            {downloadPinSaving ? 'Saving…' : downloadPinConfigured ? 'Update download PIN' : 'Set download PIN'}
          </button>
        </form>
      </SettingsSection>
      </div>

      <div className="settings-board-side">
      {isStoreOwner ? (
        <SettingsSection
          title="Clear sales & order history"
          subtitle="Permanent delete for this store only (owner password required)"
          icon={
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" aria-hidden>
              <path
                d="M4 7h16M9 7V5h6v2M10 11v6M14 11v6M6 7l1 14h10l1-14"
                stroke="currentColor"
                strokeWidth="1.8"
                strokeLinecap="round"
              />
            </svg>
          }
        >
          <div className="settings-danger-callout">
            <p>
              <strong>This cannot be undone.</strong> Removes all online orders, walk-in POS sales, borrowed container
              records, loyalty points/vouchers for your store, and admin/staff order notifications.
            </p>
            <p className="muted-block">
              Keeps: products & stock, business expenses, customer accounts, and staff accounts.
            </p>
          </div>
          {clearError ? <p className="error-text module-alert">{clearError}</p> : null}
          {clearSuccess ? <p className="success-text module-alert">{clearSuccess}</p> : null}
          <form className="settings-password-form" onSubmit={(e) => void onClearSalesHistory(e)}>
            <div className="field">
              <label htmlFor="clear-confirm">
                Type <strong>{CLEAR_HISTORY_CONFIRM_PHRASE}</strong> to confirm
              </label>
              <input
                id="clear-confirm"
                type="text"
                autoComplete="off"
                placeholder={CLEAR_HISTORY_CONFIRM_PHRASE}
                value={clearConfirmText}
                onChange={(e) => setClearConfirmText(e.target.value)}
              />
            </div>
            <div className="field">
              <label htmlFor="clear-password">Owner / admin password</label>
              <PasswordInput
                id="clear-password"
                autoComplete="current-password"
                placeholder="Your admin login password"
                value={clearPassword}
                onChange={(e) => setClearPassword(e.target.value)}
              />
            </div>
            <button type="submit" className="btn btn-danger btn-sm" disabled={clearBusy}>
              {clearBusy ? 'Clearing…' : 'Clear all order & sales history'}
            </button>
          </form>
        </SettingsSection>
      ) : null}

      <SettingsSection
        title="Help"
        subtitle="Quick guide for using the admin panel"
        icon={
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" aria-hidden>
            <circle cx="12" cy="12" r="9" stroke="currentColor" strokeWidth="1.8" />
            <path d="M9.5 9a2.5 2.5 0 015 1c0 2-2.5 1.8-2.5 3.5M12 17h.01" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
          </svg>
        }
      >
        <ul className="loyalty-help-list settings-help-list">
          <li>
            <strong>Dashboard</strong> — View today&apos;s sales, pending orders, expenses, and net income.
          </li>
          <li>
            <strong>POS</strong> — Record walk-in sales. Online orders appear on the Dashboard and in Sales.
          </li>
          <li>
            <strong>Inventory</strong> — Add products, stock levels, and loyalty-eligible items.
          </li>
          <li>
            <strong>Loyalty points</strong> — Enable the program and verify customer voucher codes.
          </li>
          <li>
            <strong>Expenses</strong> — Log water, electric, salaries, gas allowance, and other costs for net income.
          </li>
          <li>
            <strong>Staff management</strong> — Approve or manage seller accounts linked to your store.
          </li>
          <li>
            <strong>Notifications</strong> — Use the bell icon (top-right) to see order and activity alerts.
          </li>
        </ul>
      </SettingsSection>
      </div>
      </div>
      ) : null}
    </div>
  );
}
