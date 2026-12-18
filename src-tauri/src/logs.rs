use guard::path::relative_log_path;
use std::fs;
use std::path::{Path, PathBuf};
use std::time::SystemTime;

pub fn set_root(path: PathBuf) -> Result<PathBuf, String> {
    if !path.is_absolute() {
        return Err("Pick a full path to the log folder.".into());
    }
    let canon = path.canonicalize().map_err(|_| "That folder does not exist.".to_string())?;
    if !canon.is_dir() {
        return Err("That path is not a folder.".into());
    }
    Ok(canon)
}

pub fn list(root: &Path) -> Vec<String> {
    let mut found = Vec::new();
    collect(root, root, &mut found);
    found.sort_by(|a, b| b.1.cmp(&a.1));
    found.into_iter().take(40).map(|(path, _)| path).collect()
}

pub fn read_tail(root: &Path, relative: &str) -> Result<String, String> {
    let file = sandboxed(root, relative)?;
    let handle = fs::File::open(&file).map_err(|_| "That log file could not be read.".to_string())?;
    let length = handle.metadata().map(|meta| meta.len()).unwrap_or(0);
    let start = length.saturating_sub(200_000);
    use std::io::{Read, Seek, SeekFrom};
    let mut handle = handle;
    handle.seek(SeekFrom::Start(start)).map_err(|_| "That log file could not be read.".to_string())?;
    let mut bytes = Vec::new();
    handle.read_to_end(&mut bytes).map_err(|_| "That log file could not be read.".to_string())?;
    Ok(String::from_utf8_lossy(&bytes).into_owned())
}

pub fn guess() -> Option<PathBuf> {
    for candidate in candidates() {
        if candidate.is_dir() {
            return Some(candidate);
        }
    }
    None
}

fn candidates() -> Vec<PathBuf> {
    let mut out = Vec::new();
    if let Ok(home) = std::env::var("HOME") {
        let home = PathBuf::from(home);
        out.push(home.join("Documents/EVE/logs"));
        out.push(home.join(".local/share/Steam/steamapps/compatdata/8500/pfx/drive_c/users/steamuser/My Documents/EVE/logs"));
    }
    if let Ok(home) = std::env::var("USERPROFILE") {
        out.push(PathBuf::from(home).join("Documents").join("EVE").join("logs"));
    }
    out
}

fn collect(root: &Path, dir: &Path, out: &mut Vec<(String, SystemTime)>) {
    let Ok(entries) = fs::read_dir(dir) else { return };
    for entry in entries.flatten() {
        let path = entry.path();
        if path.is_dir() {
            if dir == root {
                collect(root, &path, out);
            }
            continue;
        }
        let Ok(rel) = path.strip_prefix(root) else { continue };
        let rel = rel.to_string_lossy().replace('\\', "/");
        if relative_log_path(&rel).is_none() {
            continue;
        }
        let modified = entry.metadata().and_then(|meta| meta.modified()).unwrap_or(SystemTime::UNIX_EPOCH);
        out.push((rel, modified));
    }
}

fn sandboxed(root: &Path, relative: &str) -> Result<PathBuf, String> {
    let rel = relative_log_path(relative).ok_or("That log path is not allowed.")?;
    let root = root.canonicalize().map_err(|_| "The log folder is not available.".to_string())?;
    let file = root.join(&rel).canonicalize().map_err(|_| "That log file is not in the folder.".to_string())?;
    if !file.starts_with(&root) {
        return Err("That log path is not allowed.".into());
    }
    Ok(file)
}
