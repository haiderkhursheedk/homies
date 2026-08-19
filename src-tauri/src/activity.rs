use serde::Serialize;

#[derive(Debug, Clone, Serialize)]
pub struct ActiveWindow {
    pub app: String,
    pub title: String,
    pub process_path: Option<String>,
}

#[tauri::command]
pub fn get_active_window() -> Result<Option<ActiveWindow>, String> {
    #[cfg(windows)]
    {
        use std::path::Path;
        use windows_sys::Win32::Foundation::CloseHandle;
        use windows_sys::Win32::System::Threading::{
            OpenProcess, QueryFullProcessImageNameW, PROCESS_QUERY_LIMITED_INFORMATION,
        };
        use windows_sys::Win32::UI::WindowsAndMessaging::{
            GetForegroundWindow, GetWindowTextW, GetWindowThreadProcessId,
        };

        // Read only the foreground window metadata. No screenshot, input, or clipboard access.
        let (title, process_path) = unsafe {
            let window = GetForegroundWindow();
            if window.is_null() {
                return Ok(None);
            }

            let mut title_buffer = [0u16; 512];
            let title_len = GetWindowTextW(window, title_buffer.as_mut_ptr(), title_buffer.len() as i32);
            let title = String::from_utf16_lossy(&title_buffer[..title_len.max(0) as usize]).trim().to_string();

            let mut process_id = 0u32;
            GetWindowThreadProcessId(window, &mut process_id);

            let mut process_path = None;
            let process = OpenProcess(PROCESS_QUERY_LIMITED_INFORMATION, 0, process_id);
            if !process.is_null() {
                let mut path_buffer = [0u16; 1024];
                let mut path_len = path_buffer.len() as u32;
                if QueryFullProcessImageNameW(process, 0, path_buffer.as_mut_ptr(), &mut path_len) != 0 {
                    process_path = Some(String::from_utf16_lossy(&path_buffer[..path_len as usize]));
                }
                CloseHandle(process);
            }

            (title, process_path)
        };

        let app = process_path
            .as_deref()
            .and_then(|path| Path::new(path).file_stem())
            .map(|name| name.to_string_lossy().to_string())
            .filter(|name| !name.is_empty())
            .unwrap_or_else(|| "Unknown app".to_string());

        return Ok(Some(ActiveWindow { app, title, process_path }));
    }

    #[cfg(not(windows))]
    Ok(None)
}
