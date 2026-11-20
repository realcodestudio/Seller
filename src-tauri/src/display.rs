//! 双屏模式：本机跑一个只读的局域网 HTTP 服务，平板浏览器打开 /display 给顾客看购物车。
//! 数据仍然只有收银机一份，这里只把前端推进内存的快照念给平板听。

use serde::Serialize;
use std::io::{Read, Write};
use std::net::{TcpListener, TcpStream};
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Arc, Mutex, MutexGuard};
use std::thread;
use std::time::{Duration, SystemTime, UNIX_EPOCH};

/// 顾客屏那页 HTML 单独放在 static/display.html，编译时嵌进二进制，改样式不用动 Rust
const PAGE: &str = include_str!("../static/display.html");

/// 快照大到这个字节数就不再收，免得平板轮询拖垮热点
const MAX_SNAPSHOT: usize = 12 * 1024 * 1024;
/// 只读请求行和查询串，收够这些就够判断路由了
const READ_LIMIT: usize = 8 * 1024;
/// 空车轮播的宣传图最多收几张
const MAX_PROMOS: usize = 12;

#[derive(Default)]
struct Shared {
    running: bool,
    port: u16,
    /// 每推一次快照加一，平板带上它就能跳过没变化的那次传输
    version: u64,
    snapshot: String,
    /// 空车时轮播的宣传图，存的是 data URL，走 /promo 单独取，不跟着购物车重传
    promos: Vec<String>,
    /// 整套图算出来的内容标记：平板拿它当图片网址的缓存键
    promo_tag: u64,
    /// 最近一次平板来取数据的时刻（Unix 毫秒），0 表示还没来过
    last_poll: u64,
    /// 最近来取过数据的那台设备用的地址，弹窗据此指出该输哪一个
    last_addr: String,
}

pub struct DisplayServer {
    shared: Arc<Mutex<Shared>>,
    stop: Arc<AtomicBool>,
    worker: Mutex<Option<thread::JoinHandle<()>>>,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct DisplayStatus {
    pub running: bool,
    pub port: u16,
    pub version: u64,
    pub last_poll: u64,
    pub last_addr: String,
}

/// 顾客屏显示坏了不值得把整个收银程序一起锁死，所以锁被污染时也照样取用
fn lock<T>(cell: &Mutex<T>) -> MutexGuard<'_, T> {
    cell.lock().unwrap_or_else(|e| e.into_inner())
}

fn now_ms() -> u64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_millis() as u64)
        .unwrap_or(0)
}

impl DisplayServer {
    pub fn new() -> Self {
        Self {
            shared: Arc::new(Mutex::new(Shared::default())),
            stop: Arc::new(AtomicBool::new(false)),
            worker: Mutex::new(None),
        }
    }

    /// 关掉再重开时端口可能还要半秒才还给系统，所以短促重试几次再报错
    pub fn start(&self, port: u16) -> Result<(), String> {
        if port == 0 {
            return Err("端口不能是 0".to_string());
        }
        if lock(&self.shared).running {
            return Ok(());
        }

        let mut bound: Option<TcpListener> = None;
        let mut last_err = String::new();
        for attempt in 0..6 {
            match TcpListener::bind(("0.0.0.0", port)) {
                Ok(listener) => {
                    bound = Some(listener);
                    break;
                }
                Err(e) => {
                    last_err = e.to_string();
                    if attempt < 5 {
                        thread::sleep(Duration::from_millis(200));
                    }
                }
            }
        }
        let listener =
            bound.ok_or_else(|| format!("监听 0.0.0.0:{port} 失败：{last_err}"))?;
        // 非阻塞才能一边等连接一边看停止标记，否则关服务要等到下一个请求
        listener
            .set_nonblocking(true)
            .map_err(|e| format!("无法切到非阻塞监听：{e}"))?;

        let shared = Arc::clone(&self.shared);
        let stop = Arc::clone(&self.stop);
        stop.store(false, Ordering::Relaxed);
        {
            let mut s = lock(&self.shared);
            s.running = true;
            s.port = port;
        }

        let handle = thread::spawn(move || {
            loop {
                if stop.load(Ordering::Relaxed) {
                    break;
                }
                match listener.accept() {
                    // 记下是谁来取过数据，弹窗才能指出平板该输哪一个网卡地址
                    Ok((stream, addr)) => serve(stream, addr.ip().to_string(), &shared),
                    Err(e) if e.kind() == std::io::ErrorKind::WouldBlock => {
                        thread::sleep(Duration::from_millis(120));
                    }
                    // 监听套接字本身出问题，服务就到此为止，别再空转
                    Err(_) => break,
                }
            }
            lock(&shared).running = false;
        });
        *lock(&self.worker) = Some(handle);
        Ok(())
    }

