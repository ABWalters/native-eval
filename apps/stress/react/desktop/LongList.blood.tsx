// The custom hosts have no `FlatList`, so this is one by hand: the host reports the wheel, React
// keeps the scroll position, and only the rows near the viewport are in the tree.
import { useEffect, useMemo, useState, type ReactElement } from 'react';
import { Pressable, Text, View } from 'react-native';

type Props<T> = { rows: T[]; height: (row: T) => number; render: (row: T) => ReactElement };

const VIEW = 788; // the window below the header

export function LongList<T>({ rows, height, render }: Props<T>) {
  const tops = useMemo(() => {
    let at = 0;
    return [...rows.map((row) => (at += height(row)) - height(row)), at];
  }, [rows]);
  const end = tops[rows.length] - VIEW;
  const [offset, setOffset] = useState(0);
  useEffect(() => {
    (globalThis as { onWheel?: (dy: number) => void }).onWheel = (dy) =>
      setOffset((old) => Math.max(0, Math.min(end, old + dy)));
  }, [end]);

  let low = 0;
  let high = rows.length - 1;
  while (low < high) {
    const middle = (low + high + 1) >> 1;
    if (tops[middle] <= offset) low = middle;
    else high = middle - 1;
  }
  let last = low;
  while (last < rows.length && tops[last] < offset + VIEW) last++;

  return (
    <View style={{ flex: 1, backgroundColor: '#ffffff' }}>
      <View style={{ height: 56, paddingHorizontal: 8, justifyContent: 'center' }}>
        <Pressable
          onPress={() => setOffset(end)}
          style={{ width: 80, height: 40, backgroundColor: '#ff8800' }}
        >
          <Text>End</Text>
        </Pressable>
      </View>
      <View style={{ flex: 1, overflow: 'hidden' }}>
        <View style={{ position: 'absolute', left: 0, right: 0, top: tops[low] - offset }}>
          {rows.slice(low, last).map((row, i) => (
            <View key={low + i}>{render(row)}</View>
          ))}
        </View>
      </View>
    </View>
  );
}
