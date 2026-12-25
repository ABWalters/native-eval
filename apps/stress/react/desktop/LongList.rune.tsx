// The custom hosts have no `FlatList`. `rune-embed` also reports no scrolling to React, so a list
// cannot be windowed by hand: every row is in the tree, and Rune scrolls it.
import { Fragment, useEffect, useMemo, useRef, useState, type ReactElement } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { send } from '../../react-desktop/renderer/stdio.ts';

type Props<T> = { rows: T[]; height: (row: T) => number; render: (row: T) => ReactElement };

export function LongList<T>({ rows, render }: Props<T>) {
  const last = useRef<{ id: number }>(null);
  const [jumps, setJumps] = useState(0);
  const [sent, setSent] = useState(0);
  const items = useMemo(
    // Only the last row has a wrapper view, to be scrolled to: `rune-embed` takes at most 100,000
    // nodes, and a diff line has four.
    () =>
      rows.map((row, i) =>
        i < rows.length - 1 ? (
          <Fragment key={i}>{render(row)}</Fragment>
        ) : (
          <View key={i} ref={last as never}>{render(row)}</View>
        ),
      ),
    [rows],
  );
  // Jump to end does not work: `rune-embed` accepts this command and the list does not move, with
  // or without a later tree. The label counts the presses that reached React.
  useEffect(() => {
    if (jumps === 0) return;
    send({ cmd: 'scroll_into_view', id: last.current?.id });
    setTimeout(() => setSent(jumps), 16);
  }, [jumps]);
  return (
    <View style={{ flex: 1, backgroundColor: '#ffffff' }}>
      <View style={{ height: 56, paddingHorizontal: 8, justifyContent: 'center' }}>
        <Pressable
          onPress={() => setJumps(jumps + 1)}
          style={{ width: 80, height: 40, backgroundColor: '#ff8800' }}
        >
          <Text>End {sent}</Text>
        </Pressable>
      </View>
      <ScrollView>
        {items}
      </ScrollView>
    </View>
  );
}
