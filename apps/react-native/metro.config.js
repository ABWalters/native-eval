// The fixtures and tokens live in ../../spec, outside the app folder.
const path = require('node:path');
const { getDefaultConfig } = require('expo/metro-config');
const { withLinux } = require('@curiosity26/react-native-gtk4/metro-config');

const config = getDefaultConfig(__dirname);
config.watchFolders = [path.resolve(__dirname, '../../spec')];

// Expo modules without a Linux native side are swapped for the files in linux-shims/.
const shimmed = ['expo-clipboard', 'expo-font', 'expo-status-bar',
  'react-native-safe-area-context'];
const shimFile = (name) => `${name}.${name.endsWith('-context') ? 'tsx' : 'ts'}`;
const linux = withLinux(config);
const resolve = linux.resolver.resolveRequest;
linux.resolver.resolveRequest = (context, name, platform) =>
  platform === 'linux' && shimmed.includes(name)
    ? { type: 'sourceFile', filePath: path.join(__dirname, 'linux-shims', shimFile(name)) }
    : resolve(context, name, platform);

module.exports = linux;
