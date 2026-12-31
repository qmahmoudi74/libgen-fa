use std::fs::{self, File, OpenOptions};
use std::io::{Read, Write};
use std::path::{Path, PathBuf};
use std::process::Command;
use std::sync::atomic::{AtomicU64, Ordering};
use std::sync::{Arc, Mutex};
use std::time::{Duration, Instant};

use super::storage::app_data_dir;

#[derive(Clone, Debug)]
pub struct DownloadTask {
    pub id: u64,
    pub book_id: String,
    pub title: String,
    pub extension: String,
    pub url: String,
    pub filename: String,
    pub path: String,
    pub state: String, // downloading | done | error
    pub downloaded: u64,
    pub total: u64,
    pub speed_bps: u64,
    pub error: Option<String>,
    pub created_at: u64,
}

impl DownloadTask {
    pub fn fraction(&self) -> f32 {
        if self.total > 0 && self.state == "downloading" {
            (self.downloaded as f64 / self.total as f64).clamp(0.0, 1.0) as f32
        } else if self.state == "done" {
            1.0
        } else {
            0.0
        }
    }

    pub fn percent(&self) -> u32 {
        (self.fraction() * 100.0).round() as u32
    }
}

pub fn downloads_dir() -> PathBuf {
    if let Ok(dir) = std::env::var("LIBGEN_DOWNLOAD_DIR") {
        if !dir.trim().is_empty() {
            return PathBuf::from(dir);
        }
    }
    let home = std::env::var_os("USERPROFILE")
        .or_else(|| std::env::var_os("HOME"))
        .map(PathBuf::from);
    if let Some(home) = home {
        let downloads = home.join("Downloads");
        if downloads.exists() || home.exists() {
            return downloads.join("libgen-fa");
        }
    }
    app_data_dir().join("downloads")
}

fn sanitize_filename(title: &str, extension: &str) -> String {
    let ext: String = extension
        .trim()
        .trim_start_matches('.')
        .chars()
        .filter(|c| c.is_ascii_alphanumeric())
        .collect::<String>()
        .to_lowercase();
    let mut base: String = title
        .chars()
        .map(|c| match c {
            '/' | '\\' | ':' | '*' | '?' | '"' | '<' | '>' | '|' | '\n' | '\r' | '\t' => ' ',
            c if c.is_control() => ' ',
            c => c,
        })
        .collect();
    base = base.split_whitespace().collect::<Vec<_>>().join(" ");
    base = base.trim_matches(|c: char| c == '.' || c == ' ').to_string();
    // اگر عنوان از قبل پسوند دارد، پسوند تکراری اضافه نشود («book.pdf.pdf»).
    if !ext.is_empty() && base.len() > ext.len() + 1 {
        let split_at = base.len() - (ext.len() + 1);
        if base.is_char_boundary(split_at) {
            let tail = &base[split_at..];
            if tail
                .strip_prefix('.')
                .map(|found| found.eq_ignore_ascii_case(&ext))
                .unwrap_or(false)
            {
                base.truncate(split_at);
                base = base.trim_end_matches(|c: char| c == '.' || c == ' ').to_string();
            }
        }
    }
    if base.is_empty() {
        base = "book".into();
    }
    if base.chars().count() > 110 {
        base = base.chars().take(110).collect::<String>().trim_end().to_string();
    }
    if base.is_empty() {
        base = "book".into();
    }
    if ext.is_empty() {
        base
    } else {
        format!("{base}.{ext}")
    }
}

fn part_path_for(final_path: &Path) -> PathBuf {
    let ext = final_path
        .extension()
        .and_then(|e| e.to_str())
        .unwrap_or("bin");
    final_path.with_extension(format!("{ext}.part"))
}

fn unique_path(dir: &Path, filename: &str) -> PathBuf {
    let initial = dir.join(filename);
    if !initial.exists() && !part_path_for(&initial).exists() {
        return initial;
    }
    let path = Path::new(filename);
    let stem = path
        .file_stem()
        .and_then(|s| s.to_str())
        .unwrap_or("book");
    let ext = path.extension().and_then(|s| s.to_str()).unwrap_or("");
    for index in 2..1000 {
        let name = if ext.is_empty() {
            format!("{stem} ({index})")
        } else {
            format!("{stem} ({index}).{ext}")
        };
        let candidate = dir.join(name);
        if !candidate.exists() && !part_path_for(&candidate).exists() {
            return candidate;
        }
    }
    let fallback = if ext.is_empty() {
        dir.join(format!("{stem}-{}", now_secs()))
    } else {
        dir.join(format!("{stem}-{}.{}", now_secs(), ext))
    };
    fallback
}

