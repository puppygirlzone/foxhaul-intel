use serde_json::{json, Value};
use std::path::Path;

pub fn read_snapshot(path: &Path) -> Result<String, String> {
    let conn = rusqlite::Connection::open_with_flags(path, rusqlite::OpenFlags::SQLITE_OPEN_READ_ONLY)
        .map_err(|_| "The star map could not be read.".to_string())?;
    let (version, source) = meta(&conn)?;
    let snapshot = json!({
        "version": version,
        "source": source,
        "systems": rows(&conn, guard::sql::SYSTEMS, RowKind::System)?,
        "jumps": rows(&conn, guard::sql::JUMPS, RowKind::Jump)?,
        "stations": rows(&conn, guard::sql::STATIONS, RowKind::Station)?,
        "gates": rows(&conn, guard::sql::GATES, RowKind::Gate)?,
        "ships": rows(&conn, guard::sql::SHIPS, RowKind::Ship)?,
        "structures": rows(&conn, guard::sql::STRUCTURES, RowKind::Structure)?,
    });
    serde_json::to_string(&snapshot).map_err(|_| "The star map could not be read.".to_string())
}

fn meta(conn: &rusqlite::Connection) -> Result<(String, String), String> {
    let mut stmt = conn.prepare(guard::sql::META).map_err(db)?;
    let mut rows = stmt.query([]).map_err(db)?;
    let mut version = String::new();
    let mut source = String::new();
    while let Some(row) = rows.next().map_err(db)? {
        let key: String = row.get(0).map_err(db)?;
        let value: String = row.get(1).map_err(db)?;
        if key == "version" {
            version = value;
        } else if key == "source" {
            source = value;
        }
    }
    if version.is_empty() {
        return Err("The star map snapshot has no version.".into());
    }
    Ok((version, source))
}

enum RowKind {
    System,
    Jump,
    Station,
    Gate,
    Ship,
    Structure,
}

fn rows(conn: &rusqlite::Connection, sql: &str, kind: RowKind) -> Result<Vec<Value>, String> {
    let mut stmt = conn.prepare(sql).map_err(db)?;
    let mut query = stmt.query([]).map_err(db)?;
    let mut out = Vec::new();
    while let Some(row) = query.next().map_err(db)? {
        out.push(match kind {
            RowKind::System => {
                let id: i64 = row.get(0).map_err(db)?;
                let name: String = row.get(1).map_err(db)?;
                let security: f64 = row.get(2).map_err(db)?;
                let x: f64 = row.get(3).map_err(db)?;
                let y: f64 = row.get(4).map_err(db)?;
                let z: f64 = row.get(5).map_err(db)?;
                let region: i64 = row.get(6).map_err(db)?;
                json!([id, name, security, x, y, z, region])
            }
            RowKind::Jump => {
                let from: i64 = row.get(0).map_err(db)?;
                let to: i64 = row.get(1).map_err(db)?;
                json!([from, to])
            }
            RowKind::Station => {
                let id: i64 = row.get(0).map_err(db)?;
                let name: String = row.get(1).map_err(db)?;
                let system: i64 = row.get(2).map_err(db)?;
                json!([id, name, system])
            }
            RowKind::Gate => {
                let system: i64 = row.get(0).map_err(db)?;
                let x: f64 = row.get(1).map_err(db)?;
                let y: f64 = row.get(2).map_err(db)?;
                let z: f64 = row.get(3).map_err(db)?;
                json!([system, x, y, z])
            }
            RowKind::Ship => {
                let id: i64 = row.get(0).map_err(db)?;
                let name: String = row.get(1).map_err(db)?;
                let group: i64 = row.get(2).map_err(db)?;
                let group_name: String = row.get(3).map_err(db)?;
                json!([id, name, group, group_name])
            }
            RowKind::Structure => {
                let id: i64 = row.get(0).map_err(db)?;
                let name: String = row.get(1).map_err(db)?;
                json!([id, name])
            }
        });
    }
    Ok(out)
}

fn db(_: rusqlite::Error) -> String {
    "The star map could not be read.".into()
}
