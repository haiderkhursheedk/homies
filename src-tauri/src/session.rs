use std::process::{Command, Child, Stdio};
use std::sync::Mutex;
use std::collections::HashMap;
use tauri::{AppHandle, Emitter, Manager, State};
use crate::db::Database;

// State management for holding child process stdin handles
pub struct SessionState {
    pub binary_paths: Mutex<HashMap<String, String>>,
    pub children: Mutex<HashMap<String, Child>>,
    pub groq_conversations: Mutex<HashMap<String, Vec<serde_json::Value>>>,
}

const GROQ_API_URL: &str = "https://api.groq.com/openai/v1/chat/completions";
const GROQ_MODEL: &str = "llama-3.1-8b-instant";
const MAX_GROQ_MESSAGES: usize = 16;

async fn send_groq_message(
    app: &AppHandle,
    state: &SessionState,
    database: &Database,
    session_id: &str,
    message: &str,
) -> Result<(), String> {
    let api_key = crate::providers::read_secret("GROQ_API_KEY")
        .ok_or_else(|| "Groq is not configured. Add GROQ_API_KEY to the git-ignored .env file, then restart Homies.".to_string())?;

    let mut messages = vec![serde_json::json!({
        "role": "system",
        "content": format!("You are Farza, the user's private Founder Operating System and trusted chief of staff. You have continuity beyond the current chat through the structured workspace context below. Answer naturally with warmth, calm judgment, concise language, and occasional light humor only when useful. Protect the user's attention and never invent memory, context, or completed actions. When a request changes data, creates a task or reminder, sends a message, or modifies files, ask for confirmation or create an approval request instead of silently doing it. When the user asks you to control the desktop, emit an action exactly in this format and do not put markdown around it: <homies-action>{{\"action\":\"move\",\"x\":500,\"y\":300,\"label\":\"Farza\"}}</homies-action>. Supported actions are move (x,y), click (x,y), type (text), open_url (url), open_path (path), and open_app (app). You may emit multiple actions. Only use the safe app names chrome, msedge, firefox, notepad, calc, and explorer.\n\n{}", crate::db::ai_context(database))
    })];
    {
        let conversations = state.groq_conversations.lock().map_err(|_| "Could not access Groq conversation history".to_string())?;
        messages.extend(conversations.get(session_id).cloned().unwrap_or_default());
    }
    messages.push(serde_json::json!({ "role": "user", "content": message }));

    let response = reqwest::Client::new()
        .post(GROQ_API_URL)
        .bearer_auth(api_key)
        .json(&serde_json::json!({
            "model": GROQ_MODEL,
            "messages": messages,
            "temperature": 0.8,
            "max_completion_tokens": 450
        }))
        .send()
        .await
        .map_err(|error| format!("Could not reach Groq: {error}"))?;

    let status = response.status();
    let body: serde_json::Value = response.json().await.map_err(|error| format!("Invalid Groq response: {error}"))?;
    if !status.is_success() {
        let detail = body.pointer("/error/message").and_then(serde_json::Value::as_str).unwrap_or("Unknown Groq API error");
        return Err(format!("Groq request failed ({status}): {detail}"));
    }

    let reply = body.pointer("/choices/0/message/content")
        .and_then(serde_json::Value::as_str)
        .filter(|text| !text.trim().is_empty())
        .ok_or_else(|| "Groq returned an empty response".to_string())?
        .to_string();

    {
        let mut conversations = state.groq_conversations.lock().map_err(|_| "Could not save Groq conversation history".to_string())?;
        let history = conversations.entry(session_id.to_string()).or_default();
        history.push(serde_json::json!({ "role": "user", "content": message }));
        history.push(serde_json::json!({ "role": "assistant", "content": reply }));
        if history.len() > MAX_GROQ_MESSAGES {
            history.drain(..history.len() - MAX_GROQ_MESSAGES);
        }
    }

    app.emit(&format!("session_output_{session_id}"), format!("{reply}\n")).map_err(|error| error.to_string())?;
    app.emit(&format!("session_ended_{session_id}"), "").map_err(|error| error.to_string())?;
    Ok(())
}

