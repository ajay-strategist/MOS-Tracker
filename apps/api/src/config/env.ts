import dotenv from 'dotenv';
import { z } from 'zod';

dotenv.config();

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().default(4000),
  CORS_ORIGIN: z.string().default('http://localhost:3000'),
  DATABASE_URL: z.string().min(1),
  JWT_SECRET: z.string().min(32, 'JWT_SECRET must be at least 32 characters'),
  JWT_EXPIRES_IN: z.string().default('8h'),
  COOKIE_SECURE: z
    .string()
    .optional()
    .transform((v) => v === 'true'),
  FLOWDESK_MODE: z.enum(['mock', 'http', 'supabase_public']).default('mock'),
  FLOWDESK_API_BASE_URL: z.string().optional(),
  FLOWDESK_API_KEY: z.string().optional(),
  GOOGLE_SHEETS_MODE: z.enum(['mock', 'live', 'apps_script']).default('mock'),
  GOOGLE_SHEETS_SPREADSHEET_ID: z.string().optional(),
  GOOGLE_SHEETS_TAB_NAME: z.string().default('FinalExamMarks'),
  GOOGLE_SERVICE_ACCOUNT_EMAIL: z.string().optional(),
  GOOGLE_SERVICE_ACCOUNT_PRIVATE_KEY: z.string().optional(),
  GOOGLE_APPS_SCRIPT_URL: z.string().url().optional(),
  GOOGLE_APPS_SCRIPT_SECRET: z.string().optional(),
  WORKER_POLL_INTERVAL_MS: z.coerce.number().default(5000),
  OUTBOX_MAX_RETRIES: z.coerce.number().default(5),
  WORKER_CRON_SECRET: z.string().min(16).optional()
});

export type AppEnv = z.infer<typeof envSchema>;

let cachedEnv: AppEnv | null = null;

export function getEnv(): AppEnv {
  if (!cachedEnv) {
    cachedEnv = envSchema.parse(process.env);
  }
  return cachedEnv;
}

export function resetEnvForTests(): void {
  cachedEnv = null;
}
