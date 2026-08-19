use serde::{Deserialize, Serialize};
use rusqlite::params;
use tauri::State;
use crate::db::Database;

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct PluginManifest {
    pub id: String,
    pub name: String,
    pub version: String,
    pub capabilities: Vec<String>,
    pub enabled: bool,
    pub connected: bool,
}

#[tauri::command]
pub fn list_plugins(state: State<'_, Database>) -> Result<Vec<PluginManifest>, String> {
    let connection = state.connection.lock().map_err(|_| "Database lock failed".to_string())?;
    let definitions = vec![
        ("core.context", "Context Graph", "1.0", vec!["active_window", "project_context"], true),
        ("core.documents", "Document Intelligence", "1.0", vec!["extract_tasks", "extract_decisions"], true),
        ("integration.email", "Email", "0.1", vec!["draft_email", "send_email"], false),
        ("integration.calendar", "Calendar", "0.1", vec!["read_events", "create_event"], false),
        ("integration.github", "GitHub", "0.1", vec!["issues", "pull_requests"], false),
    ];
    definitions.into_iter().map(|(id, name, version, capabilities, enabled)| {
        let connected = connection.query_row("SELECT value FROM settings WHERE key=?1", params![format!("integration.{id}")], |row| row.get::<_, String>(0)).ok().map(|value| value == "connected").unwrap_or(false);
        Ok(PluginManifest { id: id.into(), name: name.into(), version: version.into(), capabilities: capabilities.into_iter().map(String::from).collect(), enabled, connected })
    }).collect()
}

#[tauri::command]
pub fn set_plugin_connection(state: State<'_, Database>, plugin_id: String, connected: bool) -> Result<Vec<PluginManifest>, String> {
    state.connection.lock().map_err(|_| "Database lock failed".to_string())?.execute("INSERT INTO settings (key, value) VALUES (?1, ?2) ON CONFLICT(key) DO UPDATE SET value=excluded.value, updated_at=CURRENT_TIMESTAMP", params![format!("integration.{plugin_id}"), if connected { "connected" } else { "disconnected" }]).map_err(|e| e.to_string())?;
    list_plugins(state)
}