    pub fn stop(&self) {
        self.stop.store(true, Ordering::Relaxed);
        // 收服务线程最多 120ms 后会看到标记自己退出，界面这边先按已停显示
        lock(&self.shared).running = false;
        *lock(&self.worker) = None;
    }

    pub fn update(&self, snapshot: String) -> Result<u64, String> {
        if snapshot.len() > MAX_SNAPSHOT {
            return Err("购物车快照过大，顾客屏这次没有更新".to_string());
        }
        // 半截 JSON 会把平板那页的脚本一起带崩，宁可留着上一版
        serde_json::from_str::<serde_json::Value>(&snapshot)
            .map_err(|e| format!("快照不是合法 JSON：{e}"))?;
        let mut s = lock(&self.shared);
        s.version += 1;
        s.snapshot = snapshot;
        Ok(s.version)
    }

    /// 宣传图整套替换：标记按内容算，所以同一套图重启后还是同一个网址
    pub fn update_promos(&self, images: Vec<String>) -> Result<u64, String> {
        let mut kept: Vec<String> = Vec::with_capacity(images.len().min(MAX_PROMOS));
        for image in images {
            if kept.len() == MAX_PROMOS {
                break;
            }
            if !image.starts_with("data:image") {
                return Err("宣传图得是内嵌图片，这次没有更新".to_string());
            }
            kept.push(image);
        }
        let tag = promo_mark(&kept);
        let mut s = lock(&self.shared);
        s.promos = kept;
        s.promo_tag = tag;
        Ok(tag)
    }

    pub fn status(&self) -> DisplayStatus {
        let s = lock(&self.shared);
        DisplayStatus {
            running: s.running,
            port: s.port,
            version: s.version,
            last_poll: s.last_poll,
            last_addr: s.last_addr.clone(),
        }
    }
}

/// 一次连接只读一个请求就收，平板每半秒重连一次，局域网里这点开销无所谓
fn serve(mut stream: TcpStream, peer: String, shared: &Mutex<Shared>) {
    // Windows 上从非阻塞监听 accept 出来的连接会继承非阻塞，读写前必须切回阻塞
    let _ = stream.set_nonblocking(false);
    let _ = stream.set_read_timeout(Some(Duration::from_millis(1500)));
    let _ = stream.set_write_timeout(Some(Duration::from_millis(3000)));

    let mut request = String::new();
    let mut chunk = [0u8; 1024];
    loop {
        match stream.read(&mut chunk) {
            Ok(0) => break,
            Ok(n) => {
                request.push_str(String::from_utf8_lossy(&chunk[..n]).as_ref());
                if request.len() > READ_LIMIT || request.contains("\r\n\r\n") {
                    break;
                }
            }
            // 半路断开的连接不值得再回应答
            Err(_) => return,
        }
    }

    let (status, headers, body) = route(&request, peer, shared);
    let head = format!("HTTP/1.1 {status}\r\n{headers}\r\nConnection: close\r\n\r\n");
    let _ = stream.write_all(head.as_bytes());
    let _ = stream.write_all(&body);
    let _ = stream.flush();
}

