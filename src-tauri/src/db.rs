use rusqlite::{params, Connection, OptionalExtension};
use serde::{Deserialize, Serialize};
use std::sync::Mutex;
use tauri::State;

pub struct Database {
    connection: Mutex<Connection>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Todo {
    pub id: i64,
    pub title: String,
    pub priority: i64,
    pub completed: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Note {
    pub id: i64,
    pub content: String,
    pub kind: String,
    pub updated_at: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct TimerItem {
    pub id: i64,
    pub label: String,
    pub duration_seconds: i64,
    pub started_at: Option<i64>,
    pub ends_at: Option<i64>,
    pub completed: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ChatMessage {
    pub id: i64,
    pub role: String,
    pub content: String,
    pub created_at: String,
}

#[derive(Debug, Clone, Serialize, Deserialize, Default)]
pub struct WorkspaceSnapshot {
    pub todos: Vec<Todo>,
    pub notes: Vec<Note>,
    pub memories: Vec<Note>,
    pub focus: String,
    pub timers: Vec<TimerItem>,
    pub freewrite_draft: Option<Note>,
    pub chat_messages: Vec<ChatMessage>,
}

impl Database {
    pub fn open() -> Result<Self, String> {
        let mut directory = dirs::data_local_dir().ok_or_else(|| "Could not find local data directory".to_string())?;
        directory.push("Homies");
        std::fs::create_dir_all(&directory).map_err(|error| error.to_string())?;
        directory.push("homies.sqlite3");
        let connection = Connection::open(directory).map_err(|error| error.to_string())?;
        connection.execute_batch(
            "PRAGMA journal_mode = WAL;
             CREATE TABLE IF NOT EXISTS todos (
               id INTEGER PRIMARY KEY AUTOINCREMENT,
               title TEXT NOT NULL,
               priority INTEGER NOT NULL DEFAULT 0,
               completed INTEGER NOT NULL DEFAULT 0,
               updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
             );
             CREATE TABLE IF NOT EXISTS notes (
               id INTEGER PRIMARY KEY AUTOINCREMENT,
               content TEXT NOT NULL DEFAULT '',
               kind TEXT NOT NULL DEFAULT 'freewrite',
               updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
             );
             CREATE TABLE IF NOT EXISTS daily_focus (
               day TEXT PRIMARY KEY,
               content TEXT NOT NULL DEFAULT '',
               updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
             );
             CREATE TABLE IF NOT EXISTS timers (
               id INTEGER PRIMARY KEY AUTOINCREMENT,
               label TEXT NOT NULL,
               duration_seconds INTEGER NOT NULL,
               started_at INTEGER,
               ends_at INTEGER,
               completed INTEGER NOT NULL DEFAULT 0
             );
             CREATE TABLE IF NOT EXISTS chat_messages (
               id INTEGER PRIMARY KEY AUTOINCREMENT,
               role TEXT NOT NULL,
               content TEXT NOT NULL,
               created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
             );",
        ).map_err(|error| error.to_string())?;
        Ok(Self { connection: Mutex::new(connection) })
    }
}

fn today() -> String { chrono_like_today() }

fn chrono_like_today() -> String {
    // UTC day is stable and avoids adding another time dependency.
    let seconds = std::time::SystemTime::now().duration_since(std::time::UNIX_EPOCH).unwrap_or_default().as_secs();
    let days = seconds / 86_400;
    format!("day-{days}")
}

fn snapshot(db: &Database) -> Result<WorkspaceSnapshot, String> {
    let connection = db.connection.lock().map_err(|_| "Database lock failed".to_string())?;
    let mut todos_stmt = connection.prepare("SELECT id, title, priority, completed FROM todos ORDER BY completed, priority DESC, id DESC").map_err(|e| e.to_string())?;
    let todos = todos_stmt.query_map([], |row| Ok(Todo { id: row.get(0)?, title: row.get(1)?, priority: row.get(2)?, completed: row.get::<_, i64>(3)? != 0 })).map_err(|e| e.to_string())?.collect::<Result<Vec<_>, _>>().map_err(|e| e.to_string())?;
    let mut notes_stmt = connection.prepare("SELECT id, content, kind, updated_at FROM notes WHERE kind = 'freewrite' ORDER BY updated_at DESC").map_err(|e| e.to_string())?;
    let notes = notes_stmt.query_map([], |row| Ok(Note { id: row.get(0)?, content: row.get(1)?, kind: row.get(2)?, updated_at: row.get(3)? })).map_err(|e| e.to_string())?.collect::<Result<Vec<_>, _>>().map_err(|e| e.to_string())?;
    let mut memory_stmt = connection.prepare("SELECT id, content, kind, updated_at FROM notes WHERE kind = 'memory' ORDER BY updated_at DESC").map_err(|e| e.to_string())?;
    let memories = memory_stmt.query_map([], |row| Ok(Note { id: row.get(0)?, content: row.get(1)?, kind: row.get(2)?, updated_at: row.get(3)? })).map_err(|e| e.to_string())?.collect::<Result<Vec<_>, _>>().map_err(|e| e.to_string())?;
    let focus = connection.query_row("SELECT content FROM daily_focus WHERE day = ?1", params![today()], |row| row.get(0)).optional().map_err(|e| e.to_string())?.unwrap_or_default();
    let mut timers_stmt = connection.prepare("SELECT id, label, duration_seconds, started_at, ends_at, completed FROM timers ORDER BY id DESC LIMIT 10").map_err(|e| e.to_string())?;
    let timers = timers_stmt.query_map([], |row| Ok(TimerItem { id: row.get(0)?, label: row.get(1)?, duration_seconds: row.get(2)?, started_at: row.get(3)?, ends_at: row.get(4)?, completed: row.get::<_, i64>(5)? != 0 })).map_err(|e| e.to_string())?.collect::<Result<Vec<_>, _>>().map_err(|e| e.to_string())?;
    let freewrite_draft = connection.query_row("SELECT id, content, kind, updated_at FROM notes WHERE kind = 'freewrite_draft' ORDER BY id DESC LIMIT 1", [], |row| Ok(Note { id: row.get(0)?, content: row.get(1)?, kind: row.get(2)?, updated_at: row.get(3)? })).optional().map_err(|e| e.to_string())?;
    let mut chat_stmt = connection.prepare("SELECT id, role, content, created_at FROM chat_messages ORDER BY id DESC LIMIT 100").map_err(|e| e.to_string())?;
    let mut chat_messages = chat_stmt.query_map([], |row| Ok(ChatMessage { id: row.get(0)?, role: row.get(1)?, content: row.get(2)?, created_at: row.get(3)? })).map_err(|e| e.to_string())?.collect::<Result<Vec<_>, _>>().map_err(|e| e.to_string())?;
    chat_messages.reverse();
    Ok(WorkspaceSnapshot { todos, notes, memories, focus, timers, freewrite_draft, chat_messages })
}

pub fn ai_context(db: &Database) -> String {
    let Ok(data) = snapshot(db) else { return String::new() };
    let todos = data.todos.iter().filter(|item| !item.completed).take(8).map(|item| format!("- {}", item.title)).collect::<Vec<_>>().join("\n");
    let memories = data.memories.iter().take(5).map(|item| format!("- {}", item.content)).collect::<Vec<_>>().join("\n");
    format!("Workspace context (use only when relevant):\nCurrent focus: {}\nOpen todos:\n{}\nRemembered notes:\n{}", if data.focus.is_empty() { "(not set)" } else { &data.focus }, if todos.is_empty() { "- (none)" } else { &todos }, if memories.is_empty() { "- (none)" } else { &memories })
}

#[tauri::command]
pub fn get_workspace(state: State<'_, Database>) -> Result<WorkspaceSnapshot, String> { snapshot(&state) }

#[tauri::command]
pub fn save_todo(state: State<'_, Database>, id: Option<i64>, title: String, priority: i64, completed: bool) -> Result<WorkspaceSnapshot, String> {
    let db = state.connection.lock().map_err(|_| "Database lock failed".to_string())?;
    if let Some(id) = id { db.execute("UPDATE todos SET title=?1, priority=?2, completed=?3, updated_at=CURRENT_TIMESTAMP WHERE id=?4", params![title, priority, completed as i64, id]).map_err(|e| e.to_string())?; }
    else { db.execute("INSERT INTO todos (title, priority, completed) VALUES (?1, ?2, ?3)", params![title, priority, completed as i64]).map_err(|e| e.to_string())?; }
    drop(db); snapshot(&state)
}

#[tauri::command]
pub fn delete_todo(state: State<'_, Database>, id: i64) -> Result<WorkspaceSnapshot, String> {
    state.connection.lock().map_err(|_| "Database lock failed".to_string())?.execute("DELETE FROM todos WHERE id=?1", params![id]).map_err(|e| e.to_string())?;
    snapshot(&state)
}

#[tauri::command]
pub fn save_note(state: State<'_, Database>, id: Option<i64>, content: String, kind: String) -> Result<WorkspaceSnapshot, String> {
    let db = state.connection.lock().map_err(|_| "Database lock failed".to_string())?;
    if let Some(id) = id { db.execute("UPDATE notes SET content=?1, kind=?2, updated_at=CURRENT_TIMESTAMP WHERE id=?3", params![content, kind, id]).map_err(|e| e.to_string())?; }
    else { db.execute("INSERT INTO notes (content, kind) VALUES (?1, ?2)", params![content, kind]).map_err(|e| e.to_string())?; }
    drop(db); snapshot(&state)
}

#[tauri::command]
pub fn save_freewrite_draft(state: State<'_, Database>, id: Option<i64>, content: String) -> Result<WorkspaceSnapshot, String> {
    save_note(state, id, content, "freewrite_draft".to_string())
}

#[tauri::command]
pub fn discard_freewrite_draft(state: State<'_, Database>, id: Option<i64>) -> Result<WorkspaceSnapshot, String> {
    if let Some(id) = id {
        state.connection.lock().map_err(|_| "Database lock failed".to_string())?.execute("DELETE FROM notes WHERE id=?1 AND kind='freewrite_draft'", params![id]).map_err(|e| e.to_string())?;
    }
    snapshot(&state)
}

#[tauri::command]
pub fn save_chat_message(state: State<'_, Database>, id: Option<i64>, role: String, content: String) -> Result<WorkspaceSnapshot, String> {
    let db = state.connection.lock().map_err(|_| "Database lock failed".to_string())?;
    if let Some(id) = id {
        db.execute("UPDATE chat_messages SET role=?1, content=?2 WHERE id=?3", params![role, content, id]).map_err(|e| e.to_string())?;
    } else {
        db.execute("INSERT INTO chat_messages (role, content) VALUES (?1, ?2)", params![role, content]).map_err(|e| e.to_string())?;
    }
    drop(db);
    snapshot(&state)
}

#[tauri::command]
pub fn set_daily_focus(state: State<'_, Database>, content: String) -> Result<WorkspaceSnapshot, String> {
    state.connection.lock().map_err(|_| "Database lock failed".to_string())?.execute("INSERT INTO daily_focus (day, content) VALUES (?1, ?2) ON CONFLICT(day) DO UPDATE SET content=excluded.content, updated_at=CURRENT_TIMESTAMP", params![today(), content]).map_err(|e| e.to_string())?;
    snapshot(&state)
}

#[tauri::command]
pub fn save_timer(state: State<'_, Database>, label: String, duration_seconds: i64) -> Result<WorkspaceSnapshot, String> {
    let now = std::time::SystemTime::now().duration_since(std::time::UNIX_EPOCH).unwrap_or_default().as_secs() as i64;
    state.connection.lock().map_err(|_| "Database lock failed".to_string())?.execute("INSERT INTO timers (label, duration_seconds, started_at, ends_at) VALUES (?1, ?2, ?3, ?4)", params![label, duration_seconds, now, now + duration_seconds]).map_err(|e| e.to_string())?;
    snapshot(&state)
}

#[tauri::command]
pub fn stop_timer(state: State<'_, Database>, id: i64) -> Result<WorkspaceSnapshot, String> {
    state.connection.lock().map_err(|_| "Database lock failed".to_string())?.execute("UPDATE timers SET completed=1 WHERE id=?1", params![id]).map_err(|e| e.to_string())?;
    snapshot(&state)
}
