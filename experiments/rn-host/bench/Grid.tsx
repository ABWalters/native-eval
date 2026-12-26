// The redraw benchmark's screen: a grid of small labelled boxes, of which one changes colour.
import { memo, useEffect, useState } from 'react';
import { Text, View } from 'react-native';
import { count, part } from './generated';

const COLUMNS = 100;
// The item that changes: in the first row, so on screen at every size.
const CHANGED = 42;
// An odd number, so that the screen ends with the item lit, for the pixel comparison.
const CHANGES = 61;

const Cell = memo(function Cell({ i, on }: { i: number; on: boolean }) {
  const lit = on && part === 'box';
  const inked = on && part === 'text';
  return (
    <View style={{ width: 16, height: 10, backgroundColor: lit ? '#ffcc00' : '#dde3ea' }}>
      <Text style={{ fontSize: 8, lineHeight: 10, color: inked ? '#d00000' : '#1a1a1a' }}>
        {i % 100}
      </Text>
    </View>
  );
});

const Row = memo(function Row({ from, on }: { from: number; on: number }) {
  const cells = [];
  for (let i = from; i < Math.min(from + COLUMNS, count); i++) {
    cells.push(<Cell key={i} i={i} on={i === on} />);
  }
  return <View style={{ flexDirection: 'row', height: 10 }}>{cells}</View>;
});

export function Grid() {
  const [on, setOn] = useState(false);
  useEffect(() => {
    // A chain of timeouts: the custom hosts' JavaScript engine has no `setInterval`.
    let timer: ReturnType<typeof setTimeout>;
    let done = 0;
    const step = () => {
      setOn((v) => !v);
      if (++done < CHANGES) timer = setTimeout(step, 100);
    };
    // Time to mount and draw the grid before the first change.
    timer = setTimeout(step, 3000);
    return () => clearTimeout(timer);
  }, []);
  const rows = [];
  for (let from = 0; from < count; from += COLUMNS) {
    const here = on && CHANGED >= from && CHANGED < from + COLUMNS;
    rows.push(<Row key={from} from={from} on={here ? CHANGED : -1} />);
  }
  return <View style={{ flex: 1, backgroundColor: '#ffffff' }}>{rows}</View>;
}
