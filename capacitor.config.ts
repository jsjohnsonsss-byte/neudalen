import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'ru.neudalen.app',
  appName: 'UNERASED',
  webDir: 'dist',
  backgroundColor: '#06080D',
  android: {
    backgroundColor: '#06080D',
    allowMixedContent: false,
  },
  plugins: {
    StatusBar: {
      overlaysWebView: true,
      style: 'LIGHT',
      backgroundColor: '#06080D',
    },
  },
};

export default config;
