//! The web wrapper baseline: the React Native app's web export in the system's WebKitGTK.
fn main() {
    tauri::Builder::default()
        .run(tauri::generate_context!())
        .expect("Tauri failed");
}
