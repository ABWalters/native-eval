// 30 rows that change 30 times a second, under a text field and a button.
import { memo, useEffect, useState } from 'react';
import { Pressable, Text, TextInput, View } from 'react-native';
import { data } from './generated';

// Read when used: the other scenarios' builds hold other data.
const rowNames = () => (data as { rows: { name: string }[] }).rows.map((row) => row.name);
const text = { fontSize: 14, lineHeight: 20 };

const Row = memo(function Row({ name, value }: { name: string; value: number }) {
  return (
    <View style={{ height: 22, paddingHorizontal: 12, flexDirection: 'row', justifyContent: 'space-between' }}>
      <Text style={[text, { color: '#1a1a1a' }]}>{name}</Text>
      <Text style={[text, { color: '#737373' }]}>{value}</Text>
    </View>
  );
});

function Rows() {
  const [names] = useState(rowNames);
  const [values, setValues] = useState(() => names.map(() => 0));
  useEffect(() => {
    const start = Date.now();
    let tick = 0;
    let timer: ReturnType<typeof setTimeout>;
    // A chain of timeouts: the custom hosts' JavaScript engine has no `setInterval`.
    const step = () => {
      const due = Math.floor(((Date.now() - start) * 30) / 1000);
      timer = setTimeout(step, 8);
      if (due === tick) return;
      const from = tick;
      tick = due;
      setValues((old) => {
        const next = old.slice();
        for (let t = from + 1; t <= due; t++) {
          for (let k = 0; k < 10; k++) next[(t * 7 + k * 3) % 30] = t;
        }
        return next;
      });
    };
    step();
    return () => clearTimeout(timer);
  }, []);
  return names.map((name, i) => <Row key={i} name={name} value={values[i]} />);
}

const bar = { paddingHorizontal: 12, justifyContent: 'center' } as const;

export function Busy() {
  const [field, setField] = useState('');
  const [taps, setTaps] = useState(0);
  const length = [...field].length;
  return (
    <View style={{ flex: 1, backgroundColor: '#ffffff' }}>
      <TextInput
        value={field}
        onChangeText={setField}
        style={{ height: 56, paddingHorizontal: 12, backgroundColor: '#ffee88', fontSize: 14 }}
      />
      <View style={[bar, { height: 40, backgroundColor: length % 2 ? '#004488' : '#884400' }]}>
        <Text style={[text, { color: '#ffffff' }]}>len {length}</Text>
      </View>
      <Pressable
        onPress={() => setTaps((n) => n + 1)}
        style={[bar, { height: 56, backgroundColor: taps % 2 ? '#00aa44' : '#0088ff' }]}
      >
        <Text style={[text, { color: '#ffffff' }]}>taps {taps}</Text>
      </Pressable>
      <Rows />
    </View>
  );
}
