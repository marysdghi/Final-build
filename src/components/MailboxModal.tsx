import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Check, Compass, Gift, Lock, Mail, MailOpen, MapPin, RefreshCw, Send, Sparkles, X } from 'lucide-react';
import { InventoryItem } from '../game/types';
import { POSTBOX_LOCATIONS, PostboxDef } from '../game/worldData';

export interface MailboxSessionState {
  token: string;
  handle: string;
  displayName: string;
}

interface MailboxLetterItem {
  id: string;
  senderHandle?: string;
  senderName: string;
  subject: string;
  body: string;
  sealColor: string;
  read: boolean;
  createdAt: string;
}

interface MailboxGiftItem {
  id: string;
  senderHandle?: string;
  senderName: string;
  giftTypeId?: string;
  giftName: string;
  description: string;
  note: string;
  wrapColor: string;
  ribbonColor: string;
  unwrapped: boolean;
  unwrappedAt?: string;
  createdAt: string;
}

interface SentLetterItem {
  id: string;
  recipientHandle: string;
  senderName: string;
  subject: string;
  body: string;
  sealColor: string;
  read: boolean;
  createdAt: string;
}

interface SentGiftItem {
  id: string;
  recipientHandle: string;
  senderName: string;
  giftTypeId?: string;
  giftName: string;
  description: string;
  note: string;
  wrapColor: string;
  ribbonColor: string;
  unwrapped: boolean;
  createdAt: string;
}

interface GiftTypeOption {
  id: string;
  name: string;
  description: string;
  defaultWrapColor: string;
  ribbonColor: string;
}

interface MailboxModalProps {
  playerName: string;
  session: MailboxSessionState | null;
  onSessionChange: (session: MailboxSessionState | null) => void;
  onUnreadCountChange?: (count: number) => void;
  onClaimGift: (item: InventoryItem) => void;
  onClose: () => void;
  playerX?: number;
  playerZ?: number;
  onLocatePostbox?: (pb: PostboxDef) => void;
  onVisitPostbox?: (pb: PostboxDef) => void;
  onOpenPersonalizedGifts?: (tab: 'atelier' | 'redeem' | 'received' | 'collection' | 'desk') => void;
  onEnterAtelier?: () => void;
}

const FALLBACK_GIFT_TYPES: GiftTypeOption[] = [
  {
    id: 'brass_star',
    name: 'Pocket Brass Star',
    description: 'A warm pocket-sized brass star charm stamped with the Evermore crest.',
    defaultWrapColor: '#7a1c2b',
    ribbonColor: '#d4a359',
  },
  {
    id: 'snow_globe',
    name: 'Miniature Snow Globe',
    description: 'A tiny blown-glass globe swirling gently with pearlescent snowfall.',
    defaultWrapColor: '#284266',
    ribbonColor: '#e8d09a',
  },
];

const WRAP_SWATCHES = [
  { label: 'Burgundy', color: '#7a1c2b' },
  { label: 'Evergreen', color: '#183b32' },
  { label: 'Midnight', color: '#284266' },
  { label: 'Antique Gold', color: '#8a622a' },
];

function fmtDate(iso: string): string {
  try {
    return new Date(iso).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
  } catch {
    return '';
  }
}