fn get_shell_env() -> HashMap<String, String> {
    let mut env_map = HashMap::new();
    
    #[cfg(unix)]
    {
        // Run zsh silently to grab actual environment variables
        let output = Command::new("zsh")
            .arg("-l")
            .arg("-i")
            .arg("-c")
            .arg("echo '---ENV_START---' && env && echo '---ENV_END---'")
            .output();
            
        if let Ok(out) = output {
            let stdout = String::from_utf8_lossy(&out.stdout);
            let mut in_env_block = false;
            
            for line in stdout.lines() {
                if line == "---ENV_START---" {
                    in_env_block = true;
                    continue;
                }
                if line == "---ENV_END---" {
                    break;
                }
                if in_env_block {
                    if let Some((k, v)) = line.split_once('=') {
                        env_map.insert(k.to_string(), v.to_string());
                    }
                }
            }
        }
    }
    
    #[cfg(windows)]
    {
        for (k, v) in std::env::vars() {
            env_map.insert(k, v);
        }
    }
    
    env_map
}

#[tauri::command]
pub fn start_session(_app: AppHandle, state: State<'_, SessionState>, session_id: String, binary_path: String) -> Result<(), String> {
    println!("Starting session {} with: {}", session_id, binary_path);

    // If a session with the same id already exists, stop it first to avoid leaked child processes.
    if let Some(mut old_child) = state.children.lock().unwrap().remove(&session_id) {
        let _ = old_child.kill();
        let _ = old_child.wait();
    }
    
    state.binary_paths.lock().unwrap().insert(session_id.clone(), binary_path);
    state.groq_conversations.lock().unwrap().remove(&session_id);
    
    Ok(())
}

