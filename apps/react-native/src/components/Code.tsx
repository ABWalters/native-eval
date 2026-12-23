import { Text } from 'react-native';
import { tokenize, type TokenKind } from '../highlight';
import { c, font } from '../theme';

const COLOR: Record<TokenKind, string> = {
  keyword: c.accent,
  string: c.syntaxString,
  number: c.muted,
  comment: c.syntaxComment,
  plain: c.fg,
};

// One diff line of code, syntax coloured, wrapping onto more lines when long.
export function Code({ text, color }: { text: string; color?: string }) {
  return (
    <Text
      style={{
        fontFamily: font.mono,
        fontSize: 12.5,
        lineHeight: 19.4,
        color: color ?? c.fg,
        flex: 1,
      }}
    >
      {tokenize(text).map((t, i) => (
        <Text
          key={i}
          style={color ? undefined : { color: COLOR[t.kind] }}
        >
          {t.text}
        </Text>
      ))}
    </Text>
  );
}
