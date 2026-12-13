import type { SupabaseClient } from '@supabase/supabase-js';

export type ContainerReturnResult =
  | { ok: true; outstandingRemaining?: number }
  | { ok: false; message: string };

/** Split stored container notes into individual IDs (comma or semicolon separated). */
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

/** One label per borrowed container. Containers without a saved code use #1, #2, … */
export function containerLabelsForCustomer(notes: string | null | undefined, outstanding: number): string[] {
  if (outstanding < 1) return [];
  const parsed = parseContainerIds(notes).slice(0, outstanding);
  const missing = outstanding - parsed.length;
  return [...parsed, ...Array.from({ length: missing }, (_, i) => `#${i + 1}`)];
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
    return '\n\nRun supabase/migrations/0024_container_lend_return.sql once in the Supabase SQL Editor, then try again.';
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

function walkInName(customerId: string, fallbackName?: string): string {
  if (fallbackName?.trim()) return fallbackName.trim();
  if (!customerId.startsWith('walkin-')) return '';
  try {
    return decodeURIComponent(customerId.slice('walkin-'.length)).trim();
  } catch {
    return customerId.slice('walkin-'.length).trim();
  }
}

function codesForQuantity(raw: string | null, quantity: number): string | null {
  const codes = parseContainerIds(raw).filter((code) => !code.startsWith('#'));
  if (codes.length < 1) return null;
  if (codes.length >= quantity) return joinContainerIds(codes.slice(0, quantity));
  return null;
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

  if (params.customerId.startsWith('walkin-')) {
    const name = walkInName(params.customerId, params.customerName);
    if (!name) return { ok: false, message: 'Customer name is required to record this return.' };
    const { data: raw, error } = await supabase.rpc('seller_record_pos_container_return', {
      p_customer_name: name,
      p_quantity: quantity,
      p_container_numbers: nums,
    });
    if (error) return { ok: false, message: error.message + rpcHint(error.message) };
    const res = parseRpcPayload(raw);
    if (res?.ok === false) return { ok: false, message: res.message ?? 'Could not record return.' };
    return { ok: true, outstandingRemaining: res?.outstanding_remaining };
  }

  const { data: raw, error } = await supabase.rpc('seller_record_container_return', {
    p_customer_id: params.customerId,
    p_quantity: quantity,
    p_order_id: null,
    p_container_numbers: nums,
  });
  if (error) return { ok: false, message: error.message + rpcHint(error.message) };
  const res = parseRpcPayload(raw);
  if (res?.ok === false) {
    const message = res.message ?? 'Could not record return.';
    const name = params.customerName?.trim();
    if (name && /no borrowed|not found on this customer|no orders found/i.test(message)) {
      const other = await supabase.rpc('seller_record_pos_container_return', {
        p_customer_name: name,
        p_quantity: quantity,
        p_container_numbers: nums,
      });
      if (other.error) return { ok: false, message: other.error.message + rpcHint(other.error.message) };
      const otherRes = parseRpcPayload(other.data);
      if (otherRes?.ok === false) return { ok: false, message: otherRes.message ?? message };
      return { ok: true, outstandingRemaining: otherRes?.outstanding_remaining };
    }
    return { ok: false, message };
  }
  return { ok: true, outstandingRemaining: res?.outstanding_remaining };
}
