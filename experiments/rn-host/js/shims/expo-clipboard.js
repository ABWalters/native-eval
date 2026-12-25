import { TurboModuleRegistry } from 'react-native';

const clipboard = TurboModuleRegistry.getEnforcing('RNHostClipboard');
export async function setStringAsync(text) {
  clipboard.setString(text);
  return true;
}
