// 10,000 rows of mixed height.
import { Text, View } from 'react-native';
import { LongList } from './LongList';
import { data } from './generated';

type Row = { colour: string; title: string; body: string[]; height: number };
const line = { fontSize: 14, lineHeight: 18 };

export function List() {
  return (
    <LongList
      rows={data as Row[]}
      height={(row) => row.height}
      render={(row) => (
        <View style={{ height: row.height, flexDirection: 'row', paddingHorizontal: 8, paddingTop: 8 }}>
          <View style={{ width: 24, height: 24, marginRight: 8, backgroundColor: row.colour }} />
          <View>
            <Text numberOfLines={1} style={[line, { color: '#1a1a1a' }]}>{row.title}</Text>
            {row.body.map((text, i) => (
              <Text key={i} numberOfLines={1} style={[line, { color: '#737373' }]}>{text}</Text>
            ))}
          </View>
        </View>
      )}
    />
  );
}
