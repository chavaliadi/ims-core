import { z } from 'zod';

const boolStringSchema = z
  .enum(['true', 'false'])
  .transform((value) => value === 'true');

const envSchema = z
  .object({
    NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
    PORT: z.coerce.number().int().min(1).max(65535).default(4000),
    WEB_ORIGIN: z.url(),
    DATABASE_URL: z.string().min(1),
    MIGRATION_DATABASE_URL: z.string().min(1).optional(),
    TEST_DATABASE_URL: z.string().min(1).optional(),
    TEST_MIGRATION_DATABASE_URL: z.string().min(1).optional(),
    SESSION_SECRET: z.string().min(32, 'SESSION_SECRET must be at least 32 characters'),
    SESSION_IDLE_MINUTES: z.coerce.number().int().min(5).max(10080).default(480),
    TRUST_PROXY: boolStringSchema.default(false),
    AUTH_DEV_LOGIN: boolStringSchema.default(false),
    OIDC_ISSUER_URL: z.string().optional(),
    OIDC_CLIENT_ID: z.string().optional(),
    OIDC_CLIENT_SECRET: z.string().optional(),
    OIDC_REDIRECT_URI: z.string().optional(),
    STORAGE_LOCAL_DIR: z.string().min(1).default('./storage'),
    MAX_UPLOAD_MB: z.coerce.number().int().min(1).max(100).default(25),
    LOG_LEVEL: z
      .enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent'])
      .default('info'),
  })
  .superRefine((cfg, ctx) => {
    if (cfg.NODE_ENV === 'production' && cfg.AUTH_DEV_LOGIN) {
      ctx.addIssue({
        code: 'custom',
        path: ['AUTH_DEV_LOGIN'],
        message: 'AUTH_DEV_LOGIN must not be enabled when NODE_ENV=production',
      });
    }

    if (!cfg.AUTH_DEV_LOGIN) {
      if (!cfg.OIDC_ISSUER_URL) {
        ctx.addIssue({
          code: 'custom',
          path: ['OIDC_ISSUER_URL'],
          message: 'OIDC_ISSUER_URL is required when AUTH_DEV_LOGIN=false',
        });
      }
      if (!cfg.OIDC_CLIENT_ID) {
        ctx.addIssue({
          code: 'custom',
          path: ['OIDC_CLIENT_ID'],
          message: 'OIDC_CLIENT_ID is required when AUTH_DEV_LOGIN=false',
        });
      }
      if (!cfg.OIDC_CLIENT_SECRET) {
        ctx.addIssue({
          code: 'custom',
          path: ['OIDC_CLIENT_SECRET'],
          message: 'OIDC_CLIENT_SECRET is required when AUTH_DEV_LOGIN=false',
        });
      }
      if (!cfg.OIDC_REDIRECT_URI) {
        ctx.addIssue({
          code: 'custom',
          path: ['OIDC_REDIRECT_URI'],
          message: 'OIDC_REDIRECT_URI is required when AUTH_DEV_LOGIN=false',
        });
      }
    }
  });

export type AppEnv = z.infer<typeof envSchema>;

export function parseEnv(raw: NodeJS.ProcessEnv): AppEnv {
  const result = envSchema.safeParse(raw);
  if (!result.success) {
    const summary = result.error.issues
      .map((issue) => `${issue.path.join('.') || 'env'}: ${issue.message}`)
      .join('; ');
    throw new Error(`Invalid environment configuration: ${summary}`);
  }
  return result.data;
}

export function loadEnv(): AppEnv {
  return parseEnv(process.env);
}
