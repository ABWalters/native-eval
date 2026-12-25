#!/usr/bin/env python3
"""Runs a test away from the desktop. Standard library only.

usage: harness/stress/isolate.py COMMAND...

The command gets its own D-Bus session bus, on which no service can be activated, and its own
runtime directory. It cannot see the desktop's session bus, accessibility bus or displays.
"""
import os
import subprocess
import sys
import tempfile
from pathlib import Path

# Nothing starts on this bus by itself: no portals, keyring or accessibility bus.
BUS = """<busconfig>
  <type>session</type>
  <listen>unix:tmpdir=/tmp</listen>
  <auth>EXTERNAL</auth>
  <policy context="default">
    <allow send_destination="*" eavesdrop="true"/>
    <allow eavesdrop="true"/>
    <allow own="*"/>
  </policy>
</busconfig>
"""
DESKTOP = ("DBUS_SESSION_BUS_ADDRESS", "AT_SPI_BUS_ADDRESS", "DISPLAY", "XAUTHORITY",
           "WAYLAND_DISPLAY", "WAYLAND_SOCKET", "SWAYSOCK", "HYPRLAND_INSTANCE_SIGNATURE")
MARK = "STRESS_ISOLATED"


def run(command):
    """Runs `command` isolated and returns its exit status."""
    with tempfile.TemporaryDirectory(prefix="stress.") as runtime:
        config = Path(runtime, "bus.conf")
        config.write_text(BUS)
        env = {k: v for k, v in os.environ.items() if k not in DESKTOP}
        env.update({MARK: "1", "XDG_RUNTIME_DIR": runtime})
        return subprocess.run(["dbus-run-session", f"--config-file={config}", "--", *command],
                              env=env).returncode


def isolate():
    """Starts the calling script again, isolated, unless it already is."""
    if MARK not in os.environ:
        sys.exit(run([sys.executable, *sys.argv]))


if __name__ == "__main__":
    sys.exit(run(sys.argv[1:]))
