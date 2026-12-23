//! Pocket Review: the PR inbox and the PR reading screen (Changes tab), built with Rune.

#![forbid(unsafe_code)]

mod data;
mod feedback;
mod highlight;
mod icons;
mod model;
mod state;
mod style;
mod view;
mod view_diff;
mod view_inbox;
mod view_pill;

#[cfg(test)]
mod tests;

use rune::{AppSpec, Tx};
use state::State;

/// Ends the `Copied` label after 2 s on the virtual clock.
fn poll(s: &mut State, now: f64, _tx: &mut Tx) -> bool {
    s.expire_copied(now)
}

/// Opens the app: a window natively, a canvas on the web.
#[cfg_attr(target_arch = "wasm32", wasm_bindgen::prelude::wasm_bindgen(start))]
pub fn run() {
    rune::run(AppSpec::<State> {
        // `inbox-empty` is the test-only empty switch: the same app with no open pull requests.
        scenes: &[
            ("idle", |_| {}),
            ("inbox-empty", |s: &mut State| s.pulls.clear()),
        ],
        poll: Some(poll),
        ..AppSpec::new("Pocket Review", (390.0, 844.0), State::default, view::view)
    });
}
