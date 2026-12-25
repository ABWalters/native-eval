// The protocol: React host instances to a JSON tree of rows, columns, text and text fields, in the
// shape of `rune-embed`'s tree. Each host reads the props it knows and ignores the rest: only Blood
// draws `spans`, `pin`, `icon`, single-side borders and shadows.
export type Props = Record<string, unknown>;
export type TextLeaf = { text: string };
/** `seq` numbers the last edit a text field reported, for hosts that keep their own copy. */
export type Instance = { id: number; type: string; props: Props; children: Child[]; seq?: number };
export type Child = Instance | TextLeaf;
export type Node = { id: number; kind: "row" | "col" | "text" | "text_input"; key: null; props: Props; children?: Node[] };

export const isTextLeaf = (child: Child): child is TextLeaf => "text" in child;

const NUMERIC: Record<string, string> = {
  width: "w", height: "h", minWidth: "min_w", maxWidth: "max_w",
  minHeight: "min_h", maxHeight: "max_h", flexGrow: "grow", flexShrink: "shrink",
  padding: "pad", paddingHorizontal: "px", paddingVertical: "py", paddingTop: "pt",
  paddingRight: "pr", paddingBottom: "pb", paddingLeft: "pl", marginTop: "mt",
  marginRight: "mr", marginBottom: "mb", marginLeft: "ml", gap: "gap",
  borderRadius: "radius", borderWidth: "border_width", fontSize: "font_size",
  lineHeight: "line_height", letterSpacing: "tracking",
};
/** The window both hosts open, in points. */
const WINDOW = { width: 390, height: 844 };
// `rune-embed` rejects a whole tree for one value it does not know, so only its own are sent.
const ROLES = new Set(["group", "button", "text", "heading", "link", "switch", "checkbox", "radio",
  "list", "option", "tab", "tablist", "tabpanel", "dialog", "toolbar", "status", "alert"]);
const ALIGN: Record<string, string> = { "flex-start": "start", "flex-end": "end" };
const JUSTIFY: Record<string, string> = {
  ...ALIGN, "space-between": "between", "space-around": "around", "space-evenly": "evenly",
};
const TEXT_ALIGN: Record<string, string> = { left: "start", center: "center", right: "end" };

function flatten(style: unknown): Props {
  if (!style || typeof style !== "object") return {};
  if (Array.isArray(style)) return Object.assign({}, ...style.map(flatten));
  return style as Props;
}

// The host reads hex only. Alpha is dropped, as every use here is nearly opaque.
function hex(value: unknown): string | undefined {
  if (typeof value !== "string") return undefined;
  if (value.startsWith("#")) return value;
  const rgb = /^rgba?\((\d+),\s*(\d+),\s*(\d+)(?:,\s*([\d.]+))?\)/.exec(value);
  if (!rgb || Number(rgb[4] ?? 1) < 0.5) return undefined;
  return `#${rgb.slice(1, 4).map((part) => Number(part).toString(16).padStart(2, "0")).join("")}`;
}

const SIDES = ["Top", "Right", "Bottom", "Left"] as const;

function percent(value: unknown): number | undefined {
  const found = /^([\d.]+)%$/.exec(String(value));
  return found ? Number(found[1]) / 100 : undefined;
}

function layout(style: Props): Props {
  const out: Props = {};
  for (const [source, target] of Object.entries(NUMERIC)) {
    const value = style[source];
    if (typeof value === "number") out[target] = value;
    if (value === "100%") out[`${target}_full`] = true;
    else if (target === "w" && percent(value) !== undefined) out.w_frac = percent(value);
  }
  // Neither host reads the two-sided margin shorthands; an explicit side wins over them.
  const shorthands = { marginHorizontal: ["ml", "mr"], marginVertical: ["mt", "mb"] };
  for (const [both, sides] of Object.entries(shorthands)) {
    const value = style[both];
    if (typeof value === "number") for (const side of sides) out[side] ??= value;
  }
  // Single border sides, such as separators and column dividers, each in its own colour.
  for (const side of SIDES) {
    const width = style[`border${side}Width`];
    if (typeof width !== "number" || width <= 0) continue;
    const name = `border_${side.toLowerCase()}`;
    out[name] = width;
    const color = hex(style[`border${side}Color`] ?? style.borderColor);
    if (color) out[`${name}_color`] = color;
  }
  if (style.alignSelf === "flex-start") out.self_start = true;
  if (style.marginLeft === "auto") out.ml_auto = true;
  if (typeof style.flex === "number" && style.flex > 0) out.grow = style.flex;
  // React Native shadows.
  if (typeof style.shadowOpacity === "number") {
    Object.assign(out, {
      shadow_alpha: style.shadowOpacity,
      shadow_blur: Number(style.shadowRadius ?? 0),
      shadow_dy: Number((style.shadowOffset as { height?: number } | undefined)?.height ?? 0),
    });
  }
  const fill = hex(style.backgroundColor);
  if (fill) out.fill = fill;
  const border = hex(style.borderColor ?? style.borderTopColor);
  if (border) out.border_color = border;
  const color = hex(style.color);
  if (color) out.color = color;
  if (style.fontFamily) out.mono = String(style.fontFamily).toLowerCase().includes("mono");
  const weight = style.fontWeight ?? /_(\d{3})/.exec(String(style.fontFamily ?? ""))?.[1];
  if (weight) out.font_weight = Number(weight) || 400;
  if (style.alignItems) out.align_items = ALIGN[String(style.alignItems)] ?? style.alignItems;
  if (style.alignSelf === "center") out.center = true;
  if (style.justifyContent) {
    out.justify = JUSTIFY[String(style.justifyContent)] ?? style.justifyContent;
  }
  if (style.flexWrap === "wrap") out.flex_wrap = true;
  const textAlign = TEXT_ALIGN[String(style.textAlign)];
  if (textAlign) out.text_align = textAlign;
  if (style.position === "absolute") pin(style, out);
  return out;
}

