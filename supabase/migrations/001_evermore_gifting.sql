-- ===========================================================================
-- SUPERSEDED / LEGACY REFERENCE ONLY
-- Authoritative schema and versioned migrations for EVERMORE on Cloud SQL
-- PostgreSQL now live in:
--   * src/db/schema.ts  (Drizzle ORM source of truth, 21 tables)
--   * drizzle/          (generated Drizzle Kit SQL migrations)
-- Do NOT execute this file against the active Cloud SQL database.
-- ===========================================================================
--
-- EVERMORE Gift Infrastructure & Personalization System
-- Versioned PostgreSQL Migration 001 (Supabase compatible)
--
-- Security model:
--   * All private tables have Row Level Security (RLS) enabled with no anon policies.
--   * Only the authenticated Node.js server (using SUPABASE_DB_URL / DATABASE_URL)
--     performs reads/writes after verifying session bearer tokens and ownership.
--   * Redemption codes are stored strictly as SHA-256 / HMAC-SHA256 digests (`code_hash`).
--   * Passphrases are stored strictly as per-user scrypt hashes with random 16-byte salts.
--   * Sessions store strictly SHA-256 digests (`token_hash`) of opaque bearer tokens.

BEGIN;

-- ---------------------------------------------------------------------------
-- 1. Core Account & Session Tables (shared with Post Office mailbox)
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS evermore_accounts (
  handle         TEXT PRIMARY KEY CHECK (handle ~ '^[a-z0-9_-]{2,20}$'),
  display_name   TEXT NOT NULL CHECK (char_length(display_name) BETWEEN 1 AND 40),
  pass_salt      TEXT NOT NULL,
  pass_hash_hex  TEXT NOT NULL,
  created_at     TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at     TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS evermore_sessions (
  token_hash     TEXT PRIMARY KEY,
  account_handle TEXT NOT NULL REFERENCES evermore_accounts(handle) ON DELETE CASCADE,
  expires_at     TIMESTAMPTZ NOT NULL,
  created_at     TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_evermore_sessions_handle ON evermore_sessions(account_handle);
CREATE INDEX IF NOT EXISTS idx_evermore_sessions_expires ON evermore_sessions(expires_at);

CREATE TABLE IF NOT EXISTS creator_auth_state (
  id                     SMALLINT PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  claimed_creator_handle TEXT REFERENCES evermore_accounts(handle) ON DELETE SET NULL,
  claimed_at             TIMESTAMPTZ,
  unlocked_handles       TEXT[] NOT NULL DEFAULT '{}'::TEXT[],
  updated_at             TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
INSERT INTO creator_auth_state (id) VALUES (1) ON CONFLICT (id) DO NOTHING;

-- ---------------------------------------------------------------------------
-- 2. Normalized Recipients Directory (Creator-private registry)
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS recipients (
  id              TEXT PRIMARY KEY,
  creator_handle  TEXT NOT NULL REFERENCES evermore_accounts(handle) ON DELETE CASCADE,
  account_handle  TEXT REFERENCES evermore_accounts(handle) ON DELETE SET NULL,
  display_name    TEXT NOT NULL CHECK (char_length(display_name) BETWEEN 1 AND 60),
  relationship    TEXT NOT NULL DEFAULT '' CHECK (char_length(relationship) <= 60),
  private_notes   TEXT NOT NULL DEFAULT '' CHECK (char_length(private_notes) <= 600),
  created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_recipients_creator ON recipients(creator_handle);
CREATE INDEX IF NOT EXISTS idx_recipients_account ON recipients(account_handle) WHERE account_handle IS NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS idx_recipients_creator_account_uniq
  ON recipients(creator_handle, account_handle)
  WHERE account_handle IS NOT NULL;

-- ---------------------------------------------------------------------------
-- 3. Gifts (Unpublished drafts, published gifts, extensible JSON content)
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS gifts (
  id                              TEXT PRIMARY KEY,
  creator_handle                  TEXT NOT NULL REFERENCES evermore_accounts(handle) ON DELETE CASCADE,
  creator_display_name            TEXT NOT NULL,
  recipient_id                    TEXT REFERENCES recipients(id) ON DELETE SET NULL,
  intended_recipient_handle       TEXT REFERENCES evermore_accounts(handle) ON DELETE SET NULL,
  intended_recipient_display_name TEXT,
  intended_recipient_label        TEXT NOT NULL DEFAULT 'Dear Friend',
  claimed_recipient_handle        TEXT REFERENCES evermore_accounts(handle) ON DELETE SET NULL,
  claimed_recipient_display_name  TEXT,
  recipient_mode                  TEXT NOT NULL DEFAULT 'invite' CHECK (recipient_mode IN ('existing', 'invite')),
  item_name                       TEXT NOT NULL,
  item_config                     JSONB NOT NULL,
  packaging_config                JSONB NOT NULL,
  greeting_config                 JSONB NOT NULL,
  content_package                 JSONB NOT NULL DEFAULT '{}'::JSONB,
  delivery_presentation           TEXT NOT NULL DEFAULT 'postman' CHECK (delivery_presentation IN ('postman', 'express', 'santa_sleigh')),
  status                          TEXT NOT NULL DEFAULT 'preparing' CHECK (status IN ('preparing', 'ready', 'sent', 'delivered', 'opened', 'kept')),
  is_published                    BOOLEAN NOT NULL DEFAULT FALSE,
  reaction                        TEXT CHECK (reaction IS NULL OR reaction IN ('aww', 'love', 'so_cute')),
  kept_in_collection              BOOLEAN NOT NULL DEFAULT FALSE,
  created_at                      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at                      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  finalized_at                    TIMESTAMPTZ,
  sent_confirmed_at               TIMESTAMPTZ,
  redeemed_at                     TIMESTAMPTZ,
  delivered_at                    TIMESTAMPTZ,
  opened_at                       TIMESTAMPTZ,
  kept_at                         TIMESTAMPTZ
);
CREATE INDEX IF NOT EXISTS idx_gifts_creator ON gifts(creator_handle, updated_at DESC);
CREATE INDEX IF NOT EXISTS idx_gifts_intended ON gifts(intended_recipient_handle) WHERE intended_recipient_handle IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_gifts_claimed ON gifts(claimed_recipient_handle) WHERE claimed_recipient_handle IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_gifts_status ON gifts(status);

-- ---------------------------------------------------------------------------
-- 4. Gift Items (Structured 3D/interactive objects attached to a gift)
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS gift_items (
  id          TEXT PRIMARY KEY,
  gift_id     TEXT NOT NULL REFERENCES gifts(id) ON DELETE CASCADE,
  catalog_id  TEXT NOT NULL,
  title       TEXT NOT NULL CHECK (char_length(title) BETWEEN 1 AND 80),
  description TEXT NOT NULL DEFAULT '' CHECK (char_length(description) <= 400),
  config      JSONB NOT NULL DEFAULT '{}'::JSONB,
  sort_order  INTEGER NOT NULL DEFAULT 0,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_gift_items_gift ON gift_items(gift_id, sort_order);

-- ---------------------------------------------------------------------------
-- 5. Gift Codes (Independent PRIVATE single-use & SHARED celebration codes)
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS gift_codes (
  id                     TEXT PRIMARY KEY,
  gift_id                TEXT NOT NULL REFERENCES gifts(id) ON DELETE CASCADE,
  code_type              TEXT NOT NULL DEFAULT 'PRIVATE' CHECK (code_type IN ('PRIVATE', 'SHARED')),
  code_hash              TEXT NOT NULL UNIQUE,
  code_preview           TEXT NOT NULL,
  intended_recipient_id  TEXT REFERENCES recipients(id) ON DELETE SET NULL,
  intended_handle        TEXT REFERENCES evermore_accounts(handle) ON DELETE SET NULL,
  usage_limit            INTEGER CHECK (usage_limit IS NULL OR usage_limit >= 1),
  redemption_count       INTEGER NOT NULL DEFAULT 0 CHECK (redemption_count >= 0),
  expires_at             TIMESTAMPTZ,
  status                 TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'revoked')),
  created_at             TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  revoked_at             TIMESTAMPTZ,
  redeemed_at            TIMESTAMPTZ,
  redeemed_by_handle     TEXT REFERENCES evermore_accounts(handle) ON DELETE SET NULL,
  CONSTRAINT chk_private_single_use CHECK (
    code_type <> 'PRIVATE' OR (usage_limit = 1 AND redemption_count <= 1)
  ),
  CONSTRAINT chk_usage_within_limit CHECK (
    usage_limit IS NULL OR redemption_count <= usage_limit
  )
);
CREATE INDEX IF NOT EXISTS idx_gift_codes_gift ON gift_codes(gift_id);
CREATE INDEX IF NOT EXISTS idx_gift_codes_status ON gift_codes(status, code_type);
CREATE INDEX IF NOT EXISTS idx_gift_codes_intended_handle ON gift_codes(intended_handle) WHERE intended_handle IS NOT NULL;

-- ---------------------------------------------------------------------------
-- 6. Redemption History (Atomic audit log + once-per-account enforcement)
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS redemption_history (
  id              TEXT PRIMARY KEY,
  gift_code_id    TEXT NOT NULL REFERENCES gift_codes(id) ON DELETE CASCADE,
  gift_id         TEXT NOT NULL REFERENCES gifts(id) ON DELETE CASCADE,
  account_handle  TEXT NOT NULL REFERENCES evermore_accounts(handle) ON DELETE CASCADE,
  code_type       TEXT NOT NULL CHECK (code_type IN ('PRIVATE', 'SHARED')),
  redeemed_at     TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (gift_code_id, account_handle),
  UNIQUE (gift_id, account_handle)
);
CREATE INDEX IF NOT EXISTS idx_redemption_history_gift ON redemption_history(gift_id, redeemed_at DESC);
CREATE INDEX IF NOT EXISTS idx_redemption_history_account ON redemption_history(account_handle, redeemed_at DESC);

-- ---------------------------------------------------------------------------
-- 7. Gift Collections (Private, persistent, unique per account_id + gift_id)
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS gift_collections (
  id                  TEXT PRIMARY KEY,
  account_handle      TEXT NOT NULL REFERENCES evermore_accounts(handle) ON DELETE CASCADE,
  gift_id             TEXT NOT NULL REFERENCES gifts(id) ON DELETE CASCADE,
  sender_handle       TEXT NOT NULL,
  sender_display_name TEXT NOT NULL,
  item_name           TEXT NOT NULL,
  item_config         JSONB NOT NULL,
  packaging_config    JSONB NOT NULL,
  greeting_config     JSONB NOT NULL,
  content_package     JSONB NOT NULL DEFAULT '{}'::JSONB,
  delivery            TEXT NOT NULL DEFAULT 'postman',
  reaction            TEXT CHECK (reaction IS NULL OR reaction IN ('aww', 'love', 'so_cute')),
  display_slot        TEXT,
  delivered_at        TIMESTAMPTZ,
  opened_at           TIMESTAMPTZ,
  kept_at             TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (account_handle, gift_id)
);
CREATE INDEX IF NOT EXISTS idx_gift_collections_account ON gift_collections(account_handle, kept_at DESC);

-- ---------------------------------------------------------------------------
-- 8. Private Letters & Memories (Strict creator/recipient access isolation)
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS letters (
  id               TEXT PRIMARY KEY,
  gift_id          TEXT REFERENCES gifts(id) ON DELETE CASCADE,
  owner_handle     TEXT NOT NULL REFERENCES evermore_accounts(handle) ON DELETE CASCADE,
  recipient_handle TEXT REFERENCES evermore_accounts(handle) ON DELETE SET NULL,
  title            TEXT NOT NULL CHECK (char_length(title) BETWEEN 1 AND 80),
  body             TEXT NOT NULL CHECK (char_length(body) BETWEEN 1 AND 4000),
  card_style       TEXT NOT NULL DEFAULT 'classic_letter',
  ink_color        TEXT NOT NULL DEFAULT '#2c1914',
  is_private       BOOLEAN NOT NULL DEFAULT TRUE,
  created_at       TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at       TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_letters_gift ON letters(gift_id);
CREATE INDEX IF NOT EXISTS idx_letters_owner ON letters(owner_handle);
CREATE INDEX IF NOT EXISTS idx_letters_recipient ON letters(recipient_handle) WHERE recipient_handle IS NOT NULL;

CREATE TABLE IF NOT EXISTS memories (
  id               TEXT PRIMARY KEY,
  gift_id          TEXT REFERENCES gifts(id) ON DELETE CASCADE,
  owner_handle     TEXT NOT NULL REFERENCES evermore_accounts(handle) ON DELETE CASCADE,
  recipient_handle TEXT REFERENCES evermore_accounts(handle) ON DELETE SET NULL,
  title            TEXT NOT NULL CHECK (char_length(title) BETWEEN 1 AND 80),
  caption          TEXT NOT NULL DEFAULT '' CHECK (char_length(caption) <= 1200),
  memory_date      TEXT NOT NULL DEFAULT '',
  media_url        TEXT NOT NULL DEFAULT '' CHECK (char_length(media_url) <= 500),
  is_private       BOOLEAN NOT NULL DEFAULT TRUE,
  created_at       TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at       TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_memories_gift ON memories(gift_id);
CREATE INDEX IF NOT EXISTS idx_memories_owner ON memories(owner_handle);
CREATE INDEX IF NOT EXISTS idx_memories_recipient ON memories(recipient_handle) WHERE recipient_handle IS NOT NULL;

-- ---------------------------------------------------------------------------
-- 9. Gift Events Timeline & Thank-You Letters
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS gift_events (
  id           TEXT PRIMARY KEY,
  gift_id      TEXT NOT NULL REFERENCES gifts(id) ON DELETE CASCADE,
  event        TEXT NOT NULL,
  actor_handle TEXT,
  note         TEXT,
  at           TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_gift_events_gift ON gift_events(gift_id, at ASC);

CREATE TABLE IF NOT EXISTS thank_you_letters (
  id              TEXT PRIMARY KEY,
  gift_id         TEXT NOT NULL REFERENCES gifts(id) ON DELETE CASCADE,
  from_handle     TEXT NOT NULL REFERENCES evermore_accounts(handle) ON DELETE CASCADE,
  from_display_name TEXT NOT NULL,
  to_handle       TEXT NOT NULL REFERENCES evermore_accounts(handle) ON DELETE CASCADE,
  message         TEXT NOT NULL CHECK (char_length(message) BETWEEN 1 AND 1200),
  card_style      TEXT NOT NULL DEFAULT 'classic_letter',
  ink_color       TEXT NOT NULL DEFAULT '#2c1914',
  read_by_creator BOOLEAN NOT NULL DEFAULT FALSE,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (gift_id, from_handle)
);
CREATE INDEX IF NOT EXISTS idx_thank_you_to ON thank_you_letters(to_handle, created_at DESC);

-- ---------------------------------------------------------------------------
-- 10. Legacy Personal Post Office Mail & Gifts (Persistent parity)
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS mailbox_letters (
  id               TEXT PRIMARY KEY,
  recipient_handle TEXT NOT NULL REFERENCES evermore_accounts(handle) ON DELETE CASCADE,
  sender_handle    TEXT NOT NULL,
  sender_name      TEXT NOT NULL,
  subject          TEXT NOT NULL,
  body             TEXT NOT NULL,
  seal_color       TEXT NOT NULL DEFAULT '#9c1722',
  read             BOOLEAN NOT NULL DEFAULT FALSE,
  created_at       TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_mailbox_letters_recipient ON mailbox_letters(recipient_handle, created_at DESC);

CREATE TABLE IF NOT EXISTS mailbox_gifts (
  id               TEXT PRIMARY KEY,
  recipient_handle TEXT NOT NULL REFERENCES evermore_accounts(handle) ON DELETE CASCADE,
  sender_handle    TEXT NOT NULL,
  sender_name      TEXT NOT NULL,
  gift_type_id     TEXT NOT NULL,
  gift_name        TEXT NOT NULL,
  description      TEXT NOT NULL,
  note             TEXT NOT NULL,
  wrap_color       TEXT NOT NULL,
  ribbon_color     TEXT NOT NULL,
  unwrapped        BOOLEAN NOT NULL DEFAULT FALSE,
  unwrapped_at     TIMESTAMPTZ,
  created_at       TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_mailbox_gifts_recipient ON mailbox_gifts(recipient_handle, created_at DESC);

-- ---------------------------------------------------------------------------
-- 11. Automatic updated_at Trigger
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION evermore_set_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_accounts_updated_at ON evermore_accounts;
CREATE TRIGGER trg_accounts_updated_at BEFORE UPDATE ON evermore_accounts
  FOR EACH ROW EXECUTE FUNCTION evermore_set_updated_at();

DROP TRIGGER IF EXISTS trg_recipients_updated_at ON recipients;
CREATE TRIGGER trg_recipients_updated_at BEFORE UPDATE ON recipients
  FOR EACH ROW EXECUTE FUNCTION evermore_set_updated_at();

DROP TRIGGER IF EXISTS trg_gifts_updated_at ON gifts;
CREATE TRIGGER trg_gifts_updated_at BEFORE UPDATE ON gifts
  FOR EACH ROW EXECUTE FUNCTION evermore_set_updated_at();

DROP TRIGGER IF EXISTS trg_letters_updated_at ON letters;
CREATE TRIGGER trg_letters_updated_at BEFORE UPDATE ON letters
  FOR EACH ROW EXECUTE FUNCTION evermore_set_updated_at();

DROP TRIGGER IF EXISTS trg_memories_updated_at ON memories;
CREATE TRIGGER trg_memories_updated_at BEFORE UPDATE ON memories
  FOR EACH ROW EXECUTE FUNCTION evermore_set_updated_at();

DROP TRIGGER IF EXISTS trg_thank_you_updated_at ON thank_you_letters;
CREATE TRIGGER trg_thank_you_updated_at BEFORE UPDATE ON thank_you_letters
  FOR EACH ROW EXECUTE FUNCTION evermore_set_updated_at();

-- ---------------------------------------------------------------------------
-- 12. Row Level Security (Deny direct anon/client reads & writes)
-- ---------------------------------------------------------------------------
ALTER TABLE evermore_accounts ENABLE ROW LEVEL SECURITY;
ALTER TABLE evermore_sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE creator_auth_state ENABLE ROW LEVEL SECURITY;
ALTER TABLE recipients ENABLE ROW LEVEL SECURITY;
ALTER TABLE gifts ENABLE ROW LEVEL SECURITY;
ALTER TABLE gift_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE gift_codes ENABLE ROW LEVEL SECURITY;
ALTER TABLE redemption_history ENABLE ROW LEVEL SECURITY;
ALTER TABLE gift_collections ENABLE ROW LEVEL SECURITY;
ALTER TABLE letters ENABLE ROW LEVEL SECURITY;
ALTER TABLE memories ENABLE ROW LEVEL SECURITY;
ALTER TABLE gift_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE thank_you_letters ENABLE ROW LEVEL SECURITY;
ALTER TABLE mailbox_letters ENABLE ROW LEVEL SECURITY;
ALTER TABLE mailbox_gifts ENABLE ROW LEVEL SECURITY;

COMMIT;
