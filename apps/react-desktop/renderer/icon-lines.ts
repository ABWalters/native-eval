// Lucide's SVG nodes as polylines in their 24 x 24 box, for hosts that only draw lines.
export type Shape = [tag: string, attrs: Record<string, string | number>];
type Point = [number, number];

const STEPS = 8;

function curve(at: (t: number) => Point): Point[] {
  return Array.from({ length: STEPS }, (_, i) => at((i + 1) / STEPS));
}

const bezier = (points: Point[]) => curve((t) => {
  let level = points;
  while (level.length > 1) {
    level = level.slice(1).map(([x, y], i) => {
      const [px, py] = level[i] as Point;
      return [px + (x - px) * t, py + (y - py) * t];
    });
  }
  return level[0] as Point;
});

// SVG's end-point arc, turned into its centre form (SVG 1.1, appendix F.6).
function arc(from: Point, to: Point, rx: number, ry: number, turn: number, large: number,
  sweep: number): Point[] {
  if (!rx || !ry) return [to];
  const [cos, sin] = [Math.cos(turn * Math.PI / 180), Math.sin(turn * Math.PI / 180)];
  const dx = (from[0] - to[0]) / 2;
  const dy = (from[1] - to[1]) / 2;
  const x = cos * dx + sin * dy;
  const y = cos * dy - sin * dx;
  const grow = Math.max(1, Math.sqrt((x / rx) ** 2 + (y / ry) ** 2));
  [rx, ry] = [Math.abs(rx) * grow, Math.abs(ry) * grow];
  const under = (rx * y) ** 2 + (ry * x) ** 2;
  const k = (large === sweep ? -1 : 1) *
    Math.sqrt(Math.max(0, (rx * ry) ** 2 - under) / (under || 1));
  const [cx, cy] = [k * rx * y / ry, -k * ry * x / rx];
  const mid = [(from[0] + to[0]) / 2, (from[1] + to[1]) / 2] as const;
  const angle = (px: number, py: number) => Math.atan2((py - cy) / ry, (px - cx) / rx);
  const start = angle(x, y);
  let span = angle(-x, -y) - start;
  if (sweep && span < 0) span += 2 * Math.PI;
  if (!sweep && span > 0) span -= 2 * Math.PI;
  return curve((t) => {
    const [ex, ey] = [rx * Math.cos(start + span * t), ry * Math.sin(start + span * t)];
    return [mid[0] + cos * (cx + ex) - sin * (cy + ey),
      mid[1] + sin * (cx + ex) + cos * (cy + ey)];
  });
}

function path(d: string): Point[][] {
  const lines: Point[][] = [];
  let line: Point[] = [];
  let at: Point = [0, 0];
  let handle: Point | undefined;
  let rest = d;
  // Arc flags may run into the next number, so each value is read on demand.
  const read = (pattern: RegExp) => {
    const found = pattern.exec(rest);
    if (!found) throw new Error(`bad icon path: ${d}`);
    rest = rest.slice(found[0].length);
    return Number(found[1]);
  };
  const number = () => read(/^[\s,]*([-+]?(?:\d*\.\d+|\d+\.?)(?:e[-+]?\d+)?)/);
  const flag = () => read(/^[\s,]*([01])/);
  let command = "";
  while (rest.trim()) {
    const letter = /^[\s,]*([a-z])/i.exec(rest);
    if (letter) {
      command = letter[1] as string;
      rest = rest.slice(letter[0].length);
    }
    const kind = command.toUpperCase();
    const base: Point = command === kind ? [0, 0] : at;
    const point = (): Point => [base[0] + number(), base[1] + number()];
    const mirror: Point = handle ? [2 * at[0] - handle[0], 2 * at[1] - handle[1]] : at;
    handle = undefined;
    if (kind === "M") {
      at = point();
      line = [at];
      lines.push(line);
      command = command === "M" ? "L" : "l";
      continue;
    }
    let added: Point[];
    if (kind === "Z") added = [line[0] as Point];
    else if (kind === "L") added = [point()];
    else if (kind === "H") added = [[base[0] + number(), at[1]]];
    else if (kind === "V") added = [[at[0], base[1] + number()]];
    else if (kind === "C" || kind === "S") {
      const first = kind === "C" ? point() : mirror;
      handle = point();
      added = bezier([at, first, handle, point()]);
    } else if (kind === "Q" || kind === "T") {
      handle = kind === "Q" ? point() : mirror;
      added = bezier([at, handle, point()]);
    } else if (kind === "A") {
      const [rx, ry, turn, large, sweep] = [number(), number(), number(), flag(), flag()];
      added = arc(at, point(), rx, ry, turn, large, sweep);
    } else throw new Error(`bad icon path: ${d}`);
    line.push(...added);
    at = added[added.length - 1] as Point;
  }
  return lines;
}

function ellipse(cx: number, cy: number, r: number): Point[] {
  const count = Math.max(12, Math.round(r * 3));
  return Array.from({ length: count + 1 }, (_, i) => [
    cx + r * Math.cos(i * 2 * Math.PI / count), cy + r * Math.sin(i * 2 * Math.PI / count),
  ]);
}

// Each line is x, y, x, y, ...
export function iconLines(shapes: Shape[]): number[][] {
  return shapes.flatMap(([tag, a]) => {
    const n = (key: string) => Number(a[key] ?? 0);
    if (tag === "path") return path(String(a.d));
    if (tag === "circle") return [ellipse(n("cx"), n("cy"), n("r"))];
    if (tag === "line") return [[[n("x1"), n("y1")], [n("x2"), n("y2")]] as Point[]];
    if (tag === "rect") {
      const [x, y, w, h] = [n("x"), n("y"), n("width"), n("height")];
      const r = Math.min(n("rx") || n("ry"), w / 2, h / 2);
      const corner = r ? `a${r} ${r} 0 0 1` : "";
      const turn = (dx: number, dy: number) => (r ? `${corner} ${dx} ${dy}` : "");
      return path(`M${x + r} ${y}h${w - 2 * r}${turn(r, r)}v${h - 2 * r}${turn(-r, r)}` +
        `h${2 * r - w}${turn(-r, -r)}v${2 * r - h}${turn(r, -r)}z`);
    }
    const points = String(a.points).trim().split(/[\s,]+/).map(Number);
    const line: Point[] = [];
    for (let i = 0; i < points.length; i += 2) line.push([points[i]!, points[i + 1]!]);
    if (tag === "polygon") line.push(line[0]!);
    return [line];
  }).map((line) => line.flat().map((value) => Math.round(value * 100) / 100));
}
