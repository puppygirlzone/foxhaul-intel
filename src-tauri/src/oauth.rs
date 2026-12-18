use crate::token::TokenSet;
use base64::Engine;
use base64::engine::general_purpose::URL_SAFE_NO_PAD;
use rand::RngCore;
use sha2::{Digest, Sha256};
use std::io::{Read, Write};
use std::net::{TcpListener, TcpStream};
use std::time::{Duration, Instant, SystemTime, UNIX_EPOCH};

pub async fn login(http: &reqwest::Client, client_id: &str) -> Result<TokenSet, String> {
    let verifier = random_verifier();
    let challenge = s256(&verifier);
    let state = random_verifier();
    let auth = authorize_url(client_id, &challenge, &state);
    let listener = TcpListener::bind("127.0.0.1:33421").map_err(|_| "The login port 33421 is already in use.".to_string())?;
    open::that(auth).map_err(|_| "Could not open the browser for EVE login.".to_string())?;
    let expected = state.clone();
    let code = tauri::async_runtime::spawn_blocking(move || accept_code(listener, expected))
        .await
        .map_err(|_| "Could not listen for the EVE login.".to_string())??;
    let grant = exchange(http, client_id, &code, &verifier, None).await?;
    verify(http, client_id, grant).await
}

pub async fn refresh(http: &reqwest::Client, client_id: &str, current: &TokenSet) -> Result<TokenSet, String> {
    let grant = exchange(http, client_id, "", "", Some(current)).await?;
    verify(http, client_id, grant).await
}

struct Grant {
    access_token: String,
    refresh_token: String,
    expires_in: i64,
}

fn accept_code(listener: TcpListener, expected_state: String) -> Result<String, String> {
    listener.set_nonblocking(true).map_err(|_| "Could not listen for the EVE login.".to_string())?;
    let started = Instant::now();
    loop {
        if started.elapsed() > Duration::from_secs(180) {
            return Err("EVE login timed out.".into());
        }
        match listener.accept() {
            Ok((stream, addr)) => {
                if !addr.ip().is_loopback() {
                    continue;
                }
                if let Some(code) = read_callback(stream, &expected_state)? {
                    return Ok(code);
                }
            }
            Err(error) if error.kind() == std::io::ErrorKind::WouldBlock => {
                std::thread::sleep(Duration::from_millis(40));
            }
            Err(_) => return Err("Could not listen for the EVE login.".into()),
        }
    }
}

fn read_callback(mut stream: TcpStream, expected_state: &str) -> Result<Option<String>, String> {
    let _ = stream.set_read_timeout(Some(Duration::from_secs(5)));
    let mut buf = [0u8; 8192];
    let size = stream.read(&mut buf).unwrap_or(0);
    let request = String::from_utf8_lossy(&buf[..size]);
    let found = parse_callback(&request);
    let page = "<!doctype html><meta charset=\"utf-8\"><title>FoxHaul Intel</title><p>Login received. You can close this window.</p>";
    let response = format!(
        "HTTP/1.1 200 OK\r\nContent-Type: text/html; charset=utf-8\r\nContent-Length: {}\r\nConnection: close\r\n\r\n{page}",
        page.len()
    );
    let _ = stream.write_all(response.as_bytes());
    let Some((code, state)) = found else { return Ok(None) };
    if state != expected_state {
        return Err("EVE login did not match this app.".into());
    }
    if code.len() < 8 || code.len() > 512 || !code.bytes().all(|byte| byte.is_ascii_alphanumeric() || matches!(byte, b'-' | b'_' | b'.' | b'~')) {
        return Err("EVE login did not return a usable code.".into());
    }
    Ok(Some(code))
}

fn parse_callback(request: &str) -> Option<(String, String)> {
    let line = request.lines().next()?;
    let path = line.split_whitespace().nth(1)?;
    let query = path.strip_prefix("/callback?")?;
    if query.contains(' ') {
        return None;
    }
    let mut code = None;
    let mut state = None;
    for pair in query.split('&') {
        let (key, value) = pair.split_once('=')?;
        let value = percent_decode(value);
        if key == "code" {
            code = Some(value);
        } else if key == "state" {
            state = Some(value);
        }
    }
    Some((code?, state?))
}

fn percent_decode(value: &str) -> String {
    let bytes = value.as_bytes();
    let mut out = Vec::with_capacity(bytes.len());
    let mut index = 0;
    while index < bytes.len() {
        if bytes[index] == b'%' && index + 2 < bytes.len() {
            if let Ok(byte) = u8::from_str_radix(&value[index + 1..index + 3], 16) {
                out.push(byte);
                index += 3;
                continue;
            }
        }
        if bytes[index] == b'+' {
            out.push(b' ');
        } else {
            out.push(bytes[index]);
        }
        index += 1;
    }
    String::from_utf8_lossy(&out).into_owned()
}

