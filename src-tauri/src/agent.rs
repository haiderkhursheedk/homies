use serde::Deserialize;
use tauri::{AppHandle, Emitter};

#[derive(Debug, Deserialize)]
pub struct AgentAction {
    pub action: String,
    pub x: Option<f64>,
    pub y: Option<f64>,
    pub url: Option<String>,
    pub path: Option<String>,
    pub app: Option<String>,
    pub text: Option<String>,
    pub label: Option<String>,
}

#[tauri::command]
pub fn execute_agent_action(app: AppHandle, action: AgentAction) -> Result<String, String> {
    if let (Some(x), Some(y)) = (action.x, action.y) {
        if !x.is_finite() || !y.is_finite() {
            return Err("Cursor coordinates must be finite numbers".to_string());
        }
        if matches!(action.action.as_str(), "move" | "click") {
            move_cursor(x, y)?;
        }
        app.emit("agent_cursor", serde_json::json!({
            "x": x,
            "y": y,
            "visible": true,
            "label": action.label,
        })).map_err(|error| error.to_string())?;
    }

    match action.action.as_str() {
        "move" => Ok("Agent cursor moved".to_string()),
        "click" => {
            click_cursor()?;
            Ok("Agent clicked".to_string())
        }
        "type" => {
            let text = action.text.ok_or_else(|| "type requires text".to_string())?;
            type_text(&text)?;
            Ok("Agent typed text".to_string())
        }
        "open_url" => {
            let url = action.url.ok_or_else(|| "open_url requires url".to_string())?;
            if !(url.starts_with("https://") || url.starts_with("http://")) {
                return Err("Only http and https URLs can be opened by the agent".to_string());
            }
            open_target(&url)?;
            Ok(format!("Opened {url}"))
        }
        "open_path" => {
            let path = action.path.ok_or_else(|| "open_path requires path".to_string())?;
            open_target(&path)?;
            Ok(format!("Opened {path}"))
        }
        "open_app" => {
            let app_name = action.app.ok_or_else(|| "open_app requires app".to_string())?;
            open_app(&app_name)?;
            Ok(format!("Opened {app_name}"))
        }
        other => Err(format!("Unsupported agent action: {other}")),
    }
}

fn move_cursor(x: f64, y: f64) -> Result<(), String> {
    #[cfg(target_os = "windows")]
    {
        let x = x.round() as i32;
        let y = y.round() as i32;
        let script = format!(
            r#"Add-Type -TypeDefinition '[System.Runtime.InteropServices.DllImport("user32.dll")] public static extern bool SetCursorPos(int X,int Y);' -Name Cursor -Namespace Homies; [Homies.Cursor]::SetCursorPos({x},{y})"#
        );
        std::process::Command::new("powershell")
            .args(["-NoProfile", "-NonInteractive", "-Command", &script])
            .status()
            .map_err(|error| error.to_string())?;
    }
    #[cfg(not(target_os = "windows"))]
    {
        let _ = (x, y);
        return Err("Desktop cursor control is currently implemented for Windows only".to_string());
    }
    Ok(())
}

fn click_cursor() -> Result<(), String> {
    #[cfg(target_os = "windows")]
    {
        let script = r#"Add-Type -TypeDefinition '[System.Runtime.InteropServices.DllImport("user32.dll")] public static extern void mouse_event(uint f,uint dx,uint dy,uint d,uint e);' -Name Mouse -Namespace Homies; [Homies.Mouse]::mouse_event(0x0002,0,0,0,0); [Homies.Mouse]::mouse_event(0x0004,0,0,0,0)"#;
        std::process::Command::new("powershell")
            .args(["-NoProfile", "-NonInteractive", "-Command", script])
            .status()
            .map_err(|error| error.to_string())?;
    }
    #[cfg(not(target_os = "windows"))]
    {
        return Err("Desktop click is currently implemented for Windows only".to_string());
    }
    Ok(())
}

fn type_text(text: &str) -> Result<(), String> {
    #[cfg(target_os = "windows")]
    {
        let escaped = text.replace('\'', "''");
        let script = format!(
            r#"Set-Clipboard -Value '{escaped}'; Add-Type -AssemblyName System.Windows.Forms; [System.Windows.Forms.SendKeys]::SendWait('^v')"#
        );
        std::process::Command::new("powershell")
            .args(["-NoProfile", "-NonInteractive", "-Command", &script])
            .status()
            .map_err(|error| error.to_string())?;
    }
    #[cfg(not(target_os = "windows"))]
    {
        let _ = text;
        return Err("Desktop typing is currently implemented for Windows only".to_string());
    }
    Ok(())
}

fn open_target(target: &str) -> Result<(), String> {
    #[cfg(target_os = "windows")]
    {
        std::process::Command::new("cmd")
            .args(["/C", "start", "", target])
            .spawn()
            .map_err(|error| error.to_string())?;
    }
    #[cfg(target_os = "macos")]
    {
        std::process::Command::new("open")
            .arg(target)
            .spawn()
            .map_err(|error| error.to_string())?;
    }
    #[cfg(target_os = "linux")]
    {
        std::process::Command::new("xdg-open")
            .arg(target)
            .spawn()
            .map_err(|error| error.to_string())?;
    }
    Ok(())
}

fn open_app(app_name: &str) -> Result<(), String> {
    #[cfg(target_os = "windows")]
    {
        let allowed = ["chrome", "msedge", "firefox", "notepad", "calc", "explorer"];
        if !allowed.contains(&app_name.to_ascii_lowercase().as_str()) {
            return Err(format!("App is not in the safe allowlist: {app_name}"));
        }
        std::process::Command::new(app_name)
            .spawn()
            .map_err(|error| error.to_string())?;
    }
    #[cfg(not(target_os = "windows"))]
    {
        open_target(app_name)?;
    }
    Ok(())
}
