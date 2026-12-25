//! The Rune window: tree commands arrive on stdin, events leave on stdout (`../../launch.sh`).
#![forbid(unsafe_op_in_unsafe_fn)]

mod protocol;
mod state;
mod view;

use std::io::{BufRead, Write};
use std::sync::{Mutex, OnceLock};
use std::thread;

use rune::{App, AppSpec};

use protocol::Command;
use state::Host;

/// Writes one line to React.
pub fn send(line: &str) {
    trace("event", line.len());
    let mut out = std::io::stdout().lock();
    // A closed pipe means React is gone; the reader thread ends the window.
    let _ = writeln!(out, "{line}").and_then(|()| out.flush());
}

/// `PR_TRACE=1`: log when each step happens (`harness/stress/trace.py`).
pub fn trace(event: &str, bytes: usize) {
    static ON: OnceLock<bool> = OnceLock::new();
    if *ON.get_or_init(|| std::env::var_os("PR_TRACE").is_some()) {
        let mut now = libc::timespec {
            tv_sec: 0,
            tv_nsec: 0,
        };
        // Sound: `now` is a valid place to write.
        unsafe { libc::clock_gettime(libc::CLOCK_MONOTONIC, &mut now) };
        let us = now.tv_sec * 1_000_000 + now.tv_nsec / 1000;
        eprintln!("TRACE {us} host {event} {bytes}");
    }
}

/// The next command from React, with clipboard lines dealt with here.
fn read(lines: &mut impl Iterator<Item = std::io::Result<String>>) -> Option<(Command, usize)> {
    for line in lines {
        let line = line.ok()?;
        trace("line", line.len());
        match serde_json::from_str::<Command>(&line) {
            Ok(Command {
                clipboard: Some(text),
                ..
            }) => {
                let offer = rune::ClipboardOffer::new().text(text);
                if let Err(error) = rune::clipboard::clipboard_write_formats(offer) {
                    eprintln!("pocket-review: copy failed: {error:?}");
                }
            }
            Ok(command) => {
                trace("decoded", line.len());
                return Some((command, line.len()));
            }
            Err(error) => eprintln!("pocket-review: bad line from React: {error}"),
        }
    }
    None
}

fn main() -> Result<(), Box<dyn std::error::Error>> {
    let mut lines = std::io::stdin().lock().lines();
    // The window opens with the first tree in it.
    let mut host = Host::default();
    while host.tree.is_none() {
        let (command, size) = read(&mut lines).ok_or("React did not send a tree")?;
        host.apply(command, None);
        trace("applied", size);
    }
    drop(lines);
    let first = Mutex::new(Some(host));
    let spec = AppSpec::new("Pocket Review", (390.0, 844.0), Host::default, view::view);
    let app = App::new(spec).init(move || {
        first
            .lock()
            .ok()
            .and_then(|mut h| h.take())
            .unwrap_or_default()
    });
    let handle = app.handle();
    thread::spawn(move || {
        let mut lines = std::io::stdin().lock().lines();
        while let Some((command, size)) = read(&mut lines) {
            handle.update_if(move |host: &mut Host, tx| {
                let changed = host.apply(command, Some(tx));
                trace("applied", size);
                changed
            });
        }
        std::process::exit(0);
    });
    app.try_run()
        .map_err(|error| format!("Rune failed: {error}"))?;
    Ok(())
}
