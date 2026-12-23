import { Platform } from 'react-native';
import { useState } from 'react';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { useFonts } from 'expo-font';
import { Inter_400Regular } from '@expo-google-fonts/inter/400Regular';
import { Inter_500Medium } from '@expo-google-fonts/inter/500Medium';
import { Inter_600SemiBold } from '@expo-google-fonts/inter/600SemiBold';
import { Inter_700Bold } from '@expo-google-fonts/inter/700Bold';
import { JetBrainsMono_400Regular } from '@expo-google-fonts/jetbrains-mono/400Regular';
import { JetBrainsMono_500Medium } from '@expo-google-fonts/jetbrains-mono/500Medium';
import { InboxScreen } from './src/screens/InboxScreen';
import { DiffScreen } from './src/screens/DiffScreen';
import { findPull, pulls, type PullRequest } from './src/data';
import { initialReview, type ReviewState } from './src/review-state';

// Test switch: `/?inbox=empty` starts with no open PRs. Not shown in the UI.
function emptySwitchOn(): boolean {
  if (Platform.OS !== 'web' || typeof window === 'undefined') return false;
  return new URLSearchParams(window.location.search).get('inbox') === 'empty';
}

export default function App() {
  const [fontsOk] = useFonts({
    Inter_400Regular,
    Inter_500Medium,
    Inter_600SemiBold,
    Inter_700Bold,
    JetBrainsMono_400Regular,
    JetBrainsMono_500Medium,
  });
  const [inbox] = useState<PullRequest[]>(() => (emptySwitchOn() ? [] : pulls));
  // Review state per PR number. It lives here, so it survives going back to the inbox.
  const [reviews, setReviews] = useState<Record<number, ReviewState>>(() =>
    Object.fromEntries(pulls.map((p) => [p.number, initialReview(p)])),
  );
  const [openNumber, setOpenNumber] = useState<number | null>(null);
  if (!fontsOk) return null;

  const open = openNumber === null ? undefined : findPull(openNumber);

  return (
    <SafeAreaProvider>
      <StatusBar style="dark" />
      {open ? (
        <DiffScreen
          key={open.number}
          pr={open}
          review={reviews[open.number]}
          update={(f) =>
            setReviews((cur) => ({ ...cur, [open.number]: f(cur[open.number]) }))
          }
          onBack={() => setOpenNumber(null)}
        />
      ) : (
        <InboxScreen pulls={inbox} onOpen={setOpenNumber} />
      )}
    </SafeAreaProvider>
  );
}
