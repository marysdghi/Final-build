import { Pool } from 'pg';
import { isCloudSqlConfigured } from '../db/index.ts';
import { EvermoreGiftStore } from './giftStore';
import { isDeprecatedLegacyPasscode } from './giftSanitizers';
import { SupabasePostgresAdapter } from './postgresGiftAdapter';
import { GiftStorageAdapter, StorageHealth, StoreError } from './giftStorageAdapter';

export interface ResolvedGiftStorage {
  adapter: GiftStorageAdapter | null;
  localStore: EvermoreGiftStore | null;
  mode: 'postgres' | 'local_json' | 'unconfigured_production';
  provider: 'cloudsql' | 'postgres_url' | 'local_json' | 'unconfigured';
  startupWarning?: string;
  getHealth: () => Promise<StorageHealth>;
  requireAdapter: () => GiftStorageAdapter;
}

function isPostgresUrl(url: string): boolean {
  return /^postgres(ql)?:\/\//i.test(url);
}

function collectSecurityWarnings(env: NodeJS.ProcessEnv): string[] {
  const warnings: string[] = [];
  const ownerPass = (env.OWNER_ADMIN_PASSCODE || '').trim();
  const pepper = (env.GIFT_CODE_PEPPER || '').trim();
  const creatorHandles = (env.EVERMORE_CREATOR_HANDLES || '').trim();
  if (ownerPass) {
    if (isDeprecatedLegacyPasscode(ownerPass)) {
      warnings.push(
        'OWNER_ADMIN_PASSCODE is set to the deprecated legacy value and is blocked from authentication. Rotate it immediately in your environment secrets.'
      );
    } else if (ownerPass.length < 12) {
      warnings.push(
        'OWNER_ADMIN_PASSCODE is shorter than 12 characters. Use a strong randomly generated passcode.'
      );
    }
    if (pepper && ownerPass === pepper) {
      warnings.push(
        'OWNER_ADMIN_PASSCODE and GIFT_CODE_PEPPER must be distinct secrets; do not reuse the same value.'
      );
    }
  }
  if (!pepper) {
    warnings.push(
      'GIFT_CODE_PEPPER is not set. Configure a cryptographically random secret (>=32 characters) before issuing production gift codes.'
    );
  } else if (pepper.length < 32) {
    warnings.push(
      'GIFT_CODE_PEPPER is shorter than 32 characters. Use at least 32 random bytes for HMAC-SHA256 gift code hashing.'
    );
  }
  if (!creatorHandles) {
    warnings.push(
      'EVERMORE_CREATOR_HANDLES is not set. Creator allowlist mode is recommended once the creator handle is registered.'
    );
  }
  return warnings;
}

export function resolveGiftStorage(env: NodeJS.ProcessEnv = process.env): ResolvedGiftStorage {
  const explicitMode = (env.EVERMORE_STORAGE_MODE || '').trim().toLowerCase();
  const isProd = env.NODE_ENV === 'production';
  const warnings = collectSecurityWarnings(env);

  // Priority 1: Native Google Cloud SQL for PostgreSQL (discrete SQL_* vars via Unix socket)
  if (isCloudSqlConfigured(env) && explicitMode !== 'local_json') {
    const cloudSqlPool = new Pool({
      host: env['SQL_HOST'],
      user: env['SQL_USER'],
      password: env['SQL_PASSWORD'],
      database: env['SQL_DB_NAME'],
      max: 10,
      idleTimeoutMillis: 30_000,
      connectionTimeoutMillis: 15_000,
    });
    cloudSqlPool.on('error', (err) => {
      console.error('Unexpected error on idle Cloud SQL pool client:', err);
    });
    const adapter = new SupabasePostgresAdapter({
      pool: cloudSqlPool,
      ownsPool: true,
      creatorHandlesEnv: env.EVERMORE_CREATOR_HANDLES,
      ownerPasscodeEnv: env.OWNER_ADMIN_PASSCODE,
      codePepperEnv: env.GIFT_CODE_PEPPER,
    });
    return {
      adapter,
      localStore: null,
      mode: 'postgres',
      provider: 'cloudsql',
      startupWarning: warnings.length > 0 ? warnings.join(' ') : undefined,
      getHealth: () => adapter.healthCheck(),
      requireAdapter: () => adapter,
    };
  }

  // Priority 2: External PostgreSQL connection URI (standalone / Supabase deployments)
  const dbUrl = (env.SUPABASE_DB_URL || env.DATABASE_URL || '').trim();
  if (dbUrl && explicitMode !== 'local_json') {
    if (!isPostgresUrl(dbUrl)) {
      const urlWarning =
        'SUPABASE_DB_URL / DATABASE_URL must be a postgres:// or postgresql:// connection string (not an HTTPS API URL). Gift persistence is disabled until fixed.';
      const combined = [...warnings, urlWarning].join(' ');
      return {
        adapter: null,
        localStore: null,
        mode: 'unconfigured_production',
        provider: 'unconfigured',
        startupWarning: combined,
        getHealth: async () => ({
          ok: false,
          mode: 'unconfigured_production',
          connected: false,
          detail: urlWarning,
        }),
        requireAdapter: () => {
          throw new StoreError(503, 'invalid_db_url', urlWarning);
        },
      };
    }

    const adapter = new SupabasePostgresAdapter({
      connectionString: dbUrl,
      creatorHandlesEnv: env.EVERMORE_CREATOR_HANDLES,
      ownerPasscodeEnv: env.OWNER_ADMIN_PASSCODE,
      codePepperEnv: env.GIFT_CODE_PEPPER,
    });
    return {
      adapter,
      localStore: null,
      mode: 'postgres',
      provider: 'postgres_url',
      startupWarning: warnings.length > 0 ? warnings.join(' ') : undefined,
      getHealth: () => adapter.healthCheck(),
      requireAdapter: () => adapter,
    };
  }

  if (isProd && explicitMode !== 'local_json') {
    const dbWarning =
      'Cloud SQL (SQL_HOST, SQL_USER, SQL_PASSWORD, SQL_DB_NAME) or PostgreSQL connection URL is not configured in production. Gift persistence is disabled (no ephemeral JSON fallback).';
    const combined = [...warnings, dbWarning].join(' ');
    return {
      adapter: null,
      localStore: null,
      mode: 'unconfigured_production',
      provider: 'unconfigured',
      startupWarning: combined,
      getHealth: async () => ({
        ok: false,
        mode: 'unconfigured_production',
        connected: false,
        detail: dbWarning,
      }),
      requireAdapter: () => {
        throw new StoreError(
          503,
          'db_not_configured',
          'Persistent gift database is not configured on this server yet.'
        );
      },
    };
  }

  const localStore = new EvermoreGiftStore({
    dataDir: env.EVERMORE_DATA_DIR,
    creatorHandlesEnv: env.EVERMORE_CREATOR_HANDLES,
    ownerPasscodeEnv: env.OWNER_ADMIN_PASSCODE,
    codePepperEnv: env.GIFT_CODE_PEPPER,
  });
  return {
    adapter: localStore,
    localStore,
    mode: 'local_json',
    provider: 'local_json',
    startupWarning: warnings.length > 0 ? warnings.join(' ') : undefined,
    getHealth: () => localStore.healthCheck(),
    requireAdapter: () => localStore,
  };
}