async fn exchange(http: &reqwest::Client, client_id: &str, code: &str, verifier: &str, refresh_from: Option<&TokenSet>) -> Result<Grant, String> {
    let mut pairs = vec![("client_id", client_id.to_string())];
    if let Some(current) = refresh_from {
        pairs.push(("grant_type", "refresh_token".into()));
        pairs.push(("refresh_token", current.refresh_token.clone()));
    } else {
        pairs.push(("grant_type", "authorization_code".into()));
        pairs.push(("code", code.into()));
        pairs.push(("code_verifier", verifier.into()));
        pairs.push(("redirect_uri", guard::esi::REDIRECT.into()));
    }
    let response = http
        .post(guard::esi::TOKEN_URL)
        .form(&pairs)
        .send()
        .await
        .map_err(|_| "EVE login failed.".to_string())?;
    if !response.status().is_success() {
        return Err("EVE login failed.".into());
    }
    let body = response.text().await.map_err(|_| "EVE login failed.".to_string())?;
    let data: serde_json::Value = serde_json::from_str(&body).map_err(|_| "EVE login did not return a usable token.".to_string())?;
    let access = data.get("access_token").and_then(|value| value.as_str()).unwrap_or("");
    if access.len() < 16 || access.len() > 4096 {
        return Err("EVE login did not return a usable token.".into());
    }
    let refresh = data.get("refresh_token").and_then(|value| value.as_str()).unwrap_or("");
    let refresh = if refresh.is_empty() {
        refresh_from.map(|token| token.refresh_token.clone()).unwrap_or_default()
    } else {
        refresh.to_string()
    };
    if refresh.is_empty() {
        return Err("EVE login did not return a usable token.".into());
    }
    let expires_in = data.get("expires_in").and_then(|value| value.as_i64()).unwrap_or(0);
    Ok(Grant { access_token: access.to_string(), refresh_token: refresh, expires_in })
}

async fn verify(http: &reqwest::Client, _client_id: &str, grant: Grant) -> Result<TokenSet, String> {
    let response = http
        .get(guard::esi::VERIFY_URL)
        .bearer_auth(&grant.access_token)
        .send()
        .await
        .map_err(|_| "EVE login failed.".to_string())?;
    if !response.status().is_success() {
        return Err("EVE login failed.".into());
    }
    let body = response.text().await.map_err(|_| "EVE login failed.".to_string())?;
    let data: serde_json::Value = serde_json::from_str(&body).map_err(|_| "EVE login failed.".to_string())?;
    let character_id = data.get("CharacterID").and_then(|value| value.as_i64()).unwrap_or(0);
    let character_name = data.get("CharacterName").and_then(|value| value.as_str()).unwrap_or("").trim().to_string();
    let scopes = data.get("Scopes").and_then(|value| value.as_str()).unwrap_or("");
    if character_id <= 0 || character_name.is_empty() {
        return Err("EVE login failed.".into());
    }
    for scope in guard::esi::SCOPES.split(' ') {
        if !scopes.split(' ').any(|owned| owned == scope) {
            return Err("EVE login is missing a required permission. Log in again and accept all of them.".into());
        }
    }
    let now = SystemTime::now().duration_since(UNIX_EPOCH).map(|d| d.as_secs() as i64).unwrap_or(0);
    Ok(TokenSet {
        access_token: grant.access_token,
        refresh_token: grant.refresh_token,
        expires_at: now + grant.expires_in.max(0),
        character_id,
        character_name,
    })
}

fn authorize_url(client_id: &str, challenge: &str, state: &str) -> String {
    let mut url = url::Url::parse("https://login.eveonline.com/v2/oauth/authorize").expect("authorize url");
    url.query_pairs_mut()
        .append_pair("response_type", "code")
        .append_pair("redirect_uri", guard::esi::REDIRECT)
        .append_pair("client_id", client_id)
        .append_pair("scope", guard::esi::SCOPES)
        .append_pair("state", state)
        .append_pair("code_challenge", challenge)
        .append_pair("code_challenge_method", "S256");
    url.to_string()
}

fn random_verifier() -> String {
    let mut bytes = [0u8; 32];
    rand::rngs::OsRng.fill_bytes(&mut bytes);
    URL_SAFE_NO_PAD.encode(bytes)
}

fn s256(verifier: &str) -> String {
    URL_SAFE_NO_PAD.encode(Sha256::digest(verifier.as_bytes()))
}
