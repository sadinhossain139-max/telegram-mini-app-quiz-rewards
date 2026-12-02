import path from 'path';
import dotenv from 'dotenv';

dotenv.config();
dotenv.config({ path: path.resolve(__dirname, '../../.env') });

const nodeEnv = process.env.NODE_ENV || 'development';

export const env = {
  port: Number(process.env.PORT || 4000),
  nodeEnv,
  isProduction: nodeEnv === 'production',
  corsOrigin: process.env.CORS_ORIGIN || 'http://localhost:5173',
  botToken: process.env.BOT_TOKEN || '',
  initDataMaxAgeSeconds: Number(process.env.INIT_DATA_MAX_AGE_SECONDS ?? 86400),
  devMockUser: process.env.DEV_MOCK_USER === 'true' && nodeEnv !== 'production',
  devMockTelegramId: process.env.DEV_MOCK_TELEGRAM_ID || '123456789',
  devMockUsername: process.env.DEV_MOCK_USERNAME || 'dev_tester',
  devMockFirstName: process.env.DEV_MOCK_FIRST_NAME || 'Dev',
  adsgramCallbackSecret: process.env.ADSGRAM_CALLBACK_SECRET || '',
  adCooldownSeconds: Number(process.env.AD_COOLDOWN_SECONDS ?? 45),
  adminSecret: process.env.ADMIN_SECRET || 'change_me_admin_secret',
  telegramBotUsername: process.env.TELEGRAM_BOT_USERNAME || 'YourQuizBot',
  telegramAppShortName: process.env.TELEGRAM_APP_SHORT_NAME || 'app',
  pointsPerUsdt: Number(process.env.POINTS_PER_USDT ?? 1000),
  minWithdrawPoints: Number(process.env.MIN_WITHDRAW_POINTS ?? 2000),
};
