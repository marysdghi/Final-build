import React, { useCallback, useEffect, useState } from 'react';
import {
  Ban,
  BookOpen,
  Check,
  Copy,
  Download,
  History,
  KeyRound,
  Plus,
  Trash2,
  Users,
} from 'lucide-react';
import type {
  GiftCodeSummary,
  GiftCodeType,
  GiftLetterEntry,
  GiftMemoryEntry,
  GiftPublicSnapshot,
  GiftRecipientProfile,
  RedemptionHistoryEntry,
} from '../game/personalizedGifts';

interface GiftAdminPanelProps {
  authHeaders: Record<string, string>;
  gifts: GiftPublicSnapshot[];
  onFlash: (text: string, tone?: 'ok' | 'err') => void;
  onRefreshGifts: () => void;
}

type AdminSection = 'recipients' | 'codes' | 'history' | 'letters' | 'memories';

function fmtShortDate(iso?: string | null): string {
  if (!iso) return '—';
  try {
    return new Date(iso).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
  } catch {
    return '—';
  }
}

export const GiftAdminPanel: React.FC<GiftAdminPanelProps> = ({
  authHeaders,
  gifts,
  onFlash,
  onRefreshGifts,
}) => {
  const [section, setSection] = useState<AdminSection>('recipients');
  const [recipients, setRecipients] = useState<GiftRecipientProfile[]>([]);
  const [codes, setCodes] = useState<GiftCodeSummary[]>([]);
  const [history, setHistory] = useState<RedemptionHistoryEntry[]>([]);
  const [letters, setLetters] = useState<GiftLetterEntry[]>([]);
  const [memories, setMemories] = useState<GiftMemoryEntry[]>([]);
  const [busy, setBusy] = useState(false);

  // Forms
  const [recName, setRecName] = useState('');
  const [recHandle, setRecHandle] = useState('');
  const [recRel, setRecRel] = useState('');
  const [recNotes, setRecNotes] = useState('');

  const [codeGiftId, setCodeGiftId] = useState('');
  const [codeType, setCodeType] = useState<GiftCodeType>('PRIVATE');
  const [codeTargetHandle, setCodeTargetHandle] = useState('');
  const [codeLimit, setCodeLimit] = useState('');
  const [codeExpires, setCodeExpires] = useState('');
  const [newlyIssuedCode, setNewlyIssuedCode] = useState<string | null>(null);
  const [copiedNew, setCopiedNew] = useState(false);

  const [ltrGiftId, setLtrGiftId] = useState('');
  const [ltrRecipient, setLtrRecipient] = useState('');
  const [ltrTitle, setLtrTitle] = useState('');
  const [ltrBody, setLtrBody] = useState('');

  const [memGiftId, setMemGiftId] = useState('');
  const [memRecipient, setMemRecipient] = useState('');
  const [memTitle, setMemTitle] = useState('');
  const [memCaption, setMemCaption] = useState('');
  const [memDate, setMemDate] = useState('');

  const loadAll = useCallback(async () => {
    if (!authHeaders.Authorization) return;
    try {
      const [rRes, cRes, hRes, lRes, mRes] = await Promise.all([
        fetch('/api/gifts/creator/recipients', { headers: authHeaders }),
        fetch('/api/gifts/creator/codes', { headers: authHeaders }),
        fetch('/api/gifts/creator/redemptions', { headers: authHeaders }),
        fetch('/api/gifts/creator/letters', { headers: authHeaders }),
        fetch('/api/gifts/creator/memories', { headers: authHeaders }),
      ]);
      if (rRes.ok) {
        const d = await rRes.json();
        setRecipients(Array.isArray(d.recipients) ? d.recipients : []);
      }
      if (cRes.ok) {
        const d = await cRes.json();
        setCodes(Array.isArray(d.codes) ? d.codes : []);
      }
      if (hRes.ok) {
        const d = await hRes.json();
        setHistory(Array.isArray(d.redemptions) ? d.redemptions : []);
      }
      if (lRes.ok) {
        const d = await lRes.json();
        setLetters(Array.isArray(d.letters) ? d.letters : []);
      }
      if (mRes.ok) {
        const d = await mRes.json();
        setMemories(Array.isArray(d.memories) ? d.memories : []);
      }
    } catch {
      onFlash('Could not load creator admin records.', 'err');
    }
  }, [authHeaders, onFlash]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  useEffect(() => {
    if (!codeGiftId && gifts.length > 0) setCodeGiftId(gifts[0].id);
  }, [gifts, codeGiftId]);

  const handleAddRecipient = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!recName.trim()) return;
    setBusy(true);
    try {
      const res = await fetch('/api/gifts/creator/recipients', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...authHeaders },
        body: JSON.stringify({
          displayName: recName.trim(),
          accountHandle: recHandle.trim() || null,
          relationship: recRel.trim(),
          privateNotes: recNotes.trim(),
        }),
      });
      const d = await res.json().catch(() => ({}));
      if (!res.ok) {
        onFlash(d.message || 'Could not save recipient.', 'err');
        return;
      }
      setRecName('');
      setRecHandle('');
      setRecRel('');
      setRecNotes('');
      onFlash('Recipient saved to registry.');
      void loadAll();
    } finally {
      setBusy(false);
    }
  };

  const handleDeleteRecipient = async (id: string) => {
    const res = await fetch(`/api/gifts/creator/recipients/${encodeURIComponent(id)}`, {
      method: 'DELETE',
      headers: authHeaders,
    });
    if (res.ok) {
      onFlash('Recipient removed.');
      void loadAll();
    }
  };

  const handleIssueCode = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!codeGiftId) {
      onFlash('Select a gift first.', 'err');
      return;
    }
    setBusy(true);
    setNewlyIssuedCode(null);
    try {
      const usageLimit =
        codeType === 'SHARED' && codeLimit.trim() ? Math.max(1, Math.floor(Number(codeLimit))) : null;
      const expiresAt = codeExpires ? new Date(`${codeExpires}T23:59:59.000Z`).toISOString() : null;
      const res = await fetch(`/api/gifts/creator/gifts/${encodeURIComponent(codeGiftId)}/codes`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...authHeaders },
        body: JSON.stringify({
          codeType,
          intendedHandle: codeType === 'PRIVATE' ? (codeTargetHandle.trim() || null) : null,
          usageLimit,
          expiresAt,
        }),
      });
      const d = await res.json().catch(() => ({}));
      if (!res.ok) {
        onFlash(d.message || 'Could not issue code.', 'err');
        return;
      }
      setNewlyIssuedCode(d.plaintextCode || null);
      setCodeTargetHandle('');
      setCodeLimit('');
      setCodeExpires('');
      onFlash(`${codeType} redemption code created.`);
      void loadAll();
      onRefreshGifts();
    } finally {
      setBusy(false);
    }
  };

  const handleRevokeCode = async (codeId: string) => {
    const res = await fetch(`/api/gifts/creator/codes/${encodeURIComponent(codeId)}/revoke`, {
      method: 'POST',
      headers: authHeaders,
    });
    if (res.ok) {
      onFlash('Code revoked immediately.');
      void loadAll();
      onRefreshGifts();
    } else {
      onFlash('Could not revoke code.', 'err');
    }
  };

  const handleAddLetter = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!ltrTitle.trim() || !ltrBody.trim()) return;
    setBusy(true);
    try {
      const res = await fetch('/api/gifts/creator/letters', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...authHeaders },
        body: JSON.stringify({
          giftId: ltrGiftId || null,
          recipientHandle: ltrRecipient.trim() || null,
          title: ltrTitle.trim(),
          body: ltrBody.trim(),
          isPrivate: true,
        }),
      });
      const d = await res.json().catch(() => ({}));
      if (!res.ok) {
        onFlash(d.message || 'Could not save letter.', 'err');
        return;
      }
      setLtrTitle('');
      setLtrBody('');
      setLtrRecipient('');
      onFlash('Private letter saved.');
      void loadAll();
    } finally {
      setBusy(false);
    }
  };

  const handleDeleteLetter = async (id: string) => {
    const res = await fetch(`/api/gifts/creator/letters/${encodeURIComponent(id)}`, {
      method: 'DELETE',
      headers: authHeaders,
    });
    if (res.ok) {
      onFlash('Letter deleted.');
      void loadAll();
    }
  };

  const handleAddMemory = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!memTitle.trim()) return;
    setBusy(true);
    try {
      const res = await fetch('/api/gifts/creator/memories', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...authHeaders },
        body: JSON.stringify({
          giftId: memGiftId || null,
          recipientHandle: memRecipient.trim() || null,
          title: memTitle.trim(),
          caption: memCaption.trim(),
          memoryDate: memDate.trim(),
          isPrivate: true,
        }),
      });
      const d = await res.json().catch(() => ({}));
      if (!res.ok) {
        onFlash(d.message || 'Could not save memory.', 'err');
        return;
      }
      setMemTitle('');
      setMemCaption('');
      setMemDate('');
      setMemRecipient('');
      onFlash('Memory saved.');
      void loadAll();
    } finally {
      setBusy(false);
    }
  };

  const handleDeleteMemory = async (id: string) => {
    const res = await fetch(`/api/gifts/creator/memories/${encodeURIComponent(id)}`, {
      method: 'DELETE',
      headers: authHeaders,
    });
    if (res.ok) {
      onFlash('Memory deleted.');
      void loadAll();
    }
  };

  const handleExportRegistry = async () => {
    try {
      const res = await fetch('/api/gifts/creator/export', { headers: authHeaders });
      const d = await res.json().catch(() => ({}));
      if (!res.ok || !d.export) {
        onFlash(d.message || 'Could not export registry.', 'err');
        return;
      }
      const blob = new Blob([JSON.stringify(d.export, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `evermore-gift-registry-${new Date().toISOString().slice(0, 10)}.json`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      onFlash('Registry exported (zero passwords, tokens, or raw hashes included).');
    } catch {
      onFlash('Export failed.', 'err');
    }
  };

  return (
    <div className="space-y-3 rounded-2xl border border-[#C6A15B]/55 bg-[#fbf4e6] p-4 text-[#2b1a14]">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#a77a45]/30 pb-2.5">
        <div className="flex flex-wrap gap-1 text-[11px] font-semibold">
          {[
            { id: 'recipients' as const, label: `Recipients (${recipients.length})`, icon: Users },
            { id: 'codes' as const, label: `Codes (${codes.length})`, icon: KeyRound },
            { id: 'history' as const, label: `Redemptions (${history.length})`, icon: History },
            { id: 'letters' as const, label: `Letters (${letters.length})`, icon: BookOpen },
            { id: 'memories' as const, label: `Memories (${memories.length})`, icon: BookOpen },
          ].map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setSection(item.id)}
                className={`inline-flex items-center gap-1 rounded-md border px-2.5 py-1 ${
                  section === item.id
                    ? 'border-[#681d2a] bg-[#681d2a] text-[#fbf2df]'
                    : 'border-[#a77a45]/40 bg-white text-[#5c3e2e] hover:bg-[#f2e5cb]'
                }`}
              >
                <Icon className="h-3 w-3" /> {item.label}
              </button>
            );
          })}
        </div>
        <button
          type="button"
          onClick={handleExportRegistry}
          className="evermore-btn-secondary inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-semibold"
        >
          <Download className="h-3 w-3" /> Export Registry
        </button>
      </div>

      {section === 'recipients' && (
        <div className="space-y-3">
          <form onSubmit={handleAddRecipient} className="grid gap-2 sm:grid-cols-4">
            <input
              value={recName}
              onChange={(e) => setRecName(e.target.value)}
              placeholder="Display name *"
              required
              className="rounded border border-[#a77a45]/50 bg-white px-2.5 py-1.5 text-xs"
            />
            <input
              value={recHandle}
              onChange={(e) => setRecHandle(e.target.value)}
              placeholder="@handle (optional)"
              className="rounded border border-[#a77a45]/50 bg-white px-2.5 py-1.5 text-xs"
            />
            <input
              value={recRel}
              onChange={(e) => setRecRel(e.target.value)}
              placeholder="Label (optional)"
              className="rounded border border-[#a77a45]/50 bg-white px-2.5 py-1.5 text-xs"
            />
            <button
              type="submit"
              disabled={busy}
              className="evermore-btn-primary inline-flex items-center justify-center gap-1 rounded px-3 py-1.5 text-xs font-semibold"
            >
              <Plus className="h-3.5 w-3.5" /> Add Recipient
            </button>
            <input
              value={recNotes}
              onChange={(e) => setRecNotes(e.target.value)}
              placeholder="Private creator notes (never visible to recipients)"
              className="rounded border border-[#a77a45]/50 bg-white px-2.5 py-1.5 text-xs sm:col-span-4"
            />
          </form>
          {recipients.length === 0 ? (
            <p className="text-xs text-[#6e5040]">No recipient records stored yet.</p>
          ) : (
            <div className="space-y-1.5">
              {recipients.map((r) => (
                <div key={r.id} className="flex items-start justify-between gap-2 rounded-lg border border-[#a77a45]/35 bg-white px-3 py-2 text-xs">
                  <div>
                    <div className="font-semibold text-[#38181f]">
                      {r.displayName} {r.accountHandle && <span className="font-mono text-[11px] text-[#6e5040]">@{r.accountHandle}</span>}
                    </div>
                    {r.relationship && <div className="text-[11px] text-[#7b5845]">{r.relationship}</div>}
                    {r.privateNotes && <div className="mt-0.5 text-[11px] italic text-[#5e4437]">{r.privateNotes}</div>}
                  </div>
                  <button type="button" onClick={() => handleDeleteRecipient(r.id)} className="text-[#8f1b28] hover:opacity-75" title="Remove recipient">
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {section === 'codes' && (
        <div className="space-y-3">
          <form onSubmit={handleIssueCode} className="grid gap-2 sm:grid-cols-5">
            <select
              value={codeGiftId}
              onChange={(e) => setCodeGiftId(e.target.value)}
              className="rounded border border-[#a77a45]/50 bg-white px-2 py-1.5 text-xs sm:col-span-2"
            >
              {gifts.length === 0 && <option value="">No gifts yet</option>}
              {gifts.map((g) => (
                <option key={g.id} value={g.id}>
                  {g.itemName} ({g.intendedRecipientLabel})
                </option>
              ))}
            </select>
            <select
              value={codeType}
              onChange={(e) => setCodeType(e.target.value as GiftCodeType)}
              className="rounded border border-[#a77a45]/50 bg-white px-2 py-1.5 text-xs"
            >
              <option value="PRIVATE">PRIVATE (1-use)</option>
              <option value="SHARED">SHARED (Multi-user)</option>
            </select>
            {codeType === 'PRIVATE' ? (
              <input
                value={codeTargetHandle}
                onChange={(e) => setCodeTargetHandle(e.target.value)}
                placeholder="Bind @handle"
                className="rounded border border-[#a77a45]/50 bg-white px-2 py-1.5 text-xs"
              />
            ) : (
              <input
                type="number"
                min={1}
                value={codeLimit}
                onChange={(e) => setCodeLimit(e.target.value)}
                placeholder="Max uses (opt)"
                className="rounded border border-[#a77a45]/50 bg-white px-2 py-1.5 text-xs"
              />
            )}
            <input
              type="date"
              value={codeExpires}
              onChange={(e) => setCodeExpires(e.target.value)}
              className="rounded border border-[#a77a45]/50 bg-white px-2 py-1.5 text-xs"
              title="Expiration date (optional)"
            />
            <button
              type="submit"
              disabled={busy || !codeGiftId}
              className="evermore-btn-primary rounded px-3 py-1.5 text-xs font-semibold sm:col-span-5"
            >
              Issue New {codeType} Redemption Code
            </button>
          </form>

          {newlyIssuedCode && (
            <div className="flex items-center justify-between gap-2 rounded-lg border border-[#d4a359] bg-[#2a0e15] px-3 py-2 text-[#f6ecd7]">
              <div>
                <div className="text-[10px] uppercase tracking-wider text-[#e2bd72]">Shown Once — Copy Now</div>
                <div className="font-mono text-sm font-bold">{newlyIssuedCode}</div>
              </div>
              <button
                type="button"
                onClick={async () => {
                  try {
                    await navigator.clipboard.writeText(newlyIssuedCode);
                    setCopiedNew(true);
                    setTimeout(() => setCopiedNew(false), 2000);
                  } catch {
                    onFlash('Select and copy manually.', 'err');
                  }
                }}
                className="inline-flex items-center gap-1 rounded bg-[#d4a359] px-2.5 py-1 text-xs font-bold text-[#240b11]"
              >
                {copiedNew ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                {copiedNew ? 'Copied' : 'Copy'}
              </button>
            </div>
          )}

          <div className="space-y-1.5">
            {codes.map((c) => (
              <div key={c.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[#a77a45]/35 bg-white px-3 py-2 text-[11px]">
                <div>
                  <span className="font-mono font-bold text-[#38181f]">{c.codePreview}</span>{' '}
                  <span className="rounded bg-[#2a0e15] px-1.5 py-0.5 text-[10px] font-semibold text-[#f3d494]">{c.codeType}</span>{' '}
                  <span className={c.status === 'revoked' ? 'font-semibold text-[#8f1b28]' : 'font-semibold text-[#1b5e42]'}>
                    {c.status.toUpperCase()}
                  </span>
                  <div className="text-[#6e5040]">
                    Uses: {c.redemptionCount}/{c.usageLimit ?? '∞'}
                    {c.intendedHandle ? ` · Bound to @${c.intendedHandle}` : ''}
                    {c.expiresAt ? ` · Expires ${fmtShortDate(c.expiresAt)}` : ''}
                  </div>
                </div>
                {c.status === 'active' && (
                  <button
                    type="button"
                    onClick={() => handleRevokeCode(c.id)}
                    className="inline-flex items-center gap-1 rounded border border-[#8f1b28]/45 bg-[#f7e1e4] px-2 py-1 text-[10px] font-semibold text-[#8f1b28]"
                  >
                    <Ban className="h-3 w-3" /> Revoke
                  </button>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {section === 'history' && (
        <div className="space-y-1.5">
          {history.length === 0 ? (
            <p className="text-xs text-[#6e5040]">No redemptions recorded yet.</p>
          ) : (
            history.map((h) => (
              <div key={h.id} className="flex items-center justify-between rounded-lg border border-[#a77a45]/35 bg-white px-3 py-2 text-xs">
                <span>
                  <strong className="font-mono">@{h.accountHandle}</strong> redeemed via{' '}
                  <span className="rounded bg-[#f4e5cc] px-1.5 py-0.5 text-[10px] font-semibold text-[#5a1a26]">{h.codeType}</span>
                </span>
                <span className="text-[11px] text-[#7a5a48]">{fmtShortDate(h.redeemedAt)}</span>
              </div>
            ))
          )}
        </div>
      )}

      {section === 'letters' && (
        <div className="space-y-3">
          <form onSubmit={handleAddLetter} className="space-y-2">
            <div className="grid gap-2 sm:grid-cols-3">
              <input value={ltrTitle} onChange={(e) => setLtrTitle(e.target.value)} placeholder="Letter title *" required className="rounded border border-[#a77a45]/50 bg-white px-2.5 py-1.5 text-xs" />
              <input value={ltrRecipient} onChange={(e) => setLtrRecipient(e.target.value)} placeholder="Private recipient @handle" className="rounded border border-[#a77a45]/50 bg-white px-2.5 py-1.5 text-xs" />
              <select value={ltrGiftId} onChange={(e) => setLtrGiftId(e.target.value)} className="rounded border border-[#a77a45]/50 bg-white px-2 py-1.5 text-xs">
                <option value="">Attach to gift (optional)</option>
                {gifts.map((g) => <option key={g.id} value={g.id}>{g.itemName}</option>)}
              </select>
            </div>
            <textarea rows={2} value={ltrBody} onChange={(e) => setLtrBody(e.target.value)} placeholder="Private letter text..." required className="w-full rounded border border-[#a77a45]/50 bg-white px-2.5 py-1.5 text-xs" />
            <button type="submit" disabled={busy} className="evermore-btn-primary rounded px-3 py-1.5 text-xs font-semibold">Save Private Letter</button>
          </form>
          {letters.map((l) => (
            <div key={l.id} className="flex items-start justify-between gap-2 rounded-lg border border-[#a77a45]/35 bg-white px-3 py-2 text-xs">
              <div>
                <div className="font-semibold text-[#38181f]">{l.title} {l.recipientHandle && <span className="font-mono text-[10px] text-[#6e5040]">→ @{l.recipientHandle}</span>}</div>
                <p className="mt-0.5 text-[11px] text-[#5e4437]">{l.body}</p>
              </div>
              <button type="button" onClick={() => handleDeleteLetter(l.id)} className="text-[#8f1b28]"><Trash2 className="h-3.5 w-3.5" /></button>
            </div>
          ))}
        </div>
      )}

      {section === 'memories' && (
        <div className="space-y-3">
          <form onSubmit={handleAddMemory} className="space-y-2">
            <div className="grid gap-2 sm:grid-cols-3">
              <input value={memTitle} onChange={(e) => setMemTitle(e.target.value)} placeholder="Memory title *" required className="rounded border border-[#a77a45]/50 bg-white px-2.5 py-1.5 text-xs" />
              <input value={memRecipient} onChange={(e) => setMemRecipient(e.target.value)} placeholder="Private recipient @handle" className="rounded border border-[#a77a45]/50 bg-white px-2.5 py-1.5 text-xs" />
              <input value={memDate} onChange={(e) => setMemDate(e.target.value)} placeholder="Date label (e.g. Dec 2026)" className="rounded border border-[#a77a45]/50 bg-white px-2.5 py-1.5 text-xs" />
            </div>
            <div className="flex gap-2">
              <select value={memGiftId} onChange={(e) => setMemGiftId(e.target.value)} className="w-48 rounded border border-[#a77a45]/50 bg-white px-2 py-1.5 text-xs">
                <option value="">Attach to gift (opt)</option>
                {gifts.map((g) => <option key={g.id} value={g.id}>{g.itemName}</option>)}
              </select>
              <input value={memCaption} onChange={(e) => setMemCaption(e.target.value)} placeholder="Caption / story..." className="flex-1 rounded border border-[#a77a45]/50 bg-white px-2.5 py-1.5 text-xs" />
              <button type="submit" disabled={busy} className="evermore-btn-primary rounded px-3 py-1.5 text-xs font-semibold">Save</button>
            </div>
          </form>
          {memories.map((m) => (
            <div key={m.id} className="flex items-start justify-between gap-2 rounded-lg border border-[#a77a45]/35 bg-white px-3 py-2 text-xs">
              <div>
                <div className="font-semibold text-[#38181f]">{m.title} {m.memoryDate && <span className="text-[10px] text-[#7b5845]">· {m.memoryDate}</span>}</div>
                {m.caption && <p className="mt-0.5 text-[11px] text-[#5e4437]">{m.caption}</p>}
              </div>
              <button type="button" onClick={() => handleDeleteMemory(m.id)} className="text-[#8f1b28]"><Trash2 className="h-3.5 w-3.5" /></button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
