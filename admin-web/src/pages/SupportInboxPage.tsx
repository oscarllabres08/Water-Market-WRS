import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from 'react';

import { supabase } from '../lib/supabase';
import { supportSetupMessage, type SupportFaq, type SupportMessage } from '../lib/supportChat';

type Thread = {
  id: string;
  source: 'website' | 'app';
  visitor_name: string;
  visitor_contact: string | null;
  status: 'open' | 'closed';
  last_body: string | null;
  last_sender: string | null;
  last_message_at: string;
  admin_unread: number;
};

type FaqDraft = {
  id: string | null;
  question: string;
  answer: string;
  is_published: boolean;
};

const EMPTY_FAQ: FaqDraft = { id: null, question: '', answer: '', is_published: true };

function whenLabel(iso: string) {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  const now = new Date();
  const sameDay = date.toDateString() === now.toDateString();
  return sameDay
    ? date.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })
    : date.toLocaleDateString([], { month: 'short', day: 'numeric' });
}

export function SupportInboxPage() {
  const [tab, setTab] = useState<'inbox' | 'faq'>('inbox');
  const [threads, setThreads] = useState<Thread[]>([]);
  const [showClosed, setShowClosed] = useState(false);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [messages, setMessages] = useState<SupportMessage[]>([]);
  const [draft, setDraft] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [faqs, setFaqs] = useState<SupportFaq[]>([]);
  const [faqDraft, setFaqDraft] = useState<FaqDraft>(EMPTY_FAQ);
  const [faqBusy, setFaqBusy] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const scroller = useRef<HTMLDivElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const selectedIdRef = useRef<string | null>(null);

  useEffect(() => {
    selectedIdRef.current = selectedId;
    setMenuOpen(false);
  }, [selectedId]);

  useEffect(() => {
    if (!menuOpen) return;
    function onPointer(event: PointerEvent) {
      if (!menuRef.current?.contains(event.target as Node)) setMenuOpen(false);
    }
    function onKey(event: KeyboardEvent) {
      if (event.key === 'Escape') setMenuOpen(false);
    }
    document.addEventListener('pointerdown', onPointer);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('pointerdown', onPointer);
      document.removeEventListener('keydown', onKey);
    };
  }, [menuOpen]);

  const loadThreads = useCallback(async () => {
    const { data, error } = await supabase
      .from('support_threads')
      .select('id,source,visitor_name,visitor_contact,status,last_body,last_sender,last_message_at,admin_unread')
      .order('last_message_at', { ascending: false });
    if (error) {
      setErr(supportSetupMessage(error.message));
      return;
    }
    setErr(null);
    setThreads((data ?? []) as Thread[]);
  }, []);

  const loadMessages = useCallback(async (threadId: string) => {
    const { data, error } = await supabase
      .from('support_messages')
      .select('id,sender,body,created_at')
      .eq('thread_id', threadId)
      .order('created_at', { ascending: true });
    if (error) {
      setErr(error.message);
      return;
    }
    if (selectedIdRef.current !== threadId) return;
    setMessages((data ?? []) as SupportMessage[]);
    await supabase.from('support_threads').update({ admin_unread: 0 }).eq('id', threadId);
  }, []);

  const loadFaqs = useCallback(async () => {
    const { data, error } = await supabase
      .from('support_faqs')
      .select('id,question,answer,sort_order,is_published')
      .order('sort_order', { ascending: true });
    if (error) {
      setErr(supportSetupMessage(error.message));
      return;
    }
    setFaqs((data ?? []) as SupportFaq[]);
  }, []);

  useEffect(() => {
    void loadThreads();
    void loadFaqs();
    const channel = supabase
      .channel(`support-inbox-${Math.random().toString(36).slice(2)}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'support_threads' }, () => void loadThreads())
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'support_messages' }, () => {
        void loadThreads();
        const openId = selectedIdRef.current;
        if (openId) void loadMessages(openId);
      })
      .subscribe();
    return () => {
      void supabase.removeChannel(channel);
    };
  }, [loadFaqs, loadMessages, loadThreads]);

  useEffect(() => {
    if (!selectedId) {
      setMessages([]);
      return;
    }
    void loadMessages(selectedId);
  }, [loadMessages, selectedId]);

  useEffect(() => {
    const node = scroller.current;
    if (!node) return;
    node.scrollTop = node.scrollHeight;
  }, [messages, selectedId]);

  const visible = useMemo(
    () => threads.filter((thread) => showClosed || thread.status === 'open'),
    [showClosed, threads]
  );
  const selected = threads.find((thread) => thread.id === selectedId) ?? null;
  const unreadTotal = threads.reduce((sum, thread) => sum + thread.admin_unread, 0);

  async function send(event: FormEvent) {
    event.preventDefault();
    if (!selected || !draft.trim() || busy) return;
    setBusy(true);
    setErr(null);
    const body = draft.trim();
    const { data, error } = await supabase
      .from('support_messages')
      .insert({ thread_id: selected.id, sender: 'admin', body })
      .select('id,sender,body,created_at')
      .single();
    setBusy(false);
    if (error) {
      setErr(error.message);
      return;
    }
    setDraft('');
    const row = data as SupportMessage;
    setMessages((current) => (current.some((item) => item.id === row.id) ? current : [...current, row]));
  }

  async function removeThread() {
    if (!selected || busy) return;
    if (!window.confirm(`Delete the conversation with ${selected.visitor_name}? The messages will be removed.`)) return;
    setBusy(true);
    setErr(null);
    const { error } = await supabase.rpc('support_admin_delete', { p_thread_id: selected.id });
    setBusy(false);
    if (error) {
      setErr(
        /support_|schema cache|does not exist/i.test(error.message)
          ? 'Delete is not available yet. Run supabase/migrations/0028_support_delete_and_reply_gap.sql in the Supabase SQL Editor, then try again.'
          : error.message
      );
      return;
    }
    setMessages([]);
    setDraft('');
    setSelectedId(null);
    await loadThreads();
  }

  async function setStatus(status: 'open' | 'closed') {
    if (!selected) return;
    const { error } = await supabase.from('support_threads').update({ status }).eq('id', selected.id);
    if (error) setErr(error.message);
    else void loadThreads();
  }

  async function saveFaq(event: FormEvent) {
    event.preventDefault();
    const question = faqDraft.question.trim();
    const answer = faqDraft.answer.trim();
    if (!question || !answer || faqBusy) return;
    setFaqBusy(true);
    setErr(null);
    const payload = {
      question,
      answer,
      is_published: faqDraft.is_published,
      ...(faqDraft.id ? {} : { sort_order: faqs.length + 1 }),
    };
    const query = faqDraft.id
      ? supabase.from('support_faqs').update(payload).eq('id', faqDraft.id)
      : supabase.from('support_faqs').insert(payload);
    const { error } = await query;
    setFaqBusy(false);
    if (error) {
      setErr(error.message);
      return;
    }
    setFaqDraft(EMPTY_FAQ);
    void loadFaqs();
  }

  async function removeFaq(id: string) {
    const { error } = await supabase.from('support_faqs').delete().eq('id', id);
    if (error) setErr(error.message);
    else {
      if (faqDraft.id === id) setFaqDraft(EMPTY_FAQ);
      void loadFaqs();
    }
  }

  return (
    <section className={`support-page${selected ? ' is-thread' : ''}`}>
      <header className="support-head">
        <div>
          <h1>Chat support</h1>
          <p>Messages from the website and the customer app. Replies show up in their chat.</p>
        </div>
        <div className="support-tabs" role="tablist">
          <button type="button" role="tab" aria-selected={tab === 'inbox'} className={tab === 'inbox' ? 'is-on' : ''} onClick={() => setTab('inbox')}>
            Inbox{unreadTotal > 0 ? <span>{unreadTotal}</span> : null}
          </button>
          <button type="button" role="tab" aria-selected={tab === 'faq'} className={tab === 'faq' ? 'is-on' : ''} onClick={() => setTab('faq')}>
            FAQ
          </button>
        </div>
      </header>

      {err ? <p className="support-error">{err}</p> : null}

      {tab === 'faq' ? (
        <div className="support-faq">
          <form className="support-faq-form" onSubmit={(event) => void saveFaq(event)}>
            <h2>{faqDraft.id ? 'Edit question' : 'Add a question'}</h2>
            <label>
              Question
              <input value={faqDraft.question} onChange={(event) => setFaqDraft((current) => ({ ...current, question: event.target.value }))} required />
            </label>
            <label>
              Answer
              <textarea value={faqDraft.answer} rows={4} onChange={(event) => setFaqDraft((current) => ({ ...current, answer: event.target.value }))} required />
            </label>
            <label className="support-check">
              <input
                type="checkbox"
                checked={faqDraft.is_published}
                onChange={(event) => setFaqDraft((current) => ({ ...current, is_published: event.target.checked }))}
              />
              Show on the website and in the customer app
            </label>
            <div className="support-faq-actions">
              <button type="submit" className="btn btn-primary" disabled={faqBusy}>
                {faqBusy ? 'Saving…' : faqDraft.id ? 'Save question' : 'Add question'}
              </button>
              {faqDraft.id ? (
                <button type="button" className="btn btn-ghost" onClick={() => setFaqDraft(EMPTY_FAQ)}>
                  Cancel
                </button>
              ) : null}
            </div>
          </form>
          <ul className="support-faq-list">
            {faqs.length === 0 ? <li className="support-empty">No questions yet.</li> : null}
            {faqs.map((faq) => (
              <li key={faq.id}>
                <div>
                  <strong>{faq.question}</strong>
                  <p>{faq.answer}</p>
                  <em>{faq.is_published ? 'Visible' : 'Hidden'}</em>
                </div>
                <div className="support-faq-row-actions">
                  <button
                    type="button"
                    onClick={() =>
                      setFaqDraft({
                        id: faq.id,
                        question: faq.question,
                        answer: faq.answer,
                        is_published: faq.is_published !== false,
                      })
                    }
                  >
                    Edit
                  </button>
                  <button type="button" onClick={() => void removeFaq(faq.id)}>
                    Delete
                  </button>
                </div>
              </li>
            ))}
          </ul>
        </div>
      ) : (
        <div className="support-split">
          <aside className="support-list">
            <div className="support-list-bar">
              <strong>{visible.length} conversation{visible.length === 1 ? '' : 's'}</strong>
              <button type="button" onClick={() => setShowClosed((value) => !value)}>
                {showClosed ? 'Hide closed' : 'Show closed'}
              </button>
            </div>
            {visible.length === 0 ? <p className="support-empty">No messages yet. They appear here when someone writes from the website or the app.</p> : null}
            <ul>
              {visible.map((thread) => (
                <li key={thread.id}>
                  <button type="button" className={thread.id === selectedId ? 'is-on' : ''} onClick={() => setSelectedId(thread.id)}>
                    <span className="support-avatar" aria-hidden>
                      {(thread.visitor_name || '?').slice(0, 1).toUpperCase()}
                    </span>
                    <span className="support-list-copy">
                      <span className="support-list-top">
                        <strong>{thread.visitor_name}</strong>
                        <time>{whenLabel(thread.last_message_at)}</time>
                      </span>
                      <span className="support-list-preview">{thread.last_body || 'No message yet'}</span>
                      <span className="support-list-meta">
                        <em>{thread.source === 'app' ? 'Customer app' : 'Website'}</em>
                        {thread.status === 'closed' ? <em>Closed</em> : null}
                      </span>
                    </span>
                    {thread.admin_unread > 0 ? <span className="support-unread">{thread.admin_unread}</span> : null}
                  </button>
                </li>
              ))}
            </ul>
          </aside>
          <div className="support-thread">
            {!selected ? (
              <div className="support-empty support-empty-thread">
                <strong>Select a conversation</strong>
                <p>Replies are live. The customer sees them in the website chat or in the app.</p>
              </div>
            ) : (
              <>
                <header className="support-thread-head">
                  <button type="button" className="support-back" onClick={() => setSelectedId(null)} aria-label="Back to chats">
                    <svg viewBox="0 0 24 24" aria-hidden>
                      <path d="M15 5 8 12l7 7" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
                    </svg>
                  </button>
                  <div className="support-thread-person">
                    <strong>{selected.visitor_name}</strong>
                    <small>
                      {selected.source === 'app' ? 'Customer app' : 'Website'}
                      {selected.visitor_contact ? ` · ${selected.visitor_contact}` : ''}
                    </small>
                  </div>
                  <div className="support-thread-actions">
                    <div className="support-menu" ref={menuRef}>
                      <button
                        type="button"
                        className="support-icon-btn"
                        aria-label="Conversation options"
                        aria-haspopup="menu"
                        aria-expanded={menuOpen}
                        onClick={() => setMenuOpen((open) => !open)}
                      >
                        <svg viewBox="0 0 24 24" aria-hidden>
                          <circle cx="12" cy="5.5" r="1.6" fill="currentColor" />
                          <circle cx="12" cy="12" r="1.6" fill="currentColor" />
                          <circle cx="12" cy="18.5" r="1.6" fill="currentColor" />
                        </svg>
                      </button>
                      {menuOpen ? (
                        <div className="support-menu-pop" role="menu">
                          {selected.status === 'closed' ? (
                            <button type="button" role="menuitem" onClick={() => { setMenuOpen(false); void setStatus('open'); }}>
                              Reopen conversation
                            </button>
                          ) : null}
                          <button
                            type="button"
                            role="menuitem"
                            className="is-danger"
                            disabled={busy}
                            onClick={() => {
                              setMenuOpen(false);
                              void removeThread();
                            }}
                          >
                            Delete conversation
                          </button>
                        </div>
                      ) : null}
                    </div>
                  </div>
                </header>
                <div className="support-messages" ref={scroller}>
                  {messages.map((message) => (
                    <article
                      key={message.id}
                      className={message.sender === 'customer' ? 'is-customer' : message.sender === 'system' ? 'is-system' : 'is-admin'}
                    >
                      {message.sender === 'system' ? <small>Auto-reply</small> : null}
                      <p>{message.body}</p>
                      <time>{whenLabel(message.created_at)}</time>
                    </article>
                  ))}
                </div>
                <form className="support-compose" onSubmit={(event) => void send(event)}>
                  <textarea
                    value={draft}
                    rows={2}
                    maxLength={2000}
                    placeholder="Write a reply"
                    onChange={(event) => setDraft(event.target.value)}
                    onKeyDown={(event) => {
                      if (event.key === 'Enter' && !event.shiftKey) {
                        event.preventDefault();
                        event.currentTarget.form?.requestSubmit();
                      }
                    }}
                  />
                  <button type="submit" className="btn btn-primary" disabled={busy || !draft.trim()}>
                    {busy ? 'Sending…' : 'Send'}
                  </button>
                </form>
              </>
            )}
          </div>
        </div>
      )}
    </section>
  );
}
