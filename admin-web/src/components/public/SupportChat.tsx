import { useEffect, useRef, useState, type FormEvent, type PointerEvent as ReactPointerEvent } from 'react';

import {
  deleteGuestChat,
  loadGuestChat,
  loadPublishedFaqs,
  markGuestRead,
  savedGuestProfile,
  sendGuestMessage,
  type SupportFaq,
  type SupportMessage,
} from '../../lib/supportChat';

const BUTTON = 58;

type Point = { x: number; y: number };

function clamp(x: number, y: number): Point {
  const margin = 10;
  return {
    x: Math.min(window.innerWidth - BUTTON - margin, Math.max(margin, x)),
    y: Math.min(window.innerHeight - BUTTON - margin, Math.max(margin, y)),
  };
}

function defaultPos(lift: boolean): Point {
  const bottom = (lift ? 92 : 18) + BUTTON;
  return clamp(window.innerWidth - BUTTON - 16, window.innerHeight - bottom);
}

function panelFrame(pos: Point) {
  const narrow = window.innerWidth < 700;
  const width = Math.min(narrow ? window.innerWidth - 16 : 400, window.innerWidth - 16);
  const height = Math.min(narrow ? 720 : 640, Math.round(window.innerHeight * (narrow ? 0.86 : 0.78)));
  let left = pos.x < window.innerWidth / 2 ? pos.x : pos.x + BUTTON - width;
  left = Math.max(10, Math.min(left, window.innerWidth - width - 10));
  let top = pos.y - height - 12;
  if (top < 10) top = Math.min(pos.y + BUTTON + 12, window.innerHeight - height - 10);
  top = Math.max(10, top);
  return { left, top, width, height };
}

function clock(iso: string) {
  try {
    return new Date(iso).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
  } catch {
    return '';
  }
}

