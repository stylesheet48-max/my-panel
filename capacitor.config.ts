import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.mypanel.app',
  appName: 'MY PANEL',
  webDir: 'dist/public',
  server: {
    androidScheme: 'http',
    cleartext: true,
  },
  android: {
    allowMixedContent: true,
    backgroundColor: '#ffd6ec',
  },
};

export default config;
