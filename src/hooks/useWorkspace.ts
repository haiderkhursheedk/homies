import { useCallback, useEffect, useState } from "react";
import { invoke } from "@tauri-apps/api/core";

export interface TodoItem { id: number; title: string; priority: number; completed: boolean }
export interface WorkspaceNote { id: number; content: string; kind: string; updated_at: string }
export interface ChatMessage { id: number; role: "user" | "assistant"; content: string; created_at: string }
export interface TimerItem { id: number; label: string; duration_seconds: number; started_at: number | null; ends_at: number | null; completed: boolean }
export interface Project { id: number; name: string; goal: string; status: string; progress: number; next_action: string | null; ai_summary: string | null }
export interface FounderTask { id: number; title: string; description: string; priority: number; due_date: string | null; project_id: number | null; status: string; reminder_at: string | null }
export interface StructuredMemory { id: number; title: string; content: string; memory_type: string; project_id: number | null; created_at: string; updated_at: string; editable: boolean }
export interface Person { id: number; name: string; company: string; role: string; contact: string; notes: string; preferences: string; last_interaction: string | null }
export interface Decision { id: number; decision: string; reason: string; alternatives: string; expected_outcome: string; review_date: string | null; project_id: number | null; created_at: string }
export interface DailyJournal { id: number; day: string; completed_work: string; completed_tasks: string; meetings: string; decisions: string; progress: string; tomorrow_priorities: string }
export interface Document { id: number; name: string; path: string; document_type: string; project_id: number | null; summary: string | null }
export interface ContextEvent { id: number; application: string | null; window_title: string | null; current_file: string | null; current_folder: string | null; captured_at: string }
export interface Meeting { id: number; title: string; starts_at: string | null; ends_at: string | null; notes: string; summary: string | null; project_id: number | null; created_at: string }
export interface DocumentAnalysis { path: string; document_type: string; text: string; task_candidates: string[]; decision_candidates: string[] }
export interface PendingAction { id: number; action_type: string; summary: string; payload: string; status: string; created_at: string }
export interface PluginManifest { id: string; name: string; version: string; capabilities: string[]; enabled: boolean; connected: boolean }
export interface Workflow { id: number; name: string; description: string; trigger: string; enabled: boolean; created_at: string }
export interface WorkspaceSnapshot { todos: TodoItem[]; notes: WorkspaceNote[]; memories: WorkspaceNote[]; focus: string; timers: TimerItem[]; freewrite_draft: WorkspaceNote | null; chat_messages: ChatMessage[]; projects: Project[]; founder_tasks: FounderTask[]; structured_memories: StructuredMemory[]; people: Person[]; decisions: Decision[]; journal: DailyJournal | null; documents: Document[]; context_events: ContextEvent[]; meetings: Meeting[]; pending_actions: PendingAction[]; workflows: Workflow[] }

