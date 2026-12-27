// The screen bench/input.py drives: a single-line and a multi-line controlled TextInput, buttons
// that act on them from JavaScript, and one that puts what React saw on the clipboard.
import * as Clipboard from 'expo-clipboard';
import { useRef, useState } from 'react';
import { Pressable, Text, TextInput, View } from 'react-native';

export function Input() {
  const [line, setLine] = useState('');
  const [note, setNote] = useState('');
  const events = useRef<string[]>([]);
  const changes = useRef(0);
  const [secret, setSecret] = useState('');
  const [capped, setCapped] = useState('');
  const [turned, setTurned] = useState('');
  const [tall, setTall] = useState(false);
  const [locked, setLocked] = useState(false);
  const lineRef = useRef<TextInput>(null);
  const noteRef = useRef<TextInput>(null);
  const button = (label: string, top: number, onPress: () => void) => (
    <Pressable onPress={onPress} style={{ position: 'absolute', left: 20, top, height: 30 }}>
      <Text style={{ fontSize: 16, color: '#1d4ed8' }}>{label}</Text>
    </Pressable>
  );
  const field = { position: 'absolute', left: 20, width: 350, fontSize: 16, padding: 8,
    color: '#111111', backgroundColor: '#e5e7eb' } as const;
  return (
    <View style={{ flex: 1, backgroundColor: '#ffffff' }}>
      <TextInput
        ref={lineRef}
        value={line}
        onChangeText={(text) => { changes.current++; setLine(text); }}
        onFocus={() => events.current.push('focus line')}
        onBlur={() => events.current.push('blur line')}
        style={[field, { top: 40, height: 36 }]}
      />
      <TextInput
        ref={noteRef}
        multiline
        value={note}
        // '#' is refused, so React puts the old value back.
        onChangeText={(text) => { changes.current++; setNote(text.replace(/#/g, '')); }}
        onFocus={() => events.current.push('focus note')}
        onBlur={() => events.current.push('blur note')}
        placeholder="Note"
        style={[field, { top: 100, height: 140 }]}
      />
      {button('focus', 260, () => noteRef.current?.focus())}
      {button('blur', 300, () => noteRef.current?.blur())}
      {button('clear', 340, () => setNote(''))}
      {button('focus line', 420, () => lineRef.current?.focus())}
      <TextInput
        autoFocus
        secureTextEntry
        value={secret}
        onChangeText={setSecret}
        onSubmitEditing={() => events.current.push('submit secret')}
        onBlur={() => events.current.push('blur secret')}
        style={[field, { top: 460, height: 36 }]}
      />
      <TextInput
        maxLength={5}
        value={capped}
        onChangeText={setCapped}
        submitBehavior="submit"
        onSubmitEditing={() => events.current.push('submit capped')}
        style={[field, { top: 510, height: 36 }]}
      />
      <TextInput
        multiline={tall}
        editable={!locked}
        value={turned}
        onChangeText={setTurned}
        onBlur={() => events.current.push('blur turned')}
        style={[field, { top: 560, height: 60 }]}
      />
      {button('tall', 640, () => setTall(true))}
      {button('lock', 680, () => setLocked((was) => !was))}
      {button('report', 380, () => void Clipboard.setStringAsync(
        JSON.stringify(
        { line, note, secret, capped, turned, changes: changes.current, events: events.current })))}
    </View>
  );
}
