// Icons are images, which this host leaves out: each is a character in a box of the icon's size.
// Every character is one Inter has, so that no library needs a fallback font.
import { Text } from 'react-native';

const icon = (glyph) =>
  function Icon({ color, size = 24 }) {
    return (
      <Text
        style={{
          color, fontFamily: 'Inter_400Regular', fontSize: size * 0.75, lineHeight: size,
          width: size, textAlign: 'center',
        }}
      >
        {glyph}
      </Text>
    );
  };

export const ArrowDown = icon('↓');
export const ArrowLeft = icon('←');
export const ArrowUp = icon('↑');
export const Check = icon('✓');
export const ChevronDown = icon('⌄');
export const ChevronRight = icon('›');
export const CircleQuestionMark = icon('?');
export const Copy = icon('▢');
export const File = icon('□');
export const FileText = icon('■');
export const GitCompare = icon('±');
export const Layers = icon('◇');
export const LayoutList = icon('¶');
export const MessageSquare = icon('○');
export const MessageSquarePlus = icon('+');
export const Pencil = icon('§');
export const Plus = icon('+');
export const Settings = icon('⊕');
export const SlidersHorizontal = icon('†');
export const X = icon('×');
