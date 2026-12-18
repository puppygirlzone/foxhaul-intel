//! Checks that do not need the desktop shell.
//! The Tauri app calls these before it touches the network, the disk, or SQL.

pub mod allow;
pub mod esi;
pub mod path;
pub mod redact;
pub mod sql;
pub mod webhook;

pub fn client_id_ok(value: &str) -> bool {
    let len = value.len();
    (8..=64).contains(&len) && value.bytes().all(|byte| byte.is_ascii_alphanumeric())
}