fn route(request: &str, peer: String, shared: &Mutex<Shared>) -> (&'static str, String, Vec<u8>) {
    let line = request.split("\r\n").next().unwrap_or("");
    let mut words = line.split_whitespace();
    let method = words.next().unwrap_or("");
    let target = words.next().unwrap_or("/");
    if method != "GET" && method != "HEAD" {
        return plain("405 Method Not Allowed", "顾客屏只接受 GET");
    }
    match target.split('?').next().unwrap_or("/") {
        "/" | "/display" | "/index.html" => ok("text/html; charset=utf-8", PAGE.as_bytes().to_vec()),
        "/state" => state(target, peer, shared),
        // 宣传图单独一条路：平板下载一次就自己缓存，不跟着购物车反复重传
        "/promo" => promo(target, shared),
        // 平板会自己请求站点图标，回 204 省掉一次报错噪音
        "/favicon.ico" => ("204 No Content", String::new(), Vec::new()),
        _ => plain("404 Not Found", "没有这个地址"),
    }
}

fn state(target: &str, peer: String, shared: &Mutex<Shared>) -> (&'static str, String, Vec<u8>) {
    let seen = target
        .split('?')
        .nth(1)
        .and_then(|query| query.split('&').find_map(|pair| pair.strip_prefix("v=")))
        .and_then(|v| v.parse::<u64>().ok());
    let body = {
        let mut s = lock(shared);
        s.last_poll = now_ms();
        s.last_addr = peer;
        // 换宣传图不动购物车，所以哪怕这次是 unchanged 也要把图的张数和标记带回去
        let promo = format!("\"promo\":{{\"n\":{},\"tag\":{}}}", s.promos.len(), s.promo_tag);
        match seen {
            Some(v) if v == s.version && v > 0 => {
                format!("{{\"v\":{v},\"unchanged\":true,{promo}}}")
            }
            _ if s.snapshot.is_empty() => {
                format!("{{\"v\":{},\"payload\":null,{promo}}}", s.version)
            }
            _ => format!("{{\"v\":{},\"payload\":{},{promo}}}", s.version, s.snapshot),
        }
    };
    ok("application/json; charset=utf-8", body.into_bytes())
}

/// 整套宣传图的内容标记（FNV-1a）。不能用递增计数器：`/promo` 的图按一年缓存，
/// 计数器一重启就从零开始，平板会把上一轮同编号那张贴的旧缓存当成新图端出来。
fn promo_mark(images: &[String]) -> u64 {
    let mut hash: u64 = 0xcbf2_9ce4_8422_2325;
    for image in images {
        for byte in image.as_bytes() {
            hash ^= u64::from(*byte);
            hash = hash.wrapping_mul(0x0000_0100_0000_01b3);
        }
        // 分隔符：免得 ["ab","c"] 和 ["a","bc"] 算出同一个标记
        hash ^= 0xff;
        hash = hash.wrapping_mul(0x0000_0100_0000_01b3);
    }
    hash
}

/// 取第 i 张宣传图：解码后的字节直接回给平板，网址里带标记就能让 Safari 长期缓存
fn promo(target: &str, shared: &Mutex<Shared>) -> (&'static str, String, Vec<u8>) {
    let query = target.split('?').nth(1).unwrap_or("");
    let index = query
        .split('&')
        .find_map(|pair| pair.strip_prefix("i="))
        .and_then(|i| i.parse::<usize>().ok());
    let raw = index.and_then(|i| lock(shared).promos.get(i).cloned());
    match raw.as_deref().and_then(data_image) {
        Some((mime, bytes)) => (
            "200 OK",
            format!(
                "Content-Type: {mime}\r\nContent-Length: {}\r\nCache-Control: public, max-age=31536000, immutable\r\nAccess-Control-Allow-Origin: *",
                bytes.len()
            ),
            bytes,
        ),
        None => plain("404 Not Found", "没有这张宣传图"),
    }
}