export function useWorkspace() {
  const [workspace, setWorkspace] = useState<WorkspaceSnapshot>({ todos: [], notes: [], memories: [], focus: "", timers: [], freewrite_draft: null, chat_messages: [], projects: [], founder_tasks: [], structured_memories: [], people: [], decisions: [], journal: null, documents: [], context_events: [], meetings: [], pending_actions: [], workflows: [] });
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
  const saveProject = useCallback(async (project: Partial<Project> & { name: string }) => setWorkspace(await invoke<WorkspaceSnapshot>("save_project", { id: project.id ?? null, name: project.name, goal: project.goal ?? "", status: project.status ?? "active", progress: project.progress ?? 0, nextAction: project.next_action ?? null })), []);
  const saveFounderTask = useCallback(async (task: Partial<FounderTask> & { title: string }) => setWorkspace(await invoke<WorkspaceSnapshot>("save_founder_task", { id: task.id ?? null, title: task.title, description: task.description ?? "", priority: task.priority ?? 0, dueDate: task.due_date ?? null, projectId: task.project_id ?? null, status: task.status ?? "open", reminderAt: task.reminder_at ?? null })), []);
  const saveStructuredMemory = useCallback(async (memory: Partial<StructuredMemory> & { title: string; content: string }) => setWorkspace(await invoke<WorkspaceSnapshot>("save_structured_memory", { id: memory.id ?? null, title: memory.title, content: memory.content, memoryType: memory.memory_type ?? "note", projectId: memory.project_id ?? null, editable: memory.editable ?? true })), []);
  const savePerson = useCallback(async (person: Partial<Person> & { name: string }) => setWorkspace(await invoke<WorkspaceSnapshot>("save_person", { id: person.id ?? null, name: person.name, company: person.company ?? "", role: person.role ?? "", contact: person.contact ?? "", notes: person.notes ?? "", preferences: person.preferences ?? "", lastInteraction: person.last_interaction ?? null })), []);
  const saveDecision = useCallback(async (decision: Partial<Decision> & { decision: string }) => setWorkspace(await invoke<WorkspaceSnapshot>("save_decision", { id: decision.id ?? null, decision: decision.decision, reason: decision.reason ?? "", alternatives: decision.alternatives ?? "", expectedOutcome: decision.expected_outcome ?? "", reviewDate: decision.review_date ?? null, projectId: decision.project_id ?? null })), []);
  const saveDailyJournal = useCallback(async (journal: Omit<DailyJournal, "id" | "day">) => setWorkspace(await invoke<WorkspaceSnapshot>("save_daily_journal", journal)), []);
  const saveDocument = useCallback(async (document: Partial<Document> & { name: string; path: string; document_type: string }) => setWorkspace(await invoke<WorkspaceSnapshot>("save_document", { id: document.id ?? null, name: document.name, path: document.path, documentType: document.document_type, projectId: document.project_id ?? null, summary: document.summary ?? null })), []);
  const saveMeeting = useCallback(async (meeting: Partial<Meeting> & { title: string }) => setWorkspace(await invoke<WorkspaceSnapshot>("save_meeting", { id: meeting.id ?? null, title: meeting.title, startsAt: meeting.starts_at ?? null, endsAt: meeting.ends_at ?? null, notes: meeting.notes ?? "", summary: meeting.summary ?? null, projectId: meeting.project_id ?? null })), []);
  const linkMemoryPerson = useCallback(async (memoryId: number, personId: number) => setWorkspace(await invoke<WorkspaceSnapshot>("link_memory_person", { memoryId, personId })), []);
  const analyzeDocument = useCallback(async (path: string) => invoke<DocumentAnalysis>("analyze_document", { path }), []);
  const requestAction = useCallback(async (actionType: string, summary: string, payload: unknown = {}) => setWorkspace(await invoke<WorkspaceSnapshot>("request_action", { actionType, summary, payload: JSON.stringify(payload) })), []);
  const resolveAction = useCallback(async (id: number, approved: boolean) => setWorkspace(await invoke<WorkspaceSnapshot>("resolve_action", { id, approved })), []);
  const listPlugins = useCallback(async () => invoke<PluginManifest[]>("list_plugins"), []);
  const setPluginConnection = useCallback(async (pluginId: string, connected: boolean) => invoke<PluginManifest[]>("set_plugin_connection", { pluginId, connected }), []);
  const executeApprovedAction = useCallback(async (id: number) => setWorkspace(await invoke<WorkspaceSnapshot>("execute_approved_action", { id })), []);
  const saveWorkflow = useCallback(async (workflow: Partial<Workflow> & { name: string; trigger: string }) => setWorkspace(await invoke<WorkspaceSnapshot>("save_workflow", { id: workflow.id ?? null, name: workflow.name, description: workflow.description ?? "", trigger: workflow.trigger, enabled: workflow.enabled ?? false })), []);
  const runWorkflow = useCallback(async (id: number) => setWorkspace(await invoke<WorkspaceSnapshot>("run_workflow", { workflowId: id })), []);
  const saveNote = useCallback(async (content: string, kind: string, id?: number) => setWorkspace(await invoke<WorkspaceSnapshot>("save_note", { id: id ?? null, content, kind })), []);
  const saveFreewriteDraft = useCallback(async (content: string, id?: number) => setWorkspace(await invoke<WorkspaceSnapshot>("save_freewrite_draft", { id: id ?? null, content })), []);
  const discardFreewriteDraft = useCallback(async (id?: number) => setWorkspace(await invoke<WorkspaceSnapshot>("discard_freewrite_draft", { id: id ?? null })), []);
  const saveChatMessage = useCallback(async (role: "user" | "assistant", content: string, id?: number) => setWorkspace(await invoke<WorkspaceSnapshot>("save_chat_message", { id: id ?? null, role, content })), []);
  const setFocus = useCallback(async (content: string) => setWorkspace(await invoke<WorkspaceSnapshot>("set_daily_focus", { content })), []);
  const startTimer = useCallback(async (label: string, durationSeconds: number) => setWorkspace(await invoke<WorkspaceSnapshot>("save_timer", { label, durationSeconds })), []);
  const stopTimer = useCallback(async (id: number) => setWorkspace(await invoke<WorkspaceSnapshot>("stop_timer", { id })), []);

  return { workspace, loading, refresh, saveTodo, deleteTodo, saveProject, saveFounderTask, saveStructuredMemory, savePerson, saveDecision, saveDailyJournal, saveDocument, saveMeeting, linkMemoryPerson, analyzeDocument, requestAction, resolveAction, executeApprovedAction, listPlugins, setPluginConnection, saveWorkflow, runWorkflow, saveNote, saveFreewriteDraft, discardFreewriteDraft, saveChatMessage, setFocus, startTimer, stopTimer };
}
