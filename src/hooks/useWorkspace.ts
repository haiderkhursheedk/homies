import { useCallback, useEffect, useState } from "react";
import { invoke } from "@tauri-apps/api/core";

export interface TodoItem { id: number; title: string; priority: number; completed: boolean }
export interface WorkspaceNote { id: number; content: string; kind: string; updated_at: string }
export interface ChatMessage { id: number; role: "user" | "assistant"; content: string; created_at: string }
export interface TimerItem { id: number; label: string; duration_seconds: number; started_at: number | null; ends_at: number | null; completed: boolean }
export interface WorkspaceSnapshot { todos: TodoItem[]; notes: WorkspaceNote[]; memories: WorkspaceNote[]; focus: string; timers: TimerItem[]; freewrite_draft: WorkspaceNote | null; chat_messages: ChatMessage[] }

export function useWorkspace() {
  const [workspace, setWorkspace] = useState<WorkspaceSnapshot>({ todos: [], notes: [], memories: [], focus: "", timers: [], freewrite_draft: null, chat_messages: [] });
  const [loading, setLoading] = useState(true);

  const refresh = useCallback(async () => {
    try { setWorkspace(await invoke<WorkspaceSnapshot>("get_workspace")); }
    catch (error) { console.error("Could not load workspace", error); }
    finally { setLoading(false); }
  }, []);

  useEffect(() => {
    void refresh();
    const interval = window.setInterval(() => void refresh(), 2000);
    return () => window.clearInterval(interval);
  }, [refresh]);

  const saveTodo = useCallback(async (todo: Partial<TodoItem> & { title: string }) => {
    setWorkspace(await invoke<WorkspaceSnapshot>("save_todo", { id: todo.id ?? null, title: todo.title, priority: todo.priority ?? 0, completed: todo.completed ?? false }));
  }, []);
  const deleteTodo = useCallback(async (id: number) => setWorkspace(await invoke<WorkspaceSnapshot>("delete_todo", { id })), []);
  const saveNote = useCallback(async (content: string, kind: string, id?: number) => setWorkspace(await invoke<WorkspaceSnapshot>("save_note", { id: id ?? null, content, kind })), []);
  const saveFreewriteDraft = useCallback(async (content: string, id?: number) => setWorkspace(await invoke<WorkspaceSnapshot>("save_freewrite_draft", { id: id ?? null, content })), []);
  const discardFreewriteDraft = useCallback(async (id?: number) => setWorkspace(await invoke<WorkspaceSnapshot>("discard_freewrite_draft", { id: id ?? null })), []);
  const saveChatMessage = useCallback(async (role: "user" | "assistant", content: string, id?: number) => setWorkspace(await invoke<WorkspaceSnapshot>("save_chat_message", { id: id ?? null, role, content })), []);
  const setFocus = useCallback(async (content: string) => setWorkspace(await invoke<WorkspaceSnapshot>("set_daily_focus", { content })), []);
  const startTimer = useCallback(async (label: string, durationSeconds: number) => setWorkspace(await invoke<WorkspaceSnapshot>("save_timer", { label, durationSeconds })), []);
  const stopTimer = useCallback(async (id: number) => setWorkspace(await invoke<WorkspaceSnapshot>("stop_timer", { id })), []);

  return { workspace, loading, refresh, saveTodo, deleteTodo, saveNote, saveFreewriteDraft, discardFreewriteDraft, saveChatMessage, setFocus, startTimer, stopTimer };
}
