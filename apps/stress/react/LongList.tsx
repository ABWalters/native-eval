// The header with `End` above React Native's own virtual list. The rows' heights are known, so
// `getItemLayout` lets the list jump anywhere without measuring what is in between.
import { useRef, type ReactElement } from 'react';
import { FlatList, Pressable, Text, View } from 'react-native';

type Props<T> = {
  rows: T[];
  height: (row: T) => number;
  render: (row: T) => ReactElement;
};

export function LongList<T>({ rows, height, render }: Props<T>) {
  const list = useRef<FlatList<T>>(null);
  const offsets = useRef<number[]>(null);
  if (offsets.current === null) {
    let at = 0;
    offsets.current = rows.map((row) => (at += height(row)) - height(row));
  }
  return (
    <View style={{ flex: 1, backgroundColor: '#ffffff' }}>
      <View style={{ height: 56, paddingHorizontal: 8, justifyContent: 'center' }}>
        <Pressable
          onPress={() => list.current?.scrollToEnd({ animated: false })}
          style={{ width: 80, height: 40, backgroundColor: '#ff8800' }}
        >
          <Text>End</Text>
        </Pressable>
      </View>
      <FlatList
        ref={list}
        data={rows}
        keyExtractor={(_, index) => String(index)}
        getItemLayout={(_, index) => ({
          length: height(rows[index]),
          offset: offsets.current![index],
          index,
        })}
        renderItem={({ item }) => render(item)}
      />
    </View>
  );
}
