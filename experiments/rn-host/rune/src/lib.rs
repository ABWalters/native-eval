//! `librn_rune`: the host's drawing library on Rune's public API, unmodified. Every mounted node is
//! an absolutely placed Rune element, built again after each change, as a Rune app's view is.

mod ffi;
mod scene;
mod view;

use std::cell::RefCell;
use std::collections::HashMap;
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Mutex, OnceLock};

use rune::{AppSpec, Cx, El, TextEdit, Tx, Waker};

use crate::ffi::Callbacks;
use crate::scene::{Scene, UNIT};

/// The families the app names, registered from the files in `RNHOST_FONTS`.
const SANS: &str = "Inter";
const MONO: &str = "JetBrains Mono";

thread_local! {
    /// Written by `apply`, read by the view. All on the drawing thread.
    static SCENE: RefCell<Scene> = RefCell::new(Scene::default());
    static CLIPBOARD: RefCell<Option<String>> = const { RefCell::new(None) };
    static CALLBACKS: RefCell<Option<Callbacks>> = const { RefCell::new(None) };
}

static WAKER: Mutex<Option<Waker>> = Mutex::new(None);
static WOKEN: AtomicBool = AtomicBool::new(false);
static DIRTY: AtomicBool = AtomicBool::new(false);
static QUIT: AtomicBool = AtomicBool::new(false);
static SIZE: OnceLock<(u32, u32)> = OnceLock::new();

pub struct Field {
    pub edit: TextEdit,
    serial: u32,
    /// What the host was last told the field holds.
    reported: String,
}

#[derive(Default)]
pub struct State {
    pub fields: HashMap<i32, Field>,
    started: bool,
}

fn callbacks() -> Callbacks {
    CALLBACKS.with_borrow(|c| c.expect("callbacks are set before the app runs"))
}

/// Carries out what the host asked for during a callback.
pub fn settle(s: &mut State, tx: &mut Tx) -> bool {
    let focus = SCENE.with_borrow_mut(|scene| {
        for (tag, node) in &scene.nodes {
            let Some(input) = &node.input else { continue };
            let field = s.fields.entry(*tag).or_insert_with(|| Field {
                edit: TextEdit::new(input.value.as_str()),
                serial: input.serial,
                reported: input.value.clone(),
            });
            if field.serial != input.serial {
                field.serial = input.serial;
                field.edit = TextEdit::new(input.value.as_str());
                field.reported.clone_from(&input.value);
            }
        }
        s.fields.retain(|tag, _| scene.nodes.contains_key(tag));
        std::mem::take(&mut scene.focus)
    });
    for (tag, on) in focus {
        if on {
            tx.focus(view::key(tag), false);
        } else {
            tx.blur();
        }
    }
    if let Some(text) = CLIPBOARD.take() {
        tx.copy(text);
    }
    if QUIT.load(Ordering::Relaxed) {
        tx.quit();
    }
    // React Native has no implicit transitions.
    tx.instant();
    DIRTY.swap(false, Ordering::Relaxed)
}

/// Tells the host of a field's new text.
pub fn edited(s: &mut State, tag: i32) {
    let Some(field) = s.fields.get_mut(&tag) else { return };
    if field.edit.text == field.reported {
        return;
    }
    field.reported.clone_from(&field.edit.text);
    let cb = callbacks();
    let text = field.reported.as_bytes();
    // SAFETY: the host's callback, on the drawing thread, with a buffer that outlives the call.
    unsafe { (cb.text)(cb.ctx, tag, text.as_ptr(), text.len() as u32) };
}

fn poll(s: &mut State, _now: f64, tx: &mut Tx) -> bool {
    let cb = callbacks();
    if !s.started {
        s.started = true;
        let (w, h) = *SIZE.get().expect("size");
        // SAFETY: as above.
        unsafe { (cb.resize)(cb.ctx, (w as f32 * UNIT) as i32, (h as f32 * UNIT) as i32, 1.0) };
    }
    if WOKEN.swap(false, Ordering::AcqRel) {
        // SAFETY: as above.
        unsafe { (cb.wake)(cb.ctx) };
    }
    settle(s, tx)
}

fn render(s: &State, _: &mut Cx<State>) -> El {
    SCENE.with_borrow(|scene| view::build(scene, s))
}

fn setup(_: &mut State, waker: Waker) {
    *WAKER.lock().unwrap() = Some(waker.clone());
    waker();
}

/// The fonts in `RNHOST_FONTS`, kept for as long as the process runs.
fn fonts() -> &'static [&'static [u8]] {
    static FONTS: OnceLock<Vec<&'static [u8]>> = OnceLock::new();
    FONTS.get_or_init(|| {
        let Some(dir) = std::env::var_os("RNHOST_FONTS") else { return Vec::new() };
        let mut paths: Vec<_> = std::fs::read_dir(dir)
            .into_iter()
            .flatten()
            .filter_map(|entry| Some(entry.ok()?.path()))
            .filter(|path| path.extension().is_some_and(|ext| ext == "ttf"))
            .collect();
        paths.sort();
        paths
            .into_iter()
            .filter_map(|path| std::fs::read(path).ok())
            .map(|bytes| &*bytes.leak())
            .collect()
    })
}

fn run(width: u32, height: u32) {
    let _ = SIZE.set((width, height));
    let spec = AppSpec::<State> {
        setup: Some(setup),
        poll: Some(poll),
        fonts: fonts(),
        families: (SANS, MONO),
        ..AppSpec::new("rnhost", (width as f32, height as f32), State::default, render)
    };
    rune::run(spec);
}