fn now_secs() -> u64 {
    std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .map(|d| d.as_secs())
        .unwrap_or(0)
}

pub struct DownloadManager {
    tasks: Arc<Mutex<Vec<DownloadTask>>>,
    next_id: AtomicU64,
    client: reqwest::blocking::Client,
    dir: PathBuf,
}

impl DownloadManager {
    pub fn new() -> Arc<Self> {
        let client = reqwest::blocking::Client::builder()
            .user_agent("libgen-fa-desktop/2.0")
            .connect_timeout(Duration::from_secs(20))
            .build()
            .unwrap_or_else(|_| reqwest::blocking::Client::new());
        Arc::new(Self {
            tasks: Arc::new(Mutex::new(Vec::new())),
            next_id: AtomicU64::new(1),
            client,
            dir: downloads_dir(),
        })
    }

    pub fn dir(&self) -> PathBuf {
        self.dir.clone()
    }

    pub fn list(&self) -> Vec<DownloadTask> {
        match self.tasks.lock() {
            Ok(tasks) => {
                let mut items = tasks.clone();
                items.sort_by(|a, b| b.id.cmp(&a.id));
                items
            }
            Err(_) => Vec::new(),
        }
    }

    pub fn active_count(&self) -> usize {
        self.tasks
            .lock()
            .map(|tasks| tasks.iter().filter(|t| t.state == "downloading").count())
            .unwrap_or(0)
    }

    pub fn get(&self, book_id: &str) -> Option<DownloadTask> {
        let tasks = self.tasks.lock().ok()?;
        tasks
            .iter()
            .rev()
            .find(|task| task.book_id == book_id)
            .cloned()
    }

    pub fn start(
        self: &Arc<Self>,
        book_id: &str,
        title: &str,
        extension: &str,
        url: &str,
    ) -> Result<u64, String> {
        if url.trim().is_empty() {
            return Err("لینک دانلود این کتاب در دسترس نیست".into());
        }
        let mut tasks = self.tasks.lock().map_err(|_| "وضعیت دانلود قفل شد".to_string())?;
        if let Some(existing) = tasks
            .iter()
            .rev()
            .find(|task| task.book_id == book_id && task.state == "downloading")
        {
            return Ok(existing.id);
        }
        if let Some(existing) = tasks
            .iter()
            .rev()
            .find(|task| task.book_id == book_id && task.state == "done")
        {
            if Path::new(&existing.path).exists() {
                return Ok(existing.id);
            }
        }
        let _ = fs::create_dir_all(&self.dir);
        let filename = sanitize_filename(title, extension);
        let final_path = unique_path(&self.dir, &filename);
        // فایل .part همین‌جا رزرو می‌شود تا دو دانلود هم‌زمان با یک نام به هم نخورند؛
        // اگر از قبل بخشی از فایل دانلود شده باشد، حفظ می‌شود تا دانلود ادامه پیدا کند.
        let _ = OpenOptions::new()
            .create(true)
            .append(true)
            .open(part_path_for(&final_path));
        let filename = final_path
            .file_name()
            .and_then(|n| n.to_str())
            .unwrap_or(&filename)
            .to_string();
        let id = self.next_id.fetch_add(1, Ordering::SeqCst);
        tasks.push(DownloadTask {
            id,
            book_id: book_id.to_string(),
            title: title.to_string(),
            extension: extension.to_string(),
            url: url.to_string(),
            filename,
            path: final_path.to_string_lossy().to_string(),
            state: "downloading".into(),
            downloaded: 0,
            total: 0,
            speed_bps: 0,
            error: None,
            created_at: now_secs(),
        });
        drop(tasks);
        self.spawn_worker(id);
        Ok(id)
    }

    pub fn retry(self: &Arc<Self>, id: u64) -> bool {
        let mut found = false;
        if let Ok(mut tasks) = self.tasks.lock() {
            if let Some(task) = tasks.iter_mut().find(|task| task.id == id) {
                if task.state != "downloading" {
                    task.state = "downloading".into();
                    task.error = None;
                    task.speed_bps = 0;
                    found = true;
                }
            }
        }
        if found {
            self.spawn_worker(id);
        }
        found
    }

    pub fn remove(&self, id: u64) {
        if let Ok(mut tasks) = self.tasks.lock() {
            tasks.retain(|task| task.id != id || task.state == "downloading");
        }
    }

