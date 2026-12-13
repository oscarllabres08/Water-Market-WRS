import { useCallback, useEffect, useMemo, useState } from 'react';

import { CustomerNameAutocomplete } from '../components/CustomerNameAutocomplete';
import { ModulePageHeader } from '../components/ModulePageHeader';
import { useAuth } from '../auth/AuthProvider';
import { recordContainerLend, resolveProfileUserIdForPosName } from '../lib/containerLend';
import { parseContainerIds, recordContainerReturn } from '../lib/containerReturn';
import { loadPosCustomerNames, savePosWalkInCustomer, type PosCustomerOption } from '../lib/posCustomerNames';
import { isPosCustomerRowId, posCustomerRowId } from '../lib/posPayment';
import { supabase } from '../lib/supabase';

type ContainerRow = {
  id: string;
  code: string;
  customer: string;
  status: 'borrowed' | 'returned';
  when: string;
};

type OutItem = {
  key: string;
  customerName: string;
  customerId: string;
  code: string | null;
};

function expandOutstanding(
  ledger: 'profile' | 'pos',
  customerId: string,
  customerName: string,
  count: number,
  notes: string | null
): OutItem[] {
  const safeCount = Math.max(0, count);
  if (safeCount < 1) return [];
  const codes = parseContainerIds(notes).slice(0, safeCount);
  const items: OutItem[] = codes.map((code, index) => ({
    key: `${ledger}:${customerId}:${code}:${index}`,
    customerName,
    customerId,
    code,
  }));
  for (let i = codes.length; i < safeCount; i += 1) {
    items.push({
      key: `${ledger}:${customerId}:open:${i}`,
      customerName,
      customerId,
      code: null,
    });
  }
  return items;
}

