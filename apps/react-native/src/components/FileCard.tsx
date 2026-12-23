import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Check, ChevronDown, ChevronRight, File, MessageSquarePlus } from './Icons';
import { c, font } from '../theme';
import type { FileInfo } from '../data';

type Props = {
  index: number;
  file: FileInfo;
  collapsed: boolean;
  viewed: boolean;
  noteCount: number;
  onToggleCollapse: () => void;
  onToggleViewed: () => void;
  children?: React.ReactNode;
};

// One file: a 40 px header row, then the diff (or a one-line placeholder) when open.
export function FileCard(p: Props) {
  const { file, index: i } = p;
  const Chevron = p.collapsed ? ChevronRight : ChevronDown;
  return (
    <View style={s.card}>
      <View testID={`file-${i}-header`} style={s.header}>
        <Pressable
          testID={`file-${i}-collapse-toggle`}
          accessibilityRole="button"
          onPress={p.onToggleCollapse}
          hitSlop={8}
          style={s.chev}
        >
          <Chevron size={16} color={c.faint} />
        </Pressable>
        <File size={14} color={c.faint} />
        <View style={s.names}>
          <Text
            numberOfLines={1}
            style={[s.name, p.collapsed && { color: c.muted }]}
          >
            {file.name}
          </Text>
          <Text style={s.folder}>{file.folder}</Text>
        </View>
        <Text style={s.add}>{`+${file.additions}`}</Text>
        <Text style={s.del}>{`−${file.deletions}`}</Text>
        {p.noteCount > 0 ? (
          <View style={s.noteWrap}>
            <MessageSquarePlus size={16} color={c.fg2} />
            <View style={s.badge}>
              <Text style={s.badgeText}>{p.noteCount}</Text>
            </View>
          </View>
        ) : (
          <View style={s.noteWrap}>
            <MessageSquarePlus size={16} color={c.faint} />
          </View>
        )}
        <View style={s.divider} />
        <Pressable
          testID={`file-${i}-viewed`}
          accessibilityRole="checkbox"
          accessibilityState={{ checked: p.viewed }}
          onPress={p.onToggleViewed}
          style={s.viewed}
        >
          <View style={[s.box, p.viewed && s.boxOn]}>
            {p.viewed ? <Check size={12} color={c.btnText} strokeWidth={3} /> : null}
          </View>
          <Text style={s.viewedText}>Viewed</Text>
        </Pressable>
      </View>
      {p.collapsed ? null : p.children}
    </View>
  );
}

export function Placeholder({ lines }: { lines: number }) {
  return (
    <View style={s.placeholder}>
      <Text style={s.placeholderText}>{`… ${lines} lines`}</Text>
    </View>
  );
}

const s = StyleSheet.create({
  card: {
    marginHorizontal: 20,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: c.line,
    borderRadius: 6,
    overflow: 'hidden',
    backgroundColor: c.bg,
  },
  header: {
    height: 40,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingRight: 0,
    paddingLeft: 4,
    backgroundColor: c.surface,
  },
  chev: { width: 24, height: 40, alignItems: 'center', justifyContent: 'center' },
  names: { flex: 1, minWidth: 0, justifyContent: 'center' },
  name: { fontFamily: font.uiMedium, fontSize: 13, color: c.fg, lineHeight: 16 },
  folder: { fontFamily: font.ui, fontSize: 12, color: c.faint, lineHeight: 14 },
  add: { fontFamily: font.mono, fontSize: 11, color: c.addFg },
  del: { fontFamily: font.mono, fontSize: 11, color: c.delFg, marginRight: 2 },
  noteWrap: { width: 28, height: 40, alignItems: 'center', justifyContent: 'center' },
  badge: {
    position: 'absolute',
    top: 6,
    right: 0,
    minWidth: 15,
    height: 15,
    borderRadius: 8,
    backgroundColor: c.btn,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 3,
  },
  badgeText: { fontFamily: font.uiBold, fontSize: 9, color: c.btnText },
  divider: { width: 1, height: 20, backgroundColor: c.line },
  viewed: {
    height: 40,
    minWidth: 92,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 10,
  },
  box: {
    width: 16,
    height: 16,
    borderRadius: 4,
    borderWidth: 1,
    borderColor: c.faint,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: c.bg,
  },
  boxOn: { backgroundColor: c.fg, borderColor: c.fg },
  viewedText: { fontFamily: font.ui, fontSize: 13, color: c.fg2 },
  placeholder: { paddingHorizontal: 12, paddingVertical: 10 },
  placeholderText: { fontFamily: font.mono, fontSize: 12, color: c.faint },
});
