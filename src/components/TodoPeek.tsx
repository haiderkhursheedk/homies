import { useState } from "react";
import { useWorkspace } from "../hooks/useWorkspace";
import { useFloatingDrag } from "../hooks/useFloatingDrag";
export function TodoPeek() {
  const { workspace, saveTodo } = useWorkspace();
  const [isCollapsed, setIsCollapsed] = useState(false);
  const { dragStyle, onPointerDown } = useFloatingDrag();
  if (workspace.todos.length === 0) return null;
  if (isCollapsed) return <button className="floating-control-toggle" onClick={() => setIsCollapsed(false)} aria-label="Show todo list" title="Show todo list">✓</button>; return <div className="todo-peek" style={dragStyle} role="region" aria-label="Todo list"><div className="todo-peek-header" onPointerDown={onPointerDown} onMouseDown={onPointerDown}><small>TODO LIST</small><span>{workspace.todos.filter((item) => !item.completed).length} open</span><button className="todo-peek-collapse" onClick={() => setIsCollapsed(true)} aria-label="Hide todo list" title="Hide todo list">×</button></div><div className="todo-peek-list">{workspace.todos.map((todo) => <label className={`todo-peek-row ${todo.completed ? "is-completed" : ""}`} key={todo.id} title={todo.title}><input type="checkbox" checked={todo.completed} onChange={() => void saveTodo({ ...todo, completed: !todo.completed })} aria-label={`Mark ${todo.title}`} /><span className={`todo-priority-dot priority-${todo.priority}`} /><span>{todo.title}</span></label>)}</div></div>;
}