export function ContainersPage() {
  const { businessId } = useAuth();
  const [rows, setRows] = useState<ContainerRow[]>([]);
  const [outstanding, setOutstanding] = useState<OutItem[]>([]);
  const [customers, setCustomers] = useState<PosCustomerOption[]>([]);
  const [filter, setFilter] = useState<'all' | 'borrowed' | 'returned'>('all');
  const [query, setQuery] = useState('');
  const [customerName, setCustomerName] = useState('');
  const [code, setCode] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [returningKey, setReturningKey] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [formKey, setFormKey] = useState(0);

  const load = useCallback(async () => {
    if (!businessId) return;
    setLoading(true);
    const [onlineMoves, posMoves, onlineBal, posBal, profiles, nameOptions] = await Promise.all([
      supabase
        .from('seller_container_movements')
        .select('id,customer_id,movement_type,quantity,container_numbers,created_at')
        .eq('seller_id', businessId)
        .order('created_at', { ascending: false })
        .limit(200),
      supabase
        .from('seller_pos_container_movements')
        .select('id,customer_name_key,movement_type,quantity,container_numbers,created_at')
        .eq('seller_id', businessId)
        .order('created_at', { ascending: false })
        .limit(200),
      supabase
        .from('seller_customer_container_balance')
        .select('customer_id,outstanding_count,identifier_notes')
        .eq('seller_id', businessId)
        .gt('outstanding_count', 0),
      supabase
        .from('seller_pos_container_balance')
        .select('customer_name_key,display_name,outstanding_count,identifier_notes')
        .eq('seller_id', businessId)
        .gt('outstanding_count', 0),
      supabase.from('profiles').select('user_id,display_name').eq('role', 'customer'),
      loadPosCustomerNames(businessId),
    ]);

    setCustomers(nameOptions);

    const names = new Map<string, string>();
    for (const profile of profiles.data ?? []) {
      const row = profile as { user_id: string; display_name: string | null };
      names.set(row.user_id, row.display_name?.trim() || 'Customer');
    }

    const nextRows: ContainerRow[] = [];
    if (!onlineMoves.error) {
      for (const move of onlineMoves.data ?? []) {
        const row = move as {
          id: string;
          customer_id: string;
          movement_type: string;
          quantity: number;
          container_numbers: string | null;
          created_at: string;
        };
        const codes = parseContainerIds(row.container_numbers);
        const label = codes.length > 0 ? codes : [`${row.quantity} container${row.quantity === 1 ? '' : 's'}`];
        label.forEach((item, index) => {
          nextRows.push({
            id: `${row.id}-${index}`,
            code: item,
            customer: names.get(row.customer_id) ?? 'Customer',
            status: row.movement_type === 'return' ? 'returned' : 'borrowed',
            when: row.created_at,
          });
        });
      }
    }
    if (!posMoves.error) {
      for (const move of posMoves.data ?? []) {
        const row = move as {
          id: string;
          customer_name_key: string;
          movement_type: string;
          quantity: number;
          container_numbers: string | null;
          created_at: string;
        };
        const codes = parseContainerIds(row.container_numbers);
        const label = codes.length > 0 ? codes : [`${row.quantity} container${row.quantity === 1 ? '' : 's'}`];
        const pretty = row.customer_name_key
          .split(/\s+/)
          .map((word) => (word ? word.charAt(0).toUpperCase() + word.slice(1) : word))
          .join(' ');
        label.forEach((item, index) => {
          nextRows.push({
            id: `pos-${row.id}-${index}`,
            code: item,
            customer: pretty || 'Walk-in',
            status: row.movement_type === 'return' ? 'returned' : 'borrowed',
            when: row.created_at,
          });
        });
      }
    }
    nextRows.sort((a, b) => (a.when < b.when ? 1 : -1));

    const nextOut: OutItem[] = [];
    if (!onlineBal.error) {
      for (const row of (onlineBal.data ?? []) as {
        customer_id: string;
        outstanding_count: number;
        identifier_notes: string | null;
      }[]) {
        nextOut.push(
          ...expandOutstanding(
            'profile',
            row.customer_id,
            names.get(row.customer_id) ?? 'Customer',
            row.outstanding_count,
            row.identifier_notes
          )
        );
      }
    }
    if (!posBal.error) {
      for (const row of (posBal.data ?? []) as {
        customer_name_key: string;
        display_name: string | null;
        outstanding_count: number;
        identifier_notes: string | null;
      }[]) {
        const display = row.display_name?.trim() || row.customer_name_key;
        nextOut.push(
          ...expandOutstanding('pos', posCustomerRowId(row.customer_name_key), display, row.outstanding_count, row.identifier_notes)
        );
      }
    }

    const failed = [onlineMoves.error, posMoves.error, onlineBal.error, posBal.error].filter(Boolean);
    const hard = failed.find((item) => !/schema cache|could not find|does not exist|pgrst205/i.test(item?.message ?? ''));
    setError(hard?.message ?? null);
    setRows(nextRows);
    setOutstanding(nextOut);
    setLoading(false);
  }, [businessId]);

  useEffect(() => {
    void load();
  }, [load]);

  const groups = useMemo(() => {
    const map = new Map<string, { id: string; name: string; items: OutItem[] }>();
    for (const item of outstanding) {
      const group = map.get(item.customerId) ?? { id: item.customerId, name: item.customerName, items: [] };
      group.items.push(item);
      map.set(item.customerId, group);
    }
    return [...map.values()].sort((a, b) => a.name.localeCompare(b.name, undefined, { sensitivity: 'base' }));
  }, [outstanding]);

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    return rows.filter((row) => {
      if (filter !== 'all' && row.status !== filter) return false;
      if (!q) return true;
      return row.code.toLowerCase().includes(q) || row.customer.toLowerCase().includes(q);
    });
  }, [filter, query, rows]);

  const borrowedCount = outstanding.length;

  async function recordBorrow() {
    if (!businessId || saving) return;
    const displayName = customerName.trim().replace(/\s+/g, ' ');
    const codes = code
      .split(/[,;]+/)
      .map((part) => part.trim().replace(/\s+/g, ' '))
      .filter(Boolean);
    if (displayName.length < 2) {
      setError('Enter the customer name.');
      setNotice(null);
      return;
    }
    if (codes.length < 1) {
      setError('Enter the container code. Use a comma if there is more than one.');
      setNotice(null);
      return;
    }
    const known = new Set(outstanding.map((item) => item.code?.toLowerCase()).filter(Boolean));
    const duplicate = codes.find((item) => known.has(item.toLowerCase()));
    if (duplicate) {
      setError(`${duplicate} is already borrowed. Return it before lending it again.`);
      setNotice(null);
      return;
    }

    setSaving(true);
    setError(null);
    setNotice(null);
    try {
      await savePosWalkInCustomer(businessId, displayName);
      const profileUserId = resolveProfileUserIdForPosName(displayName, customers);
      const lendRes = await recordContainerLend(supabase, {
        customerName: displayName,
        profileUserId,
        quantity: codes.length,
        containerNumbers: codes.join(','),
      });
      if (!lendRes.ok) {
        setError(lendRes.message);
        return;
      }
      setCode('');
      setFormKey((n) => n + 1);
      if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
      setNotice(`${codes.join(', ')} recorded as borrowed for ${displayName}.`);
      await load();
    } finally {
      setSaving(false);
    }
  }

  async function returnItems(items: OutItem[]) {
    if (items.length < 1 || returningKey) return;
    const busyKey = items.length === 1 ? items[0].key : `all:${items[0].customerId}`;
    setReturningKey(busyKey);
    setError(null);
    setNotice(null);
    try {
      const byCustomer = new Map<string, OutItem[]>();
      for (const item of items) {
        const bucket = byCustomer.get(item.customerId) ?? [];
        bucket.push(item);
        byCustomer.set(item.customerId, bucket);
      }
      for (const [customerId, bucket] of byCustomer) {
        const coded = bucket.filter((item) => item.code);
        const unlabeled = bucket.length - coded.length;
        if (coded.length > 0) {
          const result = await recordContainerReturn(supabase, {
            customerId,
            customerName: bucket[0].customerName,
            quantity: coded.length,
            containerNumbers: coded.map((item) => item.code).join(','),
          });
          if (!result.ok) {
            setError(result.message);
            return;
          }
        }
        if (unlabeled > 0) {
          const result = await recordContainerReturn(supabase, {
            customerId,
            customerName: bucket[0].customerName,
            quantity: unlabeled,
            containerNumbers: null,
          });
          if (!result.ok) {
            setError(result.message);
            return;
          }
        }
      }
      const who = items[0].customerName;
      setNotice(items.length === 1 ? `Returned ${items[0].code ?? '1 container'} for ${who}.` : `Returned ${items.length} containers for ${who}.`);
      await load();
    } finally {
      setReturningKey(null);
    }
  }

  return (
    <div className="containers-page">
      <ModulePageHeader
        title="Containers"
        subtitle="Record a container when it goes out. Mark it returned when the customer brings it back."
      />

      <section className="card station-panel containers-record">
        <div className="station-panel-head">
          <h2>Record a borrow</h2>
          <span className="muted-block">{borrowedCount} still out</span>
        </div>
        <div className="containers-record-grid">
          <CustomerNameAutocomplete
            key={formKey}
            value={customerName}
            onChange={setCustomerName}
            options={customers}
            disabled={saving}
            placeholder="Customer name"
            hint={<p className="field-hint">Pick a saved customer, or type a new walk-in name.</p>}
          />
          <label className="field">
            <span className="pos-cash-label">Container code</span>
            <input
              type="text"
              value={code}
              disabled={saving}
              placeholder="A-12, or A-12, A-13"
              onChange={(e) => setCode(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  void recordBorrow();
                }
              }}
            />
            <p className="field-hint">One code per container. Separate extra codes with a comma.</p>
          </label>
          <button type="button" className="btn btn-primary containers-record-btn" disabled={saving} onClick={() => void recordBorrow()}>
            {saving ? 'Saving…' : 'Record borrow'}
          </button>
        </div>
        {error ? <p className="error-text">{error}</p> : null}
        {notice ? <p className="success-text">{notice}</p> : null}
      </section>

      <section className="card station-panel">
        <div className="station-panel-head">
          <h2>Still borrowed</h2>
          <span className="muted-block">
            {groups.length} customer{groups.length === 1 ? '' : 's'}
          </span>
        </div>
        {loading && outstanding.length === 0 ? <p className="muted-block">Loading…</p> : null}
        {!loading && groups.length === 0 ? (
          <p className="muted-block">No containers are out. Record a borrow above when a customer takes one.</p>
        ) : (
          <div className="containers-out-list">
            {groups.map((group) => {
              const allKey = `all:${group.id}`;
              const groupBusy = returningKey === allKey || group.items.some((item) => returningKey === item.key);
              return (
                <article key={group.id} className="containers-out-card">
                  <div className="containers-out-head">
                    <div>
                      <strong>{group.name}</strong>
                      <small>
                        {group.items.length} borrowed
                        {group.items.every((item) => isPosCustomerRowId(item.customerId)) ? ' · walk-in' : ''}
                      </small>
                    </div>
                    <button
                      type="button"
                      className="btn btn-ghost btn-sm"
                      disabled={groupBusy}
                      onClick={() => void returnItems(group.items)}
                    >
                      {groupBusy ? 'Saving…' : 'Return all'}
                    </button>
                  </div>
                  <ul>
                    {group.items.map((item) => (
                      <li key={item.key} className="containers-code-row">
                        <span>{item.code ?? 'No code'}</span>
                        <button
                          type="button"
                          className="btn btn-primary btn-sm"
                          disabled={returningKey !== null}
                          onClick={() => void returnItems([item])}
                        >
                          {returningKey === item.key ? 'Saving…' : 'Return'}
                        </button>
                      </li>
                    ))}
                  </ul>
                </article>
              );
            })}
          </div>
        )}
      </section>

      <section className="card station-panel">
        <div className="station-panel-head">
          <h2>History</h2>
        </div>
        <div className="containers-toolbar">
          {(['all', 'borrowed', 'returned'] as const).map((key) => (
            <button
              key={key}
              type="button"
              className={`containers-filter${filter === key ? ' active' : ''}`}
              onClick={() => setFilter(key)}
            >
              {key === 'all' ? 'All' : key === 'borrowed' ? 'Borrowed' : 'Returned'}
            </button>
          ))}
          <input
            className="containers-search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search code or customer"
          />
        </div>
        <div className="table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <th>Code</th>
                <th>Customer</th>
                <th>Status</th>
                <th>When</th>
              </tr>
            </thead>
            <tbody>
              {visible.length === 0 ? (
                <tr>
                  <td colSpan={4}>No container records yet.</td>
                </tr>
              ) : (
                visible.map((row) => (
                  <tr key={row.id}>
                    <td>{row.code}</td>
                    <td>{row.customer}</td>
                    <td>
                      <span className={`sales-pill ${row.status === 'returned' ? 'paid' : 'unpaid'}`}>
                        {row.status === 'returned' ? 'Returned' : 'Borrowed'}
                      </span>
                    </td>
                    <td>{new Date(row.when).toLocaleString()}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
