use std::fs;
use std::path::PathBuf;
use std::sync::mpsc;

use base64::Engine;
use tauri_plugin_dialog::DialogExt;

/// 导出文件：让用户在系统对话框里选位置，再把字节写进去。
/// 用户取消选择时返回 None。
#[tauri::command]
pub async fn save_file(
    app: tauri::AppHandle,
    filename: String,
    base64: String,
) -> Result<Option<String>, String> {
    let (tx, rx) = mpsc::channel::<Option<PathBuf>>();
    let suggested = filename.clone();

    let mut builder = app.dialog().file();
    if let Some(ext) = std::path::Path::new(&suggested)
        .extension()
        .and_then(|e| e.to_str())
        .filter(|e| !e.is_empty())
    {
        builder = builder.add_filter(ext.to_uppercase(), &[ext]);
    }
    builder.set_file_name(&suggested).save_file(move |path| {
        let picked = path.and_then(|p| p.into_path().ok());
        let _ = tx.send(picked);
    });

    let picked = rx.recv().map_err(|e| e.to_string())?;
    let Some(path) = picked else {
        return Ok(None);
    };

    let bytes = base64::engine::general_purpose::STANDARD
        .decode(base64)
        .map_err(|e| e.to_string())?;
    fs::write(&path, bytes).map_err(|e| e.to_string())?;
    Ok(Some(path.to_string_lossy().into_owned()))
}
