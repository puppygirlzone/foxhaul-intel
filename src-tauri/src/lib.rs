mod logs;
mod oauth;
mod token;
mod universe;

use serde::Serialize;
use std::path::PathBuf;
use std::sync::Mutex;
use std::time::{SystemTime, UNIX_EPOCH};
use tauri::Manager;
use token::TokenSet;

struct AppState {
    http: reqwest::Client,
    session: Mutex<Option<TokenSet>>,
    log_root: Mutex<Option<PathBuf>>,
    data_dir: PathBuf,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
struct SessionStatus {
    logged_in: bool,
    name: Option<String>,
    login_configured: bool,
    report_configured: bool,
}

#[derive(Serialize)]
struct HttpBody {
    status: u16,
    body: String,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
struct AppInfo {
    version: &'static str,
    os: &'static str,
}

fn eve_client_id() -> Result<&'static str, String> {
    let id = option_env!("EVE_CLIENT_ID").unwrap_or("");
    if guard::client_id_ok(id) {
        Ok(id)
    } else {
        Err("This build has no EVE app id.".into())
    }
}

fn status_of(token: Option<&TokenSet>) -> SessionStatus {
    SessionStatus {
        logged_in: token.is_some(),
        name: token.map(|token| token.character_name.clone()),
        login_configured: guard::client_id_ok(option_env!("EVE_CLIENT_ID").unwrap_or("")),
        report_configured: guard::webhook::is_configured(option_env!("DISCORD_WEBHOOK_URL").unwrap_or("")),
    }
}

fn now_unix() -> i64 {
    SystemTime::now().duration_since(UNIX_EPOCH).map(|time| time.as_secs() as i64).unwrap_or(0)
}

fn lock_message() -> String {
    "The session could not be read.".into()
}

async fn limited(response: reqwest::Response) -> Result<HttpBody, String> {
    let status = response.status().as_u16();
    if response.content_length().unwrap_or(0) > 8_000_000 {
        return Err("The response was too large.".into());
    }
    let mut response = response;
    let mut body = Vec::new();
    while let Some(chunk) = response.chunk().await.map_err(|_| "The network request failed.".to_string())? {
        if body.len() + chunk.len() > 8_000_000 {
            return Err("The response was too large.".into());
        }
        body.extend_from_slice(&chunk);
    }
    Ok(HttpBody { status, body: guard::redact::redact(&String::from_utf8_lossy(&body)) })
}

async fn access_token(state: &AppState) -> Result<(String, i64), String> {
    let client_id = eve_client_id()?;
    let current = state.session.lock().map_err(|_| lock_message())?.clone();
    let Some(token) = current else {
        return Err("Log in to check the access list.".into());
    };
    if token.expires_at > now_unix() + 30 {
        return Ok((token.access_token, token.character_id));
    }
    let refreshed = match oauth::refresh(&state.http, client_id, &token).await {
        Ok(token) => token,
        Err(message) => {
            token::clear(&state.data_dir);
            if let Ok(mut guard) = state.session.lock() {
                *guard = None;
            }
            return Err(message);
        }
    };
    token::save(&state.data_dir, &refreshed)?;
    let access = refreshed.access_token.clone();
    let character_id = refreshed.character_id;
    *state.session.lock().map_err(|_| lock_message())? = Some(refreshed);
    Ok((access, character_id))
}

async fn authed_get(state: &AppState, url: &str) -> Result<HttpBody, String> {
    let (access, _) = access_token(state).await?;
    let first = state.http.get(url).bearer_auth(&access).header(reqwest::header::ACCEPT, "application/json").send().await.map_err(|_| "The network request failed.".to_string())?;
    let body = limited(first).await?;
    if body.status != 401 {
        return Ok(body);
    }
    if let Ok(mut guard) = state.session.lock() {
        if let Some(token) = guard.as_mut() {
            token.expires_at = 0;
        }
    }
    let (access, _) = access_token(state).await?;
    let second = state.http.get(url).bearer_auth(&access).header(reqwest::header::ACCEPT, "application/json").send().await.map_err(|_| "The network request failed.".to_string())?;
    limited(second).await
}

#[tauri::command]
async fn public_get(state: tauri::State<'_, AppState>, url: String) -> Result<HttpBody, String> {
    guard::allow::assert_public_get(&url).map_err(|message| message.to_string())?;
    let response = state.http.get(&url).header(reqwest::header::ACCEPT, "application/json").send().await.map_err(|_| "The network request failed.".to_string())?;
    limited(response).await
}

#[tauri::command]
async fn resolve_names(state: tauri::State<'_, AppState>, ids: Vec<i64>) -> Result<String, String> {
    if !guard::esi::ids_ok(&ids) {
        return Err("Those ids cannot be looked up.".into());
    }
    let response = state
        .http
        .post(guard::esi::NAMES_URL)
        .header(reqwest::header::ACCEPT, "application/json")
        .json(&ids)
        .send()
        .await
        .map_err(|_| "EVE did not return names.".to_string())?;
    let body = limited(response).await?;
    if body.status != 200 {
        return Err("EVE did not return names.".into());
    }
    Ok(body.body)
}

#[tauri::command]
async fn structure_search(state: tauri::State<'_, AppState>, name: String) -> Result<HttpBody, String> {
    let (access, character_id) = access_token(&state).await?;
    let url = guard::esi::search_url(character_id, &name).map_err(|message| message.to_string())?;
    let response = state.http.get(&url).bearer_auth(&access).header(reqwest::header::ACCEPT, "application/json").send().await.map_err(|_| "Structure search failed.".to_string())?;
    limited(response).await
}

#[tauri::command]
async fn structure_get(state: tauri::State<'_, AppState>, id: i64) -> Result<HttpBody, String> {
    let url = guard::esi::structure_url(id).map_err(|message| message.to_string())?;
    authed_get(&state, &url).await
}

#[tauri::command]
fn session_status(state: tauri::State<'_, AppState>) -> Result<SessionStatus, String> {
    let token = state.session.lock().map_err(|_| lock_message())?;
    Ok(status_of(token.as_ref()))
}

#[tauri::command]
async fn login(state: tauri::State<'_, AppState>) -> Result<SessionStatus, String> {
    let client_id = eve_client_id()?;
    let token = oauth::login(&state.http, client_id).await?;
    token::save(&state.data_dir, &token)?;
    let status = status_of(Some(&token));
    *state.session.lock().map_err(|_| lock_message())? = Some(token);
    Ok(status)
}

#[tauri::command]
fn logout(state: tauri::State<'_, AppState>) -> Result<SessionStatus, String> {
    token::clear(&state.data_dir);
    *state.session.lock().map_err(|_| lock_message())? = None;
    Ok(status_of(None))
}

#[tauri::command]
async fn set_waypoint(state: tauri::State<'_, AppState>, destination_id: i64) -> Result<(), String> {
    let url = guard::esi::waypoint_url(destination_id).map_err(|message| message.to_string())?;
    let (access, _) = access_token(&state).await?;
    let response = state.http.post(&url).bearer_auth(&access).header(reqwest::header::CONTENT_LENGTH, "0").send().await.map_err(|_| "EVE did not set the destination.".to_string())?;
    if response.status().is_success() {
        return Ok(());
    }
    if response.status().as_u16() == 401 {
        return Err("Log in to set a destination in EVE.".into());
    }
    Err("EVE did not set the destination.".into())
}

#[tauri::command]
async fn send_diagnostic(state: tauri::State<'_, AppState>, text: String) -> Result<(), String> {
    let hook = option_env!("DISCORD_WEBHOOK_URL").unwrap_or("");
    if !guard::webhook::is_configured(hook) {
        return Err("This build has no report destination.".into());
    }
    let redacted = guard::redact::redact(&text);
    let content: String = redacted.chars().take(1800).collect();
    let response = state
        .http
        .post(hook)
        .json(&serde_json::json!({ "content": content }))
        .send()
        .await
        .map_err(|_| "The report could not be sent.".to_string())?;
    if response.status().is_success() {
        return Ok(());
    }
    Err("The report could not be sent.".into())
}

#[tauri::command]
fn open_page(url: String) -> Result<(), String> {
    if !zkill_page(&url) {
        return Err("Refusing to open this address.".into());
    }
    open::that(&url).map_err(|_| "Could not open the browser.".to_string())
}

fn zkill_page(url: &str) -> bool {
    if url.contains('?') || url.contains('#') {
        return false;
    }
    let Some(rest) = url.strip_prefix("https://zkillboard.com/") else { return false };
    let mut parts = rest.split('/');
    let kind = parts.next();
    let id = parts.next();
    let tail = parts.next();
    let kind_ok = matches!(kind, Some("kill" | "character" | "system"));
    let id_ok = id.is_some_and(|id| !id.is_empty() && id != "0" && id.bytes().all(|byte| byte.is_ascii_digit()));
    kind_ok && id_ok && tail == Some("") && parts.next().is_none()
}

#[tauri::command]
fn app_info() -> AppInfo {
    AppInfo { version: env!("CARGO_PKG_VERSION"), os: std::env::consts::OS }
}

#[tauri::command]
async fn load_universe(app: tauri::AppHandle) -> Result<String, String> {
    let path = universe_file(&app)?;
    tauri::async_runtime::spawn_blocking(move || universe::read_snapshot(&path))
        .await
        .map_err(|_| "The star map could not be read.".to_string())?
}

/// Paths under Tauri's resource directory. `tauri.conf.json` lists
/// `resources/universe.sqlite`, and the bundler keeps that directory, so an
/// installed package has the file at `$RESOURCE/resources/universe.sqlite`
/// (`/usr/lib/FoxHaul Intel/resources/universe.sqlite` on Linux). A lookup of
/// bare `universe.sqlite` misses it and the app says the snapshot is missing.
const SNAPSHOT_RELATIVES: &[&str] = &["resources/universe.sqlite", "universe.sqlite"];

fn universe_file(app: &tauri::AppHandle) -> Result<PathBuf, String> {
    for relative in SNAPSHOT_RELATIVES {
        if let Ok(resource) = app.path().resolve(relative, tauri::path::BaseDirectory::Resource) {
            if resource.is_file() {
                return Ok(resource);
            }
        }
    }
    let dev = PathBuf::from(env!("CARGO_MANIFEST_DIR")).join("resources").join("universe.sqlite");
    if dev.is_file() {
        return Ok(dev);
    }
    Err("The star map snapshot is missing from this build.".into())
}

#[tauri::command]
async fn pick_log_folder(state: tauri::State<'_, AppState>) -> Result<Option<String>, String> {
    let picked = tauri::async_runtime::spawn_blocking(|| rfd::FileDialog::new().set_title("EVE logs folder").pick_folder())
        .await
        .map_err(|_| "The folder picker failed.".to_string())?;
    let Some(path) = picked else { return Ok(None) };
    Ok(Some(store_logs(&state, path)?))
}

#[tauri::command]
fn use_log_folder(state: tauri::State<'_, AppState>, path: String) -> Result<String, String> {
    store_logs(&state, PathBuf::from(path))
}

#[tauri::command]
fn guess_log_folder(state: tauri::State<'_, AppState>) -> Result<Option<String>, String> {
    let Some(path) = logs::guess() else { return Ok(None) };
    Ok(Some(store_logs(&state, path)?))
}

fn store_logs(state: &AppState, path: PathBuf) -> Result<String, String> {
    let canon = logs::set_root(path)?;
    let text = canon.to_string_lossy().to_string();
    *state.log_root.lock().map_err(|_| lock_message())? = Some(canon);
    Ok(text)
}

#[tauri::command]
fn list_log_files(state: tauri::State<'_, AppState>) -> Result<Vec<String>, String> {
    let root = state.log_root.lock().map_err(|_| lock_message())?;
    let Some(root) = root.as_ref() else { return Ok(Vec::new()) };
    Ok(logs::list(root))
}

#[tauri::command]
fn read_log_file(state: tauri::State<'_, AppState>, relative: String) -> Result<String, String> {
    let root = state.log_root.lock().map_err(|_| lock_message())?;
    let Some(root) = root.as_ref() else { return Err("Pick the EVE logs folder first.".into()) };
    logs::read_tail(root, &relative)
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .setup(|app| {
            let dir = app.path().app_data_dir().unwrap_or_else(|_| std::env::temp_dir().join("foxhaul-intel"));
            let _ = std::fs::create_dir_all(&dir);
            let http = reqwest::Client::builder()
                .redirect(reqwest::redirect::Policy::none())
                .user_agent("FoxHaul Intel")
                .timeout(std::time::Duration::from_secs(25))
                .build()
                .expect("http client");
            app.manage(AppState {
                http,
                session: Mutex::new(token::load(&dir)),
                log_root: Mutex::new(None),
                data_dir: dir,
            });
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            public_get,
            resolve_names,
            structure_search,
            structure_get,
            session_status,
            login,
            logout,
            set_waypoint,
            send_diagnostic,
            open_page,
            app_info,
            load_universe,
            pick_log_folder,
            use_log_folder,
            guess_log_folder,
            list_log_files,
            read_log_file
        ])
        .run(tauri::generate_context!())
        .expect("error while running FoxHaul Intel");
}

#[cfg(test)]
mod tests {
    use super::SNAPSHOT_RELATIVES;

    #[test]
    fn packaged_star_map_uses_the_path_the_installer_ships() {
        let conf: serde_json::Value = serde_json::from_str(include_str!("../tauri.conf.json")).expect("tauri.conf.json");
        let listed = conf["bundle"]["resources"]
            .as_array()
            .expect("bundle.resources list")
            .iter()
            .filter_map(|value| value.as_str())
            .collect::<Vec<_>>();
        assert!(
            listed.contains(&SNAPSHOT_RELATIVES[0]),
            "the first lookup must be a path Tauri copies into the package, listed {listed:?}"
        );
        let dev = std::path::PathBuf::from(env!("CARGO_MANIFEST_DIR")).join("resources").join("universe.sqlite");
        assert!(dev.is_file(), "src-tauri/resources/universe.sqlite has to be in the repo");
    }
}
