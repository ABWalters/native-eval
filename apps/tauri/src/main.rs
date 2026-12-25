//! The web wrapper baseline: the React Native app's web export in the system's WebKitGTK.
fn main() {
    tauri::Builder::default()
        .runtime(tauri_runtime_wry::Wry::default())
        .run(tauri::generate_context!())
        .expect("Tauri failed");
}
