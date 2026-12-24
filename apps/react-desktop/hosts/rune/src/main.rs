//! The Rune window: tree commands arrive on stdin, events leave on stdout (`../../launch.sh`).
use std::io::{BufRead, Write};
use std::sync::mpsc;
use std::thread;
use std::time::Duration;

use rune_embed::{EmbedOptions, build_app, encode_event_json, parse_command_json};

fn main() -> Result<(), Box<dyn std::error::Error>> {
    let (app, handle) = build_app(EmbedOptions::new().title("Pocket Review").size(390.0, 844.0));
    handle.set_on_event(|event| {
        if let Ok(line) = encode_event_json(&event) {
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
            if let Some(text) = clipboard_text(&line) {
                let offer = rune::ClipboardOffer::new().text(text);
                if let Err(error) = rune::clipboard::clipboard_write_formats(offer) {
                    eprintln!("pocket-review: copy failed: {error:?}");
                }
                continue;
            }
            match parse_command_json(&line) {
                Ok(command) => {
                    commands.dispatch(command);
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

fn clipboard_text(line: &str) -> Option<String> {
    if !line.starts_with("{\"clipboard\"") {
        return None;
    }
    let value: serde_json::Value = serde_json::from_str(line).ok()?;
    Some(value.get("clipboard")?.as_str()?.to_owned())
}
