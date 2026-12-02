import { app } from './app';
import { env } from './config/env';

app.listen(env.port, () => {
  console.log(`Backend listening on http://localhost:${env.port}`);
  if (env.devMockUser) {
    console.log(
      `[DEV] DEV_MOCK_USER is enabled (mock telegramId=${env.devMockTelegramId}, username=${env.devMockUsername})`
    );
  }
});
