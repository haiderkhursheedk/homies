use serde::{Deserialize, Serialize};
use std::path::PathBuf;

#[derive(Debug, Deserialize, Serialize)]
struct VoiceResponse { audio: Option<String>, mime: Option<String>, text: Option<String>, error: Option<String> }

fn worker_path() -> PathBuf {
    let current = std::env::current_dir().unwrap_or_default();
    let root = if current.file_name().map(|name| name == "src-tauri").unwrap_or(false) { current.parent().unwrap_or(&current).to_path_buf() } else { current };
    root.join("scripts").join("local_voice.py")
}

fn run_worker(args: &[String]) -> Result<VoiceResponse, String> {
    let script = worker_path();
    if !script.exists() { return Err(format!("Local voice worker not found: {}", script.display())); }
    let mut command = std::process::Command::new("python");
    command.arg(&script).args(args);
    let output = command.output().or_else(|_| {
        std::process::Command::new("py").arg("-3").arg(&script).args(args).output()
    }).map_err(|error| format!("Could not start Python voice worker: {error}"))?;
    if !output.status.success() {
        return Err(String::from_utf8_lossy(&output.stderr).trim().to_string());
    }
    let response: VoiceResponse = serde_json::from_slice(&output.stdout).map_err(|error| format!("Invalid voice worker response: {error}"))?;
    if let Some(error) = response.error.clone() { return Err(error); }
    Ok(response)
}

#[tauri::command]
pub fn local_voice_status() -> Result<String, String> {
    let result = run_worker(&["--status".to_string()])?;
    Ok(serde_json::to_string(&result).map_err(|error| error.to_string())?)
}

#[tauri::command]
pub fn local_transcribe(seconds: Option<f64>) -> Result<String, String> {
    let result = run_worker(&["--listen".to_string(), "--seconds".to_string(), seconds.unwrap_or(5.0).clamp(2.0, 30.0).to_string()])?;
    result.text.ok_or_else(|| "Local transcription returned no text".to_string())
}

#[tauri::command]
pub fn local_speak(text: String, voice: Option<String>) -> Result<String, String> {
    if text.trim().is_empty() { return Err("Nothing to speak".to_string()); }
    let result = run_worker(&["--speak".to_string(), text, "--voice".to_string(), voice.unwrap_or_else(|| "af_heart".to_string())])?;
    let audio = result.audio.ok_or_else(|| "Local speech returned no audio".to_string())?;
    Ok(format!("data:{};base64,{}", result.mime.unwrap_or_else(|| "audio/wav".to_string()), audio))
}
