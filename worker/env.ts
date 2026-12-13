export interface Env {
  DB: D1Database;
  APP_ENV: string;
  TELEGRAM_BOT_TOKEN: string;
  TELEGRAM_BOT_USERNAME: string;
  APP_BASE_URL: string;
  TELEGRAM_WEBHOOK_SECRET: string;
  CORS_ALLOWED_ORIGINS: string;
}
