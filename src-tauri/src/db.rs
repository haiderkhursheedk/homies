use rusqlite::{params, Connection, OptionalExtension};
use serde::{Deserialize, Serialize};
use std::sync::Mutex;
use tauri::State;

pub struct Database {
    pub(crate) connection: Mutex<Connection>,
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

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Project {
    pub id: i64,
    pub name: String,
    pub goal: String,
    pub status: String,
    pub progress: i64,
    pub next_action: Option<String>,
    pub ai_summary: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct FounderTask {
    pub id: i64,
    pub title: String,
    pub description: String,
    pub priority: i64,
    pub due_date: Option<String>,
    pub project_id: Option<i64>,
    pub status: String,
    pub reminder_at: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Memory {
    pub id: i64,
    pub title: String,
    pub content: String,
    pub memory_type: String,
    pub project_id: Option<i64>,
    pub created_at: String,
    pub updated_at: String,
    pub editable: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Person {
    pub id: i64,
    pub name: String,
    pub company: String,
    pub role: String,
    pub contact: String,
    pub notes: String,
    pub preferences: String,
    pub last_interaction: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Decision {
    pub id: i64,
    pub decision: String,
    pub reason: String,
    pub alternatives: String,
    pub expected_outcome: String,
    pub review_date: Option<String>,
    pub project_id: Option<i64>,
    pub created_at: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct DailyJournal {
    pub id: i64,
    pub day: String,
    pub completed_work: String,
    pub completed_tasks: String,
    pub meetings: String,
    pub decisions: String,
    pub progress: String,
    pub tomorrow_priorities: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Document {
    pub id: i64,
    pub name: String,
    pub path: String,
    pub document_type: String,
    pub project_id: Option<i64>,
    pub summary: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ContextEvent {
    pub id: i64,
    pub application: Option<String>,
    pub window_title: Option<String>,
    pub current_file: Option<String>,
    pub current_folder: Option<String>,
    pub captured_at: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Meeting {
    pub id: i64,
    pub title: String,
    pub starts_at: Option<String>,
    pub ends_at: Option<String>,
    pub notes: String,
    pub summary: Option<String>,
    pub project_id: Option<i64>,
    pub created_at: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct PendingAction {
    pub id: i64,
    pub action_type: String,
    pub summary: String,
    pub payload: String,
    pub status: String,
    pub created_at: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Workflow {
    pub id: i64,
    pub name: String,
    pub description: String,
    pub trigger: String,
    pub enabled: bool,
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
    pub projects: Vec<Project>,
    pub founder_tasks: Vec<FounderTask>,
    pub structured_memories: Vec<Memory>,
    pub people: Vec<Person>,
    pub decisions: Vec<Decision>,
    pub journal: Option<DailyJournal>,
    pub documents: Vec<Document>,
    pub context_events: Vec<ContextEvent>,
    pub meetings: Vec<Meeting>,
    pub pending_actions: Vec<PendingAction>,
    pub workflows: Vec<Workflow>,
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
             );
             CREATE TABLE IF NOT EXISTS projects (
               id INTEGER PRIMARY KEY AUTOINCREMENT,
               name TEXT NOT NULL,
               goal TEXT NOT NULL DEFAULT '',
               status TEXT NOT NULL DEFAULT 'active',
               progress INTEGER NOT NULL DEFAULT 0,
               next_action TEXT,
               ai_summary TEXT,
               created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
               updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
             );
             CREATE TABLE IF NOT EXISTS tasks (
               id INTEGER PRIMARY KEY AUTOINCREMENT,
               title TEXT NOT NULL,
               description TEXT NOT NULL DEFAULT '',
               priority INTEGER NOT NULL DEFAULT 0,
               due_date TEXT,
               project_id INTEGER REFERENCES projects(id) ON DELETE SET NULL,
               status TEXT NOT NULL DEFAULT 'open',
               reminder_at TEXT,
               created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
               updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
             );
             CREATE TABLE IF NOT EXISTS memories (
               id INTEGER PRIMARY KEY AUTOINCREMENT,
               title TEXT NOT NULL,
               content TEXT NOT NULL,
               memory_type TEXT NOT NULL,
               project_id INTEGER REFERENCES projects(id) ON DELETE SET NULL,
               embedding BLOB,
               editable INTEGER NOT NULL DEFAULT 1,
               created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
               updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
             );
             CREATE TABLE IF NOT EXISTS people (
               id INTEGER PRIMARY KEY AUTOINCREMENT,
               name TEXT NOT NULL,
               company TEXT NOT NULL DEFAULT '',
               role TEXT NOT NULL DEFAULT '',
               contact TEXT NOT NULL DEFAULT '',
               notes TEXT NOT NULL DEFAULT '',
               preferences TEXT NOT NULL DEFAULT '',
               last_interaction TEXT
             );
             CREATE TABLE IF NOT EXISTS decisions (
               id INTEGER PRIMARY KEY AUTOINCREMENT,
               decision TEXT NOT NULL,
               reason TEXT NOT NULL DEFAULT '',
               alternatives TEXT NOT NULL DEFAULT '',
               expected_outcome TEXT NOT NULL DEFAULT '',
               review_date TEXT,
               project_id INTEGER REFERENCES projects(id) ON DELETE SET NULL,
               created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
             );
             CREATE TABLE IF NOT EXISTS goals (
               id INTEGER PRIMARY KEY AUTOINCREMENT,
               title TEXT NOT NULL,
               description TEXT NOT NULL DEFAULT '',
               status TEXT NOT NULL DEFAULT 'active',
               target_date TEXT,
               created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
               updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
             );
             CREATE TABLE IF NOT EXISTS habits (
               id INTEGER PRIMARY KEY AUTOINCREMENT,
               title TEXT NOT NULL,
               cadence TEXT NOT NULL DEFAULT 'daily',
               active INTEGER NOT NULL DEFAULT 1,
               last_completed_at TEXT
             );
             CREATE TABLE IF NOT EXISTS journal (
               id INTEGER PRIMARY KEY AUTOINCREMENT,
               day TEXT NOT NULL UNIQUE,
               completed_work TEXT NOT NULL DEFAULT '',
               completed_tasks TEXT NOT NULL DEFAULT '',
               meetings TEXT NOT NULL DEFAULT '',
               decisions TEXT NOT NULL DEFAULT '',
               progress TEXT NOT NULL DEFAULT '',
               tomorrow_priorities TEXT NOT NULL DEFAULT '',
               created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
               updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
             );
             CREATE TABLE IF NOT EXISTS documents (
               id INTEGER PRIMARY KEY AUTOINCREMENT,
               name TEXT NOT NULL,
               path TEXT NOT NULL,
               document_type TEXT NOT NULL,
               project_id INTEGER REFERENCES projects(id) ON DELETE SET NULL,
               summary TEXT,
               created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
               updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
             );
             CREATE TABLE IF NOT EXISTS conversation_logs (
               id INTEGER PRIMARY KEY AUTOINCREMENT,
               session_id TEXT,
               role TEXT NOT NULL,
               content TEXT NOT NULL,
               extracted INTEGER NOT NULL DEFAULT 0,
               created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
             );
             CREATE TABLE IF NOT EXISTS settings (
               key TEXT PRIMARY KEY,
               value TEXT NOT NULL,
               updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
             );
             CREATE TABLE IF NOT EXISTS context_events (
               id INTEGER PRIMARY KEY AUTOINCREMENT,
               application TEXT,
               window_title TEXT,
               current_file TEXT,
               current_folder TEXT,
               captured_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
             );
             CREATE TABLE IF NOT EXISTS meetings (
               id INTEGER PRIMARY KEY AUTOINCREMENT,
               title TEXT NOT NULL,
               starts_at TEXT,
               ends_at TEXT,
               notes TEXT NOT NULL DEFAULT '',
               summary TEXT,
               project_id INTEGER REFERENCES projects(id) ON DELETE SET NULL,
               created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
             );
             CREATE TABLE IF NOT EXISTS memory_people (
               memory_id INTEGER NOT NULL REFERENCES memories(id) ON DELETE CASCADE,
               person_id INTEGER NOT NULL REFERENCES people(id) ON DELETE CASCADE,
               PRIMARY KEY (memory_id, person_id)
             );
             CREATE TABLE IF NOT EXISTS action_requests (
               id INTEGER PRIMARY KEY AUTOINCREMENT,
               action_type TEXT NOT NULL,
               summary TEXT NOT NULL,
               payload TEXT NOT NULL DEFAULT '{}',
               status TEXT NOT NULL DEFAULT 'pending',
               created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
               resolved_at TEXT
             );
             CREATE TABLE IF NOT EXISTS workflows (
               id INTEGER PRIMARY KEY AUTOINCREMENT,
               name TEXT NOT NULL,
               description TEXT NOT NULL DEFAULT '',
               trigger TEXT NOT NULL,
               enabled INTEGER NOT NULL DEFAULT 0,
               created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
             );
             CREATE TABLE IF NOT EXISTS workflow_runs (
               id INTEGER PRIMARY KEY AUTOINCREMENT,
               workflow_id INTEGER NOT NULL REFERENCES workflows(id) ON DELETE CASCADE,
               status TEXT NOT NULL DEFAULT 'queued',
               output TEXT NOT NULL DEFAULT '',
               started_at TEXT,
               completed_at TEXT
             );",
        ).map_err(|error| error.to_string())?;
        connection.execute("INSERT OR IGNORE INTO settings (key, value) VALUES ('farza_personality', ?1)", params!["Farza is warm, perceptive, concise, calm, and lightly playful. She behaves like a trusted chief of staff: proactive when useful, never noisy, honest about uncertainty, and respectful of the user's attention and privacy."]).map_err(|error| error.to_string())?;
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
    let mut projects_stmt = connection.prepare("SELECT id, name, goal, status, progress, next_action, ai_summary FROM projects WHERE status != 'archived' ORDER BY updated_at DESC").map_err(|e| e.to_string())?;
    let projects = projects_stmt.query_map([], |row| Ok(Project { id: row.get(0)?, name: row.get(1)?, goal: row.get(2)?, status: row.get(3)?, progress: row.get(4)?, next_action: row.get(5)?, ai_summary: row.get(6)? })).map_err(|e| e.to_string())?.collect::<Result<Vec<_>, _>>().map_err(|e| e.to_string())?;
    let mut founder_tasks_stmt = connection.prepare("SELECT id, title, description, priority, due_date, project_id, status, reminder_at FROM tasks WHERE status NOT IN ('completed', 'cancelled') ORDER BY priority DESC, due_date IS NULL, due_date ASC, id DESC LIMIT 20").map_err(|e| e.to_string())?;
    let founder_tasks = founder_tasks_stmt.query_map([], |row| Ok(FounderTask { id: row.get(0)?, title: row.get(1)?, description: row.get(2)?, priority: row.get(3)?, due_date: row.get(4)?, project_id: row.get(5)?, status: row.get(6)?, reminder_at: row.get(7)? })).map_err(|e| e.to_string())?.collect::<Result<Vec<_>, _>>().map_err(|e| e.to_string())?;
    let mut structured_memories_stmt = connection.prepare("SELECT id, title, content, memory_type, project_id, created_at, updated_at, editable FROM memories ORDER BY updated_at DESC LIMIT 20").map_err(|e| e.to_string())?;
    let structured_memories = structured_memories_stmt.query_map([], |row| Ok(Memory { id: row.get(0)?, title: row.get(1)?, content: row.get(2)?, memory_type: row.get(3)?, project_id: row.get(4)?, created_at: row.get(5)?, updated_at: row.get(6)?, editable: row.get::<_, i64>(7)? != 0 })).map_err(|e| e.to_string())?.collect::<Result<Vec<_>, _>>().map_err(|e| e.to_string())?;
    let mut people_stmt = connection.prepare("SELECT id, name, company, role, contact, notes, preferences, last_interaction FROM people ORDER BY name LIMIT 100").map_err(|e| e.to_string())?;
    let people = people_stmt.query_map([], |row| Ok(Person { id: row.get(0)?, name: row.get(1)?, company: row.get(2)?, role: row.get(3)?, contact: row.get(4)?, notes: row.get(5)?, preferences: row.get(6)?, last_interaction: row.get(7)? })).map_err(|e| e.to_string())?.collect::<Result<Vec<_>, _>>().map_err(|e| e.to_string())?;
    let mut decisions_stmt = connection.prepare("SELECT id, decision, reason, alternatives, expected_outcome, review_date, project_id, created_at FROM decisions ORDER BY id DESC LIMIT 20").map_err(|e| e.to_string())?;
    let decisions = decisions_stmt.query_map([], |row| Ok(Decision { id: row.get(0)?, decision: row.get(1)?, reason: row.get(2)?, alternatives: row.get(3)?, expected_outcome: row.get(4)?, review_date: row.get(5)?, project_id: row.get(6)?, created_at: row.get(7)? })).map_err(|e| e.to_string())?.collect::<Result<Vec<_>, _>>().map_err(|e| e.to_string())?;
    let journal = connection.query_row("SELECT id, day, completed_work, completed_tasks, meetings, decisions, progress, tomorrow_priorities FROM journal WHERE day=?1", params![today()], |row| Ok(DailyJournal { id: row.get(0)?, day: row.get(1)?, completed_work: row.get(2)?, completed_tasks: row.get(3)?, meetings: row.get(4)?, decisions: row.get(5)?, progress: row.get(6)?, tomorrow_priorities: row.get(7)? })).optional().map_err(|e| e.to_string())?;
    let mut documents_stmt = connection.prepare("SELECT id, name, path, document_type, project_id, summary FROM documents ORDER BY updated_at DESC LIMIT 50").map_err(|e| e.to_string())?;
    let documents = documents_stmt.query_map([], |row| Ok(Document { id: row.get(0)?, name: row.get(1)?, path: row.get(2)?, document_type: row.get(3)?, project_id: row.get(4)?, summary: row.get(5)? })).map_err(|e| e.to_string())?.collect::<Result<Vec<_>, _>>().map_err(|e| e.to_string())?;
    let mut context_stmt = connection.prepare("SELECT id, application, window_title, current_file, current_folder, captured_at FROM context_events ORDER BY id DESC LIMIT 30").map_err(|e| e.to_string())?;
    let context_events = context_stmt.query_map([], |row| Ok(ContextEvent { id: row.get(0)?, application: row.get(1)?, window_title: row.get(2)?, current_file: row.get(3)?, current_folder: row.get(4)?, captured_at: row.get(5)? })).map_err(|e| e.to_string())?.collect::<Result<Vec<_>, _>>().map_err(|e| e.to_string())?;
    let mut meetings_stmt = connection.prepare("SELECT id, title, starts_at, ends_at, notes, summary, project_id, created_at FROM meetings ORDER BY id DESC LIMIT 20").map_err(|e| e.to_string())?;
    let meetings = meetings_stmt.query_map([], |row| Ok(Meeting { id: row.get(0)?, title: row.get(1)?, starts_at: row.get(2)?, ends_at: row.get(3)?, notes: row.get(4)?, summary: row.get(5)?, project_id: row.get(6)?, created_at: row.get(7)? })).map_err(|e| e.to_string())?.collect::<Result<Vec<_>, _>>().map_err(|e| e.to_string())?;
    let mut actions_stmt = connection.prepare("SELECT id, action_type, summary, payload, status, created_at FROM action_requests WHERE status='pending' ORDER BY id DESC LIMIT 50").map_err(|e| e.to_string())?;
    let pending_actions = actions_stmt.query_map([], |row| Ok(PendingAction { id: row.get(0)?, action_type: row.get(1)?, summary: row.get(2)?, payload: row.get(3)?, status: row.get(4)?, created_at: row.get(5)? })).map_err(|e| e.to_string())?.collect::<Result<Vec<_>, _>>().map_err(|e| e.to_string())?;
    let mut workflows_stmt = connection.prepare("SELECT id, name, description, trigger, enabled, created_at FROM workflows ORDER BY id DESC LIMIT 50").map_err(|e| e.to_string())?;
    let workflows = workflows_stmt.query_map([], |row| Ok(Workflow { id: row.get(0)?, name: row.get(1)?, description: row.get(2)?, trigger: row.get(3)?, enabled: row.get::<_, i64>(4)? != 0, created_at: row.get(5)? })).map_err(|e| e.to_string())?.collect::<Result<Vec<_>, _>>().map_err(|e| e.to_string())?;
    Ok(WorkspaceSnapshot { todos, notes, memories, focus, timers, freewrite_draft, chat_messages, projects, founder_tasks, structured_memories, people, decisions, journal, documents, context_events, meetings, pending_actions, workflows })
}

pub fn ai_context(db: &Database) -> String {
    let Ok(data) = snapshot(db) else { return String::new() };
    let todos = data.todos.iter().filter(|item| !item.completed).take(8).map(|item| format!("- {}", item.title)).collect::<Vec<_>>().join("\n");
    let memories = data.structured_memories.iter().take(8).map(|item| format!("- [{}] {}: {}", item.memory_type, item.title, item.content)).collect::<Vec<_>>().join("\n");
    let projects = data.projects.iter().take(6).map(|item| format!("- {} ({}%, {}): {}", item.name, item.progress, item.status, item.next_action.as_deref().unwrap_or("no next action"))).collect::<Vec<_>>().join("\n");
    let decisions = data.decisions.iter().take(5).map(|item| format!("- {} (why: {})", item.decision, item.reason)).collect::<Vec<_>>().join("\n");
    let people = data.people.iter().take(8).map(|item| format!("- {}{}", item.name, if item.company.is_empty() { String::new() } else { format!(" at {}", item.company) })).collect::<Vec<_>>().join("\n");
    let personality = db.connection.lock().ok().and_then(|connection| connection.query_row("SELECT value FROM settings WHERE key='farza_personality'", [], |row| row.get::<_, String>(0)).optional().ok().flatten()).unwrap_or_else(|| "Be warm, concise, perceptive, and privacy-conscious.".to_string());
    format!("Farza personality:\n{}\n\nLong-term workspace context (use only when relevant; do not invent facts):\nCurrent focus: {}\nOpen tasks:\n{}\nActive projects:\n{}\nStructured memories:\n{}\nRecent decisions:\n{}\nPeople:\n{}\nRecent context: {}", personality, if data.focus.is_empty() { "(not set)" } else { &data.focus }, if todos.is_empty() { "- (none)" } else { &todos }, if projects.is_empty() { "- (none)" } else { &projects }, if memories.is_empty() { "- (none)" } else { &memories }, if decisions.is_empty() { "- (none)" } else { &decisions }, if people.is_empty() { "- (none)" } else { &people }, data.context_events.first().and_then(|item| item.window_title.as_deref()).unwrap_or("(not available)"))
}

#[tauri::command]
pub fn set_farza_personality(state: State<'_, Database>, personality: String) -> Result<(), String> {
    state.connection.lock().map_err(|_| "Database lock failed".to_string())?.execute("INSERT INTO settings (key, value) VALUES ('farza_personality', ?1) ON CONFLICT(key) DO UPDATE SET value=excluded.value, updated_at=CURRENT_TIMESTAMP", params![personality]).map_err(|e| e.to_string())?;
    Ok(())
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
pub fn save_project(state: State<'_, Database>, id: Option<i64>, name: String, goal: String, status: String, progress: i64, next_action: Option<String>) -> Result<WorkspaceSnapshot, String> {
    let db = state.connection.lock().map_err(|_| "Database lock failed".to_string())?;
    if let Some(id) = id {
        db.execute("UPDATE projects SET name=?1, goal=?2, status=?3, progress=?4, next_action=?5, updated_at=CURRENT_TIMESTAMP WHERE id=?6", params![name, goal, status, progress, next_action, id]).map_err(|e| e.to_string())?;
    } else {
        db.execute("INSERT INTO projects (name, goal, status, progress, next_action) VALUES (?1, ?2, ?3, ?4, ?5)", params![name, goal, status, progress, next_action]).map_err(|e| e.to_string())?;
    }
    drop(db); snapshot(&state)
}

#[tauri::command]
pub fn save_founder_task(state: State<'_, Database>, id: Option<i64>, title: String, description: String, priority: i64, due_date: Option<String>, project_id: Option<i64>, status: String, reminder_at: Option<String>) -> Result<WorkspaceSnapshot, String> {
    let db = state.connection.lock().map_err(|_| "Database lock failed".to_string())?;
    if let Some(id) = id {
        db.execute("UPDATE tasks SET title=?1, description=?2, priority=?3, due_date=?4, project_id=?5, status=?6, reminder_at=?7, updated_at=CURRENT_TIMESTAMP WHERE id=?8", params![title, description, priority, due_date, project_id, status, reminder_at, id]).map_err(|e| e.to_string())?;
    } else {
        db.execute("INSERT INTO tasks (title, description, priority, due_date, project_id, status, reminder_at) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7)", params![title, description, priority, due_date, project_id, status, reminder_at]).map_err(|e| e.to_string())?;
    }
    drop(db); snapshot(&state)
}

#[tauri::command]
pub fn save_structured_memory(state: State<'_, Database>, id: Option<i64>, title: String, content: String, memory_type: String, project_id: Option<i64>, editable: bool) -> Result<WorkspaceSnapshot, String> {
    let db = state.connection.lock().map_err(|_| "Database lock failed".to_string())?;
    if let Some(id) = id {
        db.execute("UPDATE memories SET title=?1, content=?2, memory_type=?3, project_id=?4, editable=?5, updated_at=CURRENT_TIMESTAMP WHERE id=?6", params![title, content, memory_type, project_id, editable as i64, id]).map_err(|e| e.to_string())?;
    } else {
        db.execute("INSERT INTO memories (title, content, memory_type, project_id, editable) VALUES (?1, ?2, ?3, ?4, ?5)", params![title, content, memory_type, project_id, editable as i64]).map_err(|e| e.to_string())?;
    }
    drop(db); snapshot(&state)
}

#[tauri::command]
pub fn save_person(state: State<'_, Database>, id: Option<i64>, name: String, company: String, role: String, contact: String, notes: String, preferences: String, last_interaction: Option<String>) -> Result<WorkspaceSnapshot, String> {
    let db = state.connection.lock().map_err(|_| "Database lock failed".to_string())?;
    if let Some(id) = id { db.execute("UPDATE people SET name=?1, company=?2, role=?3, contact=?4, notes=?5, preferences=?6, last_interaction=?7 WHERE id=?8", params![name, company, role, contact, notes, preferences, last_interaction, id]).map_err(|e| e.to_string())?; }
    else { db.execute("INSERT INTO people (name, company, role, contact, notes, preferences, last_interaction) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7)", params![name, company, role, contact, notes, preferences, last_interaction]).map_err(|e| e.to_string())?; }
    drop(db); snapshot(&state)
}

#[tauri::command]
pub fn save_decision(state: State<'_, Database>, id: Option<i64>, decision: String, reason: String, alternatives: String, expected_outcome: String, review_date: Option<String>, project_id: Option<i64>) -> Result<WorkspaceSnapshot, String> {
    let db = state.connection.lock().map_err(|_| "Database lock failed".to_string())?;
    if let Some(id) = id { db.execute("UPDATE decisions SET decision=?1, reason=?2, alternatives=?3, expected_outcome=?4, review_date=?5, project_id=?6 WHERE id=?7", params![decision, reason, alternatives, expected_outcome, review_date, project_id, id]).map_err(|e| e.to_string())?; }
    else { db.execute("INSERT INTO decisions (decision, reason, alternatives, expected_outcome, review_date, project_id) VALUES (?1, ?2, ?3, ?4, ?5, ?6)", params![decision, reason, alternatives, expected_outcome, review_date, project_id]).map_err(|e| e.to_string())?; }
    drop(db); snapshot(&state)
}

#[tauri::command]
pub fn save_daily_journal(state: State<'_, Database>, completed_work: String, completed_tasks: String, meetings: String, decisions: String, progress: String, tomorrow_priorities: String) -> Result<WorkspaceSnapshot, String> {
    state.connection.lock().map_err(|_| "Database lock failed".to_string())?.execute("INSERT INTO journal (day, completed_work, completed_tasks, meetings, decisions, progress, tomorrow_priorities) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7) ON CONFLICT(day) DO UPDATE SET completed_work=excluded.completed_work, completed_tasks=excluded.completed_tasks, meetings=excluded.meetings, decisions=excluded.decisions, progress=excluded.progress, tomorrow_priorities=excluded.tomorrow_priorities, updated_at=CURRENT_TIMESTAMP", params![today(), completed_work, completed_tasks, meetings, decisions, progress, tomorrow_priorities]).map_err(|e| e.to_string())?;
    snapshot(&state)
}

#[tauri::command]
pub fn save_document(state: State<'_, Database>, id: Option<i64>, name: String, path: String, document_type: String, project_id: Option<i64>, summary: Option<String>) -> Result<WorkspaceSnapshot, String> {
    let db = state.connection.lock().map_err(|_| "Database lock failed".to_string())?;
    if let Some(id) = id { db.execute("UPDATE documents SET name=?1, path=?2, document_type=?3, project_id=?4, summary=?5, updated_at=CURRENT_TIMESTAMP WHERE id=?6", params![name, path, document_type, project_id, summary, id]).map_err(|e| e.to_string())?; }
    else { db.execute("INSERT INTO documents (name, path, document_type, project_id, summary) VALUES (?1, ?2, ?3, ?4, ?5)", params![name, path, document_type, project_id, summary]).map_err(|e| e.to_string())?; }
    drop(db); snapshot(&state)
}

#[tauri::command]
pub fn record_context_event(state: State<'_, Database>, application: Option<String>, window_title: Option<String>, current_file: Option<String>, current_folder: Option<String>) -> Result<(), String> {
    state.connection.lock().map_err(|_| "Database lock failed".to_string())?.execute("INSERT INTO context_events (application, window_title, current_file, current_folder) VALUES (?1, ?2, ?3, ?4)", params![application, window_title, current_file, current_folder]).map_err(|e| e.to_string())?;
    Ok(())
}

#[tauri::command]
pub fn save_meeting(state: State<'_, Database>, id: Option<i64>, title: String, starts_at: Option<String>, ends_at: Option<String>, notes: String, summary: Option<String>, project_id: Option<i64>) -> Result<WorkspaceSnapshot, String> {
    let db = state.connection.lock().map_err(|_| "Database lock failed".to_string())?;
    if let Some(id) = id { db.execute("UPDATE meetings SET title=?1, starts_at=?2, ends_at=?3, notes=?4, summary=?5, project_id=?6 WHERE id=?7", params![title, starts_at, ends_at, notes, summary, project_id, id]).map_err(|e| e.to_string())?; }
    else { db.execute("INSERT INTO meetings (title, starts_at, ends_at, notes, summary, project_id) VALUES (?1, ?2, ?3, ?4, ?5, ?6)", params![title, starts_at, ends_at, notes, summary, project_id]).map_err(|e| e.to_string())?; }
    drop(db); snapshot(&state)
}

#[tauri::command]
pub fn link_memory_person(state: State<'_, Database>, memory_id: i64, person_id: i64) -> Result<WorkspaceSnapshot, String> {
    state.connection.lock().map_err(|_| "Database lock failed".to_string())?.execute("INSERT OR IGNORE INTO memory_people (memory_id, person_id) VALUES (?1, ?2)", params![memory_id, person_id]).map_err(|e| e.to_string())?;
    snapshot(&state)
}

#[tauri::command]
pub fn request_action(state: State<'_, Database>, action_type: String, summary: String, payload: String) -> Result<WorkspaceSnapshot, String> {
    state.connection.lock().map_err(|_| "Database lock failed".to_string())?.execute("INSERT INTO action_requests (action_type, summary, payload) VALUES (?1, ?2, ?3)", params![action_type, summary, payload]).map_err(|e| e.to_string())?;
    snapshot(&state)
}

#[tauri::command]
pub fn resolve_action(state: State<'_, Database>, id: i64, approved: bool) -> Result<WorkspaceSnapshot, String> {
    let status = if approved { "approved" } else { "rejected" };
    state.connection.lock().map_err(|_| "Database lock failed".to_string())?.execute("UPDATE action_requests SET status=?1, resolved_at=CURRENT_TIMESTAMP WHERE id=?2 AND status='pending'", params![status, id]).map_err(|e| e.to_string())?;
    snapshot(&state)
}

#[tauri::command]
pub fn execute_approved_action(state: State<'_, Database>, id: i64) -> Result<WorkspaceSnapshot, String> {
    let db = state.connection.lock().map_err(|_| "Database lock failed".to_string())?;
    let status: String = db.query_row("SELECT status FROM action_requests WHERE id=?1", params![id], |row| row.get(0)).map_err(|e| e.to_string())?;
    if status != "approved" { return Err("Action must be approved before execution".to_string()); }
    db.execute("UPDATE action_requests SET status='executed', resolved_at=CURRENT_TIMESTAMP WHERE id=?1", params![id]).map_err(|e| e.to_string())?;
    drop(db); snapshot(&state)
}

#[tauri::command]
pub fn save_workflow(state: State<'_, Database>, id: Option<i64>, name: String, description: String, trigger: String, enabled: bool) -> Result<WorkspaceSnapshot, String> {
    let db = state.connection.lock().map_err(|_| "Database lock failed".to_string())?;
    if let Some(id) = id { db.execute("UPDATE workflows SET name=?1, description=?2, trigger=?3, enabled=?4 WHERE id=?5", params![name, description, trigger, enabled as i64, id]).map_err(|e| e.to_string())?; }
    else { db.execute("INSERT INTO workflows (name, description, trigger, enabled) VALUES (?1, ?2, ?3, ?4)", params![name, description, trigger, enabled as i64]).map_err(|e| e.to_string())?; }
    drop(db); snapshot(&state)
}

#[tauri::command]
pub fn run_workflow(state: State<'_, Database>, workflow_id: i64) -> Result<WorkspaceSnapshot, String> {
    state.connection.lock().map_err(|_| "Database lock failed".to_string())?.execute("INSERT INTO workflow_runs (workflow_id, status, started_at) VALUES (?1, 'queued', CURRENT_TIMESTAMP)", params![workflow_id]).map_err(|e| e.to_string())?;
    snapshot(&state)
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
