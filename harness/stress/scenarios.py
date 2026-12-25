"""The three scenarios, driven and timed from outside the app. See spec/stress.md.

Nothing here trusts the app: rows are recognised by their swatch colour in a screen capture, and
the controls by their fill colour.
"""
import random
import statistics
import time


ROWS = {"list": 10_000, "diff": 20_000}
SWATCH_X = {"list": 20, "diff": 3}
FIELD, END = (0xFF, 0xEE, 0x88), (0xFF, 0x88, 0x00)
BUTTON = ((0x00, 0x88, 0xFF), (0x00, 0xAA, 0x44))
ECHO = ((0x88, 0x44, 0x00), (0x00, 0x44, 0x88))
SCROLL_SECONDS, SCROLL_HZ, SCROLL_PIXELS = 5.0, 120, 16
TOP = 56  # rows start below the header


def near(a, b, slack=3):
    return all(abs(x - y) <= slack for x, y in zip(a, b))


def decode(rgb):
    """The row index a swatch colour stands for, or None for any other colour."""
    index = 0
    for value in rgb:
        digit = round((value - 8) / 8)
        if not 0 <= digit < 30 or abs(value - 8 - 8 * digit) > 2:
            return None
        index = index * 30 + digit
    return index


def visible_rows(frame, x, total):
    """Indices of the rows whose swatch is on screen, top to bottom."""
    found, previous, run = [], None, 0
    for y in range(TOP, frame.height):
        rgb = frame.rgb(x, y)
        run = run + 1 if rgb == previous else 1
        previous = rgb
        if run == 4:
            index = decode(rgb)
            if index is not None and index < total and index not in found:
                found.append(index)
    return found


def find(frame, colours, after=0):
    """The first point, top to bottom, filled with one of `colours`."""
    for y in range(after, frame.height, 3):
        for x in range(6, frame.width, 12):
            if any(near(frame.rgb(x, y), c) for c in colours):
                return x, y
    return None


class Screen:
    """Keeps one capture outstanding and runs `on_frame` for every changed frame."""

    def __init__(self, client):
        self.client, self.seen, self.on_frame = client, None, None

    def pump(self, timeout):
        if self.client.capturing is None:
            self.client.capture()
        self.client.dispatch(timeout)
        frame = self.client.frame
        if frame is not None and frame.stamp != self.seen:
            self.seen = frame.stamp
            if self.on_frame:
                self.on_frame(frame)

    def wait(self, predicate, timeout):
        """The first frame from now on (or the current one) for which `predicate` is true."""
        deadline = time.monotonic() + timeout
        while True:
            frame = self.client.frame
            if frame is not None and predicate(frame):
                return frame
            if time.monotonic() > deadline:
                return None
            self.pump(0.05)

    def sleep(self, seconds):
        deadline = time.monotonic() + seconds
        while (left := deadline - time.monotonic()) > 0:
            self.pump(min(left, 0.05))

    def tap(self, x, y, settle=0.0):
        self.client.move(x, y)
        self.sleep(0.05)
        self.client.button(True)
        self.sleep(0.03)
        self.client.button(False)
        self.sleep(settle)


def spread(values):
    if not values:
        return None
    ordered = sorted(values)
    return {
        "median": statistics.median(ordered),
        "p95": ordered[min(len(ordered) - 1, int(0.95 * len(ordered)))],
        "max": ordered[-1],
    }


def scroll(screen, scenario, notch=False):
    """Scrolls down fast for a few seconds and records what each frame showed."""
    x, total = SWATCH_X[scenario], ROWS[scenario]
    frames = []

    def record(frame):
        content = bytes(frame.data[(TOP * frame.stride):])
        frames.append((frame.stamp, visible_rows(frame, x, total), hash(content)))

    record(screen.client.frame)
    screen.client.move(195, 400)
    screen.sleep(0.2)
    screen.on_frame = record
    start = time.monotonic()
    for tick in range(int(SCROLL_SECONDS * SCROLL_HZ)):
        due = start + tick / SCROLL_HZ
        while (left := due - time.monotonic()) > 0:
            screen.pump(left)
        screen.client.wheel(SCROLL_PIXELS, notch)
        screen.pump(0)
    end = time.monotonic()
    screen.sleep(1.0)
    screen.on_frame = None

    during = [f for f in frames if start <= f[0] <= end + 0.05]
    changed = [f for previous, f in zip([frames[0], *during], during) if f[2] != previous[2]]
    gaps = [1000 * (b[0] - a[0]) for a, b in zip(changed, changed[1:])]
    last = next((rows for _, rows, _ in reversed(frames) if rows), [0])
    return {
        "frames_per_s": len(changed) / (end - start),
        "frame_ms": spread(gaps),
        "gaps_over_25ms": sum(g > 25 for g in gaps),
        "blank_frames": sum(not rows for _, rows, _ in during),
        "rows_per_s": (last[0] - (frames[0][1] or [0])[0]) / (end - start),
    }


def jump_to_end(screen, scenario):
    x, total = SWATCH_X[scenario], ROWS[scenario]
    point = find(screen.client.frame, [END])
    if point is None:
        return None
    screen.client.move(*point)
    screen.sleep(0.2)
    screen.client.button(True)
    screen.sleep(0.03)
    sent = time.monotonic()
    screen.client.button(False)
    frame = screen.wait(lambda f: total - 1 in visible_rows(f, x, total), 30)
    return None if frame is None else 1000 * (frame.stamp - sent)


def flips(screen, point, colours, act, count):
    """Delay from each input to the first frame in which `point` changed colour."""
    delays, missed, jitter = [], 0, random.Random(4)
    for _ in range(count):
        screen.sleep(0.1 + jitter.random() * 0.05)  # no fixed phase with the updates
        current = screen.client.frame.rgb(*point)
        other = colours[0] if near(current, colours[1]) else colours[1]
        sent = time.monotonic()
        act()
        frame = screen.wait(lambda f: near(f.rgb(*point), other), 2)
        if frame is None:
            missed += 1
        else:
            delays.append(1000 * (frame.stamp - sent))
    return {"ms": spread(delays), "missed": missed, "count": count}


def busy(screen, taps=60):
    client = screen.client
    frame = client.frame
    field, button = find(frame, [FIELD]), find(frame, BUTTON)
    echo = find(frame, ECHO)
    if not (field and button and echo):
        raise RuntimeError(f"controls not found: field={field} button={button} echo={echo}")

    hashes = []
    screen.on_frame = lambda f: hashes.append((f.stamp, hash(bytes(f.data[300 * f.stride:]))))
    started = time.monotonic()
    screen.sleep(3)
    screen.on_frame = None
    updates = sum(a[1] != b[1] for a, b in zip(hashes, hashes[1:])) / (time.monotonic() - started)

    def press_button():
        client.button(True)
        client.button(False)

    client.move(*button)
    screen.sleep(0.3)
    tapped = flips(screen, button, BUTTON, press_button, taps)

    screen.tap(*field, settle=0.5)

    def type_key():
        client.key(30, True)  # KEY_A
        client.key(30, False)

    typed = flips(screen, echo, ECHO, type_key, taps)
    return {"row_updates_per_s": updates, "tap": tapped, "key": typed}
