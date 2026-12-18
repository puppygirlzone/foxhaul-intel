fn main() {
    // Values are passed to rustc as env. Do not print them.
    let manifest = std::env::var("CARGO_MANIFEST_DIR").unwrap_or_default();
    let file = std::path::Path::new(&manifest).join("owner.env");
    let mut webhook = std::env::var("DISCORD_WEBHOOK_URL").unwrap_or_default();
    let mut client_id = std::env::var("EVE_CLIENT_ID").unwrap_or_default();
    let webhook_from_env = std::env::var("DISCORD_WEBHOOK_URL").is_ok();
    let client_from_env = std::env::var("EVE_CLIENT_ID").is_ok();

    if let Ok(text) = std::fs::read_to_string(&file) {
        for line in text.lines() {
            let line = line.trim();
            if line.is_empty() || line.starts_with('#') {
                continue;
            }
            let Some((key, value)) = line.split_once('=') else { continue };
            let value = value.trim().trim_matches('"');
            if key.trim() == "DISCORD_WEBHOOK_URL" && !webhook_from_env {
                webhook = value.to_string();
            }
            if key.trim() == "EVE_CLIENT_ID" && !client_from_env {
                client_id = value.to_string();
            }
        }
    }

    if !webhook.is_empty() && !guard::webhook::is_valid(&webhook) {
        panic!("DISCORD_WEBHOOK_URL is set but is not a Discord webhook");
    }
    if !client_id.is_empty() && !guard::client_id_ok(&client_id) {
        panic!("EVE_CLIENT_ID is set but is not a CCP application id");
    }

    println!("cargo:rustc-env=DISCORD_WEBHOOK_URL={webhook}");
    println!("cargo:rustc-env=EVE_CLIENT_ID={client_id}");
    println!("cargo:rerun-if-changed=owner.env");
    println!("cargo:rerun-if-env-changed=DISCORD_WEBHOOK_URL");
    println!("cargo:rerun-if-env-changed=EVE_CLIENT_ID");
    tauri_build::build();
}
