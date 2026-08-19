use crate::core::{Intent, Permission};
use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct RouteDecision {
    pub intent: Intent,
    pub permission: Option<Permission>,
    pub requires_confirmation: bool,
    pub rationale: String,
}

#[tauri::command]
pub fn route_request(text: String) -> RouteDecision {
    let value = text.to_lowercase();
    let (intent, permission, rationale) = if value.contains("remember") || value.contains("save this") {
        (Intent::Memory, Some(Permission::Remember), "This request changes long-term memory.".to_string())
    } else if value.contains("remind") || value.contains("create a task") || value.contains("add a task") {
        (Intent::Task, Some(Permission::CreateTask), "This request creates a task or reminder.".to_string())
    } else if value.contains("decision") || value.contains("decided") {
        (Intent::Decision, Some(Permission::EditData), "This request records structured decision data.".to_string())
    } else if value.contains("meeting") || value.contains("call notes") {
        (Intent::Document, Some(Permission::EditData), "This request may save meeting intelligence.".to_string())
    } else if value.contains("email") || value.contains("send") {
        (Intent::Unknown, Some(Permission::SendEmail), "Sending an external message always requires approval.".to_string())
    } else if value.contains("file") || value.contains("folder") || value.contains("move") {
        (Intent::Document, Some(Permission::ModifyFile), "Changing local files always requires approval.".to_string())
    } else if value.contains("project") || value.contains("plan") || value.contains("break this") {
        (Intent::Plan, Some(Permission::EditData), "Planning can create or modify structured work.".to_string())
    } else {
        (Intent::Unknown, None, "No sensitive action was inferred.".to_string())
    };
    RouteDecision { intent, requires_confirmation: permission.is_some(), permission, rationale }
}
