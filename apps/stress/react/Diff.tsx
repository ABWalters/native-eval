// 20,000 syntax-coloured lines.
import { Platform, Text, View, type TextStyle } from 'react-native';
import { LongList } from './LongList';
import { data } from './generated';

type Line = { i: number; colour: string; kind: string; spans: [string, string][] };

const ink: Record<string, string> = {
  kw: '#7c3aed', str: '#4f6f58', num: '#737373', com: '#a3a3a3', '': '#1a1a1a',
};
const fill: Record<string, string> = { add: '#e6f5e6', del: '#fbe9e9', ctx: '#ffffff' };
const code = { fontFamily: 'JetBrainsMono_400Regular', fontSize: 12, lineHeight: 19 };
// On the web a one-line `Text` collapses leading spaces, which native `Text` keeps.
const spaces = Platform.OS === 'web' ? ({ whiteSpace: 'pre' } as TextStyle) : null;

export function Diff() {
  return (
    <LongList
      rows={data as Line[]}
      height={() => 19}
      render={(row) => (
        <View style={{ height: 19, flexDirection: 'row', backgroundColor: fill[row.kind] }}>
          <View style={{ width: 6, height: 19, backgroundColor: row.colour }} />
          <Text style={[code, { width: 44, color: '#a3a3a3', textAlign: 'right', marginRight: 8 }]}>
            {row.i + 1}
          </Text>
          {/* The outer colour is for hosts that draw one colour per text. */}
          <Text numberOfLines={1} style={[code, spaces, { color: ink[''] }]}>
            {row.spans.map(([kind, text], i) => (
              <Text key={i} style={{ color: ink[kind] }}>{text}</Text>
            ))}
          </Text>
        </View>
      )}
    />
  );
}
