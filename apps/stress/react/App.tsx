// The three stress screens of spec/stress.md in React Native. `generated.ts` (written by the
// staging step) says which one and holds its data.
import { useFonts } from 'expo-font';
import { JetBrainsMono_400Regular } from '@expo-google-fonts/jetbrains-mono/400Regular';
import { Busy } from './Busy';
import { Diff } from './Diff';
import { List } from './List';
import { scenario } from './generated';

export default function App() {
  const [ready] = useFonts({ JetBrainsMono_400Regular });
  if (!ready) return null;
  if (scenario === 'list') return <List />;
  if (scenario === 'diff') return <Diff />;
  return <Busy />;
}
