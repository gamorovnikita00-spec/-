// Настройки мобильного приложения (Capacitor). Сборка web-версии лежит в dist/.
import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.emberdepths.game',
  appName: 'Pixel Knight',
  webDir: 'dist',
};

export default config;
