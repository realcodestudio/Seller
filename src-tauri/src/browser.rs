use std::process::Command;

/// 交给系统 shell 之前先卡死字符集，`& | < > ^ % ! " ' \` $` 一律不许出现
fn web_url(url: &str) -> bool {
    let scheme = url.starts_with("https://") || url.starts_with("http://");
    scheme
        && url.len() <= 2000
        && url.chars().all(|c| {
            c.is_ascii_alphanumeric()
                || matches!(c, '.' | ':' | '/' | '_' | '-' | '?' | '=' | '#' | '~' | '+' | '@')
        })
}

/// 用系统默认浏览器打开外部链接
#[tauri::command]
pub fn open_url(url: String) -> Result<(), String> {
    if !web_url(&url) {
        return Err("链接格式不支持".into());
    }

    let mut cmd = if cfg!(windows) {
        let mut c = Command::new("cmd");
        c.args(["/C", "start", "", &url]);
        c
    } else if cfg!(target_os = "macos") {
        let mut c = Command::new("open");
        c.arg(&url);
        c
    } else {
        let mut c = Command::new("xdg-open");
        c.arg(&url);
        c
    };

    cmd.spawn().map(|_| ()).map_err(|e| e.to_string())
}
