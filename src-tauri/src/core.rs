use serde::{Deserialize, Serialize};

/// Stable intent vocabulary shared by the router, UI, and background service.
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum Intent {
    Capture,
    Plan,
    Task,
    Project,
    Memory,
    Person,
    Decision,
    Journal,
    Document,
    Context,
    Coding,
    Speech,
    Unknown,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum Permission {
    Remember,
    CreateTask,
    CreateReminder,
    EditData,
    SendEmail,
    ModifyFile,
    UseClipboard,
    CaptureScreenshot,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ActionRequest {
    pub intent: Intent,
    pub permission: Permission,
    pub summary: String,
    pub payload: serde_json::Value,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ContextSnapshot {
    pub application: Option<String>,
    pub window_title: Option<String>,
    pub current_file: Option<String>,
    pub current_folder: Option<String>,
    pub captured_at: String,
}

pub trait AiProvider: Send + Sync {
    fn name(&self) -> &str;
}

