import { supabase } from './supabase';

const GUEST_KEY = 'wm-support-guest';
const NAME_KEY = 'wm-support-name';
const CONTACT_KEY = 'wm-support-contact';
const STARTED_KEY = 'wm-support-started';

export type SupportMessage = {
  id: string;
  sender: 'customer' | 'admin' | 'system';
  body: string;
  created_at: string;
};

export type SupportFaq = {
  id: string;
  question: string;
  answer: string;
  sort_order?: number;
  is_published?: boolean;
};

export type GuestSnapshot = {
  thread: {
    id: string;
    visitor_name: string;
    visitor_contact: string | null;
    customer_unread: number;
    status: string;
  } | null;
  messages: SupportMessage[];
};

function uuid() {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') return crypto.randomUUID();
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (char) => {
    const rand = (Math.random() * 16) | 0;
    const value = char === 'x' ? rand : (rand & 0x3) | 0x8;
    return value.toString(16);
  });
}

export function guestKey() {
  const saved = localStorage.getItem(GUEST_KEY);
  if (saved && /^[0-9a-f-]{36}$/i.test(saved)) return saved;
  const next = uuid();
  localStorage.setItem(GUEST_KEY, next);
  return next;
}

export function savedGuestProfile() {
  return {
    name: localStorage.getItem(NAME_KEY) ?? '',
    contact: localStorage.getItem(CONTACT_KEY) ?? '',
    started: localStorage.getItem(STARTED_KEY) === '1',
  };
}

export function supportSetupMessage(message: string) {
  if (/support_|schema cache|does not exist|could not find the function/i.test(message)) {
    return 'Chat is not set up yet. Run supabase/migrations/0026_support_chat.sql in the Supabase SQL Editor, then try again.';
  }
  return message;
}

export async function loadGuestChat(): Promise<GuestSnapshot> {
  const { data, error } = await supabase.rpc('support_guest_messages', { p_key: guestKey() });
  if (error) throw error;
  const row = (data ?? {}) as GuestSnapshot;
  return {
    thread: row.thread ?? null,
    messages: Array.isArray(row.messages) ? row.messages : [],
  };
}

export async function sendGuestMessage(body: string, profile: { name: string; contact?: string }) {
  const name = profile.name.trim();
  const contact = (profile.contact ?? '').trim();
  const { data, error } = await supabase.rpc('support_guest_send', {
    p_key: guestKey(),
    p_name: name,
    p_contact: contact || null,
    p_body: body.trim(),
  });
  if (error) throw error;
  localStorage.setItem(NAME_KEY, name);
  if (contact) localStorage.setItem(CONTACT_KEY, contact);
  localStorage.setItem(STARTED_KEY, '1');
  return data as SupportMessage;
}

export async function markGuestRead() {
  const { error } = await supabase.rpc('support_guest_mark_read', { p_key: guestKey() });
  if (error) throw error;
}

export async function deleteGuestChat() {
  const { error } = await supabase.rpc('support_guest_delete', { p_key: guestKey() });
  if (error) throw error;
  localStorage.removeItem(STARTED_KEY);
}

export async function loadPublishedFaqs(): Promise<SupportFaq[]> {
  const { data, error } = await supabase
    .from('support_faqs')
    .select('id,question,answer,sort_order')
    .eq('is_published', true)
    .order('sort_order', { ascending: true });
  if (error) throw error;
  return (data ?? []) as SupportFaq[];
}
