"""The little of the Wayland wire protocol the probe needs. Standard library only.

A headless compositor has no pointer, keyboard or frame clock of its own that a script can use,
so this binds the wlroots screen capture and virtual input protocols directly.
"""
import array
import mmap
import os
import select
import socket
import struct
import subprocess
import time

XRGB = (0, 1)  # wl_shm formats with blue first in memory; the others seen here put red first


def string(text):
    data = text.encode() + b"\0"
    return struct.pack("=I", len(data)) + data + b"\0" * (-len(data) % 4)


def now_ms():
    return int(time.monotonic() * 1000) & 0xFFFFFFFF


class Frame:
    """One presented output frame. `data` stays valid until the next capture finishes."""

    def __init__(self, data, width, height, stride, bgr, stamp):
        self.data, self.width, self.height, self.stride = data, width, height, stride
        self.bgr, self.stamp = bgr, stamp

    def rgb(self, x, y):
        at = y * self.stride + 4 * x
        a, b, c = self.data[at], self.data[at + 1], self.data[at + 2]
        return (c, b, a) if self.bgr else (a, b, c)


class Client:
    def __init__(self, env, width=390, height=844):
        self.width, self.height = width, height
        self.sock = socket.socket(socket.AF_UNIX)
        self.sock.connect(os.path.join(env["XDG_RUNTIME_DIR"], env["WAYLAND_DISPLAY"]))
        self.pending, self.last_id, self.handlers, self.globals = b"", 1, {}, {}
        registry = self.new_id(self.on_registry)
        self.send(1, 1, struct.pack("=I", registry))
        self.roundtrip()
        self.registry = registry
        self.seat = self.bind("wl_seat", 1)
        self.output = self.bind("wl_output", 1)
        self.shm = self.bind("wl_shm", 1)
        self.screencopy = self.bind("zwlr_screencopy_manager_v1", 3)
        pointers = self.bind("zwlr_virtual_pointer_manager_v1", 1)
        self.pointer = self.new_id()
        self.send(pointers, 0, struct.pack("=II", self.seat, self.pointer))
        keyboards = self.bind("zwp_virtual_keyboard_manager_v1", 1)
        self.keyboard = self.new_id()
        self.send(keyboards, 0, struct.pack("=II", self.seat, self.keyboard))
        self.set_keymap()
        self.buffers, self.turn, self.capturing, self.frame = [], 0, None, None
        self.roundtrip()

    # --- wire ---

    def new_id(self, handler=None):
        self.last_id += 1
        self.handlers[self.last_id] = handler
        return self.last_id

    def send(self, obj, opcode, body=b"", fd=None):
        message = struct.pack("=II", obj, (8 + len(body)) << 16 | opcode) + body
        if fd is None:
            self.sock.sendall(message)
        else:
            rights = [(socket.SOL_SOCKET, socket.SCM_RIGHTS, array.array("i", [fd]))]
            self.sock.sendmsg([message], rights)

    def dispatch(self, timeout):
        if not select.select([self.sock], [], [], max(0, timeout))[0]:
            return
        data = self.sock.recv(65536)
        if not data:
            raise RuntimeError("the compositor closed the connection")
        self.pending += data
        while len(self.pending) >= 8:
            obj, word = struct.unpack_from("=II", self.pending)
            size = word >> 16
            if len(self.pending) < size:
                break
            body, self.pending = self.pending[8:size], self.pending[size:]
            if obj == 1 and word & 0xFFFF == 0:
                raise RuntimeError(f"Wayland error: {body[12:].rstrip(bytes(1))!r}")
            if handler := self.handlers.get(obj):
                handler(word & 0xFFFF, body)

    def roundtrip(self):
        done = []
        callback = self.new_id(lambda opcode, body: done.append(1))
        self.send(1, 0, struct.pack("=I", callback))
        while not done:
            self.dispatch(1)

    def on_registry(self, opcode, body):
        if opcode == 0:
            name, length = struct.unpack_from("=II", body)
            self.globals[body[8:8 + length - 1].decode()] = name

    def bind(self, interface, version):
        obj = self.new_id()
        body = struct.pack("=I", self.globals[interface]) + string(interface)
        self.send(self.registry, 0, body + struct.pack("=II", version, obj))
        return obj

    # --- frames ---

    def capture(self):
        """Asks for the next frame that changed. `self.frame` is set when it arrives."""
        frame, info = self.new_id(), {}
        self.send(self.screencopy, 0, struct.pack("=III", frame, 0, self.output))

        def handle(opcode, body):
            if opcode == 0:  # buffer
                info["format"], w, h, stride = struct.unpack("=IIII", body)
                info.update(size=(w, h, stride))
            elif opcode == 6:  # buffer_done
                self.turn ^= 1
                if not self.buffers:
                    self.buffers = [self.make_buffer(info), self.make_buffer(info)]
                self.send(frame, 2 if self.frame else 0,
                          struct.pack("=I", self.buffers[self.turn][0]))
            elif opcode == 2:  # ready
                high, low, nanos = struct.unpack("=III", body)
                w, h, stride = info["size"]
                stamp = (high << 32 | low) + nanos / 1e9
                self.frame = Frame(self.buffers[self.turn][1], w, h, stride,
                                   info["format"] in XRGB, stamp)
                self.send(frame, 1)
                del self.handlers[frame]
                self.capturing = None
            elif opcode == 3:
                raise RuntimeError("screen capture failed")

        self.handlers[frame] = handle
        self.capturing = frame

    def make_buffer(self, info):
        width, height, stride = info["size"]
        size = stride * height
        fd = os.memfd_create("probe")
        os.ftruncate(fd, size)
        data = mmap.mmap(fd, size)
        pool, buffer = self.new_id(), self.new_id()
        self.send(self.shm, 0, struct.pack("=II", pool, size), fd=fd)
        self.send(pool, 0, struct.pack("=IiiiiI", buffer, 0, width, height, stride,
                                       info["format"]))
        os.close(fd)
        return buffer, data

    # --- input ---

    def move(self, x, y):
        body = struct.pack("=IIIII", now_ms(), x, y, self.width, self.height)
        self.send(self.pointer, 1, body)
        self.send(self.pointer, 4)

    def button(self, down):
        self.send(self.pointer, 2, struct.pack("=III", now_ms(), 0x110, int(down)))
        self.send(self.pointer, 4)

    def wheel(self, amount, notch):
        """Scrolls down by `amount`: pixels of continuous delta, or whole mouse wheel notches."""
        self.send(self.pointer, 5, struct.pack("=I", 0 if notch else 2))  # axis_source
        value = struct.pack("=i", int(amount * (15 if notch else 1) * 256))
        if notch:
            body = struct.pack("=II", now_ms(), 0) + value + struct.pack("=i", int(amount))
            self.send(self.pointer, 7, body)  # axis_discrete
        else:
            self.send(self.pointer, 3, struct.pack("=II", now_ms(), 0) + value)
        self.send(self.pointer, 4)

    def set_keymap(self):
        keymap = subprocess.check_output(["xkbcli", "compile-keymap", "--layout", "us"]) + b"\0"
        fd = os.memfd_create("keymap")
        os.write(fd, keymap)
        self.send(self.keyboard, 0, struct.pack("=II", 1, len(keymap)), fd=fd)
        os.close(fd)

    def key(self, code, down):
        self.send(self.keyboard, 1, struct.pack("=III", now_ms(), code, int(down)))
