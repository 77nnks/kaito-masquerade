// ゲームの中身はすべて TypeScript 側にあり、Rust 側はウィンドウを開くだけ
#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
