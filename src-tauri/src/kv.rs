use std::collections::hash_map::DefaultHasher;
use std::fs;
use std::hash::{Hash, Hasher};
use std::path::PathBuf;

/// 桌面端把 KV 存成一个个文件，放在应用数据目录下。
pub struct KvStore {
    dir: PathBuf,
}

impl KvStore {
    pub fn new(dir: PathBuf) -> Self {
        Self { dir }
    }

    pub fn path_for(&self, key: &str) -> PathBuf {
        self.dir.join(file_name_for(key))
    }

    pub fn get(&self, key: &str) -> Result<Option<String>, String> {
        match fs::read_to_string(self.path_for(key)) {
            Ok(text) => Ok(Some(text)),
            Err(e) if e.kind() == std::io::ErrorKind::NotFound => Ok(None),
            Err(e) => Err(e.to_string()),
        }
    }

    pub fn set(&self, key: &str, value: &str) -> Result<(), String> {
        fs::create_dir_all(&self.dir).map_err(|e| e.to_string())?;
        let path = self.path_for(key);
        // 先写临时文件再改名，避免写到一半断电留下半截 JSON
        let tmp = path.with_extension("tmp");
        fs::write(&tmp, value).map_err(|e| e.to_string())?;
        fs::rename(&tmp, &path).map_err(|e| e.to_string())?;
        Ok(())
    }

    pub fn remove(&self, key: &str) -> Result<(), String> {
        match fs::remove_file(self.path_for(key)) {
            Ok(()) => Ok(()),
            Err(e) if e.kind() == std::io::ErrorKind::NotFound => Ok(()),
            Err(e) => Err(e.to_string()),
        }
    }
}

/// 键里可能有斜杠和中文，文件名只留安全字符，再拼一段哈希防撞名
fn file_name_for(key: &str) -> String {
    let mut safe = String::with_capacity(key.len());
    for ch in key.chars() {
        if ch.is_ascii_alphanumeric() || ch == '-' || ch == '_' || ch == '.' {
            safe.push(ch);
        } else {
            safe.push('_');
        }
    }
    if safe.len() > 60 {
        safe.truncate(60);
    }
    let mut hasher = DefaultHasher::new();
    key.hash(&mut hasher);
    format!("{safe}-{:016x}.json", hasher.finish())
}

#[cfg(test)]
mod tests {
    use super::*;

    fn temp_store(tag: &str) -> KvStore {
        let dir = std::env::temp_dir().join(format!("sellers-kv-{tag}"));
        let _ = fs::remove_dir_all(&dir);
        KvStore::new(dir)
    }

    #[test]
    fn 不同键不会撞文件名() {
        assert_ne!(file_name_for("cart.a"), file_name_for("cart.b"));
        assert_ne!(file_name_for("cart/a"), file_name_for("cart\\a"));
        assert!(file_name_for("活动/一").ends_with(".json"));
    }

    #[test]
    fn 写入读取删除一轮() {
        let store = temp_store("roundtrip");
        assert_eq!(store.get("sellers.activities").unwrap(), None);
        store.set("sellers.activities", "[{\"id\":\"a\"}]").unwrap();
        assert_eq!(
            store.get("sellers.activities").unwrap().as_deref(),
            Some("[{\"id\":\"a\"}]")
        );
        store.remove("sellers.activities").unwrap();
        assert_eq!(store.get("sellers.activities").unwrap(), None);
    }

    #[test]
    fn 覆盖写不会留下临时文件() {
        let store = temp_store("overwrite");
        store.set("k", "1").unwrap();
        store.set("k", "2").unwrap();
        assert_eq!(store.get("k").unwrap().as_deref(), Some("2"));
        let leftovers: Vec<_> = fs::read_dir(&store.dir)
            .unwrap()
            .filter_map(|e| e.ok())
            .filter(|e| e.path().extension().map(|x| x == "tmp").unwrap_or(false))
            .collect();
        assert!(leftovers.is_empty());
    }
}
