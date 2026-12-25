// The template's config, plus the same module stand-ins the GTK build uses (../linux-shims).
const path = require('path');
const { makeMetroConfig } = require('@react-native-gpui/core/metro.config');

const app = path.resolve(__dirname, '..');
const config = makeMetroConfig({ projectRoot: app });
config.watchFolders.push(path.resolve(app, '../../spec'));

const shimmed = {
  'expo-clipboard': 'expo-clipboard.ts',
  'expo-font': 'expo-font.ts',
  'expo-status-bar': 'expo-status-bar.ts',
  'react-native-safe-area-context': 'react-native-safe-area-context.tsx',
};
const resolve = config.resolver.resolveRequest;
config.resolver.resolveRequest = (context, name, platform) =>
  name in shimmed
    ? { type: 'sourceFile', filePath: path.join(app, 'linux-shims', shimmed[name]) }
    : resolve(context, name, platform);

module.exports = config;
