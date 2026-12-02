import type {CapacitorConfig} from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.ryuxy.app',
  appName: 'Ryuxy',
  webDir: 'dist',
  server: {
    androidScheme: 'https',
  },
  android: {
    allowMixedContent: true,
    backgroundColor: '#090A0F',
  },
  plugins: {
    FirebaseAuthentication: {
      skipNativeAuth: false,
      providers: ['google.com'],
      useCredentialManager: false,
      google: {
        serverClientId:
          '328453539320-mh717v6o5sj5fcj2n91dd3m755p6nrhn.apps.googleusercontent.com',
      },
    },
    StatusBar: {
      overlaysWebView: false,
      style: 'DARK',
      backgroundColor: '#090A0F',
    },
  } as CapacitorConfig['plugins'],
};

export default config;
