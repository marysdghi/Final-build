import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Archive,
  Check,
  CheckCircle2,
  Copy,
  Download,
  ExternalLink,
  Gift,
  Heart,
  KeyRound,
  Lock,
  Mail,
  PackageOpen,
  RefreshCw,
  Send,
  Share2,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import {
  BOW_STYLES,
  BOX_STYLES,
  BUNDLE_ADDONS,
  CARD_INK_OPTIONS,
  CARD_STYLES,
  DELIVERY_PRESENTATIONS,
  GIFT_CATALOG,
  GIFT_REACTION_OPTIONS,
  GIFT_STATUS_META,
  GREETING_STARTER_TEMPLATES,
  PAPER_COLORS,
  PAPER_PATTERNS,
  RIBBON_PALETTE,
  WAX_SEAL_COLORS,
  WAX_SEAL_STYLES,
  WRAP_ADDONS,
  buildInvitationMessageText,
  createDefaultGreetingConfig,
  createDefaultItemConfig,
  createDefaultPackagingConfig,
  createNeutralTestGiftDraft,
  drawInvitationCardToCanvas,
  getCatalogItem,
} from '../game/personalizedGifts';
import type {
  DeliveryPresentationId,
  GiftCategoryId,
  GiftCodeType,
  GiftCollectionEntry,
  GiftGreetingConfig,
  GiftItemConfig,
  GiftItemTypeId,
  GiftPackagingConfig,
  GiftPublicSnapshot,
  GiftReactionId,
} from '../game/personalizedGifts';
import type { MailboxSessionState } from './MailboxModal';
import { GiftStudioPreview } from './GiftStudioPreview';
import { GiftAdminPanel } from './GiftAdminPanel';

export type PersonalizedGiftTab = 'atelier' | 'desk' | 'redeem' | 'received' | 'collection';

interface CreatorAuthStatus {
  mode: 'handles' | 'passcode' | 'first_run_claim' | 'claimed';
  isCreator: boolean;
  canUnlockWithPasscode: boolean;
  canClaimCreator: boolean;
}

interface ReadyShareState {
  gift: GiftPublicSnapshot;
  code: string;
  regenerated?: boolean;
}

interface PersonalizedGiftsModalProps {
  initialTab?: PersonalizedGiftTab;
  playerName: string;
  session: MailboxSessionState | null;
  onSessionChange: (session: MailboxSessionState | null) => void;
  onUnreadCountChange?: (count: number) => void;
  insideGiftAtelier?: boolean;
  onEnterAtelier?: () => void;
  onClose: () => void;
}

function fmtDate(iso?: string | null): string {
  if (!iso) return '—';
  try {
    return new Date(iso).toLocaleDateString(undefined, {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
    });
  } catch {
    return '—';
  }
}

function statusPillColor(tone: string): React.CSSProperties {
  return {
    borderColor: `${tone}88`,
    backgroundColor: `${tone}22`,
    color: tone,
  };
}

