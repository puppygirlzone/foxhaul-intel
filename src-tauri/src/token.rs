use serde::{Deserialize, Serialize};
use std::fs;
use std::io::Write;
use std::path::{Path, PathBuf};

#[derive(Clone, Serialize, Deserialize)]
pub struct TokenSet {
    pub access_token: String,
    pub refresh_token: String,
    pub expires_at: i64,
    pub character_id: i64,
    pub character_name: String,
}

const SERVICE: &str = "space.foxhaul.intel";
const ACCOUNT: &str = "esi";

pub fn load(data_dir: &Path) -> Option<TokenSet> {
    if let Some(token) = keyring_load() {
        return Some(token);
    }
    let text = fs::read_to_string(file(data_dir)).ok()?;
    serde_json::from_str(&text).ok()
}

pub fn save(data_dir: &Path, token: &TokenSet) -> Result<(), String> {
    let json = serde_json::to_string(token).map_err(|_| "Could not store the EVE login.".to_string())?;
    if keyring_save(&json).is_ok() {
        let _ = fs::remove_file(file(data_dir));
        return Ok(());
    }
    write_file(data_dir, &json)
}

pub fn clear(data_dir: &Path) {
    if let Ok(entry) = keyring::Entry::new(SERVICE, ACCOUNT) {
        let _ = entry.delete_credential();
    }
    let _ = fs::remove_file(file(data_dir));
}

fn file(data_dir: &Path) -> PathBuf {
    data_dir.join("esi-token.json")
}

fn keyring_load() -> Option<TokenSet> {
    let entry = keyring::Entry::new(SERVICE, ACCOUNT).ok()?;
    let json = entry.get_password().ok()?;
    serde_json::from_str(&json).ok()
}

fn keyring_save(json: &str) -> Result<(), ()> {
    let entry = keyring::Entry::new(SERVICE, ACCOUNT).map_err(|_| ())?;
    entry.set_password(json).map_err(|_| ())
}

fn write_file(data_dir: &Path, json: &str) -> Result<(), String> {
    fs::create_dir_all(data_dir).map_err(|_| "Could not store the EVE login.".to_string())?;
    let path = file(data_dir);
    let tmp = data_dir.join("esi-token.json.tmp");
    {
        let mut options = fs::OpenOptions::new();
        options.create(true).write(true).truncate(true);
        #[cfg(unix)]
        {
            use std::os::unix::fs::OpenOptionsExt;
            options.mode(0o600);
        }
        let mut handle = options.open(&tmp).map_err(|_| "Could not store the EVE login.".to_string())?;
        handle.write_all(json.as_bytes()).map_err(|_| "Could not store the EVE login.".to_string())?;
    }
    #[cfg(unix)]
    {
        use std::os::unix::fs::PermissionsExt;
        let _ = fs::set_permissions(&tmp, fs::Permissions::from_mode(0o600));
    }
    fs::rename(&tmp, &path).map_err(|_| "Could not store the EVE login.".to_string())
}