// A box filling its parent is just a growing child. A floating bar keeps its edges in `pin`.
function pin(style: Props, out: Props): void {
  const edges: Record<string, number> = {};
  for (const side of ["top", "left", "right", "bottom"]) {
    const value = style[side];
    if (typeof value === "number") edges[side] = value;
  }
  const across = percent(style.left);
  if (edges.top === 0 && edges.bottom === 0 && edges.left === 0 && edges.right === 0) {
    Object.assign(out, { grow: 1, w_full: true });
    return;
  }
  out.pin = across === undefined ? edges : { ...edges, left_pct: across };
  // `rune-embed` has no edge pinning, only a position; the narrow edge bars are left to flow.
  const { left = 0, right, bottom } = edges;
  if (right === undefined || bottom === undefined) return;
  const height = Number(style.height ?? 0);
  const y = WINDOW.height - bottom - height;
  Object.assign(out, { absolute: [left, y], w: WINDOW.width - left - right });
}

type Span = { text: string; color?: string; fill?: string };

// Nested `Text` becomes a flat list of styled runs.
function spans(instance: Instance, inherited: Omit<Span, "text">): Span[] {
  return instance.children.flatMap((child) => {
    if (isTextLeaf(child)) return [{ ...inherited, text: child.text }];
    const style = flatten(child.props.style);
    const color = hex(style.color);
    const fill = hex(style.backgroundColor);
    return spans(child, { ...inherited, ...(color && { color }), ...(fill && { fill }) });
  });
}

export function encoder(
  presses: Map<number, () => void>,
  lists: Map<number, (first: number, last: number) => void>,
  send: (message: object) => void,
) {
  // The row heights last sent for each list: thousands of numbers, sent only when they change.
  const sent = new WeakMap<Instance, unknown>();
  function encode(instance: Instance): Node | null {
    const { type, props } = instance;
    // A `Pressable` may compute its style from its state.
    const style = flatten(typeof props.style === "function"
      ? props.style({ pressed: false })
      : props.style);
    // Tabs that are mounted but not shown.
    if (props["aria-hidden"] === true || style.display === "none") return null;
    const mapped = layout(style);
    // Kept in the tree for the checklist, never drawn.
    if (style.opacity === 0) Object.assign(mapped, { invisible: true, opacity: 0 });
    if (typeof props.testID === "string") mapped.test_id = props.testID;
    const role = String(props.accessibilityRole ?? props.role);
    if (ROLES.has(role)) mapped.role = role;
    if (typeof props.onPress === "function" && !props.disabled) {
      mapped.on_press = true;
      presses.set(instance.id, props.onPress as () => void);
    } else {
      presses.delete(instance.id);
    }
    const base = { id: instance.id, key: null, props: mapped };
    if (type === "Icon") {
      // `text` is what a host that cannot draw lines shows instead.
      Object.assign(mapped, { icon: props.icon, text: props.glyph });
      return { ...base, kind: "text" };
    }
    if (type === "TextInput") {
      Object.assign(mapped, {
        value: String(props.value ?? ""),
        placeholder: String(props.placeholder ?? ""),
        on_input: true,
        ack_seq: instance.seq,
      });
      return { ...base, kind: "text_input" };
    }
    if (type === "Text") {
      const runs = spans(instance, {});
      const text = runs.map((run) => run.text).join("");
      const upper = style.textTransform === "uppercase";
      mapped.text = upper ? text.toUpperCase() : text;
      if (runs.some((run) => run.color || run.fill)) mapped.spans = runs;
      if (props.numberOfLines === 1) mapped.truncate = true;
      if (props.numberOfLines) mapped.max_lines = props.numberOfLines;
      else mapped.wrap_text = true;
      const text_ = { ...base, kind: "text" as const };
      if (!SIDES.some((side) => mapped[`border_${side.toLowerCase()}`])) return text_;
      // The host draws borders on boxes only, so a bordered text goes in one.
      const { text: _text, spans: _spans, ...box } = mapped;
      return { id: instance.id + 4_000_000_000, kind: "col", key: null, props: box, children: [text_] };
    }
    const children = instance.children
      .filter((child): child is Instance => !isTextLeaf(child))
      .map(encode)
      .filter((child) => child !== null);
    if (type === "List") {
      lists.set(instance.id, props.onRange as (first: number, last: number) => void);
      if (sent.get(instance) !== props.heights) {
        sent.set(instance, props.heights);
        send({ cmd: "heights", id: instance.id, heights: props.heights });
      }
      mapped.list = { first: props.first };
      mapped.grow ??= 1;
      return { ...base, kind: "col", children };
    }
    if (type !== "ScrollView") {
      const kind = style.flexDirection === "row" ? "row" : "col";
      if (style.overflow === "hidden" && style.height === 0) mapped.hidden = true;
      return { ...base, kind, children };
    }
    mapped.scroll = props.horizontal ? "horizontal" : "vertical";
    const inner = layout(flatten(props.contentContainerStyle));
    if (!props.horizontal) mapped.grow = 1;
    return {
      ...base,
      kind: "col",
      // Real ids stay far below this offset.
      children: [{ id: instance.id + 1_000_000_000, kind: "col", key: null, props: inner, children }],
    };
  }
  return encode;
}