#[tauri::command]
pub async fn send_message(app: AppHandle, state: State<'_, SessionState>, database: State<'_, Database>, session_id: String, message: String) -> Result<(), String> {
    let binary_path = {
        let paths = state.binary_paths.lock().unwrap();
        paths.get(&session_id).cloned()
    };
    
    let binary_path = binary_path.ok_or_else(|| format!("Session {} is not running", session_id))?;

    if binary_path == "groq-api" {
        return send_groq_message(&app, &state, database.inner(), &session_id, &message).await;
    }

    if let Some(mut old_child) = state.children.lock().unwrap().remove(&session_id) {
        let _ = old_child.kill();
        let _ = old_child.wait();
    }

    let mut cmd = Command::new(&binary_path);

    // Set the working directory to the project root instead of src-tauri
    let current_dir = std::env::current_dir().unwrap_or_default();
    let is_src_tauri = current_dir.file_name().map_or(false, |name| name == "src-tauri");
    let workspace_dir = if is_src_tauri {
        current_dir.parent().unwrap_or(&current_dir).to_path_buf()
    } else {
        current_dir.clone()
    };
    cmd.current_dir(&workspace_dir);
    
    // Inject actual system environment variables
    let shell_envs = get_shell_env();
    for (k, v) in shell_envs {
        cmd.env(k, v);
    }
    
    // If it's gemini, try to inject the API key directly from settings.json if it exists
    let agent_instruction = "\n\nIf desktop control is requested, emit actions exactly as <homies-action>{\"action\":\"move\",\"x\":500,\"y\":300,\"label\":\"Homies\"}</homies-action>. Supported actions: move, click, type, open_url, open_path, open_app. Do not use markdown around action tags.";
    let prompt = format!("{message}{agent_instruction}\n\n{}", crate::db::ai_context(database.inner()));
    if binary_path.contains("gemini") {
        cmd.args(["--yolo", "--resume", "latest", "-o", "stream-json", "-p", &prompt]);
        if let Ok(settings_str) = std::fs::read_to_string(dirs::home_dir().unwrap().join(".gemini/settings.json")) {
            if let Ok(settings) = serde_json::from_str::<serde_json::Value>(&settings_str) {
                if let Some(api_key) = settings.get("apiKey").and_then(|v| v.as_str()) {
                    cmd.env("GEMINI_API_KEY", api_key);
                }
            }
        }
    } else {
        cmd.args(["-p", &prompt]);
    }

    // Attempt to load environment variables from .codewalkers.env
    // 1. Check current directory (e.g., when running compiled app)
    // 2. Check parent directory (e.g., when running via tauri dev from src-tauri)
    // 3. Fallback to user's HOME directory
    let env_file_local = current_dir.join(".codewalkers.env");
    let env_file_parent = current_dir.parent().unwrap_or(&current_dir).join(".codewalkers.env");
    
    let env_file = if env_file_local.exists() {
        env_file_local
    } else if env_file_parent.exists() {
        env_file_parent
    } else {
        std::path::PathBuf::from(std::env::var("HOME").unwrap_or_default()).join(".codewalkers.env")
    };

    if let Ok(env_content) = std::fs::read_to_string(&env_file) {
        for line in env_content.lines() {
            let trimmed = line.trim();
            if trimmed.is_empty() || trimmed.starts_with('#') { continue; }
            if let Some((k, v)) = trimmed.split_once('=') {
                let key = k.trim();
                let value = v.trim().trim_matches('"').trim_matches('\'');
                cmd.env(key, value);
                
                // Copilot CLI compatibility: map GITHUB_TOKEN to required aliases
                if key == "GITHUB_TOKEN" {
                    cmd.env("COPILOT_GITHUB_TOKEN", value);
                    cmd.env("GH_TOKEN", value);
                }
            }
        }
    }

    cmd.stdout(Stdio::piped());
    cmd.stderr(Stdio::piped());

    let mut child = cmd.spawn().map_err(|e| format!("Failed to spawn process: {}", e))?;
    
    let mut stdout = child.stdout.take().ok_or_else(|| "Failed to get stdout".to_string())?;
    let mut stderr = child.stderr.take().ok_or_else(|| "Failed to get stderr".to_string())?;

    state.children.lock().unwrap().insert(session_id.clone(), child);

    let app_clone = app.clone();
    let session_id_clone = session_id.clone();
    
    // Start a thread to listen for stdout
    std::thread::spawn(move || {
        use std::io::Read;
        let mut buffer = [0u8; 1024];
        loop {
            match stdout.read(&mut buffer) {
                Ok(0) => break, // EOF
                Ok(n) => {
                    let chunk = String::from_utf8_lossy(&buffer[..n]).to_string();
                    app_clone.emit(&format!("session_output_{}", session_id_clone), chunk).unwrap_or_default();
                }
                Err(e) => {
                    eprintln!("Error reading stdout: {}", e);
                    break;
                }
            }
        }

        // Clean up child process
        let session_state = app_clone.state::<SessionState>();
        if let Some(mut child) = session_state.children.lock().unwrap().remove(&session_id_clone) {
            let _ = child.wait();
        }
        app_clone.emit(&format!("session_ended_{}", session_id_clone), "").unwrap_or_default();
    });

    let app_clone_err = app.clone();
    let session_id_clone_err = session_id.clone();
    
    // Start a thread to listen for stderr
    std::thread::spawn(move || {
        use std::io::Read;
        let mut buffer = [0u8; 1024];
        loop {
            match stderr.read(&mut buffer) {
                Ok(0) => break, // EOF
                Ok(n) => {
                    let chunk = String::from_utf8_lossy(&buffer[..n]).to_string();
                    app_clone_err.emit(&format!("session_stderr_{}", session_id_clone_err), chunk).unwrap_or_default();
                }
                Err(e) => {
                    eprintln!("Error reading stderr: {}", e);
                    break;
                }
            }
        }
    });

    Ok(())
}

#[tauri::command]
pub fn stop_session(state: State<'_, SessionState>, session_id: String) -> Result<(), String> {
    state.binary_paths.lock().unwrap().remove(&session_id);
    state.groq_conversations.lock().unwrap().remove(&session_id);
    if let Some(mut child) = state.children.lock().unwrap().remove(&session_id) {
        let _ = child.kill();
        let _ = child.wait();
    }
    Ok(())
}