fn ok(content_type: &str, body: Vec<u8>) -> (&'static str, String, Vec<u8>) {
    (
        "200 OK",
        format!(
            "Content-Type: {content_type}\r\nContent-Length: {}\r\nCache-Control: no-store\r\nAccess-Control-Allow-Origin: *",
            body.len()
        ),
        body,
    )
}

fn plain(status: &'static str, text: &str) -> (&'static str, String, Vec<u8>) {
    let body = text.as_bytes().to_vec();
    (
        status,
        format!(
            "Content-Type: text/plain; charset=utf-8\r\nContent-Length: {}\r\nCache-Control: no-store",
            body.len()
        ),
        body,
    )
}

/// data URL 拆成 MIME 和解码后的字节；不是内嵌 base64 的一律不当图看待
fn data_image(raw: &str) -> Option<(String, Vec<u8>)> {
    let (meta, payload) = raw.strip_prefix("data:")?.split_once(";base64,")?;
    let mime = if meta.is_empty() { "image/jpeg" } else { meta };
    Some((mime.to_string(), b64_decode(payload)?))
}

const B64_ALPHABET: &[u8] = b"ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";

/// 查表用的反序字母表：整张图几 MB，逐个字符去字母表里找会明显拖慢应答
const fn b64_table() -> [i16; 256] {
    let mut table = [-1i16; 256];
    let mut i = 0;
    while i < 64 {
        table[B64_ALPHABET[i] as usize] = i as i16;
        i += 1;
    }
    table
}

static B64: [i16; 256] = b64_table();

/// 标准 base64，够解 data URL；遇到填充或非法字符就到此为止
fn b64_decode(input: &str) -> Option<Vec<u8>> {
    let mut out = Vec::with_capacity(input.len() / 4 * 3);
    let mut acc: u32 = 0;
    let mut bits: u32 = 0;
    for &byte in input.as_bytes() {
        if byte == b'=' {
            break;
        }
        let value = B64[byte as usize];
        if value < 0 {
            return None;
        }
        acc = (acc << 6) | value as u32;
        bits += 6;
        if bits >= 8 {
            bits -= 8;
            out.push((acc >> bits) as u8);
        }
    }
    Some(out)
}

/// 本机网卡上的 IPv4，平板要输的地址只能从这里来：各家热点和店内 Wi-Fi 的网段都不一样
pub fn addresses() -> Vec<String> {
    ipconfig_text().map_or_else(Vec::new, |text| parse_ipconfig(&text))
}

/// 从 ipconfig 输出里挑网卡地址：只认「IPv4 地址 / IPv4 Address」这类行，
/// 网关、掩码和 DNS 的行名都不带这个标记，跟着语言变也误抓不到
fn parse_ipconfig(text: &str) -> Vec<String> {
    let mut out: Vec<String> = Vec::new();
    for line in text.lines() {
        if !line.contains("IPv4") {
            continue;
        }
        let Some(ip) = find_ipv4(line) else {
            continue;
        };
        if ip.starts_with("127.") || ip == "0.0.0.0" {
            continue;
        }
        if !out.contains(&ip) {
            out.push(ip);
        }
    }
    out
}

#[cfg(windows)]
fn ipconfig_text() -> Option<String> {
    use std::os::windows::process::CommandExt;
    use std::process::{Command, Stdio};
    let output = Command::new("ipconfig")
        .stdout(Stdio::piped())
        .stderr(Stdio::null())
        .stdin(Stdio::null())
        // 不挡住这一步的话，收银台上会闪出一个黑窗
        .creation_flags(0x0800_0000)
        .output()
        .ok()?;
    // 中文系统是 GBK 输出，按 UTF-8 读只会把汉字变成乱码字符，行里的 IPv4 标记和数字照常可读
    Some(String::from_utf8_lossy(&output.stdout).into_owned())
}

#[cfg(not(windows))]
fn ipconfig_text() -> Option<String> {
    None
}

