use serde::{Deserialize, Serialize};
use std::path::Path;

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct DocumentAnalysis {
    pub path: String,
    pub document_type: String,
    pub text: String,
    pub task_candidates: Vec<String>,
    pub decision_candidates: Vec<String>,
}

#[tauri::command]
pub fn analyze_document(path: String) -> Result<DocumentAnalysis, String> {
    let file_path = Path::new(&path);
    let extension = file_path.extension().and_then(|value| value.to_str()).unwrap_or("unknown").to_lowercase();
    if !matches!(extension.as_str(), "md" | "markdown" | "txt" | "text" | "csv" | "json") {
        return Err(format!("Local text extraction for .{} is not available yet", extension));
    }
    let text = std::fs::read_to_string(file_path).map_err(|error| format!("Could not read document: {error}"))?;
    let mut task_candidates = Vec::new();
    let mut decision_candidates = Vec::new();
    for line in text.lines().map(str::trim).filter(|line| !line.is_empty()) {
        if line.starts_with("- [ ]") || line.to_lowercase().starts_with("todo:") || line.to_lowercase().starts_with("task:") {
            task_candidates.push(line.trim_start_matches("- [ ]").trim().to_string());
        }
        if line.to_lowercase().starts_with("decision:") || line.to_lowercase().starts_with("decided:") {
            decision_candidates.push(line.split_once(':').map(|(_, value)| value.trim().to_string()).unwrap_or_else(|| line.to_string()));
        }
    }
    Ok(DocumentAnalysis { path, document_type: extension, text, task_candidates, decision_candidates })
}
