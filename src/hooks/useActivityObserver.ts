import { useCallback, useEffect, useRef, useState } from "react";
import { invoke } from "@tauri-apps/api/core";

export interface ActiveWindow {
  app: string;
  title: string;
  process_path?: string | null;
}

const STORAGE_KEY = "farza_activity_observation_enabled";

export function useActivityObserver() {
  const [enabled, setEnabledState] = useState(() => localStorage.getItem(STORAGE_KEY) === "true");
  const [activity, setActivity] = useState<ActiveWindow | null>(null);
  const lastPersisted = useRef("");

  const setEnabled = useCallback((next: boolean) => {
    localStorage.setItem(STORAGE_KEY, String(next));
    setEnabledState(next);
    if (!next) setActivity(null);
  }, []);

  useEffect(() => {
    if (!enabled) return;

    let disposed = false;
    const readActivity = async () => {
      try {
        const current = await invoke<ActiveWindow | null>("get_active_window");
        if (!disposed) {
          setActivity(current);
          if (current) {
            const key = `${current.app}|${current.title}|${current.process_path ?? ""}`;
            if (key !== lastPersisted.current) {
              lastPersisted.current = key;
              void invoke("record_context_event", { application: current.app, windowTitle: current.title, currentFile: null, currentFolder: null });
            }
          }
        }
      } catch {
        if (!disposed) setActivity(null);
      }
    };

    void readActivity();
    const interval = window.setInterval(() => void readActivity(), 2000);
    return () => {
      disposed = true;
      window.clearInterval(interval);
    };
  }, [enabled]);

  return { activity, enabled, setEnabled };
}
