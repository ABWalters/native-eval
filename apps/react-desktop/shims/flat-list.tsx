// `FlatList` over the host's own virtual list. The host scrolls natively and says which rows it
// needs; React renders only those. It needs every row's height up front: give `getItemLayout`, or
// rows are taken to be `ESTIMATE` tall. No header, footer, sections or horizontal lists.
import { useEffect, useImperativeHandle, useMemo, useRef, useState } from "react";
import type { ReactElement, Ref } from "react";
import { send } from "../renderer/stdio.ts";

const ESTIMATE = 44;

type Props<T> = {
  data: readonly T[];
  renderItem: (info: { item: T; index: number }) => ReactElement;
  keyExtractor?: (item: T, index: number) => string;
  getItemLayout?: (data: readonly T[], index: number) => { length: number; offset: number };
  initialNumToRender?: number;
  onEndReached?: () => void;
  style?: unknown;
  ref?: Ref<unknown>;
};

export function FlatList<T>(props: Props<T>) {
  const { data, renderItem, keyExtractor, getItemLayout, onEndReached, ref, style } = props;
  const size = props.initialNumToRender ?? 20;
  const [range, setRange] = useState({ first: 0, last: size });
  const [jump, setJump] = useState<{ y: number } | { end: true } | null>(null);
  const node = useRef<{ id: number }>(null);
  // Where each row starts, and last of all where the content ends.
  const offsets = useMemo(() => {
    const found = [0];
    for (let i = 0; i < data.length; i++) {
      found.push(found[i] + (getItemLayout?.(data, i).length ?? ESTIMATE));
    }
    return found;
  }, [data]);
  const heights = useMemo(() => offsets.slice(1).map((end, i) => end - offsets[i]), [offsets]);

  useImperativeHandle(ref, () => {
    // Render the rows with the jump, so that they are there when the host arrives.
    const toIndex = (index: number) => {
      const at = Math.max(0, Math.min(index, data.length - 1));
      setRange({ first: Math.max(0, at - size), last: at + size });
      setJump({ y: offsets[at] });
    };
    return {
      scrollToIndex: ({ index }: { index: number }) => toIndex(index),
      scrollToOffset: ({ offset }: { offset: number }) => setJump({ y: offset }),
      scrollToEnd: () => {
        setRange({ first: Math.max(0, data.length - size), last: data.length });
        setJump({ end: true });
      },
    };
  }, [data, offsets, size]);
  // After the commit, and so after the tree with the rows has left.
  useEffect(() => {
    if (jump) send({ cmd: "scroll_to", id: node.current?.id, ...jump });
  }, [jump]);

  const first = Math.min(range.first, Math.max(0, data.length - 1));
  const last = Math.min(range.last, data.length);
  useEffect(() => {
    if (last === data.length && data.length > 0) onEndReached?.();
  }, [last, data.length]);
  const List = "List" as unknown as (p: Record<string, unknown>) => ReactElement;
  const View = "View" as unknown as (p: { children: ReactElement }) => ReactElement;
  return (
    <List
      ref={node}
      style={style}
      heights={heights}
      first={first}
      onRange={(a: number, b: number) => setRange({ first: a, last: b })}
    >
      {data.slice(first, last).map((item, i) => (
        <View key={keyExtractor?.(item, first + i) ?? first + i}>
          {renderItem({ item, index: first + i })}
        </View>
      ))}
    </List>
  );
}
