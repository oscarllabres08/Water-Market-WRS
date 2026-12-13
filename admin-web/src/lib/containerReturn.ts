import type { SupabaseClient } from '@supabase/supabase-js';

import { isPosCustomerRowId, posNameFromRowId } from './posPayment';

function customerNameForPosReturn(customerId: string, fallbackName: string): string {
  if (fallbackName.trim()) return fallbackName.trim();
  if (customerId.startsWith('walkin-')) {
    try {
      const decoded = decodeURIComponent(customerId.slice('walkin-'.length)).trim();
      if (decoded) return decoded;
    } catch {
      /* use the stored key below */
    }
  }
  const key = posNameFromRowId(customerId);
  if (!key) return fallbackName;
  return key
    .split(/\s+/)
    .map((w) => (w ? w.charAt(0).toUpperCase() + w.slice(1) : w))
    .join(' ');
}

export type ContainerReturnResult =
  | { ok: true; outstandingRemaining?: number }
  | { ok: false; message: string };

export function parseContainerIds(notes: string | null | undefined): string[] {
  if (!notes?.trim()) return [];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const part of notes.split(/[,;]+/)) {
    const id = part.trim();
    if (!id) continue;
    const key = id.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(id);
  }
  return out;
}

export function isPlaceholderContainerLabel(label: string): boolean {
  return label.startsWith('#');
}

/** One label per borrowed container. Extra containers without a saved code use #1, #2, … */
export function containerLabelsForCustomer(notes: string | null | undefined, outstanding: number): string[] {
  if (outstanding < 1) return [];
  const parsed = parseContainerIds(notes);
  const codes = parsed.slice(0, outstanding);
  const missing = outstanding - codes.length;
  const placeholders = Array.from({ length: missing }, (_, i) => `#${i + 1}`);
  return [...codes, ...placeholders];
}

export function joinContainerIds(ids: string[]): string {
  return ids.join(',');
}

function rpcHint(message: string): string {
  const m = message.toLowerCase();
  if (
    m.includes('could not choose the best candidate function') ||
    m.includes('could not find') ||
    m.includes('schema cache') ||
    m.includes('42883') ||
    m.includes('404') ||
    m.includes('pgrst202')
  ) {
    return ' Run supabase/migrations/0024_container_lend_return.sql once in the Supabase SQL Editor, then try again.';
  }
  return '';
}

function parseRpcPayload(raw: unknown): { ok?: boolean; message?: string; outstanding_remaining?: number } | null {
  if (raw == null) return null;
  if (typeof raw === 'object') return raw as { ok?: boolean; message?: string; outstanding_remaining?: number };
  if (typeof raw === 'string') {
    try {
      return JSON.parse(raw) as { ok?: boolean; message?: string; outstanding_remaining?: number };
    } catch {
      return null;
    }
  }
  return null;
}

function codesForQuantity(raw: string | null, quantity: number): string | null {
  const codes = parseContainerIds(raw).filter((code) => !isPlaceholderContainerLabel(code));
  if (codes.length < 1) return null;
  if (codes.length === quantity) return joinContainerIds(codes);
  if (codes.length > quantity) return joinContainerIds(codes.slice(0, quantity));
  return null;
}

function canTryOtherLedger(message: string): boolean {
  const m = message.toLowerCase();
  return (
    m.includes('no borrowed') ||
    m.includes('no orders found') ||
    m.includes('not found on this customer') ||
    m.includes('customer not found')
  );
}

async function returnOnPos(
  supabase: SupabaseClient,
  name: string,
  quantity: number,
  containerNumbers: string | null
): Promise<ContainerReturnResult> {
  const { data: raw, error } = await supabase.rpc('seller_record_pos_container_return', {
    p_customer_name: name,
    p_quantity: quantity,
    p_container_numbers: containerNumbers,
  });
  if (error) return { ok: false, message: error.message + rpcHint(error.message) };
  const res = parseRpcPayload(raw);
  if (res?.ok === false) return { ok: false, message: res.message ?? 'Could not record return.' };
  return { ok: true, outstandingRemaining: res?.outstanding_remaining };
}

async function returnOnProfile(
  supabase: SupabaseClient,
  customerId: string,
  quantity: number,
  containerNumbers: string | null
): Promise<ContainerReturnResult> {
  const { data: raw, error } = await supabase.rpc('seller_record_container_return', {
    p_customer_id: customerId,
    p_quantity: quantity,
    p_order_id: null,
    p_container_numbers: containerNumbers,
  });
  if (error) return { ok: false, message: error.message + rpcHint(error.message) };
  const res = parseRpcPayload(raw);
  if (res?.ok === false) return { ok: false, message: res.message ?? 'Could not record return.' };
  return { ok: true, outstandingRemaining: res?.outstanding_remaining };
}

export async function recordContainerReturn(
  supabase: SupabaseClient,
  params: {
    customerId: string;
    customerName?: string;
    quantity: number;
    containerNumbers?: string | null;
  }
): Promise<ContainerReturnResult> {
  const quantity = params.quantity;
  if (!Number.isFinite(quantity) || quantity < 1) {
    return { ok: false, message: 'Return at least 1 container.' };
  }
  const nums = codesForQuantity(params.containerNumbers?.trim() ? params.containerNumbers.trim() : null, quantity);
  const walkIn = isPosCustomerRowId(params.customerId) || params.customerId.startsWith('walkin-');

  if (walkIn) {
    const name = customerNameForPosReturn(params.customerId, params.customerName ?? '');
    return returnOnPos(supabase, name, quantity, nums);
  }

  const codes = parseContainerIds(nums);
  if (codes.length > 1 && codes.length === quantity && params.customerName?.trim()) {
    for (const code of codes) {
      const one = await returnOnProfile(supabase, params.customerId, 1, code);
      if (one.ok) continue;
      if (!canTryOtherLedger(one.message)) return one;
      const other = await returnOnPos(supabase, params.customerName.trim(), 1, code);
      if (!other.ok) return other;
    }
    return { ok: true };
  }

  const profile = await returnOnProfile(supabase, params.customerId, quantity, nums);
  if (profile.ok) return profile;
  if (params.customerName?.trim() && canTryOtherLedger(profile.message)) {
    return returnOnPos(supabase, params.customerName.trim(), quantity, nums);
  }
  return profile;
}
