pub mod browser;
pub mod display;
pub mod export;
pub mod kv;

use display::{DisplayServer, DisplayStatus};
use kv::KvStore;
use tauri::{Manager, State};

#[tauri::command]
fn kv_get(store: State<'_, KvStore>, key: String) -> Result<Option<String>, String> {
    store.get(&key)
}

#[tauri::command]
fn kv_set(store: State<'_, KvStore>, key: String, value: String) -> Result<(), String> {
    store.set(&key, &value)
}

#[tauri::command]
fn kv_remove(store: State<'_, KvStore>, key: String) -> Result<(), String> {
    store.remove(&key)
}

#[tauri::command]
fn display_start(server: State<'_, DisplayServer>, port: u16) -> Result<(), String> {
    server.start(port)
}

#[tauri::command]
fn display_stop(server: State<'_, DisplayServer>) -> Result<(), String> {
    server.stop();
    Ok(())
}

#[tauri::command]
fn display_update(server: State<'_, DisplayServer>, snapshot: String) -> Result<u64, String> {
    server.update(snapshot)
}

#[tauri::command]
fn display_promos(server: State<'_, DisplayServer>, images: Vec<String>) -> Result<u64, String> {
    server.update_promos(images)
}

#[tauri::command]
fn display_status(server: State<'_, DisplayServer>) -> Result<DisplayStatus, String> {
    Ok(server.status())
}

#[tauri::command]
fn display_addresses() -> Result<Vec<String>, String> {
    Ok(display::addresses())
}

pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .setup(|app| {
            let dir = app.path().app_data_dir().map_err(|e| e.to_string())?;
            app.manage(KvStore::new(dir.join("kv")));
            app.manage(DisplayServer::new());
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            kv_get,
            kv_set,
            kv_remove,
            display_start,
            display_stop,
            display_update,
            display_promos,
            display_status,
            display_addresses,
            export::save_file,
            browser::open_url
        ])
        .run(tauri::generate_context!())
        .expect("启动 Seller 失败");
}