function makeRequestId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `req_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
}

type ModalTab = 'inbox' | 'gifts' | 'sent' | 'compose';

export const MailboxModal: React.FC<MailboxModalProps> = ({
  playerName,
  session,
  onSessionChange,
  onUnreadCountChange,
  onClaimGift,
  onClose,
  playerX,
  playerZ,
  onLocatePostbox,
  onVisitPostbox,
  onOpenPersonalizedGifts,
  onEnterAtelier,
}) => {
  const [postboxGuideOpen, setPostboxGuideOpen] = useState(false);
  const [tab, setTab] = useState<ModalTab>('inbox');
  const [handleInput, setHandleInput] = useState(
    (session?.handle || playerName || 'guest').toLowerCase().replace(/[^a-z0-9_-]/g, '').slice(0, 16) || 'guest'
  );
  const [passInput, setPassInput] = useState('');
  const [authError, setAuthError] = useState('');
  const [authLoading, setAuthLoading] = useState(false);

  const [inboxLoading, setInboxLoading] = useState(false);
  const [inboxError, setInboxError] = useState('');
  const [letters, setLetters] = useState<MailboxLetterItem[]>([]);
  const [gifts, setGifts] = useState<MailboxGiftItem[]>([]);
  const [sentLetters, setSentLetters] = useState<SentLetterItem[]>([]);
  const [sentGifts, setSentGifts] = useState<SentGiftItem[]>([]);
  const [giftTypes, setGiftTypes] = useState<GiftTypeOption[]>(FALLBACK_GIFT_TYPES);

  const [openLetter, setOpenLetter] = useState<MailboxLetterItem | null>(null);
  const [openSent, setOpenSent] = useState<{ kind: 'letter' | 'gift'; item: SentLetterItem | SentGiftItem } | null>(null);
  const [openingGift, setOpeningGift] = useState<MailboxGiftItem | null>(null);
  const [giftUnwrappedStep, setGiftUnwrappedStep] = useState(false);
  const [giftActionBusy, setGiftActionBusy] = useState(false);
  const [giftNotice, setGiftNotice] = useState<{ tone: 'ok' | 'err'; text: string } | null>(null);

  // Compose form state
  const [sendKind, setSendKind] = useState<'letter' | 'gift'>('letter');
  const [recipient, setRecipient] = useState('');
  const [subject, setSubject] = useState('');
  const [selectedGiftTypeId, setSelectedGiftTypeId] = useState('brass_star');
  const [wrapColor, setWrapColor] = useState('#7a1c2b');
  const [message, setMessage] = useState('');
  const [sending, setSending] = useState(false);
  const [sendStatus, setSendStatus] = useState<{ tone: 'ok' | 'err'; text: string } | null>(null);
  const pendingReqIdRef = useRef<string>(makeRequestId());

  const reportUnread = useCallback(
    (nextLetters: MailboxLetterItem[], nextGifts: MailboxGiftItem[], serverUnread?: number) => {
      if (!onUnreadCountChange) return;
      if (typeof serverUnread === 'number') onUnreadCountChange(serverUnread);
      else onUnreadCountChange(nextLetters.filter((l) => !l.read).length + nextGifts.filter((g) => !g.unwrapped).length);
    },
    [onUnreadCountChange]
  );

  const loadInbox = useCallback(
    async (token: string) => {
      setInboxLoading(true);
      setInboxError('');
      try {
        const res = await fetch('/api/mailbox', {
          headers: { Authorization: `Bearer ${token}` },
        });
        if (res.status === 401) {
          onSessionChange(null);
          onUnreadCountChange?.(0);
          return;
        }
        const data = await res.json();
        if (!res.ok || !data.ok) {
          setInboxError(data.message || 'Could not load your postbox right now.');
          return;
        }
        const nextLetters: MailboxLetterItem[] = Array.isArray(data.letters) ? data.letters : [];
        const nextGifts: MailboxGiftItem[] = Array.isArray(data.gifts) ? data.gifts : [];
        setLetters(nextLetters);
        setGifts(nextGifts);
        setSentLetters(Array.isArray(data.sentLetters) ? data.sentLetters : []);
        setSentGifts(Array.isArray(data.sentGifts) ? data.sentGifts : []);
        if (Array.isArray(data.giftTypes) && data.giftTypes.length > 0) {
          setGiftTypes(data.giftTypes);
        }
        reportUnread(nextLetters, nextGifts, data.unreadCount);
      } catch {
        setInboxError('Could not reach the village post office right now.');
      } finally {
        setInboxLoading(false);
      }
    },
    [onSessionChange, onUnreadCountChange, reportUnread]
  );

  useEffect(() => {
    if (session?.token) {
      void loadInbox(session.token);
    }
  }, [session?.token, loadInbox]);

  const handleUnlock = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError('');
    setAuthLoading(true);
    try {
      const res = await fetch('/api/mailbox/session', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          handle: handleInput,
          displayName: playerName || handleInput,
          passphrase: passInput,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.ok) {
        setAuthError(data.message || 'Could not unlock mailbox.');
      } else {
        onSessionChange({
          token: data.token,
          handle: data.account.handle,
          displayName: data.account.displayName,
        });
        if (typeof data.unreadCount === 'number') {
          onUnreadCountChange?.(data.unreadCount);
        }
        setPassInput('');
      }
    } catch {
      setAuthError('Could not reach the village post office.');
    } finally {
      setAuthLoading(false);
    }
  };

  const handleOpenLetter = async (ltr: MailboxLetterItem) => {
    setOpenLetter(ltr);
    setGiftNotice(null);
    if (!ltr.read && session?.token) {
      try {
        const res = await fetch('/api/mailbox/open', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${session.token}`,
          },
          body: JSON.stringify({ kind: 'letter', id: ltr.id }),
        });
        const data = await res.json();
        if (res.ok && data.ok) {
          setLetters((prev) => {
            const next = prev.map((x) => (x.id === ltr.id ? { ...x, read: true } : x));
            reportUnread(next, gifts, data.unreadCount);
            return next;
          });
          setOpenLetter({ ...ltr, read: true });
        }
      } catch {
        // Keep letter open cleanly even if status sync hiccups
      }
    }
  };

  const handleInspectGift = (gft: MailboxGiftItem) => {
    setOpeningGift(gft);
    setGiftUnwrappedStep(gft.unwrapped);
    setGiftNotice(null);
  };

  const handleUnwrapGift = async (gft: MailboxGiftItem) => {
    if (!session?.token || giftActionBusy) return;
    if (gft.unwrapped) {
      setGiftUnwrappedStep(true);
      setGiftNotice({ tone: 'ok', text: 'Already unwrapped and stored in your satchel.' });
      return;
    }
    setGiftActionBusy(true);
    setGiftNotice(null);
    try {
      const res = await fetch('/api/mailbox/open', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${session.token}`,
        },
        body: JSON.stringify({ kind: 'gift', id: gft.id }),
      });
      const data = await res.json();
      if (res.status === 409 && data.alreadyClaimed) {
        setGiftUnwrappedStep(true);
        setGifts((prev) => {
          const next = prev.map((x) => (x.id === gft.id ? { ...x, unwrapped: true } : x));
          reportUnread(letters, next, data.unreadCount);
          return next;
        });
        setOpeningGift({ ...gft, unwrapped: true });
        setGiftNotice({ tone: 'ok', text: 'This gift was already unwrapped and claimed.' });
        return;
      }
      if (!res.ok || !data.ok) {
        setGiftNotice({ tone: 'err', text: data.message || 'Could not unwrap gift right now.' });
        return;
      }
      setGiftUnwrappedStep(true);
      setGifts((prev) => {
        const next = prev.map((x) => (x.id === gft.id ? { ...x, unwrapped: true } : x));
        reportUnread(letters, next, data.unreadCount);
        return next;
      });
      setOpeningGift({ ...gft, unwrapped: true });
      setGiftNotice({ tone: 'ok', text: 'Added to your satchel keepsakes!' });
      onClaimGift({
        id: `mail_${gft.id}`,
        name: gft.giftName,
        category: 'keepsake',
        description: `${gft.description} (${gft.note})`,
        color: gft.wrapColor,
        accent: gft.ribbonColor,
        acquiredAt: new Date().toISOString(),
        opened: true,
      });
    } catch {
      setGiftNotice({ tone: 'err', text: 'Could not reach the village post office right now.' });
    } finally {
      setGiftActionBusy(false);
    }
  };

  const handleSelectGiftType = (gt: GiftTypeOption) => {
    setSelectedGiftTypeId(gt.id);
    setWrapColor(gt.defaultWrapColor);
    pendingReqIdRef.current = makeRequestId();
  };

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!session?.token || sending) return;
    setSendStatus(null);
    setSending(true);
    const chosenGift = giftTypes.find((g) => g.id === selectedGiftTypeId) ?? giftTypes[0];
    try {
      const res = await fetch('/api/mailbox/send', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${session.token}`,
        },
        body: JSON.stringify({
          recipientHandle: recipient,
          kind: sendKind,
          subject: sendKind === 'letter' ? subject : undefined,
          giftTypeId: sendKind === 'gift' ? chosenGift?.id : undefined,
          giftName: sendKind === 'gift' ? chosenGift?.name : undefined,
          wrapColor: sendKind === 'gift' ? wrapColor : undefined,
          ribbonColor: sendKind === 'gift' ? chosenGift?.ribbonColor || '#d4a359' : undefined,
          message,
          clientRequestId: pendingReqIdRef.current,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.ok) {
        setSendStatus({ tone: 'err', text: data.message || 'Could not post mail.' });
      } else {
        pendingReqIdRef.current = makeRequestId();
        setSendStatus({
          tone: 'ok',
          text: `Sealed and delivered ${data.kind} to @${data.deliveredTo}.`,
        });
        setMessage('');
        setSubject('');
        void loadInbox(session.token);
      }
    } catch {
      setSendStatus({ tone: 'err', text: 'Could not reach the village post office.' });
    } finally {
      setSending(false);
    }
  };

  const unreadLetters = letters.filter((l) => !l.read).length;
  const unopenedGifts = gifts.filter((g) => !g.unwrapped).length;
  const totalUnread = unreadLetters + unopenedGifts;
  const sentItems = [
    ...sentLetters.map((item) => ({ kind: 'letter' as const, item, at: item.createdAt })),
    ...sentGifts.map((item) => ({ kind: 'gift' as const, item, at: item.createdAt })),
  ].sort((a, b) => (b.at || '').localeCompare(a.at || ''));

  const resetDetailViews = () => {
    setOpenLetter(null);
    setOpeningGift(null);
    setOpenSent(null);
    setGiftNotice(null);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-[#12080a]/80">
      <div className="evermore-panel w-full max-w-2xl rounded-2xl overflow-hidden flex flex-col max-h-[88vh] border border-[#d4a359]/45">
        {/* Ornate Header */}
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-[#c99d5a]/30 bg-[#230c11]">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-full bg-[#9c1722] border border-[#d4a359]/75 flex items-center justify-center text-[#f7e7c4] shadow-inner">
              <Mail className="w-4 h-4" />
            </div>
            <div>
              <h2 className="font-display text-lg text-[#f7e8c4] leading-tight">Evermore Post Office</h2>
              <p className="text-[11px] text-[#d9c4a0]/80">
                {session
                  ? `Private Postbox · @${session.handle}${totalUnread > 0 ? ` · ${totalUnread} unread` : ''}`
                  : 'Account-Private Victorian Letters & Wrapped Gifts'}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-1.5">
            {session && (
              <button
                type="button"
                onClick={() => void loadInbox(session.token)}
                disabled={inboxLoading}
                className="w-8 h-8 rounded-full evermore-btn-secondary flex items-center justify-center disabled:opacity-50"
                aria-label="Refresh mailbox"
                title="Refresh mailbox"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${inboxLoading ? 'animate-spin' : ''}`} />
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="w-8 h-8 rounded-full evermore-btn-secondary flex items-center justify-center"
              aria-label="Close mailbox"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
        {(onOpenPersonalizedGifts || onEnterAtelier) && (
          <div className="flex flex-wrap items-center gap-1.5 border-b border-[#c99d5a]/25 bg-[#260d13] px-4 py-2 text-[11px]">
            {onOpenPersonalizedGifts && (
              <>
                <button
                  type="button"
                  onClick={() => onOpenPersonalizedGifts('atelier')}
                  className="rounded-md border border-[#d4a359]/55 bg-[#461622] px-2.5 py-1 font-medium text-[#f7e8c4] hover:bg-[#5c1e2e]"
                >
                  Gift Atelier
                </button>
                <button
                  type="button"
                  onClick={() => onOpenPersonalizedGifts('redeem')}
                  className="rounded-md border border-[#d4a359]/55 bg-[#461622] px-2.5 py-1 font-medium text-[#f7e8c4] hover:bg-[#5c1e2e]"
                >
                  Redeem Gift Code
                </button>
                <button
                  type="button"
                  onClick={() => onOpenPersonalizedGifts('collection')}
                  className="rounded-md border border-[#c99d5a]/40 bg-transparent px-2.5 py-1 font-medium text-[#e6cfab] hover:bg-[#3e131e]"
                >
                  Gift Collection
                </button>
              </>
            )}
            {onEnterAtelier && (
              <button
                type="button"
                onClick={onEnterAtelier}
                className="ml-auto rounded-md border border-[#3d7c64]/65 bg-[#193d30] px-2.5 py-1 font-medium text-[#dff5ea] hover:bg-[#235442]"
              >
                Enter 3D Atelier Wing
              </button>
            )}
          </div>
        )}

        {!session ? (
          <form onSubmit={handleUnlock} className="p-5 sm:p-6 space-y-4">
            <div className="flex items-start gap-3 p-3.5 rounded-xl bg-[#2a1015]/90 border border-[#c99d5a]/30 text-xs text-[#ead8b8]/95">
              <Lock className="w-4 h-4 text-[#d4a359] shrink-0 mt-0.5" />
              <p>
                Every Evermore mailbox is private to its handle and passphrase. Unlocking a new handle prepares a welcome letter and a wrapped keepsake gift from Santa.
              </p>
            </div>
            <div className="grid sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] uppercase tracking-[0.14em] text-[#d4a359] mb-1">
                  Personal Handle
                </label>
                <input
                  value={handleInput}
                  onChange={(e) => setHandleInput(e.target.value)}
                  placeholder="e.g. clara"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#1a0b0e] border border-[#c99d5a]/35 text-[#f7e8c4] text-sm focus:outline-none focus:border-[#d4a359]"
                  required
                />
              </div>
              <div>
                <label className="block text-[11px] uppercase tracking-[0.14em] text-[#d4a359] mb-1">
                  Mailbox Passphrase
                </label>
                <input
                  type="password"
                  value={passInput}
                  onChange={(e) => setPassInput(e.target.value)}
                  placeholder="Min. 4 characters"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#1a0b0e] border border-[#c99d5a]/35 text-[#f7e8c4] text-sm focus:outline-none focus:border-[#d4a359]"
                  required
                />
              </div>
            </div>
            {authError && (
              <p className="text-xs rounded-lg border border-[#c9535d]/40 bg-[#4c131c]/70 px-3 py-2 text-[#f6b8bf]">
                {authError}
              </p>
            )}
            <p className="text-[11px] text-[#c9b38f]/70">
              In-memory session storage: accounts and mail stay strictly isolated per handle while the server is running and reset if the server restarts.
            </p>
            <button
              type="submit"
              disabled={authLoading}
              className="w-full py-2.5 rounded-xl evermore-btn-primary text-sm font-medium disabled:opacity-60"
            >
              {authLoading ? 'Unlocking Postbox…' : 'Open My Private Postbox'}
            </button>
          </form>
        ) : (
          <>
            {/* Tab Bar */}
            <div className="flex flex-wrap items-center gap-1 px-4 sm:px-5 pt-2.5 border-b border-[#c99d5a]/25 bg-[#1b0a0e]">
              {[
                { id: 'inbox' as ModalTab, label: 'Inbox', count: unreadLetters },
                { id: 'gifts' as ModalTab, label: 'Gifts', count: unopenedGifts },
                { id: 'sent' as ModalTab, label: 'Sent', count: 0 },
                { id: 'compose' as ModalTab, label: 'Compose', count: 0 },
              ].map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    setTab(item.id);
                    resetDetailViews();
                    setSendStatus(null);
                  }}
                  className={`px-3 py-2 text-xs font-medium border-b-2 transition-colors flex items-center gap-1.5 ${
                    tab === item.id
                      ? 'border-[#d4a359] text-[#f7e8c4]'
                      : 'border-transparent text-[#d9c4a0]/70 hover:text-[#f7e8c4]'
                  }`}
                >
                  <span>{item.label}</span>
                  {item.count > 0 && (
                    <span className="px-1.5 py-0.2 rounded-full bg-[#9c1722] text-[10px] font-semibold text-[#f7e8c4] border border-[#d4a359]/50">
                      {item.count}
                    </span>
                  )}
                </button>
              ))}
              <button
                type="button"
                onClick={() => {
                  onSessionChange(null);
                  onUnreadCountChange?.(0);
                }}
                className="ml-auto px-2 py-2 text-[11px] text-[#d9c4a0]/65 hover:text-[#f7e8c4]"
              >
                Lock Box
              </button>
            </div>

            <div className="p-4 sm:p-5 overflow-y-auto flex-1 space-y-3">
              {inboxError && (
                <div className="rounded-xl border border-[#c9535d]/45 bg-[#4c131c]/70 px-3.5 py-2.5 text-xs text-[#f6b8bf]">
                  {inboxError}
                </div>
              )}

              {inboxLoading && letters.length === 0 && gifts.length === 0 && (
                <p className="text-xs text-[#d9c4a0]/75 py-8 text-center">Sorting envelopes from the Royal Post…</p>
              )}

              {/* INBOX TAB */}
              {tab === 'inbox' && (
                openLetter ? (
                  <div className="rounded-xl bg-[#f5ead4] text-[#2c1914] p-5 border-2 border-[#c99d5a]/80 shadow-xl space-y-3.5">
                    <div className="flex items-start justify-between gap-3 border-b border-[#8b6232]/25 pb-2.5">
                      <div>
                        <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-[#7a1c2b]">
                          From {openLetter.senderName}
                          {openLetter.senderHandle ? ` (@${openLetter.senderHandle})` : ''} · {fmtDate(openLetter.createdAt)}
                        </p>
                        <h3 className="font-display text-xl text-[#2c1914] mt-0.5">{openLetter.subject}</h3>
                      </div>
                      <span
                        className="w-7 h-7 rounded-full shrink-0 border-2 border-[#d4a359] shadow-sm flex items-center justify-center text-[10px] text-[#f5ead4]"
                        style={{ backgroundColor: openLetter.sealColor }}
                        title="Wax Seal"
                      >
                        ✦
                      </span>
                    </div>
                    <p className="text-sm whitespace-pre-wrap leading-relaxed font-serif">{openLetter.body}</p>
                    <div className="flex flex-wrap gap-2 pt-2">
                      <button
                        type="button"
                        onClick={() => setOpenLetter(null)}
                        className="px-4 py-1.5 rounded-lg bg-[#6b1925] text-[#f7e8c4] text-xs font-medium"
                      >
                        Fold &amp; Return to Inbox
                      </button>
                      {openLetter.senderHandle && !['evermore_post', 'santa'].includes(openLetter.senderHandle) && (
                        <button
                          type="button"
                          onClick={() => {
                            setRecipient(openLetter.senderHandle || '');
                            setSubject(`Re: ${openLetter.subject}`);
                            setSendKind('letter');
                            setOpenLetter(null);
                            setTab('compose');
                          }}
                          className="px-4 py-1.5 rounded-lg border border-[#8b6232]/45 bg-[#eadbc0] text-[#3a1f16] text-xs font-medium"
                        >
                          Reply
                        </button>
                      )}
                    </div>
                  </div>
                ) : (
                  <div className="space-y-2.5">
                    {letters.length === 0 && !inboxLoading ? (
                      <div className="rounded-xl border border-[#c99d5a]/25 bg-[#240e12]/70 py-8 text-center space-y-1">
                        <p className="font-display text-base text-[#f7e8c4]">Your envelope tray is empty</p>
                        <p className="text-xs text-[#d9c4a0]/70">Letters addressed to @{session.handle} will arrive privately here.</p>
                      </div>
                    ) : (
                      letters.map((ltr) => (
                        <button
                          key={ltr.id}
                          type="button"
                          onClick={() => void handleOpenLetter(ltr)}
                          className={`w-full text-left p-3.5 rounded-xl border flex items-center gap-3 transition-colors ${
                            ltr.read
                              ? 'bg-[#240e12]/80 border-[#c99d5a]/20 hover:bg-[#321319]'
                              : 'bg-[#331319] border-[#d4a359]/55 hover:bg-[#3e171f]'
                          }`}
                        >
                          <div className="w-9 h-9 rounded-lg bg-[#f5ead4] text-[#7a1c2b] flex items-center justify-center shrink-0 border border-[#c99d5a]/60">
                            {ltr.read ? <MailOpen className="w-4 h-4" /> : <Mail className="w-4 h-4" />}
                          </div>
                          <div className="min-w-0 flex-1">
                            <p className="text-sm font-medium text-[#f7e8c4] truncate">{ltr.subject}</p>
                            <p className="text-[11px] text-[#d9c4a0]/80 truncate">
                              From {ltr.senderName} · {fmtDate(ltr.createdAt)} — {ltr.body.replace(/\s+/g, ' ').slice(0, 48)}…
                            </p>
                          </div>
                          {!ltr.read ? (
                            <span className="px-2 py-0.5 rounded-full bg-[#9c1722] text-[10px] font-semibold text-[#f7e8c4] border border-[#d4a359]/60 shrink-0">
                              Unread
                            </span>
                          ) : (
                            <span className="text-[10px] text-[#c9b38f]/60 shrink-0">Read</span>
                          )}
                        </button>
                      ))
                    )}
                    {unopenedGifts > 0 && (
                      <button
                        type="button"
                        onClick={() => setTab('gifts')}
                        className="w-full p-3 rounded-xl bg-[#183b32]/75 hover:bg-[#1e4a3f] border border-[#d4a359]/45 flex items-center justify-between text-xs text-[#f5ecd9]"
                      >
                        <span className="flex items-center gap-2">
                          <Gift className="w-4 h-4 text-[#f0cf88]" />
                          {unopenedGifts} wrapped gift{unopenedGifts === 1 ? '' : 's'} waiting to be unwrapped
                        </span>
                        <span className="text-[#f0cf88] font-medium">Open Gifts →</span>
                      </button>
                    )}
                  </div>
                )
              )}

              {/* GIFTS TAB */}
              {tab === 'gifts' && (
                openingGift ? (
                  <div className="rounded-xl bg-[#2a1015] border border-[#d4a359]/50 p-5 text-center space-y-4">
                    <div
                      className={`mx-auto w-24 h-24 rounded-2xl relative flex items-center justify-center border-2 border-[#d4a359] transition-transform duration-500 ${
                        giftUnwrappedStep ? 'scale-105' : ''
                      }`}
                      style={{ backgroundColor: openingGift.wrapColor }}
                    >
                      {!giftUnwrappedStep && (
                        <>
                          <div className="absolute inset-y-0 w-3" style={{ backgroundColor: openingGift.ribbonColor || '#d4a359' }} />
                          <div className="absolute inset-x-0 h-3" style={{ backgroundColor: openingGift.ribbonColor || '#d4a359' }} />
                        </>
                      )}
                      {giftUnwrappedStep ? (
                        <Sparkles className="w-10 h-10 text-[#f7df9c]" />
                      ) : (
                        <Gift className="w-10 h-10 text-[#f7e8c4] relative z-10" />
                      )}
                    </div>
                    <div>
                      <p className="text-[11px] uppercase tracking-[0.14em] text-[#d4a359]">
                        From {openingGift.senderName} · {fmtDate(openingGift.createdAt)}
                      </p>
                      <h3 className="font-display text-xl text-[#f7e8c4] mt-1">
                        {giftUnwrappedStep ? openingGift.giftName : 'Wrapped Christmas Gift'}
                      </h3>
                      {giftUnwrappedStep && (
                        <div className="mt-2.5 space-y-1.5 text-sm text-[#ead8b8]/95">
                          <p>{openingGift.description}</p>
                          <p className="italic text-[#e8cf97] font-serif">“{openingGift.note}”</p>
                        </div>
                      )}
                    </div>
                    {giftNotice && (
                      <p
                        className={`text-xs rounded-lg px-3 py-2 border ${
                          giftNotice.tone === 'ok'
                            ? 'border-[#5aa77d]/45 bg-[#163628]/70 text-[#b7edd0]'
                            : 'border-[#c9535d]/45 bg-[#4c131c]/70 text-[#f6b8bf]'
                        }`}
                      >
                        {giftNotice.text}
                      </p>
                    )}
                    <div className="flex justify-center gap-2">
                      {!giftUnwrappedStep && (
                        <button
                          type="button"
                          disabled={giftActionBusy}
                          onClick={() => void handleUnwrapGift(openingGift)}
                          className="px-5 py-2 rounded-xl evermore-btn-primary text-xs font-medium disabled:opacity-60"
                        >
                          {giftActionBusy ? 'Unwrapping…' : 'Unwrap Gift'}
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => {
                          setOpeningGift(null);
                          setGiftNotice(null);
                        }}
                        className="px-4 py-2 rounded-xl evermore-btn-secondary text-xs"
                      >
                        Back to Gifts
                      </button>
                    </div>
                  </div>
                ) : gifts.length === 0 ? (
                  <div className="rounded-xl border border-[#c99d5a]/25 bg-[#240e12]/70 py-8 text-center space-y-1">
                    <p className="font-display text-base text-[#f7e8c4]">No wrapped gifts yet</p>
                    <p className="text-xs text-[#d9c4a0]/70">Gifts sent to @{session.handle} will sparkle right here.</p>
                  </div>
                ) : (
                  gifts.map((gft) => (
                    <button
                      key={gft.id}
                      type="button"
                      onClick={() => handleInspectGift(gft)}
                      className={`w-full text-left p-3.5 rounded-xl border flex items-center gap-3 transition-colors ${
                        gft.unwrapped
                          ? 'bg-[#240e12]/80 border-[#c99d5a]/20 hover:bg-[#321319]'
                          : 'bg-[#1c352d]/70 border-[#d4a359]/50 hover:bg-[#234338]'
                      }`}
                    >
                      <div
                        className="w-9 h-9 rounded-lg flex items-center justify-center border border-[#d4a359]/65 shrink-0"
                        style={{ backgroundColor: gft.wrapColor }}
                      >
                        <Gift className="w-4 h-4 text-[#f7e8c4]" />
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="text-sm font-medium text-[#f7e8c4] truncate">
                          {gft.unwrapped ? gft.giftName : 'Wrapped Christmas Gift'}
                        </p>
                        <p className="text-[11px] text-[#d9c4a0]/80">
                          From {gft.senderName} · {fmtDate(gft.createdAt)}
                        </p>
                      </div>
                      <span className="text-[11px] font-medium text-[#e8cf97] shrink-0">
                        {gft.unwrapped ? 'Claimed' : 'Unwrap'}
                      </span>
                    </button>
                  ))
                )
              )}

              {/* SENT TAB */}
              {tab === 'sent' && (
                openSent ? (
                  <div className="rounded-xl bg-[#f5ead4] text-[#2c1914] p-5 border-2 border-[#c99d5a]/75 space-y-3">
                    <div className="border-b border-[#8b6232]/25 pb-2">
                      <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-[#7a1c2b]">
                        Sent to @{openSent.item.recipientHandle} · {fmtDate(openSent.item.createdAt)}
                      </p>
                      <h3 className="font-display text-lg text-[#2c1914]">
                        {openSent.kind === 'letter'
                          ? (openSent.item as SentLetterItem).subject
                          : `Wrapped Gift: ${(openSent.item as SentGiftItem).giftName}`}
                      </h3>
                    </div>
                    <p className="text-sm whitespace-pre-wrap leading-relaxed font-serif">
                      {openSent.kind === 'letter'
                        ? (openSent.item as SentLetterItem).body
                        : (openSent.item as SentGiftItem).note}
                    </p>
                    <p className="text-[11px] text-[#6d4e2d] flex items-center gap-1">
                      <Check className="w-3.5 h-3.5" />
                      {openSent.kind === 'letter'
                        ? (openSent.item as SentLetterItem).read
                          ? 'Opened by recipient'
                          : 'Waiting in recipient’s inbox'
                        : (openSent.item as SentGiftItem).unwrapped
                        ? 'Unwrapped by recipient'
                        : 'Wrapped and waiting in recipient’s box'}
                    </p>
                    <button
                      type="button"
                      onClick={() => setOpenSent(null)}
                      className="px-4 py-1.5 rounded-lg bg-[#6b1925] text-[#f7e8c4] text-xs font-medium"
                    >
                      Back to Sent
                    </button>
                  </div>
                ) : sentItems.length === 0 ? (
                  <div className="rounded-xl border border-[#c99d5a]/25 bg-[#240e12]/70 py-8 text-center space-y-1">
                    <p className="font-display text-base text-[#f7e8c4]">No sent letters or gifts yet</p>
                    <p className="text-xs text-[#d9c4a0]/70">Post a letter or wrapped keepsake from the Compose tab.</p>
                  </div>
                ) : (
                  sentItems.map(({ kind, item }) => (
                    <button
                      key={`${kind}_${item.id}`}
                      type="button"
                      onClick={() => setOpenSent({ kind, item })}
                      className="w-full text-left p-3.5 rounded-xl bg-[#240e12]/80 hover:bg-[#321319] border border-[#c99d5a]/25 flex items-center gap-3 transition-colors"
                    >
                      <div className="w-9 h-9 rounded-lg bg-[#2e1419] border border-[#c99d5a]/40 text-[#e8cf97] flex items-center justify-center shrink-0">
                        {kind === 'gift' ? <Gift className="w-4 h-4" /> : <Send className="w-4 h-4" />}
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="text-sm font-medium text-[#f7e8c4] truncate">
                          {kind === 'letter' ? (item as SentLetterItem).subject : (item as SentGiftItem).giftName}
                        </p>
                        <p className="text-[11px] text-[#d9c4a0]/75">
                          To @{item.recipientHandle} · {fmtDate(item.createdAt)}
                        </p>
                      </div>
                      <span className="text-[10px] px-2 py-0.5 rounded-full border border-[#c99d5a]/35 text-[#e8cf97] shrink-0">
                        {kind === 'letter'
                          ? (item as SentLetterItem).read
                            ? 'Read'
                            : 'Sent'
                          : (item as SentGiftItem).unwrapped
                          ? 'Opened'
                          : 'Delivered'}
                      </span>
                    </button>
                  ))
                )
              )}

              {/* COMPOSE TAB */}
              {tab === 'compose' && (
                <form onSubmit={(e) => void handleSend(e)} className="space-y-3">
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setSendKind('letter');
                        setSendStatus(null);
                      }}
                      className={`flex-1 py-2 rounded-xl text-xs font-medium border flex items-center justify-center gap-1.5 ${
                        sendKind === 'letter'
                          ? 'bg-[#6b1925] border-[#d4a359] text-[#f7e8c4]'
                          : 'bg-[#1a0b0e] border-[#c99d5a]/25 text-[#d9c4a0]/75'
                      }`}
                    >
                      <Mail className="w-3.5 h-3.5" /> Letter
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setSendKind('gift');
                        setSendStatus(null);
                      }}
                      className={`flex-1 py-2 rounded-xl text-xs font-medium border flex items-center justify-center gap-1.5 ${
                        sendKind === 'gift'
                          ? 'bg-[#183b32] border-[#d4a359] text-[#f7e8c4]'
                          : 'bg-[#1a0b0e] border-[#c99d5a]/25 text-[#d9c4a0]/75'
                      }`}
                    >
                      <Gift className="w-3.5 h-3.5" /> Wrapped Gift
                    </button>
                  </div>

                  <div>
                    <label className="block text-[10px] uppercase tracking-[0.14em] text-[#d4a359] mb-1">
                      Recipient Handle (must have unlocked their Evermore mailbox)
                    </label>
                    <input
                      value={recipient}
                      onChange={(e) => {
                        setRecipient(e.target.value);
                        pendingReqIdRef.current = makeRequestId();
                      }}
                      placeholder="e.g. clara"
                      className="w-full px-3 py-2 rounded-xl bg-[#1a0b0e] border border-[#c99d5a]/35 text-sm text-[#f7e8c4] focus:outline-none focus:border-[#d4a359]"
                      required
                    />
                  </div>

                  {sendKind === 'letter' ? (
                    <input
                      value={subject}
                      onChange={(e) => setSubject(e.target.value)}
                      placeholder="Letter subject (optional)"
                      maxLength={64}
                      className="w-full px-3 py-2 rounded-xl bg-[#1a0b0e] border border-[#c99d5a]/35 text-sm text-[#f7e8c4] focus:outline-none focus:border-[#d4a359]"
                    />
                  ) : (
                    <div className="space-y-2.5">
                      <div>
                        <label className="block text-[10px] uppercase tracking-[0.14em] text-[#d4a359] mb-1">
                          Select Keepsake Gift
                        </label>
                        <div className="grid grid-cols-2 gap-1.5">
                          {giftTypes.map((gt) => (
                            <button
                              key={gt.id}
                              type="button"
                              onClick={() => handleSelectGiftType(gt)}
                              className={`text-left p-2 rounded-xl border text-xs transition-colors ${
                                selectedGiftTypeId === gt.id
                                  ? 'border-[#d4a359] bg-[#2f161b] text-[#f7e8c4]'
                                  : 'border-[#c99d5a]/25 bg-[#1a0b0e] text-[#d9c4a0]/80 hover:border-[#c99d5a]/55'
                              }`}
                            >
                              <div className="font-medium truncate">{gt.name}</div>
                            </button>
                          ))}
                        </div>
                      </div>
                      <div className="flex items-center gap-2">
                        <span className="text-[10px] uppercase tracking-[0.12em] text-[#d4a359]">Wrap:</span>
                        {WRAP_SWATCHES.map((sw) => (
                          <button
                            key={sw.color}
                            type="button"
                            onClick={() => setWrapColor(sw.color)}
                            aria-label={sw.label}
                            title={sw.label}
                            className={`w-6 h-6 rounded-full border-2 ${
                              wrapColor === sw.color ? 'border-[#f7df9c] scale-110' : 'border-[#c99d5a]/35'
                            }`}
                            style={{ backgroundColor: sw.color }}
                          />
                        ))}
                      </div>
                    </div>
                  )}

                  <textarea
                    value={message}
                    onChange={(e) => {
                      setMessage(e.target.value);
                      pendingReqIdRef.current = makeRequestId();
                    }}
                    rows={3}
                    maxLength={600}
                    placeholder={sendKind === 'gift' ? 'Write a heartfelt gift tag message…' : 'Write your Christmas letter on parchment…'}
                    className="w-full px-3 py-2 rounded-xl bg-[#1a0b0e] border border-[#c99d5a]/35 text-sm text-[#f7e8c4] focus:outline-none focus:border-[#d4a359]"
                    required
                  />

                  {sendStatus && (
                    <p
                      className={`text-xs rounded-lg px-3 py-2 border ${
                        sendStatus.tone === 'ok'
                          ? 'border-[#5aa77d]/45 bg-[#163628]/75 text-[#b7edd0]'
                          : 'border-[#c9535d]/45 bg-[#4c131c]/75 text-[#f6b8bf]'
                      }`}
                    >
                      {sendStatus.text}
                    </p>
                  )}

                  <button
                    type="submit"
                    disabled={sending}
                    className="w-full py-2.5 rounded-xl evermore-btn-primary text-xs font-medium flex items-center justify-center gap-1.5 disabled:opacity-60"
                  >
                    <Send className="w-3.5 h-3.5" />
                    {sending
                      ? 'Sealing & Posting…'
                      : sendKind === 'gift'
                      ? 'Seal & Send Wrapped Gift'
                      : 'Seal & Drop in Royal Postbox'}
                  </button>
                </form>
              )}

              <p className="text-[10px] text-[#c9b38f]/55 pt-1 text-center">
                Private per-account mail is stored in server memory for this session and resets on server restart.
              </p>
            </div>
          </>
        )}

        {/* Compact Victorian Pillar Postbox Directory (public coordinates only; zero private mail data) */}
        <div className="border-t border-[#c99d5a]/25 bg-[#1b0a0e] px-4 py-2.5 sm:px-5">
          <div className="flex items-center justify-between gap-2">
            <button
              type="button"
              data-testid="postbox-locations-toggle"
              aria-expanded={postboxGuideOpen}
              onClick={() => setPostboxGuideOpen((v) => !v)}
              className="flex min-w-0 items-center gap-2 text-left text-[11px] font-medium text-[#e9d5b0] transition hover:text-[#fff3d6]"
            >
              <MapPin className="h-3.5 w-3.5 shrink-0 text-[#d4a359]" />
              <span className="truncate">
                3 Victorian Postboxes in Village
                {(() => {
                  if (typeof playerX !== 'number' || typeof playerZ !== 'number') return '';
                  let nearest = POSTBOX_LOCATIONS[0];
                  let best = Infinity;
                  for (const pb of POSTBOX_LOCATIONS) {
                    const d = Math.hypot(pb.x - playerX, pb.z - playerZ);
                    if (d < best) { best = d; nearest = pb; }
                  }
                  return ` · Nearest: ${nearest.label.replace(' Postbox', '').replace(' Pillar Box', '')} (${Math.round(best)}m)`;
                })()}
              </span>
            </button>
            <button
              type="button"
              onClick={() => setPostboxGuideOpen((v) => !v)}
              className="shrink-0 rounded-full border border-[#c99d5a]/40 px-2.5 py-0.5 text-[10px] font-medium text-[#e5c98e] transition hover:border-[#d4a359] hover:bg-[#3a171e]"
            >
              {postboxGuideOpen ? 'Hide' : 'Find Boxes'}
            </button>
          </div>
          {postboxGuideOpen && (
            <div className="mt-2 grid gap-1.5 sm:grid-cols-3" data-testid="postbox-locations-list">
              {(() => {
                const withDist = POSTBOX_LOCATIONS.map((pb) => ({
                  pb,
                  dist:
                    typeof playerX === 'number' && typeof playerZ === 'number'
                      ? Math.round(Math.hypot(pb.x - playerX, pb.z - playerZ))
                      : null,
                }));
                const minDist = withDist.reduce((m, item) => (item.dist !== null && item.dist < m ? item.dist : m), Infinity);
                return withDist.map(({ pb, dist }) => {
                  const isNearest = dist !== null && dist === minDist;
                  return (
                    <div
                      key={pb.id}
                      className="flex flex-col justify-between gap-1.5 rounded-xl border border-[#c99d5a]/30 bg-[#260e14]/90 p-2.5"
                    >
                      <div>
                        <div className="flex items-center justify-between gap-1">
                          <span className="truncate font-display text-[13px] font-semibold text-[#f7e8c4]">
                            {pb.label}
                          </span>
                        </div>
                        <div className="mt-0.5 flex items-center gap-1.5 text-[10px] text-[#d9c4a0]/75 tabular-nums">
                          {dist !== null ? <span>{dist}m away</span> : <span>Royal pillar box</span>}
                          {isNearest && (
                            <span className="rounded bg-[#183b32] px-1.5 py-0.5 text-[9px] font-semibold uppercase tracking-wide text-[#cde7da] border border-[#5aa77d]/40">
                              Nearest
                            </span>
                          )}
                        </div>
                      </div>
                      <div className="flex items-center gap-1">
                        {onLocatePostbox && (
                          <button
                            type="button"
                            onClick={() => onLocatePostbox(pb)}
                            className="flex flex-1 items-center justify-center gap-1 rounded-lg evermore-btn-secondary py-1 text-[10px] font-medium"
                          >
                            <Compass className="h-3 w-3" />
                            <span>Guide</span>
                          </button>
                        )}
                        {onVisitPostbox && (
                          <button
                            type="button"
                            onClick={() => onVisitPostbox(pb)}
                            className="flex flex-1 items-center justify-center gap-1 rounded-lg evermore-btn-primary py-1 text-[10px] font-medium"
                          >
                            <span>Visit</span>
                          </button>
                        )}
                      </div>
                    </div>
                  );
                });
              })()}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
