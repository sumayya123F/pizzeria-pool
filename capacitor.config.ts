import type { CapacitorConfig } from '@capacitor/cli';

// The Pizzeria Pool iPhone app. `appId` is the app's Bundle ID on the App Store:
// it must match the one you register in App Store Connect and can't change after release.
const config: CapacitorConfig = {
  appId: 'com.pizzeriapool.game',
  appName: 'Pizzeria Pool',
  // the game-only build (`npm run build:app`)
  webDir: 'dist-app',
  backgroundColor: '#FFF4E0',
  ios: {
    contentInset: 'never',
    backgroundColor: '#FFF4E0',
  },
};

export default config;
