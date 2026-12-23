// The GTK port implements React Native's core Clipboard module.
import { Clipboard } from 'react-native';

export async function setStringAsync(text: string): Promise<boolean> {
  Clipboard.setString(text);
  return true;
}
