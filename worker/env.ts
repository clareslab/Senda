export interface Env {
  DB: D1Database;
  TELEGRAM_BOT_TOKEN: string;
  TELEGRAM_BOT_USERNAME: string;
  APP_BASE_URL: string;
  TELEGRAM_WEBHOOK_SECRET: string;
  TELEGRAM_AUTH_MAX_AGE_SECONDS?: string;
  CORS_ALLOWED_ORIGINS?: string;
}
