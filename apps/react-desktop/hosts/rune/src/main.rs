//! The Rune window: tree commands arrive on stdin, events leave on stdout (`../../launch.sh`).
use std::io::{BufRead, Write};
use std::sync::mpsc;
use std::thread;
use std::time::Duration;

use rune_embed::{EmbedOptions, build_app, encode_event_json, parse_command_json};

fn main() -> Result<(), Box<dyn std::error::Error>> {
    let (app, handle) = build_app(EmbedOptions::new().title("Pocket Review").size(390.0, 844.0));
    let tracing = std::env::var_os("PR_TRACE").is_some();
    handle.set_on_event(move |event| {
        if let Ok(line) = encode_event_json(&event) {
            trace(tracing, "event", line.len());
            let mut out = std::io::stdout().lock();
            // A closed pipe means React is gone; the reader thread ends the window.
            let _ = writeln!(out, "{line}").and_then(|()| out.flush());
        }
    });

    let commands = handle.clone();
    let (first_tree, published) = mpsc::sync_channel(1);
    thread::spawn(move || {
        for line in std::io::stdin().lock().lines() {
            let Ok(line) = line else { break };
            trace(tracing, "line", line.len());
            if let Some(text) = clipboard_text(&line) {
                let offer = rune::ClipboardOffer::new().text(text);
                if let Err(error) = rune::clipboard::clipboard_write_formats(offer) {
                    eprintln!("pocket-review: copy failed: {error:?}");
                }
                continue;
            }
            match parse_command_json(&line) {
                Ok(command) => {
                    trace(tracing, "decoded", line.len());
                    commands.dispatch(command);
                    trace(tracing, "applied", line.len());
                    let _ = first_tree.try_send(());
                }
                Err(error) => eprintln!("pocket-review: bad line from React: {error}"),
            }
        }
        std::process::exit(0);
    });

    published
        .recv_timeout(Duration::from_secs(10))
        .map_err(|_| "React did not send a first tree")?;
    app.try_run().map_err(|error| format!("Rune failed: {error}"))?;
    Ok(())
}

/// `PR_TRACE=1`: log when each step happens (`harness/stress/trace.py`).
fn trace(on: bool, event: &str, bytes: usize) {
    if on {
        let mut now = libc::timespec { tv_sec: 0, tv_nsec: 0 };
        // Sound: `now` is a valid place to write.
        unsafe { libc::clock_gettime(libc::CLOCK_MONOTONIC, &mut now) };
        let us = now.tv_sec * 1_000_000 + now.tv_nsec / 1000;
        eprintln!("TRACE {us} host {event} {bytes}");
    }
}

fn clipboard_text(line: &str) -> Option<String> {
    if !line.starts_with("{\"clipboard\"") {
        return None;
    }
    let value: serde_json::Value = serde_json::from_str(line).ok()?;
    Some(value.get("clipboard")?.as_str()?.to_owned())
}