    pub fn open_dir(&self, path: Option<&str>) -> Result<(), String> {
        let target = path
            .map(PathBuf::from)
            .or_else(|| Some(self.dir.clone()))
            .ok_or_else(|| "مسیر دانلود مشخص نیست".to_string())?;
        let target = if target.is_file() {
            target
                .parent()
                .map(Path::to_path_buf)
                .unwrap_or(self.dir.clone())
        } else {
            target
        };
        if !target.exists() {
            let _ = fs::create_dir_all(&target);
        }
        #[cfg(target_os = "windows")]
        let mut command = {
            let mut cmd = Command::new("explorer");
            cmd.arg(&target);
            cmd
        };
        #[cfg(target_os = "macos")]
        let mut command = {
            let mut cmd = Command::new("open");
            cmd.arg(&target);
            cmd
        };
        #[cfg(all(unix, not(target_os = "macos")))]
        let mut command = {
            let mut cmd = Command::new("xdg-open");
            cmd.arg(&target);
            cmd
        };
        command
            .spawn()
            .map(|_| ())
            .map_err(|e| format!("بازکردن پوشهٔ دانلود ناموفق بود: {e}"))
    }

    fn spawn_worker(self: &Arc<Self>, id: u64) {
        let manager = Arc::clone(self);
        let _ = std::thread::Builder::new()
            .name(format!("book-download-{id}"))
            .spawn(move || manager.work(id));
    }

    fn work(&self, id: u64) {
        let Some(task) = self
            .tasks
            .lock()
            .ok()
            .and_then(|tasks| tasks.iter().find(|task| task.id == id).cloned())
        else {
            return;
        };
        let final_path = PathBuf::from(&task.path);
        let parent = final_path
            .parent()
            .map(Path::to_path_buf)
            .unwrap_or_else(|| self.dir.clone());
        let _ = fs::create_dir_all(&parent);
        let part_path = part_path_for(&final_path);
        let result = self.download(id, &task.url, &part_path, &final_path);
        if let Ok(mut tasks) = self.tasks.lock() {
            if let Some(item) = tasks.iter_mut().find(|task| task.id == id) {
                match result {
                    Ok(total) => {
                        item.state = "done".into();
                        item.downloaded = total.max(item.downloaded);
                        item.total = item.downloaded.max(1);
                        item.speed_bps = 0;
                        item.error = None;
                    }
                    Err(error) => {
                        item.state = "error".into();
                        item.speed_bps = 0;
                        item.error = Some(error);
                    }
                }
            }
        }
    }