/// 取一行里第一个合法的点分四段：MAC、日期和省略点都不会被当成地址
fn find_ipv4(line: &str) -> Option<String> {
    let mut token = String::new();
    for ch in line.chars() {
        if ch.is_ascii_digit() || ch == '.' {
            token.push(ch);
        } else {
            if let Some(ip) = as_ipv4(&token) {
                return Some(ip);
            }
            token.clear();
        }
    }
    as_ipv4(&token)
}

fn as_ipv4(token: &str) -> Option<String> {
    let parts: Vec<&str> = token.split('.').collect();
    if parts.len() != 4 {
        return None;
    }
    let mut octets = Vec::with_capacity(4);
    for part in parts {
        if part.is_empty() || part.len() > 3 || !part.bytes().all(|b| b.is_ascii_digit()) {
            return None;
        }
        let value: u16 = part.parse().ok()?;
        if value > 255 {
            return None;
        }
        octets.push(value.to_string());
    }
    Some(octets.join("."))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn 中文输出只取网卡地址() {
        let text = "以太网适配器 本地连接* 1:\r\n\
            \x20  物理地址 . . . . . . . . . : 70-5A-0F-1B-2C-3D\r\n\
            \x20  IPv4 地址 . . . . . . . . . . . . : 192.168.43.1(首选)\r\n\
            \x20  子网掩码 . . . . . . . . . . : 255.255.255.0\r\n\
            \x20  默认网关 . . . . . . . . . . . : 192.168.137.1\r\n\
            无线局域网适配器 Wi-Fi:\r\n\
            \x20  IPv4 地址 . . . . . . . . . . . . : 10.14.22.8(首选)\r\n";
        assert_eq!(parse_ipconfig(text), ["192.168.43.1", "10.14.22.8"]);
    }

    #[test]
    fn 英文输出与回环地址() {
        let text = "   IPv4 Address. . . . . . . . . . . : 127.0.0.1\n\
                    \x20  IPv4 Address. . . . . . . . . . . : 172.16.9.30\n";
        assert_eq!(parse_ipconfig(text), ["172.16.9.30"]);
    }

    #[test]
    fn 掩码越界和残缺串都不算地址() {
        assert_eq!(find_ipv4("   物理地址 . . . . . . . . . : 70-5A-0F-1B-2C-3D"), None);
        assert_eq!(find_ipv4("   IPv4 地址 . . : 999.1.1.1"), None);
        assert_eq!(find_ipv4("   IPv4 地址 . . : 192.168.43"), None);
    }

    #[test]
    fn base64_解码与_data_url_拆解() {
        assert_eq!(b64_decode("aGVsbG8=").as_deref(), Some(&b"hello"[..]));
        assert_eq!(b64_decode("QQ==").as_deref(), Some(&b"A"[..]));
        assert_eq!(b64_decode("aGVsbG8#"), None);
        let (mime, bytes) = data_image("data:image/jpeg;base64,aGVsbG8=").unwrap();
        assert_eq!(mime, "image/jpeg");
        assert_eq!(bytes, b"hello");
        assert!(data_image("http://a/b.jpg").is_none());
        assert!(data_image("data:image/png;charset=utf-8,x").is_none());
    }

    #[test]
    fn 宣传图标记只认内容() {
        let set = vec!["AAA".to_string(), "BBB".to_string()];
        assert_eq!(promo_mark(&set), promo_mark(&set.clone()));
        // 换顺序就是换了整套素材，网址必须变，否则平板拿旧缓存播错图
        let mut reordered = set.clone();
        reordered.reverse();
        assert_ne!(promo_mark(&set), promo_mark(&reordered));
        assert_ne!(promo_mark(&set), promo_mark(&set[..1]));
        assert_ne!(
            promo_mark(&["ab".to_string(), "c".to_string()]),
            promo_mark(&["a".to_string(), "bc".to_string()])
        );
    }
}