export function SupportChat({ lift }: { lift: boolean }) {
  const saved = savedGuestProfile();
  const [pos, setPos] = useState<Point | null>(null);
  const [open, setOpen] = useState(false);
  const [name, setName] = useState(saved.name);
  const [contact, setContact] = useState(saved.contact);
  const [draft, setDraft] = useState('');
  const [messages, setMessages] = useState<SupportMessage[]>([]);
  const [faqs, setFaqs] = useState<SupportFaq[]>([]);
  const [unread, setUnread] = useState(0);
  const [started, setStarted] = useState(saved.started);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [faqOpen, setFaqOpen] = useState<string | null>(null);
  const scroller = useRef<HTMLDivElement>(null);
  const drag = useRef({ id: -1, x: 0, y: 0, ox: 0, oy: 0, moved: false });
  const posRef = useRef<Point | null>(null);
  const dragged = useRef(false);

  useEffect(() => {
    try {
      localStorage.removeItem('wm-support-pos');
    } catch {
      /* ignore */
    }
    setPos((current) => {
      if (dragged.current && current) return clamp(current.x, current.y);
      return defaultPos(lift);
    });
  }, [lift]);

  useEffect(() => {
    posRef.current = pos;
  }, [pos]);

  useEffect(() => {
    function onResize() {
      setPos((current) => (current ? clamp(current.x, current.y) : defaultPos(lift)));
    }
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, [lift]);

  useEffect(() => {
    let alive = true;
    void loadPublishedFaqs()
      .then((rows) => {
        if (alive) setFaqs(rows);
      })
      .catch(() => {
        if (alive) setFaqs([]);
      });
    return () => {
      alive = false;
    };
  }, []);

  async function refresh() {
    if (!started && !open) return;
    try {
      const snap = await loadGuestChat();
      setMessages(snap.messages);
      setUnread(open ? 0 : (snap.thread?.customer_unread ?? 0));
      if (snap.thread) setStarted(true);
      if (open && (snap.thread?.customer_unread ?? 0) > 0) {
        await markGuestRead();
        setUnread(0);
      }
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Could not load the chat.';
      if (open) setErr(/support_|schema cache|does not exist/i.test(message) ? 'Chat is not available right now. Call the station instead.' : message);
    }
  }

  useEffect(() => {
    void refresh();
    const timer = window.setInterval(() => void refresh(), open ? 2500 : 12000);
    return () => window.clearInterval(timer);
    // refresh closes over open/started; the interval is reset when those change.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, started]);

  useEffect(() => {
    const node = scroller.current;
    if (!node) return;
    node.scrollTop = node.scrollHeight;
  }, [messages, open]);

  function onPointerDown(event: ReactPointerEvent<HTMLButtonElement>) {
    if (event.button !== 0 || !pos) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    drag.current = { id: event.pointerId, x: event.clientX, y: event.clientY, ox: pos.x, oy: pos.y, moved: false };
  }

  function onPointerMove(event: ReactPointerEvent<HTMLButtonElement>) {
    if (drag.current.id !== event.pointerId) return;
    const dx = event.clientX - drag.current.x;
    const dy = event.clientY - drag.current.y;
    if (Math.hypot(dx, dy) > 6) drag.current.moved = true;
    const next = clamp(drag.current.ox + dx, drag.current.oy + dy);
    posRef.current = next;
    setPos(next);
  }

  function onPointerUp(event: ReactPointerEvent<HTMLButtonElement>) {
    if (drag.current.id !== event.pointerId) return;
    drag.current.id = -1;
    const next = posRef.current;
    if (drag.current.moved && next) {
      dragged.current = true;
      return;
    }
    setOpen((value) => !value);
    setErr(null);
    const profile = savedGuestProfile();
    setName((current) => current || profile.name);
    setContact((current) => current || profile.contact);
    if (profile.started) setStarted(true);
  }

  async function removeConversation() {
    if (busy || messages.length === 0) return;
    if (!window.confirm('Delete this conversation? The messages will be removed.')) return;
    setBusy(true);
    setErr(null);
    try {
      await deleteGuestChat();
      setMessages([]);
      setStarted(false);
      setUnread(0);
      setDraft('');
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Could not delete the conversation.';
      setErr(
        /support_|schema cache|does not exist/i.test(message)
          ? 'Delete is not available yet. Ask the station to update chat, then try again.'
          : message
      );
    } finally {
      setBusy(false);
    }
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    const body = draft.trim();
    if (!body || busy) return;
    setBusy(true);
    setErr(null);
    try {
      const profile = savedGuestProfile();
      await sendGuestMessage(body, {
        name: name.trim() || profile.name,
        contact: contact.trim() || profile.contact,
      });
      setDraft('');
      setStarted(true);
      const snap = await loadGuestChat();
      setMessages(snap.messages);
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Could not send.';
      setErr(/support_|schema cache|does not exist/i.test(message) ? 'Chat is not available right now. Call the station instead.' : message);
    } finally {
      setBusy(false);
    }
  }

  if (!pos) return null;
  const frame = open ? panelFrame(pos) : null;

  return (
    <>
      {open && frame ? (
        <section
          className="wm-chat"
          style={{ left: frame.left, top: frame.top, width: frame.width, height: frame.height }}
          role="dialog"
          aria-label="Chat with WaterMarket"
        >
          <header className="wm-chat-head">
            <span>
              <strong>WaterMarket</strong>
              <small>Customer service</small>
            </span>
            <span className="wm-chat-head-actions">
              {messages.length > 0 ? (
                <button type="button" onClick={() => void removeConversation()} aria-label="Delete conversation" disabled={busy}>
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden>
                    <path d="M4 7h16" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
                    <path d="M9 7V5h6v2" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
                    <path d="M8 7l1 13h6l1-13" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
                  </svg>
                </button>
              ) : null}
              <button type="button" onClick={() => setOpen(false)} aria-label="Minimize chat">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden>
                <path d="M6 15l6 6 6-6" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
                <path d="M6 9l6 6 6-6" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
              </button>
            </span>
          </header>
          <div className="wm-chat-body" ref={scroller}>
            {messages.length === 0 ? (
              <p className="wm-chat-hello">Ask about water, ice, laundry, or a delivery. We reply from the station.</p>
            ) : null}
            {faqs.length > 0 && messages.length === 0 ? (
              <div className="wm-chat-faqs">
                {faqs.map((faq) => (
                  <button
                    key={faq.id}
                    type="button"
                    className={faqOpen === faq.id ? 'is-open' : undefined}
                    onClick={() => setFaqOpen((current) => (current === faq.id ? null : faq.id))}
                  >
                    <strong>{faq.question}</strong>
                    {faqOpen === faq.id ? <span>{faq.answer}</span> : null}
                  </button>
                ))}
              </div>
            ) : null}
            {messages.map((message) => (
              <article key={message.id} className={message.sender === 'customer' ? 'is-mine' : 'is-admin'}>
                {message.sender === 'system' ? <small>WaterMarket</small> : null}
                <p>{message.body}</p>
                <time>{clock(message.created_at)}</time>
              </article>
            ))}
          </div>
          <form className="wm-chat-form" onSubmit={(event) => void submit(event)}>
            {messages.length === 0 && !savedGuestProfile().name ? (
              <div className="wm-chat-who">
                <input value={name} onChange={(event) => setName(event.target.value)} placeholder="Your name" required maxLength={80} />
                <input
                  value={contact}
                  onChange={(event) => setContact(event.target.value)}
                  placeholder="Phone (optional)"
                  inputMode="tel"
                  maxLength={40}
                />
              </div>
            ) : null}
            {err ? <p className="wm-chat-error">{err}</p> : null}
            <div className="wm-chat-compose">
              <textarea
                value={draft}
                rows={1}
                maxLength={2000}
                placeholder="Write a message"
                onChange={(event) => setDraft(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === 'Enter' && !event.shiftKey) {
                    event.preventDefault();
                    event.currentTarget.form?.requestSubmit();
                  }
                }}
              />
              <button type="submit" disabled={busy || !draft.trim()} aria-busy={busy}>
                {busy ? <span className="wm-spinner" aria-hidden /> : 'Send'}
              </button>
            </div>
          </form>
        </section>
      ) : null}
      {!open ? <button
        type="button"
        className="wm-chat-fab"
        style={{ left: pos.x, top: pos.y }}
        aria-expanded={open}
        aria-label={open ? 'Minimize customer service chat' : 'Open customer service chat. Drag to move.'}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
      >
        <svg width="34" height="34" viewBox="0 0 64 64" aria-hidden>
          <path
            fill="currentColor"
            d="M4 24c0-3.3 2.7-6 6-6h4v22H10c-3.3 0-6-2.7-6-6V24zm50 0v10c0 3.3-2.7 6-6 6h-4V18h4c3.3 0 6 2.7 6 6z"
          />
          <path
            fill="currentColor"
            d="M16 28V24C16 13.5 23.2 6 32 6s16 7.5 16 18v4h-7v-4c0-6.1-4-11-9-11s-9 4.9-9 11v4h-7z"
          />
          <path
            fill="currentColor"
            d="M52 40c5.2 2.4 7.4 8.6 4.6 13.2-1.1 1.8-3.2 1.4-2.6-.4 1.4-4 .2-8.2-2.8-10.4L52 40zm8.2 14.6a3.2 3.2 0 1 1-6.4 0 3.2 3.2 0 0 1 6.4 0z"
          />
          <path
            fill="currentColor"
            d="M32 15c9.4 0 17 6.7 17 15S41.4 45 32 45c-1.5 0-2.9-.2-4.3-.5L18 54l2.2-9.4C16.6 41.6 15 36.6 15 30c0-8.3 7.6-15 17-15z"
          />
          <circle className="wm-chat-dot" cx="23.8" cy="30.2" r="2.35" />
          <circle className="wm-chat-dot" cx="32" cy="30.2" r="2.35" />
          <circle className="wm-chat-dot" cx="40.2" cy="30.2" r="2.35" />
        </svg>
        {unread > 0 ? <span className="wm-chat-badge">{unread > 9 ? '9+' : unread}</span> : null}
      </button> : null}
    </>
  );
}