export const PersonalizedGiftsModal: React.FC<PersonalizedGiftsModalProps> = ({
  initialTab = 'received',
  playerName,
  session,
  onSessionChange,
  onUnreadCountChange,
  insideGiftAtelier,
  onEnterAtelier,
  onClose,
}) => {
  const [tab, setTab] = useState<PersonalizedGiftTab>(initialTab);
  const [toast, setToast] = useState<{ tone: 'ok' | 'err'; text: string } | null>(null);

  // Sign-in state (reuses existing mailbox session system)
  const [handleInput, setHandleInput] = useState(
    (session?.handle || playerName || 'guest')
      .toLowerCase()
      .replace(/[^a-z0-9_-]/g, '')
      .slice(0, 16) || 'guest'
  );
  const [passInput, setPassInput] = useState('');
  const [displayNameInput, setDisplayNameInput] = useState(playerName || '');
  const [authLoading, setAuthLoading] = useState(false);
  const [authError, setAuthError] = useState('');

  // Server session & creator auth
  const [creatorAuth, setCreatorAuth] = useState<CreatorAuthStatus | null>(null);
  const [creatorPassInput, setCreatorPassInput] = useState('');
  const [creatorAuthBusy, setCreatorAuthBusy] = useState(false);

  // Creator Gift Desk data
  const [creatorGifts, setCreatorGifts] = useState<GiftPublicSnapshot[]>([]);
  const [deskLoading, setDeskLoading] = useState(false);
  const [selectedDeskGift, setSelectedDeskGift] = useState<GiftPublicSnapshot | null>(null);
  const [regenBusy, setRegenBusy] = useState(false);

  // Incoming & Collection data
  const [incomingGifts, setIncomingGifts] = useState<GiftPublicSnapshot[]>([]);
  const [collectionItems, setCollectionItems] = useState<GiftCollectionEntry[]>([]);
  const [incomingLoading, setIncomingLoading] = useState(false);

  // Creator Atelier Wizard state
  const [draftId, setDraftId] = useState<string | null>(null);
  const [wizardStep, setWizardStep] = useState<1 | 2 | 3 | 4 | 5 | 6>(1);
  const [categoryFilter, setCategoryFilter] = useState<'all' | GiftCategoryId>('all');
  const [itemCfg, setItemCfg] = useState<GiftItemConfig>(() => createDefaultItemConfig('snow_globe'));
  const [packCfg, setPackCfg] = useState<GiftPackagingConfig>(() => createDefaultPackagingConfig());
  const [greetCfg, setGreetCfg] = useState<GiftGreetingConfig>(() => createDefaultGreetingConfig());
  const [wrapStage, setWrapStage] = useState<0 | 1 | 2 | 3 | 4>(0);
  const [recipientMode, setRecipientMode] = useState<'existing' | 'invite'>('invite');
  const [recipientQuery, setRecipientQuery] = useState('');
  const [recipientLookup, setRecipientLookup] = useState<{
    found: boolean;
    handle?: string;
    displayName?: string;
    checked?: boolean;
  }>({ found: false });
  const [lookupBusy, setLookupBusy] = useState(false);
  const [delivery, setDelivery] = useState<DeliveryPresentationId>('postman');
  const [issueCodeType, setIssueCodeType] = useState<GiftCodeType>('PRIVATE');
  const [issueUsageLimit, setIssueUsageLimit] = useState('');
  const [issueExpiresDate, setIssueExpiresDate] = useState('');
  const [draftBusy, setDraftBusy] = useState(false);
  const [dispatchStage, setDispatchStage] = useState<null | 'weighing' | 'stamping' | 'dispatching'>(null);

  // Gift Ready & Share Card state (holds one-time plaintext code in memory only)
  const [readyShare, setReadyShare] = useState<ReadyShareState | null>(null);
  const [inviteMessageText, setInviteMessageText] = useState('');
  const [copiedField, setCopiedField] = useState<null | 'code' | 'msg'>(null);
  const [confirmSentBusy, setConfirmSentBusy] = useState(false);
  const inviteCanvasRef = useRef<HTMLCanvasElement | null>(null);

  // Redeem code state
  const [redeemInput, setRedeemInput] = useState('');
  const [redeemPreview, setRedeemPreview] = useState<{
    codeType?: GiftCodeType;
    senderDisplayName: string;
    recipientLabel: string;
    yearLabel: string;
    delivery: DeliveryPresentationId;
    boxStyle: GiftPackagingConfig['boxStyle'];
    paperColor: string;
    ribbonColor: string;
    waxSealColor: string;
    expiresAt?: string | null;
  } | null>(null);
  const [redeemBusy, setRedeemBusy] = useState(false);
  const [redeemError, setRedeemError] = useState('');

  // Active 3D Unboxing & Viewing modal
  const [openingGift, setOpeningGift] = useState<GiftPublicSnapshot | null>(null);
  const [unboxStage, setUnboxStage] = useState<'sealed' | 'untie' | 'unwrap' | 'revealed'>('sealed');
  const [thankYouText, setThankYouText] = useState('');
  const [thankYouBusy, setThankYouBusy] = useState(false);
  const [actionBusy, setActionBusy] = useState(false);

  // Collection inspect modal
  const [inspectEntry, setInspectEntry] = useState<GiftCollectionEntry | null>(null);

  const authHeaders = useMemo<Record<string, string>>(() => {
    const h: Record<string, string> = {};
    if (session?.token) h.Authorization = `Bearer ${session.token}`;
    return h;
  }, [session?.token]);

  const flash = useCallback((text: string, tone: 'ok' | 'err' = 'ok') => {
    setToast({ text, tone });
  }, []);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 4200);
    return () => clearTimeout(t);
  }, [toast]);

  // Sync invitation message when share card opens
  useEffect(() => {
    if (!readyShare) return;
    setInviteMessageText(
      buildInvitationMessageText({
        recipientLabel: readyShare.gift.intendedRecipientLabel || readyShare.gift.greeting.recipientLabel,
        creatorDisplayName: readyShare.gift.greeting.signature || readyShare.gift.creatorDisplayName,
        code: readyShare.code,
        yearLabel: readyShare.gift.greeting.yearLabel,
      })
    );
  }, [readyShare]);

  // Render PNG invitation preview whenever share card updates
  useEffect(() => {
    if (!readyShare || !inviteCanvasRef.current) return;
    const dlv = DELIVERY_PRESENTATIONS.find((d) => d.id === readyShare.gift.delivery)?.label || 'Evermore Post';
    drawInvitationCardToCanvas(inviteCanvasRef.current, {
      recipientLabel: readyShare.gift.intendedRecipientLabel || readyShare.gift.greeting.recipientLabel || 'Dear Friend',
      senderName: readyShare.gift.greeting.signature || readyShare.gift.creatorDisplayName,
      headline: readyShare.gift.greeting.headline,
      message: readyShare.gift.greeting.message,
      yearLabel: readyShare.gift.greeting.yearLabel,
      itemName: readyShare.gift.itemName,
      paperColor: readyShare.gift.packaging.paperColor,
      ribbonColor: readyShare.gift.packaging.ribbonColor,
      waxSealColor: readyShare.gift.packaging.waxSealColor,
      code: readyShare.code,
      deliveryLabel: dlv,
    });
  }, [readyShare]);

  const refreshUnread = useCallback(async () => {
    if (!session?.token || !onUnreadCountChange) return;
    try {
      const res = await fetch('/api/mailbox', { headers: { Authorization: `Bearer ${session.token}` } });
      if (res.ok) {
        const data = await res.json();
        if (typeof data.unreadCount === 'number') onUnreadCountChange(data.unreadCount);
      }
    } catch {
      // ignore transient error
    }
  }, [session?.token, onUnreadCountChange]);

  const loadSessionStatus = useCallback(async () => {
    if (!session?.token) {
      setCreatorAuth(null);
      return;
    }
    try {
      const res = await fetch('/api/gifts/session', { headers: { Authorization: `Bearer ${session.token}` } });
      if (res.status === 401) {
        onSessionChange(null);
        setCreatorAuth(null);
        return;
      }
      if (!res.ok) return;
      const data = await res.json();
      setCreatorAuth(data.creatorAuth || null);
      const disp = data.account?.displayName || data.displayName;
      if (!greetCfg.signature && disp) {
        setGreetCfg((prev) => ({ ...prev, signature: prev.signature || disp }));
      }
    } catch {
      // ignore
    }
  }, [session?.token, onSessionChange, greetCfg.signature]);

  const loadIncoming = useCallback(async () => {
    if (!session?.token) return;
    setIncomingLoading(true);
    try {
      const res = await fetch('/api/gifts/incoming', { headers: { Authorization: `Bearer ${session.token}` } });
      if (res.ok) {
        const data = await res.json();
        setIncomingGifts(Array.isArray(data.incoming) ? data.incoming : []);
        setCollectionItems(Array.isArray(data.collection) ? data.collection : []);
      }
    } catch {
      flash('Could not load received parcels.', 'err');
    } finally {
      setIncomingLoading(false);
    }
  }, [session?.token, flash]);

  const loadCreatorDesk = useCallback(async () => {
    if (!session?.token || !creatorAuth?.isCreator) return;
    setDeskLoading(true);
    try {
      const res = await fetch('/api/gifts/creator/gifts', { headers: { Authorization: `Bearer ${session.token}` } });
      if (res.ok) {
        const data = await res.json();
        setCreatorGifts(Array.isArray(data.gifts) ? data.gifts : []);
      }
    } catch {
      flash('Could not load Gift Desk.', 'err');
    } finally {
      setDeskLoading(false);
    }
  }, [session?.token, creatorAuth?.isCreator, flash]);

  useEffect(() => {
    void loadSessionStatus();
    void loadIncoming();
  }, [loadSessionStatus, loadIncoming]);

  useEffect(() => {
    if (creatorAuth?.isCreator) {
      void loadCreatorDesk();
    }
  }, [creatorAuth?.isCreator, loadCreatorDesk]);

  // Sign in / Create account (same persistent mailbox auth)
  const handleSignIn = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError('');
    setAuthLoading(true);
    try {
      const res = await fetch('/api/mailbox/session', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          handle: handleInput.trim(),
          passphrase: passInput,
          displayName: displayNameInput.trim() || playerName || handleInput.trim(),
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setAuthError(data.message || data.error || 'Could not sign in.');
        return;
      }
      const acct = data.account || data;
      onSessionChange({
        token: data.token,
        handle: acct.handle,
        displayName: acct.displayName,
      });
      setPassInput('');
      flash(`Signed in as @${acct.handle}`);
    } catch {
      setAuthError('Network error while signing in.');
    } finally {
      setAuthLoading(false);
    }
  };

  const handleCreatorUnlock = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!session?.token) return;
    setCreatorAuthBusy(true);
    try {
      const res = await fetch('/api/gifts/creator/unlock', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...authHeaders },
        body: JSON.stringify({ passcode: creatorPassInput }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        flash(data.message || data.error || 'Invalid creator passcode.', 'err');
        return;
      }
      setCreatorPassInput('');
      setCreatorAuth(data.creatorAuth);
      flash('Creator Atelier unlocked.');
    } catch {
      flash('Could not verify creator passcode.', 'err');
    } finally {
      setCreatorAuthBusy(false);
    }
  };

  const handleClaimFirstRunCreator = async () => {
    if (!session?.token) return;
    setCreatorAuthBusy(true);
    try {
      const res = await fetch('/api/gifts/creator/claim', {
        method: 'POST',
        headers: { ...authHeaders },
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        flash(data.message || data.error || 'Could not claim creator access.', 'err');
        return;
      }
      setCreatorAuth(data.creatorAuth);
      flash('Creator access claimed for this account.');
    } catch {
      flash('Could not claim creator access.', 'err');
    } finally {
      setCreatorAuthBusy(false);
    }
  };

  const handleLookupRecipient = async () => {
    const clean = recipientQuery.trim().toLowerCase().replace(/^@/, '');
    if (!clean) {
      flash('Enter a friend’s handle first.', 'err');
      return;
    }
    setLookupBusy(true);
    try {
      const res = await fetch(`/api/gifts/creator/lookup?handle=${encodeURIComponent(clean)}`, {
        headers: { ...authHeaders },
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        flash(data.message || data.error || 'Lookup failed.', 'err');
        return;
      }
      if (data.found && data.recipient) {
        setRecipientLookup({
          found: true,
          handle: data.recipient.handle,
          displayName: data.recipient.displayName,
          checked: true,
        });
        setGreetCfg((prev) => ({
          ...prev,
          recipientLabel: prev.recipientLabel || data.recipient.displayName || data.recipient.handle,
        }));
      } else {
        setRecipientLookup({ found: false, checked: true });
      }
    } catch {
      flash('Could not check that handle.', 'err');
    } finally {
      setLookupBusy(false);
    }
  };

  const resetWizard = () => {
    setDraftId(null);
    setWizardStep(1);
    setItemCfg(createDefaultItemConfig('snow_globe'));
    setPackCfg(createDefaultPackagingConfig());
    setGreetCfg({
      ...createDefaultGreetingConfig(),
      signature: session?.displayName || playerName || '',
    });
    setWrapStage(0);
    setRecipientMode('invite');
    setRecipientQuery('');
    setRecipientLookup({ found: false });
    setDelivery('postman');
    setReadyShare(null);
  };

  const loadDraftIntoWizard = (g: GiftPublicSnapshot) => {
    setDraftId(g.id);
    setItemCfg({ ...g.item });
    setPackCfg({ ...g.packaging });
    setGreetCfg({ ...g.greeting });
    setRecipientMode(g.recipientMode);
    setRecipientQuery(g.intendedRecipientHandle || '');
    setRecipientLookup(
      g.intendedRecipientHandle
        ? {
            found: true,
            handle: g.intendedRecipientHandle,
            displayName: g.intendedRecipientDisplayName || g.intendedRecipientHandle,
            checked: true,
          }
        : { found: false }
    );
    setDelivery(g.delivery);
    setWrapStage(4);
    setWizardStep(2);
    setReadyShare(null);
    setTab('atelier');
    flash('Loaded draft into Gift Atelier.');
  };

  const saveDraft = async (silent = false): Promise<string | null> => {
    if (!session?.token || !creatorAuth?.isCreator) return null;
    setDraftBusy(true);
    try {
      const payload = {
        id: draftId || undefined,
        recipientMode,
        intendedRecipientHandle: recipientMode === 'existing' ? recipientLookup.handle || recipientQuery.trim() : null,
        intendedRecipientLabel: greetCfg.recipientLabel.trim() || (recipientMode === 'existing' ? recipientLookup.displayName : 'Dear Friend'),
        item: itemCfg,
        packaging: packCfg,
        greeting: greetCfg,
        delivery,
      };
      const res = await fetch('/api/gifts/creator/drafts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...authHeaders },
        body: JSON.stringify(payload),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        flash(data.message || data.error || 'Could not save draft.', 'err');
        return null;
      }
      const saved: GiftPublicSnapshot = data.gift;
      setDraftId(saved.id);
      if (!silent) flash('Draft saved to Gift Desk.');
      void loadCreatorDesk();
      return saved.id;
    } catch {
      flash('Could not save draft.', 'err');
      return null;
    } finally {
      setDraftBusy(false);
    }
  };

  const handleFinalizeGift = async () => {
    if (!session?.token || !creatorAuth?.isCreator) return;
    if (recipientMode === 'existing' && !recipientLookup.found) {
      flash('Look up and confirm an existing account handle, or switch to New-Friend Invite.', 'err');
      setWizardStep(5);
      return;
    }
    if (!greetCfg.message.trim()) {
      flash('Please write a personal greeting message first.', 'err');
      setWizardStep(4);
      return;
    }

    const ensuredDraftId = await saveDraft(true);
    if (!ensuredDraftId) return;

    setDispatchStage('weighing');
    await new Promise((r) => setTimeout(r, 520));
    setDispatchStage('stamping');
    await new Promise((r) => setTimeout(r, 560));
    setDispatchStage('dispatching');

    try {
      const usageLimit =
        issueCodeType === 'SHARED' && issueUsageLimit.trim()
          ? Math.max(1, Math.floor(Number(issueUsageLimit)))
          : null;
      const expiresAt = issueExpiresDate ? new Date(`${issueExpiresDate}T23:59:59.000Z`).toISOString() : null;
      const res = await fetch(`/api/gifts/creator/drafts/${encodeURIComponent(ensuredDraftId)}/finalize`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...authHeaders },
        body: JSON.stringify({
          codeType: issueCodeType,
          usageLimit,
          expiresAt,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setDispatchStage(null);
        flash(data.message || data.error || 'Could not finalize gift.', 'err');
        return;
      }
      await new Promise((r) => setTimeout(r, 420));
      setDispatchStage(null);
      setReadyShare({ gift: data.gift, code: data.plaintextCode });
      setDraftId(null);
      void loadCreatorDesk();
      flash('Gift wrapped, stamped, and ready to share!');
    } catch {
      setDispatchStage(null);
      flash('Network error finalizing gift.', 'err');
    }
  };

  const copyTextSafe = async (text: string, field: 'code' | 'msg') => {
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(text);
      } else {
        throw new Error('fallback');
      }
      setCopiedField(field);
      setTimeout(() => setCopiedField(null), 2200);
      flash(field === 'code' ? 'Redemption code copied.' : 'Invitation message copied.');
    } catch {
      flash('Clipboard blocked — please select and copy manually.', 'err');
    }
  };

  const handleDownloadInvitationPng = () => {
    const canvas = inviteCanvasRef.current;
    if (!canvas || !readyShare) return;
    try {
      const url = canvas.toDataURL('image/png');
      const a = document.createElement('a');
      a.href = url;
      a.download = `evermore-gift-invitation-${readyShare.gift.greeting.yearLabel || 'card'}.png`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      flash('Invitation card PNG downloaded.');
    } catch {
      flash('Could not export PNG card.', 'err');
    }
  };

  const handleNativeShare = async () => {
    if (!readyShare || typeof navigator.share !== 'function') return;
    try {
      await navigator.share({
        title: `Evermore Gift for ${readyShare.gift.intendedRecipientLabel || 'You'}`,
        text: inviteMessageText,
      });
    } catch {
      // user canceled share sheet
    }
  };

  const handleConfirmSentExternally = async (giftId: string) => {
    if (!session?.token) return;
    setConfirmSentBusy(true);
    try {
      const res = await fetch(`/api/gifts/creator/gifts/${encodeURIComponent(giftId)}/mark-sent`, {
        method: 'POST',
        headers: { ...authHeaders },
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        flash(data.error || 'Could not update status.', 'err');
        return;
      }
      if (readyShare?.gift.id === giftId) {
        setReadyShare({ ...readyShare, gift: data.gift });
      }
      if (selectedDeskGift?.id === giftId) {
        setSelectedDeskGift(data.gift);
      }
      void loadCreatorDesk();
      flash('Marked as sent outside Evermore.');
    } catch {
      flash('Could not update status.', 'err');
    } finally {
      setConfirmSentBusy(false);
    }
  };

  const handleRegenerateCode = async (giftId: string) => {
    if (!session?.token) return;
    setRegenBusy(true);
    try {
      const res = await fetch(`/api/gifts/creator/gifts/${encodeURIComponent(giftId)}/regenerate-code`, {
        method: 'POST',
        headers: { ...authHeaders },
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        flash(data.error || 'Could not regenerate code.', 'err');
        return;
      }
      setReadyShare({ gift: data.gift, code: data.plaintextCode, regenerated: true });
      setSelectedDeskGift(null);
      setTab('atelier');
      void loadCreatorDesk();
      flash('Old code revoked! New code issued.');
    } catch {
      flash('Could not regenerate code.', 'err');
    } finally {
      setRegenBusy(false);
    }
  };

  const handleDeleteDraft = async (id: string) => {
    if (!session?.token) return;
    try {
      const res = await fetch(`/api/gifts/creator/drafts/${encodeURIComponent(id)}`, {
        method: 'DELETE',
        headers: { ...authHeaders },
      });
      if (res.ok) {
        if (draftId === id) resetWizard();
        void loadCreatorDesk();
        flash('Draft discarded.');
      }
    } catch {
      flash('Could not delete draft.', 'err');
    }
  };

  const handleMarkThankYouRead = async (giftId: string) => {
    if (!session?.token) return;
    const res = await fetch(`/api/gifts/creator/thank-you/${encodeURIComponent(giftId)}/read`, {
      method: 'POST',
      headers: { ...authHeaders },
    });
    if (res.ok) {
      const data = await res.json();
      setSelectedDeskGift((prev) => (prev && prev.id === giftId && data.letter ? { ...prev, thankYou: data.letter } : prev));
      void loadCreatorDesk();
      void refreshUnread();
    }
  };

  // Redeem code handlers
  const handlePreviewCode = async (e: React.FormEvent) => {
    e.preventDefault();
    setRedeemError('');
    setRedeemPreview(null);
    if (!redeemInput.trim()) {
      setRedeemError('Please enter your redemption code.');
      return;
    }
    setRedeemBusy(true);
    try {
      const res = await fetch('/api/gifts/redeem/preview', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...authHeaders },
        body: JSON.stringify({ code: redeemInput.trim() }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setRedeemError(data.message || data.error || 'That code could not be verified.');
        return;
      }
      setRedeemPreview(data.preview);
    } catch {
      setRedeemError('Network error checking code.');
    } finally {
      setRedeemBusy(false);
    }
  };

  const handleRedeemClaim = async () => {
    if (!session?.token) return;
    setRedeemError('');
    setRedeemBusy(true);
    try {
      const res = await fetch('/api/gifts/redeem', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...authHeaders },
        body: JSON.stringify({ code: redeemInput.trim() }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setRedeemError(data.message || data.error || 'Could not redeem this gift.');
        return;
      }
      setRedeemInput('');
      setRedeemPreview(null);
      await loadIncoming();
      void refreshUnread();
      setTab('received');
      if (data.gift) {
        setOpeningGift(data.gift);
        setUnboxStage('sealed');
        setThankYouText(data.gift.thankYou?.message || '');
      }
      flash(data.alreadyRedeemed ? 'Gift is already waiting in your Post Office shelf.' : 'Your parcel has arrived in Evermore Post Office!');
    } catch {
      setRedeemError('Network error claiming parcel.');
    } finally {
      setRedeemBusy(false);
    }
  };

  // Unboxing flow
  const handleStartUnbox = (g: GiftPublicSnapshot) => {
    setOpeningGift(g);
    setThankYouText(g.thankYou?.message || '');
    setUnboxStage(g.openedAt ? 'revealed' : 'sealed');
  };

  const handleAdvanceUnbox = async () => {
    if (!openingGift) return;
    if (unboxStage === 'sealed') {
      setUnboxStage('untie');
      return;
    }
    if (unboxStage === 'untie') {
      setUnboxStage('unwrap');
      setTimeout(async () => {
        setUnboxStage('revealed');
        if (!openingGift.openedAt && session?.token) {
          try {
            const res = await fetch(`/api/gifts/${encodeURIComponent(openingGift.id)}/open`, {
              method: 'POST',
              headers: { ...authHeaders },
            });
            if (res.ok) {
              const data = await res.json();
              setOpeningGift(data.gift);
              void loadIncoming();
              void refreshUnread();
            }
          } catch {
            // ignore
          }
        }
      }, 650);
      return;
    }
    if (unboxStage === 'unwrap') {
      setUnboxStage('revealed');
    }
  };

  const handleSkipUnbox = async () => {
    if (!openingGift) return;
    setUnboxStage('revealed');
    if (!openingGift.openedAt && session?.token) {
      const res = await fetch(`/api/gifts/${encodeURIComponent(openingGift.id)}/open`, {
        method: 'POST',
        headers: { ...authHeaders },
      });
      if (res.ok) {
        const data = await res.json();
        setOpeningGift(data.gift);
        void loadIncoming();
        void refreshUnread();
      }
    }
  };

  const handleReaction = async (reaction: GiftReactionId) => {
    if (!openingGift || !session?.token) return;
    const res = await fetch(`/api/gifts/${encodeURIComponent(openingGift.id)}/reaction`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...authHeaders },
      body: JSON.stringify({ reaction }),
    });
    if (res.ok) {
      const data = await res.json();
      setOpeningGift(data.gift);
      void loadIncoming();
    }
  };

  const handleKeepGift = async () => {
    if (!openingGift || !session?.token) return;
    setActionBusy(true);
    try {
      const res = await fetch(`/api/gifts/${encodeURIComponent(openingGift.id)}/keep`, {
        method: 'POST',
        headers: { ...authHeaders },
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok) {
        setOpeningGift(data.gift);
        void loadIncoming();
        flash('Saved permanently to your Gift Collection.');
      } else {
        flash(data.error || 'Could not save gift.', 'err');
      }
    } finally {
      setActionBusy(false);
    }
  };

  const handleSendThankYou = async () => {
    if (!openingGift || !session?.token || !thankYouText.trim()) return;
    setThankYouBusy(true);
    try {
      const res = await fetch(`/api/gifts/${encodeURIComponent(openingGift.id)}/thank-you`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...authHeaders },
        body: JSON.stringify({
          message: thankYouText.trim(),
          cardStyle: openingGift.greeting.cardStyle,
          inkColor: openingGift.greeting.inkColor,
          allowUpdate: Boolean(openingGift.thankYou),
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok) {
        setOpeningGift(data.gift);
        void loadIncoming();
        flash('Thank-you letter sent back to the sender.');
      } else {
        flash(data.error || 'Could not send thank-you letter.', 'err');
      }
    } finally {
      setThankYouBusy(false);
    }
  };

  const activeCatalogMeta = getCatalogItem(itemCfg.catalogId);
  const filteredCatalog = useMemo(
    () => (categoryFilter === 'all' ? GIFT_CATALOG : GIFT_CATALOG.filter((c) => c.category === categoryFilter)),
    [categoryFilter]
  );
  const activeCardStyle = CARD_STYLES.find((c) => c.id === greetCfg.cardStyle) ?? CARD_STYLES[0];
  const unopenedCount = incomingGifts.filter((g) => !g.openedAt).length;
  const unreadThankYouCount = creatorGifts.filter((g) => g.thankYou && !g.thankYou.readByCreator).length;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#0c0609]/80 p-2 sm:p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label="Evermore Personalized Gifts"
    >
      <div className="evermore-panel relative flex h-[92vh] w-full max-w-5xl flex-col overflow-hidden rounded-2xl shadow-2xl">
        {/* Top Victorian Header */}
        <div className="flex items-start justify-between gap-2 border-b border-[#C6A15B]/45 bg-[#2a0e15] px-4 py-3 text-[#f6ecd7]">
          <div className="flex min-w-0 flex-1 items-center gap-2.5">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-[#d4a359]/70 bg-[#4b1722]">
              <Gift className="h-5 w-5 text-[#e8c67a]" />
            </div>
            <div className="min-w-0">
              <h2 className="truncate font-display text-lg sm:text-xl font-semibold tracking-wide text-[#f7ecd5]">
                Evermore Gift Atelier &amp; Post Office
              </h2>
              <p className="truncate text-[11px] text-[#d9c19c]">
                {session
                  ? `Signed in as ${session.displayName} (@${session.handle})`
                  : 'Prepare personalized 3D gifts, share private codes, & unbox keepsakes'}
              </p>
            </div>
          </div>
          <div className="flex shrink-0 items-center gap-2">
            {onEnterAtelier && !insideGiftAtelier && (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onEnterAtelier();
                }}
                className="hidden sm:inline-flex items-center gap-1.5 rounded-lg border border-[#d4a359]/60 bg-[#42141f] px-3 py-1.5 text-xs font-medium text-[#f5e4bc] hover:bg-[#571b29]"
              >
                <Sparkles className="h-3.5 w-3.5" />
                Visit 3D Atelier
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="Close Personalized Gifts"
              className="rounded-lg border border-[#d4a359]/45 bg-[#3c121d] p-1.5 text-[#f6ecd7] hover:bg-[#561a29]"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Navigation Tabs */}
        <div className="flex items-center gap-1 overflow-x-auto border-b border-[#C6A15B]/35 bg-[#38131c] px-3 py-2 text-xs">
          {[
            { id: 'atelier' as const, label: 'Gift Atelier', icon: Sparkles },
            { id: 'desk' as const, label: unreadThankYouCount > 0 ? `Gift Desk (${unreadThankYouCount})` : 'Gift Desk', icon: Send },
            { id: 'redeem' as const, label: 'Redeem Code', icon: KeyRound },
            { id: 'received' as const, label: unopenedCount > 0 ? `My Parcels (${unopenedCount})` : 'My Parcels', icon: PackageOpen },
            { id: 'collection' as const, label: `Collection (${collectionItems.length})`, icon: Archive },
          ].map((t) => {
            const Icon = t.icon;
            const active = tab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => {
                  setTab(t.id);
                  if (t.id === 'desk') void loadCreatorDesk();
                  if (t.id === 'received' || t.id === 'collection') void loadIncoming();
                }}
                className={`inline-flex shrink-0 items-center gap-1.5 rounded-lg border px-3 py-1.5 font-medium transition ${
                  active
                    ? 'border-[#e0b86b] bg-[#f6ecd7] text-[#2c1512]'
                    : 'border-transparent bg-transparent text-[#ecd8b8] hover:border-[#d4a359]/40 hover:bg-[#4e1a26]'
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                {t.label}
              </button>
            );
          })}
        </div>

        {/* Toast Banner */}
        {toast && (
          <div
            className={`px-4 py-2 text-xs font-medium ${
              toast.tone === 'ok'
                ? 'border-b border-[#2f7d5e]/40 bg-[#14372c] text-[#d5f5e5]'
                : 'border-b border-[#a83846]/50 bg-[#521521] text-[#ffdce0]'
            }`}
          >
            {toast.text}
          </div>
        )}

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-4 text-[#2b1a14]">
          {/* Inline Auth Gate when signed out */}
          {!session ? (
            <div className="mx-auto my-6 max-w-md rounded-2xl border border-[#C6A15B]/60 bg-[#fbf4e6] p-6 shadow-md">
              <div className="mb-3 flex items-center gap-2 text-[#681d2a]">
                <Lock className="h-5 w-5" />
                <h3 className="font-display text-2xl font-semibold">Sign in to Your Postbox Account</h3>
              </div>
              <p className="mb-4 text-xs text-[#664b3d]">
                Personalized gifts, redemption codes, and your Gift Collection are safely tied to your persistent Evermore account handle. New handles are created automatically.
              </p>
              <form onSubmit={handleSignIn} className="space-y-3">
                <div>
                  <label className="mb-1 block text-[11px] font-semibold uppercase tracking-wider text-[#664b3d]">
                    Account Handle
                  </label>
                  <input
                    type="text"
                    required
                    value={handleInput}
                    onChange={(e) => setHandleInput(e.target.value)}
                    placeholder="e.g. clara"
                    className="w-full rounded-lg border border-[#a77a45]/50 bg-white px-3 py-2 text-sm text-[#2b1a14]"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[11px] font-semibold uppercase tracking-wider text-[#664b3d]">
                    Display Name (optional)
                  </label>
                  <input
                    type="text"
                    value={displayNameInput}
                    onChange={(e) => setDisplayNameInput(e.target.value)}
                    placeholder="Clara Bennett"
                    className="w-full rounded-lg border border-[#a77a45]/50 bg-white px-3 py-2 text-sm text-[#2b1a14]"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[11px] font-semibold uppercase tracking-wider text-[#664b3d]">
                    Passphrase
                  </label>
                  <input
                    type="password"
                    required
                    minLength={4}
                    value={passInput}
                    onChange={(e) => setPassInput(e.target.value)}
                    placeholder="4+ characters"
                    className="w-full rounded-lg border border-[#a77a45]/50 bg-white px-3 py-2 text-sm text-[#2b1a14]"
                  />
                </div>
                {authError && <p className="text-xs font-medium text-[#8f1b28]">{authError}</p>}
                <button
                  type="submit"
                  disabled={authLoading}
                  className="evermore-btn-primary w-full rounded-lg py-2.5 text-sm font-semibold disabled:opacity-60"
                >
                  {authLoading ? 'Signing in...' : 'Sign In / Create Account'}
                </button>
              </form>
            </div>
          ) : tab === 'atelier' ? (
            /* ── CREATOR ATELIER TAB ── */
            !creatorAuth?.isCreator ? (
              <div className="mx-auto my-6 max-w-md rounded-2xl border border-[#C6A15B]/60 bg-[#fbf4e6] p-6">
                <h3 className="font-display text-2xl font-semibold text-[#5a1a26]">Creator Atelier Access</h3>
                <p className="mt-2 text-xs text-[#664b3d]">
                  Only the authorized Evermore Creator can design personalized gifts and issue redemption codes. Friends can redeem codes in the <strong>Redeem Code</strong> tab anytime.
                </p>
                {creatorAuth?.canClaimCreator ? (
                  <div className="mt-4 space-y-3">
                    <p className="rounded-lg border border-[#c99d5a]/50 bg-[#f4e8cd] p-3 text-xs text-[#4a3224]">
                      No creator has been assigned yet on this Evermore server. Claim Creator Access once for <strong>@{session.handle}</strong> to lock the Atelier to your account.
                    </p>
                    <button
                      type="button"
                      disabled={creatorAuthBusy}
                      onClick={handleClaimFirstRunCreator}
                      className="evermore-btn-primary w-full rounded-lg py-2.5 text-sm font-semibold disabled:opacity-60"
                    >
                      {creatorAuthBusy ? 'Claiming...' : 'Claim Creator Access for This Account'}
                    </button>
                  </div>
                ) : creatorAuth?.canUnlockWithPasscode ? (
                  <form onSubmit={handleCreatorUnlock} className="mt-4 space-y-3">
                    <input
                      type="password"
                      required
                      value={creatorPassInput}
                      onChange={(e) => setCreatorPassInput(e.target.value)}
                      placeholder="Enter creator passcode"
                      className="w-full rounded-lg border border-[#a77a45]/50 bg-white px-3 py-2 text-sm"
                    />
                    <button
                      type="submit"
                      disabled={creatorAuthBusy}
                      className="evermore-btn-primary w-full rounded-lg py-2.5 text-sm font-semibold"
                    >
                      {creatorAuthBusy ? 'Verifying...' : 'Unlock Creator Atelier'}
                    </button>
                  </form>
                ) : (
                  <p className="mt-4 rounded-lg border border-[#8f1b28]/35 bg-[#f7e1e4] p-3 text-xs text-[#6d1924]">
                    Creator access is locked to another account on this server. You can still redeem gifts and view your collection!
                  </p>
                )}
              </div>
            ) : readyShare ? (
              /* ── GIFT READY & EXTERNAL SHARE CARD ── */
              <div className="mx-auto max-w-4xl space-y-4">
                <div className="rounded-2xl border border-[#C6A15B]/70 bg-[#2a0e15] p-5 text-[#f7ecd5]">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <span className="inline-flex items-center gap-1 rounded border border-[#e0b86b]/60 bg-[#4e1b28] px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-[#f3d494]">
                        <CheckCircle2 className="h-3 w-3" />
                        {readyShare.regenerated ? 'Replacement Code Issued' : 'Gift Ready to Share'}
                      </span>
                      <h3 className="mt-1.5 font-display text-2xl font-semibold">
                        Your Gift for {readyShare.gift.intendedRecipientLabel || 'Your Friend'} Is Ready
                      </h3>
                      <p className="text-xs text-[#dcc6a3]">
                        Share this private single-use code outside Evermore (WhatsApp, Telegram, SMS, email, or printed card).
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={resetWizard}
                      className="rounded-lg border border-[#d4a359]/55 bg-[#461622] px-3 py-1.5 text-xs font-medium text-[#f5e4bc] hover:bg-[#5c1e2e]"
                    >
                      Prepare Another Gift
                    </button>
                  </div>

                  {/* Single-Use Code Display */}
                  <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#d4a359]/75 bg-[#1b080d] px-4 py-3">
                    <div>
                      <div className="text-[10px] font-semibold uppercase tracking-widest text-[#d4a359]">
                        Single-Use Redemption Code (shown once)
                      </div>
                      <div
                        data-testid="issued-gift-code"
                        className="mt-0.5 select-all font-mono text-xl font-bold tracking-wider text-[#fff4d6]"
                      >
                        {readyShare.code}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => copyTextSafe(readyShare.code, 'code')}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-[#d4a359] px-3.5 py-2 text-xs font-bold text-[#240b11] hover:bg-[#e3b86e]"
                    >
                      {copiedField === 'code' ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                      {copiedField === 'code' ? 'Copied' : 'Copy Code'}
                    </button>
                  </div>
                </div>

                <div className="grid gap-4 md:grid-cols-2">
                  {/* Rendered PNG Invitation Card */}
                  <div className="rounded-xl border border-[#C6A15B]/55 bg-[#fbf4e6] p-3">
                    <div className="mb-2 flex items-center justify-between">
                      <span className="text-xs font-semibold text-[#5a1a26]">Printable Invitation Card (PNG)</span>
                      <button
                        type="button"
                        onClick={handleDownloadInvitationPng}
                        className="evermore-btn-secondary inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-semibold"
                      >
                        <Download className="h-3 w-3" />
                        Download PNG
                      </button>
                    </div>
                    <canvas
                      ref={inviteCanvasRef}
                      className="w-full rounded-lg border border-[#a77a45]/40 shadow-sm"
                    />
                  </div>

                  {/* Invitation Message & Explicit External Confirmation */}
                  <div className="flex flex-col gap-3 rounded-xl border border-[#C6A15B]/55 bg-[#fbf4e6] p-4">
                    <div>
                      <label className="mb-1 block text-xs font-semibold text-[#5a1a26]">
                        Invitation Message (editable before copying)
                      </label>
                      <textarea
                        rows={6}
                        value={inviteMessageText}
                        onChange={(e) => setInviteMessageText(e.target.value)}
                        className="w-full rounded-lg border border-[#a77a45]/50 bg-white p-2.5 text-xs text-[#2b1a14]"
                      />
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={() => copyTextSafe(inviteMessageText, 'msg')}
                        className="evermore-btn-primary inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg py-2 text-xs font-semibold"
                      >
                        {copiedField === 'msg' ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                        {copiedField === 'msg' ? 'Copied Message' : 'Copy Invite Message'}
                      </button>
                      {typeof navigator !== 'undefined' && typeof navigator.share === 'function' && (
                        <button
                          type="button"
                          onClick={handleNativeShare}
                          className="evermore-btn-secondary inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-xs font-semibold"
                        >
                          <Share2 className="h-3.5 w-3.5" />
                          Share
                        </button>
                      )}
                    </div>

                    <div className="mt-auto rounded-lg border border-[#a77a45]/45 bg-[#f2e5cb] p-3">
                      <p className="text-[11px] text-[#5c3e2e]">
                        Evermore does not send messages externally. Once you’ve shared the code yourself, mark it below for your Gift Desk tracker:
                      </p>
                      <button
                        type="button"
                        disabled={confirmSentBusy || Boolean(readyShare.gift.sentConfirmedAt)}
                        onClick={() => handleConfirmSentExternally(readyShare.gift.id)}
                        className="mt-2 inline-flex w-full items-center justify-center gap-1.5 rounded-lg border border-[#1d5440] bg-[#1b4a39] py-2 text-xs font-semibold text-[#f3ebd8] disabled:opacity-65"
                      >
                        <ExternalLink className="h-3.5 w-3.5" />
                        {readyShare.gift.sentConfirmedAt
                          ? 'Confirmed Sent Outside Evermore ✓'
                          : confirmSentBusy
                          ? 'Updating...'
                          : "I've sent this code outside Evermore"}
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            ) : dispatchStage ? (
              /* ── DISPATCH ANIMATION ── */
              <div className="flex h-[58vh] flex-col items-center justify-center gap-4 text-center">
                <div className="h-64 w-64 overflow-hidden rounded-2xl border border-[#d4a359]/60 shadow-lg">
                  <GiftStudioPreview mode="parcel" item={itemCfg} packaging={packCfg} wrapStage={4} />
                </div>
                <div className="font-display text-2xl font-semibold text-[#5a1a26]">
                  {dispatchStage === 'weighing' && 'Weighing parcel on the brass scales...'}
                  {dispatchStage === 'stamping' && 'Pressing the crimson wax seal...'}
                  {dispatchStage === 'dispatching' && 'Issuing your private redemption code...'}
                </div>
                <p className="text-xs text-[#6e5040]">Please keep this window open for just a moment.</p>
              </div>
            ) : (
              /* ── 6-STEP CREATOR ATELIER WIZARD ── */
              <div className="grid gap-4 lg:grid-cols-12">
                {/* Left: Live 3D Studio Preview */}
                <div className="flex flex-col gap-2 lg:col-span-5">
                  <div className="rounded-2xl border border-[#C6A15B]/65 bg-[#1b0c10] p-2 shadow-inner">
                    <GiftStudioPreview
                      mode={wizardStep === 3 || wizardStep === 6 ? 'parcel' : 'item'}
                      item={itemCfg}
                      packaging={packCfg}
                      wrapStage={wizardStep === 6 ? 4 : wrapStage}
                      heightClass="h-64 lg:h-[310px]"
                      label={wizardStep === 3 || wizardStep === 6 ? 'Wrapped Parcel Preview' : activeCatalogMeta.name}
                    />
                  </div>
                  {/* Step Pills */}
                  <div className="grid grid-cols-6 gap-1 text-[10px] font-semibold">
                    {[
                      { s: 1, l: 'Gift' },
                      { s: 2, l: 'Style' },
                      { s: 3, l: 'Wrap' },
                      { s: 4, l: 'Card' },
                      { s: 5, l: 'Friend' },
                      { s: 6, l: 'Send' },
                    ].map(({ s, l }) => (
                      <button
                        key={s}
                        type="button"
                        onClick={() => setWizardStep(s as 1 | 2 | 3 | 4 | 5 | 6)}
                        className={`rounded-md border py-1.5 ${
                          wizardStep === s
                            ? 'border-[#681d2a] bg-[#681d2a] text-[#fbf2df]'
                            : 'border-[#a77a45]/45 bg-[#f7ecda] text-[#5e4234]'
                        }`}
                      >
                        {s}. {l}
                      </button>
                    ))}
                  </div>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      disabled={draftBusy}
                      onClick={() => void saveDraft(false)}
                      className="evermore-btn-secondary flex-1 rounded-lg py-1.5 text-xs font-semibold disabled:opacity-60"
                    >
                      {draftBusy ? 'Saving...' : draftId ? 'Update Draft' : 'Save Draft'}
                    </button>
                    {draftId && (
                      <button
                        type="button"
                        onClick={resetWizard}
                        className="rounded-lg border border-[#a77a45]/45 bg-white px-3 py-1.5 text-xs text-[#681d2a]"
                      >
                        New
                      </button>
                    )}
                  </div>
                </div>

                {/* Right: Wizard Controls */}
                <div className="flex flex-col rounded-2xl border border-[#C6A15B]/55 bg-[#fbf4e6] p-4 lg:col-span-7">
                  {wizardStep === 1 && (
                    <div className="space-y-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <h3 className="font-display text-xl font-semibold text-[#5a1a26]">1. Choose a Keepsake Gift</h3>
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => {
                              const sample = createNeutralTestGiftDraft(session?.displayName || playerName || 'Evermore Studio');
                              setItemCfg(sample.item);
                              setPackCfg(sample.packaging);
                              setGreetCfg(sample.greeting);
                              setDelivery(sample.delivery);
                              setRecipientMode('invite');
                              setWrapStage(4);
                              flash('Loaded neutral infrastructure test gift.');
                            }}
                            className="evermore-btn-secondary rounded px-2 py-1 text-[10px] font-semibold"
                          >
                            Load Test Gift
                          </button>
                          <select
                            value={categoryFilter}
                            onChange={(e) => setCategoryFilter(e.target.value as 'all' | GiftCategoryId)}
                            className="rounded border border-[#a77a45]/50 bg-white px-2 py-1 text-xs"
                          >
                            <option value="all">All Categories</option>
                            <option value="keepsakes">Keepsakes</option>
                            <option value="cozy">Cozy</option>
                            <option value="cute">Cute</option>
                            <option value="decorative">Decorative</option>
                            <option value="magical">Magical</option>
                            <option value="stationery">Stationery</option>
                          </select>
                        </div>
                      </div>
                      <div className="grid gap-2 sm:grid-cols-2">
                        {filteredCatalog.map((c) => {
                          const selected = itemCfg.catalogId === c.id;
                          return (
                            <button
                              key={c.id}
                              type="button"
                              onClick={() => setItemCfg(createDefaultItemConfig(c.id as GiftItemTypeId))}
                              className={`rounded-xl border p-3 text-left transition ${
                                selected
                                  ? 'border-[#681d2a] bg-[#f4e4d0] ring-1 ring-[#681d2a]'
                                  : 'border-[#a77a45]/35 bg-white hover:border-[#a77a45]'
                              }`}
                            >
                              <div className="flex items-center justify-between gap-1">
                                <span className="text-sm font-semibold text-[#38181f]">{c.name}</span>
                                <span className="h-3.5 w-3.5 rounded-full border border-black/15" style={{ backgroundColor: c.defaultPrimaryColor }} />
                              </div>
                              <div className="text-[11px] font-medium text-[#7b5845]">{c.subtitle}</div>
                              <p className="mt-1 text-[11px] text-[#5e4437]">{c.description}</p>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  {wizardStep === 2 && (
                    <div className="space-y-3">
                      <h3 className="font-display text-xl font-semibold text-[#5a1a26]">2. Customize {activeCatalogMeta.name}</h3>
                      <div>
                        <span className="text-[11px] font-semibold uppercase tracking-wide text-[#6e5040]">Primary Color</span>
                        <div className="mt-1 flex flex-wrap gap-1.5">
                          {activeCatalogMeta.primaryPalette.map((sw) => (
                            <button
                              key={sw.id}
                              type="button"
                              onClick={() => setItemCfg({ ...itemCfg, primaryColor: sw.hex })}
                              className={`inline-flex items-center gap-1.5 rounded-md border px-2 py-1 text-[11px] ${
                                itemCfg.primaryColor === sw.hex ? 'border-[#681d2a] bg-[#f2e2ce] font-semibold' : 'border-[#a77a45]/40 bg-white'
                              }`}
                            >
                              <span className="h-3 w-3 rounded-full border border-black/20" style={{ backgroundColor: sw.hex }} />
                              {sw.label}
                            </button>
                          ))}
                        </div>
                      </div>
                      <div>
                        <span className="text-[11px] font-semibold uppercase tracking-wide text-[#6e5040]">Accent &amp; Secondary</span>
                        <div className="mt-1 flex flex-wrap gap-1.5">
                          {activeCatalogMeta.accentPalette.map((sw) => (
                            <button
                              key={sw.id}
                              type="button"
                              onClick={() => setItemCfg({ ...itemCfg, accentColor: sw.hex })}
                              className={`inline-flex items-center gap-1.5 rounded-md border px-2 py-1 text-[11px] ${
                                itemCfg.accentColor === sw.hex ? 'border-[#681d2a] bg-[#f2e2ce] font-semibold' : 'border-[#a77a45]/40 bg-white'
                              }`}
                            >
                              <span className="h-3 w-3 rounded-full border border-black/20" style={{ backgroundColor: sw.hex }} />
                              {sw.label}
                            </button>
                          ))}
                        </div>
                      </div>
                      <div className="grid gap-2 sm:grid-cols-2">
                        <div>
                          <label className="text-[11px] font-semibold uppercase tracking-wide text-[#6e5040]">Pattern / Style</label>
                          <select
                            value={itemCfg.pattern}
                            onChange={(e) => setItemCfg({ ...itemCfg, pattern: e.target.value })}
                            className="mt-1 w-full rounded-lg border border-[#a77a45]/50 bg-white px-2.5 py-1.5 text-xs"
                          >
                            {activeCatalogMeta.patterns.map((p) => (
                              <option key={p.id} value={p.id}>{p.label}</option>
                            ))}
                          </select>
                        </div>
                        <div>
                          <label className="text-[11px] font-semibold uppercase tracking-wide text-[#6e5040]">Accessory Detail</label>
                          <select
                            value={itemCfg.accessory}
                            onChange={(e) => setItemCfg({ ...itemCfg, accessory: e.target.value })}
                            className="mt-1 w-full rounded-lg border border-[#a77a45]/50 bg-white px-2.5 py-1.5 text-xs"
                          >
                            {activeCatalogMeta.accessories.map((a) => (
                              <option key={a.id} value={a.id}>{a.label}</option>
                            ))}
                          </select>
                        </div>
                      </div>
                      <div className="grid gap-2 sm:grid-cols-2">
                        {activeCatalogMeta.supportsEngraving && (
                          <div>
                            <label className="text-[11px] font-semibold uppercase tracking-wide text-[#6e5040]">Engraving (max 24 chars)</label>
                            <input
                              type="text"
                              maxLength={24}
                              value={itemCfg.engraving}
                              onChange={(e) => setItemCfg({ ...itemCfg, engraving: e.target.value })}
                              placeholder="e.g. For Clara · 2027"
                              className="mt-1 w-full rounded-lg border border-[#a77a45]/50 bg-white px-2.5 py-1.5 text-xs"
                            />
                          </div>
                        )}
                        <div>
                          <label className="text-[11px] font-semibold uppercase tracking-wide text-[#6e5040]">Little Bundle Extra</label>
                          <select
                            value={itemCfg.bundleAddon}
                            onChange={(e) => setItemCfg({ ...itemCfg, bundleAddon: e.target.value as GiftItemConfig['bundleAddon'] })}
                            className="mt-1 w-full rounded-lg border border-[#a77a45]/50 bg-white px-2.5 py-1.5 text-xs"
                          >
                            {BUNDLE_ADDONS.map((b) => (
                              <option key={b.id} value={b.id}>{b.label}</option>
                            ))}
                          </select>
                        </div>
                      </div>
                    </div>
                  )}

                  {wizardStep === 3 && (
                    <div className="space-y-3">
                      <div className="flex items-center justify-between">
                        <h3 className="font-display text-xl font-semibold text-[#5a1a26]">3. Interactive Wrapping Table</h3>
                        <button
                          type="button"
                          onClick={() => setWrapStage(4)}
                          className="text-[11px] font-semibold text-[#681d2a] underline"
                        >
                          Show Fully Wrapped
                        </button>
                      </div>
                      {/* Wrap stage bar */}
                      <div className="flex gap-1 text-[10px]">
                        {['Box', 'Paper', 'Ribbon', 'Add-on', 'Wax Seal'].map((lbl, idx) => (
                          <button
                            key={lbl}
                            type="button"
                            onClick={() => setWrapStage(idx as 0 | 1 | 2 | 3 | 4)}
                            className={`flex-1 rounded border py-1 font-semibold ${
                              wrapStage >= idx ? 'border-[#1d5440] bg-[#1b4a39] text-[#f5ebd4]' : 'border-[#a77a45]/40 bg-white text-[#6e5040]'
                            }`}
                          >
                            {lbl}
                          </button>
                        ))}
                      </div>
                      <div className="grid gap-2 sm:grid-cols-2">
                        <div>
                          <label className="text-[11px] font-semibold uppercase tracking-wide text-[#6e5040]">Box Shape</label>
                          <select
                            value={packCfg.boxStyle}
                            onChange={(e) => { setPackCfg({ ...packCfg, boxStyle: e.target.value as GiftPackagingConfig['boxStyle'] }); setWrapStage(Math.max(wrapStage, 0) as 0 | 1 | 2 | 3 | 4); }}
                            className="mt-1 w-full rounded border border-[#a77a45]/50 bg-white px-2 py-1.5 text-xs"
                          >
                            {BOX_STYLES.map((b) => <option key={b.id} value={b.id}>{b.label} — {b.desc}</option>)}
                          </select>
                        </div>
                        <div>
                          <label className="text-[11px] font-semibold uppercase tracking-wide text-[#6e5040]">Wrapping Paper Pattern</label>
                          <select
                            value={packCfg.paperPattern}
                            onChange={(e) => { setPackCfg({ ...packCfg, paperPattern: e.target.value as GiftPackagingConfig['paperPattern'] }); setWrapStage(Math.max(wrapStage, 1) as 0 | 1 | 2 | 3 | 4); }}
                            className="mt-1 w-full rounded border border-[#a77a45]/50 bg-white px-2 py-1.5 text-xs"
                          >
                            {PAPER_PATTERNS.map((p) => <option key={p.id} value={p.id}>{p.label}</option>)}
                          </select>
                        </div>
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        {PAPER_COLORS.map((c) => (
                          <button
                            key={c.id}
                            type="button"
                            onClick={() => { setPackCfg({ ...packCfg, paperColor: c.hex }); setWrapStage(Math.max(wrapStage, 1) as 0 | 1 | 2 | 3 | 4); }}
                            className={`inline-flex items-center gap-1 rounded border px-2 py-1 text-[11px] ${packCfg.paperColor === c.hex ? 'border-[#681d2a] bg-[#f2e2ce] font-semibold' : 'border-[#a77a45]/40 bg-white'}`}
                          >
                            <span className="h-3 w-3 rounded-full" style={{ backgroundColor: c.hex }} />
                            {c.label}
                          </button>
                        ))}
                      </div>
                      <div className="grid gap-2 sm:grid-cols-2">
                        <div>
                          <label className="text-[11px] font-semibold uppercase tracking-wide text-[#6e5040]">Ribbon &amp; Bow</label>
                          <div className="mt-1 flex gap-1.5">
                            <select
                              value={packCfg.bowStyle}
                              onChange={(e) => { setPackCfg({ ...packCfg, bowStyle: e.target.value as GiftPackagingConfig['bowStyle'] }); setWrapStage(Math.max(wrapStage, 2) as 0 | 1 | 2 | 3 | 4); }}
                              className="flex-1 rounded border border-[#a77a45]/50 bg-white px-2 py-1.5 text-xs"
                            >
                              {BOW_STYLES.map((b) => <option key={b.id} value={b.id}>{b.label}</option>)}
                            </select>
                            <select
                              value={packCfg.ribbonColor}
                              onChange={(e) => { setPackCfg({ ...packCfg, ribbonColor: e.target.value }); setWrapStage(Math.max(wrapStage, 2) as 0 | 1 | 2 | 3 | 4); }}
                              className="flex-1 rounded border border-[#a77a45]/50 bg-white px-2 py-1.5 text-xs"
                            >
                              {RIBBON_PALETTE.map((r) => <option key={r.id} value={r.hex}>{r.label}</option>)}
                            </select>
                          </div>
                        </div>
                        <div>
                          <label className="text-[11px] font-semibold uppercase tracking-wide text-[#6e5040]">Wrap Add-On</label>
                          <select
                            value={packCfg.addon}
                            onChange={(e) => { setPackCfg({ ...packCfg, addon: e.target.value as GiftPackagingConfig['addon'] }); setWrapStage(Math.max(wrapStage, 3) as 0 | 1 | 2 | 3 | 4); }}
                            className="mt-1 w-full rounded border border-[#a77a45]/50 bg-white px-2 py-1.5 text-xs"
                          >
                            {WRAP_ADDONS.map((w) => <option key={w.id} value={w.id}>{w.label}</option>)}
                          </select>
                        </div>
                      </div>
                      <div className="grid gap-2 sm:grid-cols-2">
                        <div>
                          <label className="text-[11px] font-semibold uppercase tracking-wide text-[#6e5040]">Wax Seal Crest</label>
                          <select
                            value={packCfg.waxSeal}
                            onChange={(e) => { setPackCfg({ ...packCfg, waxSeal: e.target.value as GiftPackagingConfig['waxSeal'] }); setWrapStage(4); }}
                            className="mt-1 w-full rounded border border-[#a77a45]/50 bg-white px-2 py-1.5 text-xs"
                          >
                            {WAX_SEAL_STYLES.map((w) => <option key={w.id} value={w.id}>{w.glyph} {w.label}</option>)}
                          </select>
                        </div>
                        <div>
                          <label className="text-[11px] font-semibold uppercase tracking-wide text-[#6e5040]">Wax Seal Color</label>
                          <div className="mt-1 flex gap-1.5">
                            {WAX_SEAL_COLORS.map((wc) => (
                              <button
                                key={wc.id}
                                type="button"
                                onClick={() => { setPackCfg({ ...packCfg, waxSealColor: wc.hex }); setWrapStage(4); }}
                                className={`h-7 flex-1 rounded border text-[10px] text-white ${packCfg.waxSealColor === wc.hex ? 'ring-2 ring-[#2b1a14]' : 'border-black/20'}`}
                                style={{ backgroundColor: wc.hex }}
                                title={wc.label}
                              />
                            ))}
                          </div>
                        </div>
                      </div>
                    </div>
                  )}

                  {wizardStep === 4 && (
                    <div className="space-y-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <h3 className="font-display text-xl font-semibold text-[#5a1a26]">4. Personal New Year Greeting Card</h3>
                        <div className="flex gap-1">
                          {GREETING_STARTER_TEMPLATES.map((tp) => (
                            <button
                              key={tp.id}
                              type="button"
                              onClick={() => setGreetCfg({ ...greetCfg, headline: tp.headline, message: tp.message })}
                              className="rounded border border-[#a77a45]/45 bg-white px-2 py-0.5 text-[10px] font-medium hover:bg-[#f2e2ce]"
                            >
                              {tp.label}
                            </button>
                          ))}
                        </div>
                      </div>
                      <div className="grid gap-2 sm:grid-cols-3">
                        <select
                          value={greetCfg.cardStyle}
                          onChange={(e) => {
                            const st = CARD_STYLES.find((c) => c.id === e.target.value) ?? CARD_STYLES[0];
                            setGreetCfg({ ...greetCfg, cardStyle: st.id, inkColor: st.defaultInk, accentColor: st.defaultAccent });
                          }}
                          className="rounded border border-[#a77a45]/50 bg-white px-2 py-1.5 text-xs"
                        >
                          {CARD_STYLES.map((cs) => <option key={cs.id} value={cs.id}>{cs.label}</option>)}
                        </select>
                        <input
                          type="text"
                          value={greetCfg.yearLabel}
                          onChange={(e) => setGreetCfg({ ...greetCfg, yearLabel: e.target.value.slice(0, 12) })}
                          placeholder="Year (e.g. 2027)"
                          className="rounded border border-[#a77a45]/50 bg-white px-2.5 py-1.5 text-xs"
                        />
                        <select
                          value={greetCfg.inkColor}
                          onChange={(e) => setGreetCfg({ ...greetCfg, inkColor: e.target.value })}
                          className="rounded border border-[#a77a45]/50 bg-white px-2 py-1.5 text-xs"
                        >
                          {CARD_INK_OPTIONS.map((ink) => <option key={ink.id} value={ink.hex}>{ink.label}</option>)}
                        </select>
                      </div>
                      <div className="grid gap-2 sm:grid-cols-2">
                        <input
                          type="text"
                          value={greetCfg.recipientLabel}
                          onChange={(e) => setGreetCfg({ ...greetCfg, recipientLabel: e.target.value })}
                          placeholder="To: (e.g. Clara)"
                          className="rounded border border-[#a77a45]/50 bg-white px-2.5 py-1.5 text-xs"
                        />
                        <input
                          type="text"
                          value={greetCfg.signature}
                          onChange={(e) => setGreetCfg({ ...greetCfg, signature: e.target.value })}
                          placeholder="From: (Your name)"
                          className="rounded border border-[#a77a45]/50 bg-white px-2.5 py-1.5 text-xs"
                        />
                      </div>
                      <input
                        type="text"
                        value={greetCfg.headline}
                        onChange={(e) => setGreetCfg({ ...greetCfg, headline: e.target.value })}
                        placeholder="Card Headline"
                        className="w-full rounded border border-[#a77a45]/50 bg-white px-2.5 py-1.5 text-xs font-semibold"
                      />
                      <textarea
                        rows={4}
                        value={greetCfg.message}
                        onChange={(e) => setGreetCfg({ ...greetCfg, message: e.target.value })}
                        placeholder="Write your heartfelt message..."
                        className="w-full rounded border border-[#a77a45]/50 bg-white px-2.5 py-2 text-xs"
                      />
                      {/* Live Styled Card Preview */}
                      <div
                        className="rounded-xl border-2 p-3.5 shadow-sm"
                        style={{
                          backgroundColor: activeCardStyle.bg,
                          borderColor: activeCardStyle.border,
                          color: greetCfg.inkColor,
                        }}
                      >
                        <div className="text-[10px] font-semibold uppercase tracking-widest opacity-70">
                          {greetCfg.recipientLabel ? `For ${greetCfg.recipientLabel}` : 'For You'} {greetCfg.yearLabel ? `· ${greetCfg.yearLabel}` : ''}
                        </div>
                        <div className="mt-1 font-display text-lg font-semibold" style={{ color: greetCfg.accentColor }}>
                          {greetCfg.headline || 'Happy New Year!'}
                        </div>
                        <p className="mt-1 whitespace-pre-wrap text-xs opacity-90">{greetCfg.message}</p>
                        {greetCfg.signature && (
                          <div className="mt-2 text-right font-display text-xs italic">— {greetCfg.signature}</div>
                        )}
                      </div>
                    </div>
                  )}

                  {wizardStep === 5 && (
                    <div className="space-y-3">
                      <h3 className="font-display text-xl font-semibold text-[#5a1a26]">5. Choose Recipient Mode</h3>
                      <div className="grid gap-2 sm:grid-cols-2">
                        <button
                          type="button"
                          onClick={() => setRecipientMode('invite')}
                          className={`rounded-xl border p-3 text-left ${
                            recipientMode === 'invite' ? 'border-[#681d2a] bg-[#f4e4d0] ring-1 ring-[#681d2a]' : 'border-[#a77a45]/40 bg-white'
                          }`}
                        >
                          <div className="text-sm font-semibold text-[#38181f]">New-Friend Invite Code</div>
                          <p className="mt-1 text-[11px] text-[#5e4437]">
                            Your friend doesn’t need an account yet. The first signed-in friend who enters this private code claims it exclusively.
                          </p>
                        </button>
                        <button
                          type="button"
                          onClick={() => setRecipientMode('existing')}
                          className={`rounded-xl border p-3 text-left ${
                            recipientMode === 'existing' ? 'border-[#681d2a] bg-[#f4e4d0] ring-1 ring-[#681d2a]' : 'border-[#a77a45]/40 bg-white'
                          }`}
                        >
                          <div className="text-sm font-semibold text-[#38181f]">Bind to Existing Account</div>
                          <p className="mt-1 text-[11px] text-[#5e4437]">
                            Look up an exact Evermore handle so only that specific friend can redeem the code.
                          </p>
                        </button>
                      </div>

                      {recipientMode === 'existing' ? (
                        <div className="space-y-2 rounded-xl border border-[#a77a45]/40 bg-white p-3">
                          <label className="text-[11px] font-semibold uppercase tracking-wide text-[#6e5040]">Exact Friend Handle</label>
                          <div className="flex gap-2">
                            <input
                              type="text"
                              value={recipientQuery}
                              onChange={(e) => {
                                setRecipientQuery(e.target.value);
                                setRecipientLookup({ found: false });
                              }}
                              placeholder="e.g. clara"
                              className="flex-1 rounded border border-[#a77a45]/50 px-2.5 py-1.5 text-xs"
                            />
                            <button
                              type="button"
                              disabled={lookupBusy}
                              onClick={handleLookupRecipient}
                              className="evermore-btn-secondary rounded px-3 py-1.5 text-xs font-semibold"
                            >
                              {lookupBusy ? 'Checking...' : 'Check Handle'}
                            </button>
                          </div>
                          {recipientLookup.checked && (
                            <p className={`text-xs font-medium ${recipientLookup.found ? 'text-[#1b5e42]' : 'text-[#8f1b28]'}`}>
                              {recipientLookup.found
                                ? `Matched: ${recipientLookup.displayName} (@${recipientLookup.handle}) — code will bind exclusively to this account.`
                                : 'No account found with that exact handle. You can switch to New-Friend Invite instead.'}
                            </p>
                          )}
                        </div>
                      ) : (
                        <div className="space-y-2 rounded-xl border border-[#c99d5a]/55 bg-[#f5ead4] p-3">
                          <label className="text-[11px] font-semibold uppercase tracking-wide text-[#6e5040]">Recipient Name / Label on Card</label>
                          <input
                            type="text"
                            value={greetCfg.recipientLabel}
                            onChange={(e) => setGreetCfg({ ...greetCfg, recipientLabel: e.target.value })}
                            placeholder="e.g. My dear friend Clara"
                            className="w-full rounded border border-[#a77a45]/50 bg-white px-2.5 py-1.5 text-xs"
                          />
                          <p className="text-[11px] text-[#6d4e3b]">
                            <strong>Privacy note:</strong> Unbound invite codes unlock for the first account that enters them, so share privately with your intended friend only.
                          </p>
                        </div>
                      )}
                    </div>
                  )}

                  {wizardStep === 6 && (
                    <div className="space-y-3">
                      <h3 className="font-display text-xl font-semibold text-[#5a1a26]">6. Delivery Presentation &amp; Final Dispatch</h3>
                      <div className="grid gap-2 sm:grid-cols-3">
                        {DELIVERY_PRESENTATIONS.map((d) => (
                          <button
                            key={d.id}
                            type="button"
                            onClick={() => setDelivery(d.id)}
                            className={`rounded-xl border p-3 text-left ${
                              delivery === d.id ? 'border-[#681d2a] bg-[#f4e4d0] ring-1 ring-[#681d2a]' : 'border-[#a77a45]/40 bg-white'
                            }`}
                          >
                            <div className="text-xs font-bold text-[#38181f]">{d.label}</div>
                            <div className="text-[10px] font-medium text-[#7c5a46]">{d.tagline}</div>
                            <p className="mt-1 text-[10px] text-[#5c4336]">{d.routeText}</p>
                          </button>
                        ))}
                      </div>
                      <div className="rounded-xl border border-[#a77a45]/45 bg-white p-3 text-xs space-y-1">
                        <div><strong>Gift:</strong> {activeCatalogMeta.name} ({itemCfg.engraving || 'no engraving'})</div>
                        <div><strong>Wrap:</strong> {packCfg.boxStyle} box · {packCfg.paperPattern} · {packCfg.bowStyle} bow · {packCfg.waxSeal} seal</div>
                        <div><strong>Recipient:</strong> {recipientMode === 'existing' ? `@${recipientLookup.handle || recipientQuery}` : `${greetCfg.recipientLabel || 'Dear Friend'} (Unclaimed Invite)`}</div>
                        <div><strong>Card:</strong> “{greetCfg.headline}”</div>
                      </div>
                      <div className="rounded-xl border border-[#a77a45]/45 bg-[#f5ead4] p-3 space-y-2 text-xs">
                        <div className="font-semibold text-[#5a1a26]">Redemption Code Type &amp; Rules</div>
                        <div className="grid gap-2 sm:grid-cols-3">
                          <select
                            value={issueCodeType}
                            onChange={(e) => setIssueCodeType(e.target.value as GiftCodeType)}
                            className="rounded border border-[#a77a45]/50 bg-white px-2 py-1.5 text-xs"
                          >
                            <option value="PRIVATE">PRIVATE (Single-use)</option>
                            <option value="SHARED">SHARED (Multi-recipient)</option>
                          </select>
                          {issueCodeType === 'SHARED' ? (
                            <input
                              type="number"
                              min={1}
                              value={issueUsageLimit}
                              onChange={(e) => setIssueUsageLimit(e.target.value)}
                              placeholder="Usage limit (optional)"
                              className="rounded border border-[#a77a45]/50 bg-white px-2 py-1.5 text-xs"
                            />
                          ) : (
                            <div className="flex items-center text-[11px] text-[#6d4e3b]">
                              1 use only · bound privately
                            </div>
                          )}
                          <input
                            type="date"
                            value={issueExpiresDate}
                            onChange={(e) => setIssueExpiresDate(e.target.value)}
                            title="Optional expiration date"
                            className="rounded border border-[#a77a45]/50 bg-white px-2 py-1.5 text-xs"
                          />
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={handleFinalizeGift}
                        className="evermore-btn-primary inline-flex w-full items-center justify-center gap-2 rounded-xl py-3 text-sm font-bold shadow"
                      >
                        <Gift className="h-4 w-4" />
                        Finalize, Seal &amp; Generate {issueCodeType} Code
                      </button>
                    </div>
                  )}

                  {/* Wizard Footer Nav */}
                  <div className="mt-auto flex items-center justify-between border-t border-[#a77a45]/30 pt-3">
                    <button
                      type="button"
                      disabled={wizardStep === 1}
                      onClick={() => setWizardStep((s) => Math.max(1, s - 1) as 1 | 2 | 3 | 4 | 5 | 6)}
                      className="evermore-btn-secondary rounded-lg px-4 py-1.5 text-xs font-semibold disabled:opacity-40"
                    >
                      Previous
                    </button>
                    {wizardStep < 6 && (
                      <button
                        type="button"
                        onClick={() => setWizardStep((s) => Math.min(6, s + 1) as 1 | 2 | 3 | 4 | 5 | 6)}
                        className="evermore-btn-primary rounded-lg px-4 py-1.5 text-xs font-semibold"
                      >
                        Next Step
                      </button>
                    )}
                  </div>
                </div>
              </div>
            )
          ) : tab === 'desk' ? (
            /* ── CREATOR GIFT DESK ── */
            !creatorAuth?.isCreator ? (
              <div className="mx-auto my-8 max-w-md rounded-2xl border border-[#C6A15B]/60 bg-[#fbf4e6] p-6 text-center">
                <h3 className="font-display text-2xl font-semibold text-[#5a1a26]">Creator Gift Desk</h3>
                <p className="mt-2 text-xs text-[#664b3d]">
                  This desk tracks gifts prepared by the authorized creator. Unlock Creator access in the <strong>Gift Atelier</strong> tab first.
                </p>
              </div>
            ) : (
              <div className="space-y-4">
                <div className="flex items-center justify-between">
                  <h3 className="font-display text-2xl font-semibold text-[#f5e3be]">Creator Gift Desk &amp; History</h3>
                  <button
                    type="button"
                    onClick={loadCreatorDesk}
                    className="evermore-btn-secondary inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-medium"
                  >
                    <RefreshCw className={`h-3.5 w-3.5 ${deskLoading ? 'animate-spin' : ''}`} />
                    Refresh
                  </button>
                </div>

                {creatorGifts.length === 0 ? (
                  <div className="rounded-xl border border-[#a77a45]/40 bg-[#fbf4e6] p-8 text-center text-xs text-[#6e5040]">
                    No gifts prepared yet. Start creating in the <strong>Gift Atelier</strong> tab!
                  </div>
                ) : (
                  <div className="grid gap-3 md:grid-cols-2">
                    {creatorGifts.map((g) => {
                      const st = GIFT_STATUS_META[g.status];
                      return (
                        <div key={g.id} className="flex flex-col gap-2 rounded-xl border border-[#C6A15B]/55 bg-[#fbf4e6] p-3.5">
                          <div className="flex items-start justify-between gap-2">
                            <div>
                              <div className="text-sm font-bold text-[#38181f]">
                                {g.itemName} · <span className="font-normal text-[#6a4c3d]">for {g.claimedRecipientDisplayName || g.intendedRecipientLabel}</span>
                              </div>
                              <div className="text-[11px] text-[#7a5a48]">
                                {g.codePreview ? `Code: ${g.codePreview}` : 'Draft (no code yet)'} · Updated {fmtDate(g.updatedAt)}
                              </div>
                            </div>
                            <span
                              className="shrink-0 rounded border px-2 py-0.5 text-[10px] font-bold uppercase"
                              style={statusPillColor(st.tone)}
                            >
                              {st.short}
                            </span>
                          </div>
                          {g.thankYou && (
                            <div className="rounded-lg border border-[#c99d5a]/50 bg-[#f4e5cc] px-2.5 py-1.5 text-[11px] text-[#4b2d22]">
                              <strong>{!g.thankYou.readByCreator ? 'NEW ' : ''}Thank-You Letter:</strong> “{g.thankYou.message.slice(0, 80)}{g.thankYou.message.length > 80 ? '…' : ''}”
                            </div>
                          )}
                          <div className="mt-auto flex flex-wrap gap-1.5 pt-1">
                            {g.status === 'preparing' ? (
                              <>
                                <button
                                  type="button"
                                  onClick={() => loadDraftIntoWizard(g)}
                                  className="evermore-btn-primary rounded px-2.5 py-1 text-[11px] font-semibold"
                                >
                                  Resume Draft
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleDeleteDraft(g.id)}
                                  className="inline-flex items-center gap-1 rounded border border-[#8f1b28]/45 bg-white px-2.5 py-1 text-[11px] text-[#8f1b28]"
                                >
                                  <Trash2 className="h-3 w-3" /> Discard
                                </button>
                              </>
                            ) : (
                              <>
                                <button
                                  type="button"
                                  onClick={() => setSelectedDeskGift(g)}
                                  className="evermore-btn-secondary rounded px-2.5 py-1 text-[11px] font-semibold"
                                >
                                  View Timeline &amp; Details
                                </button>
                                {!g.sentConfirmedAt && !g.redeemedAt && (
                                  <button
                                    type="button"
                                    onClick={() => handleConfirmSentExternally(g.id)}
                                    className="rounded border border-[#1d5440]/50 bg-[#e6f3ec] px-2.5 py-1 text-[11px] font-semibold text-[#1b4a39]"
                                  >
                                    Mark Sent
                                  </button>
                                )}
                                {!g.redeemedAt && (
                                  <button
                                    type="button"
                                    disabled={regenBusy}
                                    onClick={() => handleRegenerateCode(g.id)}
                                    className="rounded border border-[#a77a45]/60 bg-white px-2.5 py-1 text-[11px] font-semibold text-[#5a1a26]"
                                  >
                                    Regenerate Code
                                  </button>
                                )}
                              </>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}

                <GiftAdminPanel
                  authHeaders={authHeaders}
                  gifts={creatorGifts}
                  onFlash={flash}
                  onRefreshGifts={() => void loadCreatorDesk()}
                />
              </div>
            )
          ) : tab === 'redeem' ? (
            /* ── REDEEM A GIFT TAB ── */
            <div className="mx-auto my-4 max-w-lg rounded-2xl border border-[#C6A15B]/65 bg-[#fbf4e6] p-6 shadow-md">
              <div className="flex items-center gap-2 text-[#5a1a26]">
                <KeyRound className="h-5 w-5" />
                <h3 className="font-display text-2xl font-semibold">Redeem a Gift Code</h3>
              </div>
              <p className="mt-1 text-xs text-[#664b3d]">
                Enter the private single-use code your friend sent you. Your parcel will arrive immediately on your Evermore Post Office shelf.
              </p>

              <form onSubmit={handlePreviewCode} className="mt-4 flex gap-2">
                <input
                  type="text"
                  value={redeemInput}
                  onChange={(e) => {
                    setRedeemInput(e.target.value.toUpperCase());
                    setRedeemPreview(null);
                    setRedeemError('');
                  }}
                  placeholder="EVMR-XXXX-XXXX-XXXX-XXXX"
                  className="flex-1 rounded-lg border border-[#a77a45]/60 bg-white px-3 py-2 font-mono text-xs uppercase tracking-wider"
                />
                <button
                  type="submit"
                  disabled={redeemBusy}
                  className="evermore-btn-secondary rounded-lg px-4 py-2 text-xs font-semibold"
                >
                  {redeemBusy ? 'Checking...' : 'Preview'}
                </button>
              </form>

              {redeemError && (
                <div className="mt-3 rounded-lg border border-[#8f1b28]/40 bg-[#f7e1e4] p-2.5 text-xs font-medium text-[#7a1925]">
                  {redeemError}
                </div>
              )}

              {redeemPreview && (
                <div className="mt-4 space-y-3 rounded-xl border border-[#c99d5a]/70 bg-[#2a0e15] p-4 text-[#f7ecd5]">
                  <div className="flex items-center gap-3">
                    <div
                      className="flex h-12 w-12 shrink-0 items-center justify-center rounded-lg border-2"
                      style={{ backgroundColor: redeemPreview.paperColor, borderColor: redeemPreview.ribbonColor }}
                    >
                      <Gift className="h-6 w-6" style={{ color: redeemPreview.ribbonColor }} />
                    </div>
                    <div>
                      <div className="text-[10px] uppercase tracking-widest text-[#e2bd72]">
                        {redeemPreview.codeType === 'SHARED' ? 'Celebration Gift' : 'Private Parcel'} Waiting · {redeemPreview.yearLabel}
                      </div>
                      <div className="font-display text-xl font-semibold">
                        From {redeemPreview.senderDisplayName}
                      </div>
                      <div className="text-[11px] text-[#d9c19c]">
                        Prepared for {redeemPreview.recipientLabel || 'You'} · {redeemPreview.boxStyle} box
                        {redeemPreview.expiresAt ? ` · Expires ${fmtDate(redeemPreview.expiresAt)}` : ''}
                      </div>
                    </div>
                  </div>
                  <button
                    type="button"
                    disabled={redeemBusy}
                    onClick={handleRedeemClaim}
                    className="w-full rounded-lg bg-[#d4a359] py-2.5 text-xs font-bold text-[#240b11] hover:bg-[#e4b970] disabled:opacity-60"
                  >
                    {redeemBusy ? 'Delivering to Post Office...' : 'Claim & Deliver Parcel to My Post Office'}
                  </button>
                </div>
              )}
            </div>
          ) : tab === 'received' ? (
            /* ── MY PARCELS / RECEIVED GIFTS ── */
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="font-display text-2xl font-semibold text-[#f5e3be]">My Post Office Parcel Shelf</h3>
                <button
                  type="button"
                  onClick={loadIncoming}
                  className="evermore-btn-secondary inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-medium"
                >
                  <RefreshCw className={`h-3.5 w-3.5 ${incomingLoading ? 'animate-spin' : ''}`} />
                  Refresh
                </button>
              </div>
              {incomingGifts.length === 0 ? (
                <div className="rounded-xl border border-[#a77a45]/40 bg-[#fbf4e6] p-8 text-center">
                  <PackageOpen className="mx-auto mb-2 h-8 w-8 text-[#a77a45]" />
                  <p className="text-xs text-[#664b3d]">No parcels waiting yet. Received a gift code from a friend?</p>
                  <button
                    type="button"
                    onClick={() => setTab('redeem')}
                    className="evermore-btn-primary mt-3 rounded-lg px-4 py-1.5 text-xs font-semibold"
                  >
                    Redeem a Gift Code
                  </button>
                </div>
              ) : (
                <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                  {incomingGifts.map((g) => (
                    <div key={g.id} className="flex flex-col gap-2 rounded-xl border border-[#C6A15B]/60 bg-[#fbf4e6] p-3.5">
                      <div className="flex items-center justify-between">
                        <span className="rounded bg-[#2a0e15] px-2 py-0.5 text-[10px] font-semibold uppercase text-[#f0cf88]">
                          {g.keptInCollection ? 'Kept' : g.openedAt ? 'Opened' : 'Unopened'}
                        </span>
                        <span className="text-[11px] text-[#7a5a48]">{fmtDate(g.deliveredAt)}</span>
                      </div>
                      <div className="flex items-center gap-2.5">
                        <div
                          className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg border-2"
                          style={{ backgroundColor: g.packaging.paperColor, borderColor: g.packaging.ribbonColor }}
                        >
                          <Gift className="h-5 w-5" style={{ color: g.packaging.ribbonColor }} />
                        </div>
                        <div className="min-w-0">
                          <div className="truncate text-sm font-bold text-[#38181f]">
                            {g.openedAt ? g.itemName : 'Wrapped Surprise Parcel'}
                          </div>
                          <div className="truncate text-[11px] text-[#6e5040]">From {g.creatorDisplayName}</div>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleStartUnbox(g)}
                        className="evermore-btn-primary mt-auto w-full rounded-lg py-1.5 text-xs font-semibold"
                      >
                        {g.openedAt ? 'View Gift & Letter' : 'Unbox Surprise'}
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          ) : (
            /* ── PERSISTENT GIFT COLLECTION ── */
            <div className="space-y-3">
              <div>
                <h3 className="font-display text-2xl font-semibold text-[#f5e3be]">My Keepsake Gift Collection</h3>
                <p className="text-xs text-[#dcc4a0]">
                  Every gift you choose to keep is saved permanently here — room shelf display slots are prepared for future home customization.
                </p>
              </div>
              {collectionItems.length === 0 ? (
                <div className="rounded-xl border border-[#a77a45]/40 bg-[#fbf4e6] p-8 text-center text-xs text-[#664b3d]">
                  Unbox a parcel in <strong>My Parcels</strong> and tap <strong>Keep in My Collection</strong> to save it here.
                </div>
              ) : (
                <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                  {collectionItems.map((entry) => (
                    <div key={entry.id} className="flex flex-col gap-2 rounded-xl border border-[#C6A15B]/65 bg-[#fbf4e6] p-3.5">
                      <div className="text-[10px] font-semibold uppercase tracking-wider text-[#7a5a48]">
                        Kept {fmtDate(entry.keptAt)} · {entry.greeting.yearLabel}
                      </div>
                      <div className="text-sm font-bold text-[#38181f]">{entry.itemName}</div>
                      <div className="text-[11px] text-[#664b3d]">From {entry.senderDisplayName}</div>
                      <p className="line-clamp-2 text-[11px] italic text-[#5c3f32]">“{entry.greeting.headline}”</p>
                      <button
                        type="button"
                        onClick={() => setInspectEntry(entry)}
                        className="evermore-btn-secondary mt-auto rounded-lg py-1.5 text-xs font-semibold"
                      >
                        Inspect 3D Keepsake
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Desk Gift Timeline Overlay */}
        {selectedDeskGift && (
          <div className="absolute inset-0 z-20 flex items-center justify-center bg-[#0c0609]/70 p-4 backdrop-blur-sm">
            <div className="max-h-[85vh] w-full max-w-lg overflow-y-auto rounded-2xl border border-[#d4a359] bg-[#fbf4e6] p-5 shadow-2xl">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <h4 className="font-display text-xl font-semibold text-[#5a1a26]">{selectedDeskGift.itemName}</h4>
                  <p className="text-xs text-[#6e5040]">
                    For {selectedDeskGift.claimedRecipientDisplayName || selectedDeskGift.intendedRecipientLabel}
                  </p>
                </div>
                <button type="button" onClick={() => setSelectedDeskGift(null)} className="rounded p-1 hover:bg-black/10">
                  <X className="h-4 w-4" />
                </button>
              </div>
              <div className="mt-3 space-y-1.5">
                {selectedDeskGift.events.map((ev) => (
                  <div key={ev.id} className="flex items-center justify-between rounded border border-[#a77a45]/30 bg-white px-2.5 py-1.5 text-[11px]">
                    <span className="font-semibold capitalize text-[#38181f]">{ev.event.replace(/_/g, ' ')}</span>
                    <span className="text-[#7a5a48]">{fmtDate(ev.at)}</span>
                  </div>
                ))}
              </div>
              {selectedDeskGift.thankYou && (
                <div className="mt-4 rounded-xl border border-[#c99d5a]/60 bg-[#f4e5cc] p-3">
                  <div className="flex items-center justify-between text-xs font-bold text-[#5a1a26]">
                    <span className="inline-flex items-center gap-1"><Mail className="h-3.5 w-3.5" /> Thank-You Letter from {selectedDeskGift.thankYou.fromDisplayName}</span>
                    {!selectedDeskGift.thankYou.readByCreator && (
                      <button
                        type="button"
                        onClick={() => handleMarkThankYouRead(selectedDeskGift.id)}
                        className="rounded bg-[#681d2a] px-2 py-0.5 text-[10px] text-[#f7ecd5]"
                      >
                        Mark Read
                      </button>
                    )}
                  </div>
                  <p className="mt-1.5 whitespace-pre-wrap text-xs text-[#38181f]">{selectedDeskGift.thankYou.message}</p>
                </div>
              )}
            </div>
          </div>
        )}

        {/* Animated 3D Unboxing & Greeting Overlay */}
        {openingGift && (
          <div className="absolute inset-0 z-20 flex items-center justify-center bg-[#0c0609]/85 p-3 backdrop-blur-sm">
            <div className="max-h-[90vh] w-full max-w-3xl overflow-y-auto rounded-2xl border border-[#d4a359] bg-[#2a0e15] p-4 text-[#f7ecd5] shadow-2xl">
              <div className="flex items-center justify-between pb-2">
                <div>
                  <div className="text-[10px] uppercase tracking-widest text-[#e2bd72]">From {openingGift.creatorDisplayName}</div>
                  <h4 className="font-display text-2xl font-semibold">
                    {unboxStage === 'revealed' ? openingGift.itemName : 'A Personalized Surprise Parcel'}
                  </h4>
                </div>
                <button type="button" onClick={() => setOpeningGift(null)} className="rounded p-1 hover:bg-white/10">
                  <X className="h-5 w-5" />
                </button>
              </div>

              <div className="grid gap-4 md:grid-cols-2">
                <div className="rounded-xl border border-[#d4a359]/55 bg-[#16070a] p-2">
                  <GiftStudioPreview
                    mode="unboxing"
                    item={openingGift.item}
                    packaging={openingGift.packaging}
                    unboxStep={unboxStage}
                    heightClass="h-60 sm:h-64"
                    label={unboxStage === 'revealed' ? openingGift.itemName : 'Sealed Surprise Parcel'}
                  />
                </div>

                {unboxStage !== 'revealed' ? (
                  <div className="flex flex-col items-center justify-center gap-3 text-center">
                    <p className="text-sm text-[#e8d5b3]">
                      {unboxStage === 'sealed' && 'Tap below to untie the silk ribbon and lift the lid.'}
                      {unboxStage === 'untie' && 'Ribbon untied! Ready to unwrap your gift?'}
                      {unboxStage === 'unwrap' && 'Unwrapping your keepsake...'}
                    </p>
                    <button
                      type="button"
                      onClick={handleAdvanceUnbox}
                      className="rounded-xl bg-[#d4a359] px-6 py-2.5 text-sm font-bold text-[#240b11] hover:bg-[#e5ba72]"
                    >
                      {unboxStage === 'sealed' ? 'Untie Ribbon' : unboxStage === 'untie' ? 'Open Parcel' : 'Opening...'}
                    </button>
                    <button type="button" onClick={handleSkipUnbox} className="text-xs underline opacity-80">
                      Skip Animation
                    </button>
                  </div>
                ) : (
                  <div className="flex flex-col gap-3">
                    <div
                      className="rounded-xl border-2 p-3.5 text-xs"
                      style={{
                        backgroundColor: (CARD_STYLES.find((c) => c.id === openingGift.greeting.cardStyle) ?? CARD_STYLES[0]).bg,
                        borderColor: (CARD_STYLES.find((c) => c.id === openingGift.greeting.cardStyle) ?? CARD_STYLES[0]).border,
                        color: openingGift.greeting.inkColor,
                      }}
                    >
                      <div className="font-display text-lg font-semibold" style={{ color: openingGift.greeting.accentColor }}>
                        {openingGift.greeting.headline}
                      </div>
                      <p className="mt-1 whitespace-pre-wrap">{openingGift.greeting.message}</p>
                      {openingGift.greeting.signature && (
                        <div className="mt-2 text-right font-display italic">— {openingGift.greeting.signature}</div>
                      )}
                    </div>

                    {/* Reaction buttons */}
                    <div className="flex flex-wrap gap-1.5">
                      {GIFT_REACTION_OPTIONS.map((rx) => (
                        <button
                          key={rx.id}
                          type="button"
                          onClick={() => handleReaction(rx.id)}
                          className={`inline-flex items-center gap-1 rounded-full border px-3 py-1 text-xs font-semibold ${
                            openingGift.reaction === rx.id
                              ? 'border-[#e8c67a] bg-[#e8c67a] text-[#2a0e15]'
                              : 'border-[#d4a359]/50 bg-[#3d1520] text-[#f5e4bc]'
                          }`}
                        >
                          <Heart className="h-3 w-3" /> {rx.label}
                        </button>
                      ))}
                    </div>

                    <button
                      type="button"
                      disabled={actionBusy || openingGift.keptInCollection}
                      onClick={handleKeepGift}
                      className="rounded-lg bg-[#1d5440] py-2 text-xs font-bold text-[#f3ebd8] disabled:opacity-70"
                    >
                      {openingGift.keptInCollection ? 'Kept in My Gift Collection ✓' : 'Keep in My Collection'}
                    </button>

                    {/* Thank-You Letter */}
                    <div className="space-y-1.5 border-t border-[#d4a359]/35 pt-2">
                      <label className="text-[11px] font-semibold text-[#e2bd72]">Send a Thank-You Letter</label>
                      <textarea
                        rows={2}
                        value={thankYouText}
                        onChange={(e) => setThankYouText(e.target.value)}
                        placeholder="Write a warm note back..."
                        className="w-full rounded-lg border border-[#d4a359]/45 bg-[#1b080d] p-2 text-xs text-[#f7ecd5]"
                      />
                      <button
                        type="button"
                        disabled={thankYouBusy || !thankYouText.trim()}
                        onClick={handleSendThankYou}
                        className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg bg-[#d4a359] py-1.5 text-xs font-bold text-[#240b11] disabled:opacity-55"
                      >
                        <Send className="h-3.5 w-3.5" />
                        {openingGift.thankYou ? 'Update Thank-You Letter' : 'Send Thank-You Letter'}
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>
        )}

        {/* Collection Inspect Overlay */}
        {inspectEntry && (
          <div className="absolute inset-0 z-20 flex items-center justify-center bg-[#0c0609]/80 p-4 backdrop-blur-sm">
            <div className="w-full max-w-2xl rounded-2xl border border-[#d4a359] bg-[#2a0e15] p-5 text-[#f7ecd5]">
              <div className="flex items-center justify-between pb-2">
                <div>
                  <h4 className="font-display text-2xl font-semibold">{inspectEntry.itemName}</h4>
                  <p className="text-xs text-[#d9c19c]">From {inspectEntry.senderDisplayName} · Kept {fmtDate(inspectEntry.keptAt)}</p>
                </div>
                <button type="button" onClick={() => setInspectEntry(null)} className="rounded p-1 hover:bg-white/10">
                  <X className="h-5 w-5" />
                </button>
              </div>
              <div className="grid gap-4 md:grid-cols-2">
                <div className="h-64 overflow-hidden rounded-xl border border-[#d4a359]/50 bg-[#16070a]">
                  <GiftStudioPreview mode="item" item={inspectEntry.item} packaging={inspectEntry.packaging} />
                </div>
                <div className="space-y-2 text-xs">
                  <div className="rounded-xl border border-[#d4a359]/40 bg-[#fbf4e6] p-3 text-[#2b1a14]">
                    <div className="font-display text-lg font-semibold text-[#681d2a]">{inspectEntry.greeting.headline}</div>
                    <p className="mt-1 whitespace-pre-wrap">{inspectEntry.greeting.message}</p>
                    {inspectEntry.greeting.signature && (
                      <div className="mt-2 text-right font-display italic">— {inspectEntry.greeting.signature}</div>
                    )}
                  </div>
                  {inspectEntry.item.engraving && (
                    <div className="rounded bg-[#3f1620] px-2.5 py-1.5 text-[11px] text-[#f0d8a8]">
                      Engraving: “{inspectEntry.item.engraving}”
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