    fn download(
        &self,
        id: u64,
        url: &str,
        part_path: &Path,
        final_path: &Path,
    ) -> Result<u64, String> {
        let mut offset = fs::metadata(part_path).map(|m| m.len()).unwrap_or(0);
        let mut request = self
            .client
            .get(url)
            .header("Accept", "*/*")
            .header("User-Agent", "Mozilla/5.0 libgen-fa/2.0");
        if offset > 0 {
            request = request.header("Range", format!("bytes={offset}-"));
        }
        let mut response = request.send().map_err(|e| format!("خطای شبکه: {e}"))?;
        if response.status().as_u16() == 416 && offset > 0 {
            let _ = fs::remove_file(part_path);
            offset = 0;
            response = self
                .client
                .get(url)
                .header("Accept", "*/*")
                .header("User-Agent", "Mozilla/5.0 libgen-fa/2.0")
                .send()
                .map_err(|e| format!("خطای شبکه: {e}"))?;
        }
        if !response.status().is_success() {
            return Err(format!("سرور دانلود پاسخ {} داد", response.status().as_u16()));
        }
        let resuming = offset > 0 && response.status().as_u16() == 206;
        let start_offset = if resuming { offset } else { 0 };
        let mut total = response
            .content_length()
            .map(|len| start_offset + len)
            .unwrap_or(0);
        let mut file = if resuming {
            OpenOptions::new()
                .create(true)
                .append(true)
                .open(part_path)
                .map_err(|e| e.to_string())?
        } else {
            File::create(part_path).map_err(|e| e.to_string())?
        };
        let mut downloaded = start_offset;
        if let Ok(mut tasks) = self.tasks.lock() {
            if let Some(task) = tasks.iter_mut().find(|task| task.id == id) {
                task.downloaded = downloaded;
                task.total = total;
                task.state = "downloading".into();
                task.error = None;
            }
        }
        let mut buffer = vec![0_u8; 128 * 1024];
        let mut sample = Instant::now();
        let mut sample_bytes = downloaded;
        let mut speed = 0.0_f64;
        loop {
            let read = response
                .read(&mut buffer)
                .map_err(|e| format!("قطع اتصال هنگام دانلود: {e}"))?;
            if read == 0 {
                break;
            }
            file.write_all(&buffer[..read]).map_err(|e| e.to_string())?;
            downloaded += read as u64;
            if sample.elapsed() >= Duration::from_millis(350) {
                let elapsed = sample.elapsed().as_secs_f64().max(0.001);
                let instant = (downloaded.saturating_sub(sample_bytes)) as f64 / elapsed;
                speed = if speed <= 0.0 {
                    instant
                } else {
                    speed * 0.6 + instant * 0.4
                };
                sample = Instant::now();
                sample_bytes = downloaded;
                if let Ok(mut tasks) = self.tasks.lock() {
                    if let Some(task) = tasks.iter_mut().find(|task| task.id == id) {
                        task.downloaded = downloaded;
                        task.total = total;
                        task.speed_bps = speed as u64;
                    }
                }
            }
        }
        file.flush().map_err(|e| e.to_string())?;
        drop(file);
        let actual = fs::metadata(part_path).map(|m| m.len()).unwrap_or(downloaded);
        if total == 0 {
            total = actual;
        }
        if response.content_length().is_some() && actual < total {
            return Err(format!(
                "دانلود کامل نشد ({actual} از {total} بایت)؛ دوباره تلاش کنید"
            ));
        }
        if final_path.exists() {
            let _ = fs::remove_file(final_path);
        }
        fs::rename(part_path, final_path).map_err(|e| format!("ذخیرهٔ فایل ناموفق بود: {e}"))?;
        if let Ok(mut tasks) = self.tasks.lock() {
            if let Some(task) = tasks.iter_mut().find(|task| task.id == id) {
                task.downloaded = actual;
                task.total = actual;
            }
        }
        Ok(actual)
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::io::{BufRead, BufReader};
    use std::net::TcpListener;
    use std::sync::atomic::AtomicBool;

    fn spawn_server(
        payload: Vec<u8>,
        truncate_first: bool,
    ) -> (String, Arc<Mutex<Vec<Option<u64>>>>, Arc<AtomicBool>, Arc<AtomicBool>) {
        let listener = TcpListener::bind("127.0.0.1:0").expect("bind test server");
        listener.set_nonblocking(true).expect("nonblocking listener");
        let address = listener.local_addr().expect("server address");
        let payload = Arc::new(payload);
        let requests = Arc::new(Mutex::new(Vec::new()));
        let stop = Arc::new(AtomicBool::new(false));
        let truncate = Arc::new(AtomicBool::new(truncate_first));
        let thread_requests = Arc::clone(&requests);
        let thread_stop = Arc::clone(&stop);
        let thread_truncate = Arc::clone(&truncate);
        std::thread::spawn(move || {
            while !thread_stop.load(Ordering::SeqCst) {
                match listener.accept() {
                    Ok((mut stream, _)) => {
                        let _ = stream.set_nonblocking(false);
                        let mut reader = BufReader::new(stream.try_clone().expect("clone stream"));
                        let mut request_line = String::new();
                        let _ = reader.read_line(&mut request_line);
                        let mut range_start: Option<u64> = None;
                        loop {
                            let mut line = String::new();
                            match reader.read_line(&mut line) {
                                Ok(0) => break,
                                Ok(_) => {
                                    let lower = line.to_ascii_lowercase();
                                    if let Some(rest) = lower.strip_prefix("range: bytes=") {
                                        range_start = rest
                                            .split('-')
                                            .next()
                                            .and_then(|value| value.trim().parse::<u64>().ok());
                                    }
                                    if line.trim().is_empty() {
                                        break;
                                    }
                                }
                                Err(_) => break,
                            }
                        }
                        if let Ok(mut log) = thread_requests.lock() {
                            log.push(range_start);
                        }
                        let total = payload.len();
                        let (header, body, cut) = match range_start {
                            Some(start) => {
                                let start = (start as usize).min(total);
                                let body = &payload[start..];
                                let header = format!(
                                    "HTTP/1.1 206 Partial Content\r\nContent-Length: {}\r\nContent-Range: bytes {}-{}/{}\r\nAccept-Ranges: bytes\r\nConnection: close\r\n\r\n",
                                    body.len(),
                                    start,
                                    total.saturating_sub(1),
                                    total
                                );
                                (header, body, false)
                            }
                            None => {
                                let cut = thread_truncate.swap(false, Ordering::SeqCst) && total > 50_000;
                                let header = format!(
                                    "HTTP/1.1 200 OK\r\nContent-Length: {}\r\nAccept-Ranges: bytes\r\nConnection: close\r\n\r\n",
                                    total
                                );
                                let body = if cut { &payload[..50_000] } else { &payload[..] };
                                (header, body, cut)
                            }
                        };
                        let _ = stream.write_all(header.as_bytes());
                        let _ = stream.write_all(body);
                        let _ = stream.flush();
                        if cut {
                            // بستن ناگهانی اتصال برای شبیه‌سازی قطع دانلود
                            let _ = stream.shutdown(std::net::Shutdown::Both);
                        }
                    }
                    Err(error) if error.kind() == std::io::ErrorKind::WouldBlock => {
                        std::thread::sleep(Duration::from_millis(8));
                    }
                    Err(_) => break,
                }
            }
        });
        (
            format!("http://{address}/book.bin"),
            requests,
            stop,
            truncate,
        )
    }

    fn wait_finished(manager: &Arc<DownloadManager>, id: u64) -> DownloadTask {
        let deadline = Instant::now() + Duration::from_secs(20);
        loop {
            let task = manager
                .tasks
                .lock()
                .expect("tasks lock")
                .iter()
                .find(|task| task.id == id)
                .cloned()
                .expect("task exists");
            if task.state != "downloading" {
                return task;
            }
            assert!(Instant::now() < deadline, "download timed out: {task:?}");
            std::thread::sleep(Duration::from_millis(15));
        }
    }

    #[test]
    fn downloads_and_resumes_inside_app() {
        let stamp = format!("{}-{}", std::process::id(), now_secs());
        let dir = std::env::temp_dir().join(format!("libgen-fa-dl-test-{stamp}"));
        let _ = fs::remove_dir_all(&dir);
        // تنها تستی است که این متغیر محیطی را تغییر می‌دهد.
        unsafe {
            std::env::set_var("LIBGEN_DOWNLOAD_DIR", &dir);
        }
        let payload: Vec<u8> = (0..210_000).map(|i| ((i * 31) % 251) as u8).collect();
        let (url, _requests, stop, truncate) = spawn_server(payload.clone(), false);
        let manager = DownloadManager::new();
        assert_eq!(manager.dir(), dir);
        assert!(manager.start("empty", "x", "pdf", "   ").is_err());

        // دانلود کامل + نام‌گذاری امن + حذف پسوند تکراری
        let id = manager
            .start("book-1", "My: Book / Title?.pdf", "pdf", &url)
            .expect("start download");
        let task = wait_finished(&manager, id);
        assert_eq!(task.state, "done", "{:?}", task.error);
        assert_eq!(task.filename, "My Book Title.pdf");
        assert_eq!(task.downloaded, payload.len() as u64);
        assert_eq!(task.total, payload.len() as u64);
        assert_eq!(fs::read(&task.path).expect("downloaded file"), payload);

        // نام تکراری برای کتاب دیگر
        let id2 = manager
            .start("book-2", "My Book Title", "pdf", &url)
            .expect("start second download");
        let task2 = wait_finished(&manager, id2);
        assert_eq!(task2.state, "done");
        assert_eq!(task2.filename, "My Book Title (2).pdf");

        // قطع اتصال، خطا و ادامهٔ دانلود با Range از همان .part
        let (flaky_url, flaky_requests, flaky_stop, flaky_truncate) =
            spawn_server(payload.clone(), true);
        let id3 = manager
            .start("book-3", "Resume Book", "pdf", &flaky_url)
            .expect("start flaky download");
        let failed = wait_finished(&manager, id3);
        assert_eq!(failed.state, "error");
        let part = part_path_for(Path::new(&failed.path));
        assert!(part.exists());
        let partial_len = fs::metadata(&part).expect("part metadata").len();
        assert!(partial_len > 0, "partial data should be kept");
        assert!(manager.retry(id3));
        let resumed = wait_finished(&manager, id3);
        assert_eq!(resumed.state, "done", "{:?}", resumed.error);
        assert_eq!(fs::read(&resumed.path).expect("resumed file"), payload);
        let ranges = flaky_requests.lock().expect("requests lock").clone();
        assert!(
            ranges.iter().any(|start| *start == Some(partial_len)),
            "retry should request Range from {partial_len}: {ranges:?}"
        );

        stop.store(true, Ordering::SeqCst);
        flaky_stop.store(true, Ordering::SeqCst);
        let _ = truncate.load(Ordering::SeqCst);
        let _ = flaky_truncate.load(Ordering::SeqCst);
        let _ = fs::remove_dir_all(&dir);
        unsafe {
            std::env::remove_var("LIBGEN_DOWNLOAD_DIR");
        }
    }
}
