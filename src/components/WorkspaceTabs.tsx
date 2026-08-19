import { useEffect, useMemo, useState } from "react";
import type { useWorkspace } from "../hooks/useWorkspace";
import { useActivityObserver } from "../hooks/useActivityObserver";
import { FounderDashboard } from "./FounderDashboard";

type WorkspaceApi = ReturnType<typeof useWorkspace>;
export type WorkspaceTab = "Chat" | "Today" | "LegacyToday" | "Todo" | "Freewrite" | "Timer" | "Memory" | "History" | "Cockpit" | "Projects" | "Tasks" | "People" | "Decisions" | "Journal" | "Documents" | "Meetings" | "Context" | "Actions" | "Plugins" | "Workflows";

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
  const { activity, enabled: activityEnabled, setEnabled: setActivityEnabled } = useActivityObserver();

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

  if (tab === "Today") return <FounderDashboard api={api} />;

  if (tab === "LegacyToday") return <div className="workspace-view cockpit-view">
    <div className="cockpit-intro">
      <div className="cockpit-eyebrow">FOUNDER COCKPIT</div>
      <h2>What deserves your attention?</h2>
      <p>Keep the day clear, focused, and moving forward.</p>
    </div>

    <section className="cockpit-focus-card">
      <div className="cockpit-section-label">MAIN FOCUS</div>
      <textarea value={focus} onChange={(e) => setFocusText(e.target.value)} placeholder="What is the most important thing today?" />
      <button className="cockpit-save-button" onClick={() => void setFocus(focus)}>Save focus</button>
    </section>

    <div className="cockpit-stats" aria-label="Workspace summary">
      <div><strong>{workspace.founder_tasks.length + workspace.todos.filter((item) => !item.completed).length}</strong><span>Open tasks</span></div>
      <div><strong>{workspace.todos.filter((item) => item.completed).length}</strong><span>Completed</span></div>
      <div><strong>{workspace.structured_memories.length + workspace.memories.length}</strong><span>Memories</span></div>
    </div>

    <section className="cockpit-section">
      <div className="cockpit-section-heading"><h3>Top priorities</h3><span>{workspace.founder_tasks.length} open</span></div>
      {workspace.founder_tasks.slice(0, 3).map((item) => <div className="cockpit-task" key={`founder-${item.id}`}>
        <span className={`todo-priority-dot priority-${item.priority}`} />
        <span>{item.title}</span>
        {item.due_date && <small>{item.due_date}</small>}
      </div>)}
      {workspace.founder_tasks.length === 0 && workspace.todos.filter((item) => !item.completed).slice(0, 3).map((item) => <div className="cockpit-task" key={item.id}>
        <input type="checkbox" checked={item.completed} onChange={() => toggleTodo(item)} aria-label={`Mark ${item.title}`} />
        <span className={`todo-priority-dot priority-${item.priority}`} />
        <span>{item.title}</span>
      </div>)}
      {workspace.founder_tasks.length === 0 && workspace.todos.filter((item) => !item.completed).length === 0 && <div className="cockpit-empty">Your task list is clear. Capture the next thing worth doing.</div>}
    </section>

    <section className="cockpit-section">
      <div className="cockpit-section-heading"><h3>Active projects</h3><span>{workspace.projects.length}</span></div>
      {workspace.projects.slice(0, 3).map((project) => <div className="cockpit-project" key={project.id}>
        <div><strong>{project.name}</strong><span>{project.next_action ?? project.goal ?? "No next action set"}</span></div>
        <div className="cockpit-project-progress"><i style={{ width: `${Math.max(0, Math.min(100, project.progress))}%` }} /></div>
      </div>)}
      {workspace.projects.length === 0 && <div className="cockpit-empty">Projects you create will stay connected to their tasks and memories.</div>}
    </section>

    <div className="cockpit-lower-grid">
      <section className="cockpit-section cockpit-next-step">
        <div className="cockpit-section-label">SUGGESTED NEXT STEP</div>
        <strong>{workspace.founder_tasks[0]?.title ?? workspace.todos.find((item) => !item.completed)?.title ?? "Set your main focus for today"}</strong>
        <button onClick={() => void setFocus(workspace.founder_tasks[0]?.title ?? workspace.todos.find((item) => !item.completed)?.title ?? focus)}>Start here →</button>
      </section>
      <section className="cockpit-section cockpit-memory-card">
        <div className="cockpit-section-heading"><h3>Recent memory</h3><span>{workspace.structured_memories.length + workspace.memories.length}</span></div>
        {workspace.structured_memories.slice(0, 2).map((item) => <div className="cockpit-memory" key={`structured-${item.id}`}><strong>{item.title}</strong>{item.content}</div>)}
        {workspace.structured_memories.length === 0 && workspace.memories.slice(0, 2).map((item) => <div className="cockpit-memory" key={item.id}>{item.content}</div>)}
        {workspace.structured_memories.length === 0 && workspace.memories.length === 0 && <div className="cockpit-empty">Important context you save will show up here.</div>}
      </section>
    </div>

    <section className="cockpit-observation">
      <div className="cockpit-observation-copy">
        <div className="cockpit-section-label">FARZA OBSERVATION</div>
        <strong>{activity ? `You are in ${activity.app}` : "Let Farza understand your work context"}</strong>
        <span>{activity ? activity.title || "Active window" : "Reads only the active app and window title. No screenshots or keystrokes."}</span>
      </div>
      <label className="cockpit-toggle">
        <input type="checkbox" checked={activityEnabled} onChange={(event) => setActivityEnabled(event.target.checked)} />
        <span>{activityEnabled ? "On" : "Off"}</span>
      </label>
    </section>

    {activeTimer && <div className="workspace-timer cockpit-timer">{activeTimer.label}<strong>{remainingText}</strong></div>}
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
