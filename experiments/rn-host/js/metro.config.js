// Bundles a staged app with this package's React Native. Modules that need their own native code
// are replaced by the files in shims/; the app's source is not edited.
const path = require('path');
const host = process.env.RNHOST_DIR;
const need = (name) => require(require.resolve(name, { paths: [host] }));
const { getDefaultConfig, mergeConfig } = need('@react-native/metro-config');

const shims = {
  'expo-font': 'expo-font.js',
  'expo-status-bar': 'expo-status-bar.js',
  'react-native-safe-area-context': 'safe-area.js',
  'expo-clipboard': 'expo-clipboard.js',
  'lucide-react-native': 'icons.js',
};

module.exports = mergeConfig(getDefaultConfig(__dirname), {
  watchFolders: [path.join(host, 'node_modules')],
  resolver: {
    nodeModulesPaths: [path.join(host, 'node_modules')],
    resolveRequest: (context, name, platform) => {
      const shim = shims[name] ?? (name.startsWith('@expo-google-fonts/') ? 'font.js' : null);
      if (shim) return { type: 'sourceFile', filePath: path.join(__dirname, 'shims', shim) };
      return context.resolveRequest(context, name, platform);
    },
  },
});
