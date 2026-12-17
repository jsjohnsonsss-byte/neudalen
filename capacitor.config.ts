import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'ru.neudalen.app',
  appName: 'НЕ УДАЛЁН',
  webDir: 'dist',
  android: {
    allowMixedContent: false,
    backgroundColor: '#0B0E14',
  },
  server: {
    androidScheme: 'https',
  },
};

export default config;
