import { useEffect, useMemo, useState } from "react";
import type { useWorkspace } from "../hooks/useWorkspace";

type WorkspaceApi = ReturnType<typeof useWorkspace>;
export type WorkspaceTab = "Chat" | "Today" | "Todo" | "Freewrite" | "Timer" | "Memory" | "History";

export function WorkspaceTabs({ tab, api }: { tab: WorkspaceTab; api: WorkspaceApi }) {
  const { workspace, loading, saveTodo, deleteTodo, saveNote, saveFreewriteDraft, discardFreewriteDraft, setFocus, startTimer, stopTimer } = api;
  const [focus, setFocusText] = useState(workspace.focus);
  const [todo, setTodo] = useState("");
  const [priority, setPriority] = useState("0");
  const [note, setNote] = useState("");
  const [noteReady, setNoteReady] = useState(false);
  const [noteDirty, setNoteDirty] = useState(false);
  const [memory, setMemory] = useState("");
  const [timerLabel, setTimerLabel] = useState("Focus session");
  const [minutes, setMinutes] = useState("25");
  const [, setNow] = useState(Date.now());

  useEffect(() => setFocusText(workspace.focus), [workspace.focus]);
  useEffect(() => {
    if (!loading && !noteReady) {
      setNote(workspace.freewrite_draft?.content ?? workspace.notes[0]?.content ?? "");
      setNoteReady(true);
    }
  }, [loading, noteReady, workspace.freewrite_draft, workspace.notes]);
  useEffect(() => {
    if (!noteReady || !noteDirty || tab !== "Freewrite") return;
    const timer = window.setTimeout(() => void saveFreewriteDraft(note, workspace.freewrite_draft?.id), 500);
    return () => window.clearTimeout(timer);
  }, [note, noteDirty, noteReady, tab, saveFreewriteDraft, workspace.freewrite_draft?.id]);
  useEffect(() => { const interval = window.setInterval(() => setNow(Date.now()), 1000); return () => window.clearInterval(interval); }, []);

  const activeTimer = useMemo(() => workspace.timers.find((item) => item.ends_at && item.ends_at * 1000 > Date.now() && !item.completed), [workspace.timers]);
  const remaining = activeTimer?.ends_at ? Math.max(0, activeTimer.ends_at * 1000 - Date.now()) : 0;
  const remainingText = `${Math.floor(remaining / 60000).toString().padStart(2, "0")}:${Math.floor((remaining % 60000) / 1000).toString().padStart(2, "0")}`;
  const toggleTodo = (item: (typeof workspace.todos)[number]) => void saveTodo({ ...item, completed: !item.completed });

  if (tab === "Today") return <div className="workspace-view">
    <label>Current focus<textarea value={focus} onChange={(e) => setFocusText(e.target.value)} placeholder="What are you working on today?" /><button onClick={() => void setFocus(focus)}>Save focus</button></label>
    <h4>Todo</h4>{workspace.todos.slice(0, 5).map((item) => <div className="workspace-row" key={item.id}><input type="checkbox" checked={item.completed} onChange={() => toggleTodo(item)} aria-label={`Mark ${item.title}`} /><span className={item.completed ? "workspace-done" : ""}>{item.title}</span></div>)}
    {activeTimer && <div className="workspace-timer">{activeTimer.label}: <strong>{remainingText}</strong></div>}
    <h4>Remembered today</h4>{workspace.memories.slice(0, 3).map((item) => <div className="workspace-note-preview" key={item.id}>{item.content}</div>)}
  </div>;

  if (tab === "Todo") return <div className="workspace-view">
    <div className="workspace-add-row"><input value={todo} onChange={(e) => setTodo(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter" && todo.trim()) { void saveTodo({ title: todo.trim(), priority: Number(priority) }); setTodo(""); } }} placeholder="Add a task..." /><select className="todo-priority" value={priority} onChange={(e) => setPriority(e.target.value)} aria-label="Priority"><option value="0">•</option><option value="1">••</option><option value="2">•••</option></select><button onClick={() => { if (todo.trim()) { void saveTodo({ title: todo.trim(), priority: Number(priority) }); setTodo(""); } }}>Add</button></div>
    {workspace.todos.length === 0 && <div className="workspace-empty">A clear list is a good start.</div>}
    {workspace.todos.map((item) => <div className={`workspace-row ${item.completed ? "workspace-row-completed" : ""}`} key={item.id}><input type="checkbox" checked={item.completed} onChange={() => toggleTodo(item)} aria-label={`Mark ${item.title}`} /><span className={`todo-priority-dot priority-${item.priority}`} /><span className={item.completed ? "workspace-done" : ""}>{item.title}</span><button onClick={() => void deleteTodo(item.id)} aria-label={`Delete ${item.title}`}>×</button></div>)}
  </div>;

  if (tab === "Freewrite") return <div className="workspace-view">
    <textarea className="workspace-editor" value={note} onChange={(e) => { setNote(e.target.value); setNoteDirty(true); }} placeholder="Write anything here..." />
    <div className="workspace-editor-actions"><button onClick={async () => { await saveNote(note, "freewrite", workspace.notes[0]?.id); if (workspace.freewrite_draft) await discardFreewriteDraft(workspace.freewrite_draft.id); setNoteDirty(false); }}>Save notes</button><button className="workspace-secondary-button" onClick={async () => { if (workspace.freewrite_draft) await discardFreewriteDraft(workspace.freewrite_draft.id); setNote(workspace.notes[0]?.content ?? ""); setNoteDirty(false); }}>Discard draft</button><span className="workspace-draft-state">{noteDirty ? "Draft saved automatically" : "Saved"}</span></div>
  </div>;

  if (tab === "Timer") return <div className="workspace-view"><input value={timerLabel} onChange={(e) => setTimerLabel(e.target.value)} placeholder="Timer label" /><div className="workspace-add-row"><input type="number" min="1" value={minutes} onChange={(e) => setMinutes(e.target.value)} /><button onClick={() => void startTimer(timerLabel, Math.max(1, Number(minutes)) * 60)}>Start timer</button></div>{activeTimer ? <div className="workspace-timer">{activeTimer.label}: <strong>{remainingText}</strong><button onClick={() => void stopTimer(activeTimer.id)}>Stop</button></div> : <div className="workspace-empty">No active timer</div>}</div>;
  if (tab === "Memory") return <div className="workspace-view"><div className="workspace-add-row"><input value={memory} onChange={(e) => setMemory(e.target.value)} placeholder="Remember this..." /><button onClick={() => { if (memory.trim()) { void saveNote(memory.trim(), "memory"); setMemory(""); } }}>Remember</button></div>{workspace.memories.map((item) => <div className="workspace-note-preview" key={item.id}>{item.content}</div>)}</div>;
  return <div className="workspace-view">{[...workspace.notes, ...workspace.memories].map((item) => <div className="workspace-history-row" key={`${item.kind}-${item.id}`}><span>{item.kind}</span>{item.content}</div>)}<div className="text-dim">Conversation history remains in the Chat tab for this session.</div></div>;
}
