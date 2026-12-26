CREATE TABLE "creator_auth_state" (
	"id" smallint PRIMARY KEY DEFAULT 1 NOT NULL,
	"claimed_creator_handle" text,
	"claimed_at" timestamp with time zone,
	"unlocked_handles" text[] DEFAULT '{}'::text[] NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "chk_creator_auth_singleton" CHECK ("creator_auth_state"."id" = 1)
);
--> statement-breakpoint
CREATE TABLE "evermore_accounts" (
	"handle" text PRIMARY KEY NOT NULL,
	"display_name" text NOT NULL,
	"pass_salt" text NOT NULL,
	"pass_hash_hex" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "chk_accounts_handle_fmt" CHECK ("evermore_accounts"."handle" ~ '^[a-z0-9_-]{2,20}$'),
	CONSTRAINT "chk_accounts_display_len" CHECK (char_length("evermore_accounts"."display_name") BETWEEN 1 AND 40)
);
--> statement-breakpoint
CREATE TABLE "evermore_sessions" (
	"token_hash" text PRIMARY KEY NOT NULL,
	"account_handle" text NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "gift_codes" (
	"id" text PRIMARY KEY NOT NULL,
	"gift_id" text NOT NULL,
	"code_type" text DEFAULT 'PRIVATE' NOT NULL,
	"code_hash" text NOT NULL,
	"code_preview" text NOT NULL,
	"intended_recipient_id" text,
	"intended_handle" text,
	"usage_limit" integer,
	"redemption_count" integer DEFAULT 0 NOT NULL,
	"expires_at" timestamp with time zone,
	"status" text DEFAULT 'active' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"revoked_at" timestamp with time zone,
	"redeemed_at" timestamp with time zone,
	"redeemed_by_handle" text,
	CONSTRAINT "gift_codes_code_hash_unique" UNIQUE("code_hash"),
	CONSTRAINT "chk_gift_codes_type" CHECK ("gift_codes"."code_type" IN ('PRIVATE', 'SHARED')),
	CONSTRAINT "chk_gift_codes_usage_pos" CHECK ("gift_codes"."usage_limit" IS NULL OR "gift_codes"."usage_limit" >= 1),
	CONSTRAINT "chk_gift_codes_count_nonneg" CHECK ("gift_codes"."redemption_count" >= 0),
	CONSTRAINT "chk_gift_codes_status" CHECK ("gift_codes"."status" IN ('active', 'revoked')),
	CONSTRAINT "chk_private_single_use" CHECK ("gift_codes"."code_type" <> 'PRIVATE' OR ("gift_codes"."usage_limit" = 1 AND "gift_codes"."redemption_count" <= 1)),
	CONSTRAINT "chk_usage_within_limit" CHECK ("gift_codes"."usage_limit" IS NULL OR "gift_codes"."redemption_count" <= "gift_codes"."usage_limit")
);
--> statement-breakpoint
CREATE TABLE "gift_collections" (
	"id" text PRIMARY KEY NOT NULL,
	"account_handle" text NOT NULL,
	"gift_id" text NOT NULL,
	"sender_handle" text NOT NULL,
	"sender_display_name" text NOT NULL,
	"item_name" text NOT NULL,
	"item_config" jsonb NOT NULL,
	"packaging_config" jsonb NOT NULL,
	"greeting_config" jsonb NOT NULL,
	"content_package" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"delivery" text DEFAULT 'postman' NOT NULL,
	"reaction" text,
	"display_slot" text,
	"delivered_at" timestamp with time zone,
	"opened_at" timestamp with time zone,
	"kept_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "uq_gift_collections_account_gift" UNIQUE("account_handle","gift_id"),
	CONSTRAINT "chk_gift_collections_reaction" CHECK ("gift_collections"."reaction" IS NULL OR "gift_collections"."reaction" IN ('aww', 'love', 'so_cute'))
);
--> statement-breakpoint
CREATE TABLE "gift_events" (
	"id" text PRIMARY KEY NOT NULL,
	"gift_id" text NOT NULL,
	"event" text NOT NULL,
	"actor_handle" text,
	"note" text,
	"at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "gift_items" (
	"id" text PRIMARY KEY NOT NULL,
	"gift_id" text NOT NULL,
	"catalog_id" text NOT NULL,
	"title" text NOT NULL,
	"description" text DEFAULT '' NOT NULL,
	"config" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"sort_order" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "chk_gift_items_title_len" CHECK (char_length("gift_items"."title") BETWEEN 1 AND 80),
	CONSTRAINT "chk_gift_items_desc_len" CHECK (char_length("gift_items"."description") <= 400)
);
--> statement-breakpoint
CREATE TABLE "gifts" (
	"id" text PRIMARY KEY NOT NULL,
	"creator_handle" text NOT NULL,
	"creator_display_name" text NOT NULL,
	"recipient_id" text,
	"intended_recipient_handle" text,
	"intended_recipient_display_name" text,
	"intended_recipient_label" text DEFAULT 'Dear Friend' NOT NULL,
	"claimed_recipient_handle" text,
	"claimed_recipient_display_name" text,
	"recipient_mode" text DEFAULT 'invite' NOT NULL,
	"item_name" text NOT NULL,
	"item_config" jsonb NOT NULL,
	"packaging_config" jsonb NOT NULL,
	"greeting_config" jsonb NOT NULL,
	"content_package" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"delivery_presentation" text DEFAULT 'postman' NOT NULL,
	"status" text DEFAULT 'preparing' NOT NULL,
	"is_published" boolean DEFAULT false NOT NULL,
	"reaction" text,
	"kept_in_collection" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"finalized_at" timestamp with time zone,
	"sent_confirmed_at" timestamp with time zone,
	"redeemed_at" timestamp with time zone,
	"delivered_at" timestamp with time zone,
	"opened_at" timestamp with time zone,
	"kept_at" timestamp with time zone,
	CONSTRAINT "chk_gifts_recipient_mode" CHECK ("gifts"."recipient_mode" IN ('existing', 'invite')),
	CONSTRAINT "chk_gifts_delivery" CHECK ("gifts"."delivery_presentation" IN ('postman', 'express', 'santa_sleigh')),
	CONSTRAINT "chk_gifts_status" CHECK ("gifts"."status" IN ('preparing', 'ready', 'sent', 'delivered', 'opened', 'kept')),
	CONSTRAINT "chk_gifts_reaction" CHECK ("gifts"."reaction" IS NULL OR "gifts"."reaction" IN ('aww', 'love', 'so_cute'))
);
--> statement-breakpoint
CREATE TABLE "legacy_gift_codes" (
	"id" text PRIMARY KEY NOT NULL,
	"code_hash" text NOT NULL,
	"code_preview" text NOT NULL,
	"type" text NOT NULL,
	"recipient_name" text NOT NULL,
	"gift_name" text NOT NULL,
	"gift_description" text NOT NULL,
	"gift_color" text NOT NULL,
	"ribbon_color" text NOT NULL,
	"letter_text" text NOT NULL,
	"single_use" boolean DEFAULT true NOT NULL,
	"redeemed" boolean DEFAULT false NOT NULL,
	"redeemed_at" timestamp with time zone,
	"redeemed_by" text,
	"expires_at" timestamp with time zone,
	"revoked" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "legacy_gift_codes_code_hash_unique" UNIQUE("code_hash"),
	CONSTRAINT "chk_legacy_code_type" CHECK ("legacy_gift_codes"."type" IN ('santa', 'tree'))
);
--> statement-breakpoint
CREATE TABLE "letters" (
	"id" text PRIMARY KEY NOT NULL,
	"gift_id" text,
	"owner_handle" text NOT NULL,
	"recipient_handle" text,
	"title" text NOT NULL,
	"body" text NOT NULL,
	"card_style" text DEFAULT 'classic_letter' NOT NULL,
	"ink_color" text DEFAULT '#2c1914' NOT NULL,
	"is_private" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "chk_letters_title_len" CHECK (char_length("letters"."title") BETWEEN 1 AND 80),
	CONSTRAINT "chk_letters_body_len" CHECK (char_length("letters"."body") BETWEEN 1 AND 4000)
);
--> statement-breakpoint
CREATE TABLE "mailbox_gifts" (
	"id" text PRIMARY KEY NOT NULL,
	"recipient_handle" text NOT NULL,
	"sender_handle" text NOT NULL,
	"sender_name" text NOT NULL,
	"gift_type_id" text NOT NULL,
	"gift_name" text NOT NULL,
	"description" text NOT NULL,
	"note" text NOT NULL,
	"wrap_color" text NOT NULL,
	"ribbon_color" text NOT NULL,
	"unwrapped" boolean DEFAULT false NOT NULL,
	"unwrapped_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "mailbox_letters" (
	"id" text PRIMARY KEY NOT NULL,
	"recipient_handle" text NOT NULL,
	"sender_handle" text NOT NULL,
	"sender_name" text NOT NULL,
	"subject" text NOT NULL,
	"body" text NOT NULL,
	"seal_color" text DEFAULT '#9c1722' NOT NULL,
	"read" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "mailbox_send_dedupes" (
	"dedupe_key" text PRIMARY KEY NOT NULL,
	"payload" jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "memories" (
	"id" text PRIMARY KEY NOT NULL,
	"gift_id" text,
	"owner_handle" text NOT NULL,
	"recipient_handle" text,
	"title" text NOT NULL,
	"caption" text DEFAULT '' NOT NULL,
	"memory_date" text DEFAULT '' NOT NULL,
	"media_url" text DEFAULT '' NOT NULL,
	"is_private" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "chk_memories_title_len" CHECK (char_length("memories"."title") BETWEEN 1 AND 80),
	CONSTRAINT "chk_memories_caption_len" CHECK (char_length("memories"."caption") <= 1200),
	CONSTRAINT "chk_memories_media_len" CHECK (char_length("memories"."media_url") <= 500)
);
--> statement-breakpoint
CREATE TABLE "owner_sessions" (
	"token_hash" text PRIMARY KEY NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "owner_submissions" (
	"id" text PRIMARY KEY NOT NULL,
	"sender_name" text NOT NULL,
	"anonymous" boolean DEFAULT false NOT NULL,
	"kind" text DEFAULT 'letter' NOT NULL,
	"subject" text NOT NULL,
	"message" text NOT NULL,
	"item_name" text,
	"status" text DEFAULT 'unread' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "chk_owner_sub_kind" CHECK ("owner_submissions"."kind" IN ('letter', 'wish', 'gift', 'keepsake')),
	CONSTRAINT "chk_owner_sub_status" CHECK ("owner_submissions"."status" IN ('unread', 'accepted', 'archived')),
	CONSTRAINT "chk_owner_sub_msg_len" CHECK (char_length("owner_submissions"."message") BETWEEN 1 AND 1000)
);
--> statement-breakpoint
CREATE TABLE "rate_limit_events" (
	"id" serial PRIMARY KEY NOT NULL,
	"bucket_key" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "recipients" (
	"id" text PRIMARY KEY NOT NULL,
	"creator_handle" text NOT NULL,
	"account_handle" text,
	"display_name" text NOT NULL,
	"relationship" text DEFAULT '' NOT NULL,
	"private_notes" text DEFAULT '' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "chk_recipients_display_len" CHECK (char_length("recipients"."display_name") BETWEEN 1 AND 60),
	CONSTRAINT "chk_recipients_rel_len" CHECK (char_length("recipients"."relationship") <= 60),
	CONSTRAINT "chk_recipients_notes_len" CHECK (char_length("recipients"."private_notes") <= 600)
);
--> statement-breakpoint
CREATE TABLE "redemption_history" (
	"id" text PRIMARY KEY NOT NULL,
	"gift_code_id" text NOT NULL,
	"gift_id" text NOT NULL,
	"account_handle" text NOT NULL,
	"code_type" text NOT NULL,
	"redeemed_at" timestamp with time zone DEFAULT now() NOT NULL,
	"opened_at" timestamp with time zone,
	"reaction" text,
	"kept_at" timestamp with time zone,
	CONSTRAINT "uq_redemption_code_account" UNIQUE("gift_code_id","account_handle"),
	CONSTRAINT "uq_redemption_gift_account" UNIQUE("gift_id","account_handle"),
	CONSTRAINT "chk_redemption_code_type" CHECK ("redemption_history"."code_type" IN ('PRIVATE', 'SHARED')),
	CONSTRAINT "chk_redemption_reaction" CHECK ("redemption_history"."reaction" IS NULL OR "redemption_history"."reaction" IN ('aww', 'love', 'so_cute'))
);
--> statement-breakpoint
CREATE TABLE "thank_you_letters" (
	"id" text PRIMARY KEY NOT NULL,
	"gift_id" text NOT NULL,
	"from_handle" text NOT NULL,
	"from_display_name" text NOT NULL,
	"to_handle" text NOT NULL,
	"message" text NOT NULL,
	"card_style" text DEFAULT 'classic_letter' NOT NULL,
	"ink_color" text DEFAULT '#2c1914' NOT NULL,
	"read_by_creator" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "uq_thank_you_gift_sender" UNIQUE("gift_id","from_handle"),
	CONSTRAINT "chk_thank_you_msg_len" CHECK (char_length("thank_you_letters"."message") BETWEEN 1 AND 1200)
);
--> statement-breakpoint
CREATE TABLE "users" (
	"id" serial PRIMARY KEY NOT NULL,
	"uid" text NOT NULL,
	"email" text NOT NULL,
	"account_handle" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "users_uid_unique" UNIQUE("uid")
);
--> statement-breakpoint
ALTER TABLE "creator_auth_state" ADD CONSTRAINT "creator_auth_state_claimed_creator_handle_evermore_accounts_handle_fk" FOREIGN KEY ("claimed_creator_handle") REFERENCES "public"."evermore_accounts"("handle") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "evermore_sessions" ADD CONSTRAINT "evermore_sessions_account_handle_evermore_accounts_handle_fk" FOREIGN KEY ("account_handle") REFERENCES "public"."evermore_accounts"("handle") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "gift_codes" ADD CONSTRAINT "gift_codes_gift_id_gifts_id_fk" FOREIGN KEY ("gift_id") REFERENCES "public"."gifts"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "gift_codes" ADD CONSTRAINT "gift_codes_intended_recipient_id_recipients_id_fk" FOREIGN KEY ("intended_recipient_id") REFERENCES "public"."recipients"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "gift_codes" ADD CONSTRAINT "gift_codes_intended_handle_evermore_accounts_handle_fk" FOREIGN KEY ("intended_handle") REFERENCES "public"."evermore_accounts"("handle") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "gift_codes" ADD CONSTRAINT "gift_codes_redeemed_by_handle_evermore_accounts_handle_fk" FOREIGN KEY ("redeemed_by_handle") REFERENCES "public"."evermore_accounts"("handle") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "gift_collections" ADD CONSTRAINT "gift_collections_account_handle_evermore_accounts_handle_fk" FOREIGN KEY ("account_handle") REFERENCES "public"."evermore_accounts"("handle") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "gift_collections" ADD CONSTRAINT "gift_collections_gift_id_gifts_id_fk" FOREIGN KEY ("gift_id") REFERENCES "public"."gifts"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "gift_events" ADD CONSTRAINT "gift_events_gift_id_gifts_id_fk" FOREIGN KEY ("gift_id") REFERENCES "public"."gifts"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "gift_items" ADD CONSTRAINT "gift_items_gift_id_gifts_id_fk" FOREIGN KEY ("gift_id") REFERENCES "public"."gifts"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "gifts" ADD CONSTRAINT "gifts_creator_handle_evermore_accounts_handle_fk" FOREIGN KEY ("creator_handle") REFERENCES "public"."evermore_accounts"("handle") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "gifts" ADD CONSTRAINT "gifts_recipient_id_recipients_id_fk" FOREIGN KEY ("recipient_id") REFERENCES "public"."recipients"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "gifts" ADD CONSTRAINT "gifts_intended_recipient_handle_evermore_accounts_handle_fk" FOREIGN KEY ("intended_recipient_handle") REFERENCES "public"."evermore_accounts"("handle") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "gifts" ADD CONSTRAINT "gifts_claimed_recipient_handle_evermore_accounts_handle_fk" FOREIGN KEY ("claimed_recipient_handle") REFERENCES "public"."evermore_accounts"("handle") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "letters" ADD CONSTRAINT "letters_gift_id_gifts_id_fk" FOREIGN KEY ("gift_id") REFERENCES "public"."gifts"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "letters" ADD CONSTRAINT "letters_owner_handle_evermore_accounts_handle_fk" FOREIGN KEY ("owner_handle") REFERENCES "public"."evermore_accounts"("handle") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "letters" ADD CONSTRAINT "letters_recipient_handle_evermore_accounts_handle_fk" FOREIGN KEY ("recipient_handle") REFERENCES "public"."evermore_accounts"("handle") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "mailbox_gifts" ADD CONSTRAINT "mailbox_gifts_recipient_handle_evermore_accounts_handle_fk" FOREIGN KEY ("recipient_handle") REFERENCES "public"."evermore_accounts"("handle") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "mailbox_letters" ADD CONSTRAINT "mailbox_letters_recipient_handle_evermore_accounts_handle_fk" FOREIGN KEY ("recipient_handle") REFERENCES "public"."evermore_accounts"("handle") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "memories" ADD CONSTRAINT "memories_gift_id_gifts_id_fk" FOREIGN KEY ("gift_id") REFERENCES "public"."gifts"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "memories" ADD CONSTRAINT "memories_owner_handle_evermore_accounts_handle_fk" FOREIGN KEY ("owner_handle") REFERENCES "public"."evermore_accounts"("handle") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "memories" ADD CONSTRAINT "memories_recipient_handle_evermore_accounts_handle_fk" FOREIGN KEY ("recipient_handle") REFERENCES "public"."evermore_accounts"("handle") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "recipients" ADD CONSTRAINT "recipients_creator_handle_evermore_accounts_handle_fk" FOREIGN KEY ("creator_handle") REFERENCES "public"."evermore_accounts"("handle") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "recipients" ADD CONSTRAINT "recipients_account_handle_evermore_accounts_handle_fk" FOREIGN KEY ("account_handle") REFERENCES "public"."evermore_accounts"("handle") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "redemption_history" ADD CONSTRAINT "redemption_history_gift_code_id_gift_codes_id_fk" FOREIGN KEY ("gift_code_id") REFERENCES "public"."gift_codes"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "redemption_history" ADD CONSTRAINT "redemption_history_gift_id_gifts_id_fk" FOREIGN KEY ("gift_id") REFERENCES "public"."gifts"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "redemption_history" ADD CONSTRAINT "redemption_history_account_handle_evermore_accounts_handle_fk" FOREIGN KEY ("account_handle") REFERENCES "public"."evermore_accounts"("handle") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "thank_you_letters" ADD CONSTRAINT "thank_you_letters_gift_id_gifts_id_fk" FOREIGN KEY ("gift_id") REFERENCES "public"."gifts"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "thank_you_letters" ADD CONSTRAINT "thank_you_letters_from_handle_evermore_accounts_handle_fk" FOREIGN KEY ("from_handle") REFERENCES "public"."evermore_accounts"("handle") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "thank_you_letters" ADD CONSTRAINT "thank_you_letters_to_handle_evermore_accounts_handle_fk" FOREIGN KEY ("to_handle") REFERENCES "public"."evermore_accounts"("handle") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "users" ADD CONSTRAINT "users_account_handle_evermore_accounts_handle_fk" FOREIGN KEY ("account_handle") REFERENCES "public"."evermore_accounts"("handle") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "idx_evermore_sessions_handle" ON "evermore_sessions" USING btree ("account_handle");--> statement-breakpoint
CREATE INDEX "idx_evermore_sessions_expires" ON "evermore_sessions" USING btree ("expires_at");--> statement-breakpoint
CREATE INDEX "idx_gift_codes_gift" ON "gift_codes" USING btree ("gift_id");--> statement-breakpoint
CREATE INDEX "idx_gift_codes_status" ON "gift_codes" USING btree ("status","code_type");--> statement-breakpoint
CREATE INDEX "idx_gift_codes_intended_handle" ON "gift_codes" USING btree ("intended_handle") WHERE "gift_codes"."intended_handle" IS NOT NULL;--> statement-breakpoint
CREATE INDEX "idx_gift_collections_account" ON "gift_collections" USING btree ("account_handle","kept_at");--> statement-breakpoint
CREATE INDEX "idx_gift_events_gift" ON "gift_events" USING btree ("gift_id","at");--> statement-breakpoint
CREATE INDEX "idx_gift_items_gift" ON "gift_items" USING btree ("gift_id","sort_order");--> statement-breakpoint
CREATE INDEX "idx_gifts_creator" ON "gifts" USING btree ("creator_handle","updated_at");--> statement-breakpoint
CREATE INDEX "idx_gifts_intended" ON "gifts" USING btree ("intended_recipient_handle") WHERE "gifts"."intended_recipient_handle" IS NOT NULL;--> statement-breakpoint
CREATE INDEX "idx_gifts_claimed" ON "gifts" USING btree ("claimed_recipient_handle") WHERE "gifts"."claimed_recipient_handle" IS NOT NULL;--> statement-breakpoint
CREATE INDEX "idx_gifts_status" ON "gifts" USING btree ("status");--> statement-breakpoint
CREATE INDEX "idx_legacy_gift_codes_type" ON "legacy_gift_codes" USING btree ("type");--> statement-breakpoint
CREATE INDEX "idx_letters_gift" ON "letters" USING btree ("gift_id");--> statement-breakpoint
CREATE INDEX "idx_letters_owner" ON "letters" USING btree ("owner_handle");--> statement-breakpoint
CREATE INDEX "idx_letters_recipient" ON "letters" USING btree ("recipient_handle") WHERE "letters"."recipient_handle" IS NOT NULL;--> statement-breakpoint
CREATE INDEX "idx_mailbox_gifts_recipient" ON "mailbox_gifts" USING btree ("recipient_handle","created_at");--> statement-breakpoint
CREATE INDEX "idx_mailbox_letters_recipient" ON "mailbox_letters" USING btree ("recipient_handle","created_at");--> statement-breakpoint
CREATE INDEX "idx_mailbox_dedupes_created" ON "mailbox_send_dedupes" USING btree ("created_at");--> statement-breakpoint
CREATE INDEX "idx_memories_gift" ON "memories" USING btree ("gift_id");--> statement-breakpoint
CREATE INDEX "idx_memories_owner" ON "memories" USING btree ("owner_handle");--> statement-breakpoint
CREATE INDEX "idx_memories_recipient" ON "memories" USING btree ("recipient_handle") WHERE "memories"."recipient_handle" IS NOT NULL;--> statement-breakpoint
CREATE INDEX "idx_owner_sessions_expires" ON "owner_sessions" USING btree ("expires_at");--> statement-breakpoint
CREATE INDEX "idx_owner_submissions_created" ON "owner_submissions" USING btree ("created_at");--> statement-breakpoint
CREATE INDEX "idx_rate_limit_bucket_time" ON "rate_limit_events" USING btree ("bucket_key","created_at");--> statement-breakpoint
CREATE INDEX "idx_recipients_creator" ON "recipients" USING btree ("creator_handle");--> statement-breakpoint
CREATE INDEX "idx_recipients_account" ON "recipients" USING btree ("account_handle") WHERE "recipients"."account_handle" IS NOT NULL;--> statement-breakpoint
CREATE UNIQUE INDEX "idx_recipients_creator_account_uniq" ON "recipients" USING btree ("creator_handle","account_handle") WHERE "recipients"."account_handle" IS NOT NULL;--> statement-breakpoint
CREATE INDEX "idx_redemption_history_gift" ON "redemption_history" USING btree ("gift_id","redeemed_at");--> statement-breakpoint
CREATE INDEX "idx_redemption_history_account" ON "redemption_history" USING btree ("account_handle","redeemed_at");--> statement-breakpoint
CREATE INDEX "idx_thank_you_to" ON "thank_you_letters" USING btree ("to_handle","created_at");