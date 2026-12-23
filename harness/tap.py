#!/usr/bin/env python3
"""Usage: harness/tap.py X Y [WIDTH HEIGHT] - one left click through zwlr_virtual_pointer_v1.

Speaks the Wayland wire protocol directly, because a headless compositor has no pointer and
no pointer tool is installed. Only for the private sway of window-shot.sh.
"""

import os
import socket
import struct
import sys
import time

x, y = int(sys.argv[1]), int(sys.argv[2])
width, height = (int(a) for a in sys.argv[3:5]) if len(sys.argv) > 4 else (390, 844)
sock = socket.socket(socket.AF_UNIX)
sock.connect(os.path.join(os.environ["XDG_RUNTIME_DIR"], os.environ["WAYLAND_DISPLAY"]))


def send(obj, opcode, body=b""):
    sock.sendall(struct.pack("=II", obj, (8 + len(body)) << 16 | opcode) + body)


def string(text):
    data = text.encode() + b"\0"
    return struct.pack("=I", len(data)) + data + b"\0" * (-len(data) % 4)


def events():
    buffer = b""
    while True:
        buffer += sock.recv(4096)
        while len(buffer) >= 8:
            obj, word = struct.unpack_from("=II", buffer)
            size = word >> 16
            if len(buffer) < size:
                break
            yield obj, word & 0xFFFF, buffer[8:size]
            buffer = buffer[size:]


DISPLAY, REGISTRY, CALLBACK, MANAGER, POINTER = 1, 2, 3, 4, 5
INTERFACE = "zwlr_virtual_pointer_manager_v1"
send(DISPLAY, 1, struct.pack("=I", REGISTRY))  # get_registry
send(DISPLAY, 0, struct.pack("=I", CALLBACK))  # sync
for obj, opcode, body in events():
    if obj == REGISTRY and opcode == 0:
        name, length = struct.unpack_from("=II", body)
        if body[8 : 8 + length - 1].decode() == INTERFACE:
            send(REGISTRY, 0, struct.pack("=I", name) + string(INTERFACE)
                 + struct.pack("=II", 1, MANAGER))  # bind
            break
    elif obj == CALLBACK:
        sys.exit(f"the compositor lacks {INTERFACE}")
send(MANAGER, 0, struct.pack("=II", 0, POINTER))  # create_virtual_pointer on any seat


def now():
    return int(time.monotonic() * 1000) & 0xFFFFFFFF


def move(to_x, to_y):
    send(POINTER, 1, struct.pack("=IIIII", now(), to_x, to_y, width, height))  # motion_absolute
    send(POINTER, 4)  # frame


def button(state):
    send(POINTER, 2, struct.pack("=III", now(), 0x110, state))  # BTN_LEFT
    send(POINTER, 4)


def click(to_x, to_y):
    move(to_x - 2, to_y)
    time.sleep(0.2)
    move(to_x, to_y)
    time.sleep(0.2)
    button(1)
    time.sleep(0.1)
    button(0)
    time.sleep(0.5)


time.sleep(0.5)  # the app must see the new pointer before it moves
# Rune ignores the first click in a new window, so spend one on the inert top edge.
click(width // 2, 3)
click(x, y)
