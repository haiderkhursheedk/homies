# CodeWalkers — Complete Codebase Analysis

## 1. Project Overview

**CodeWalkers** is a cross-platform desktop virtual companion application built with **Tauri v2 (Rust backend) + React 19 + TypeScript (frontend)**. Animated characters roam the bottom of the screen and provide an integrated AI terminal (chat panel) that connects to CLI-based AI providers (Gemini, Claude, Copilot, Codex, OpenCode).

| Attribute | Detail |
|---|---|
| **Name** | CodeWalkers |
| **Version** | 0.1.0 |
| **License** | MIT |
| **Package Manager** | pnpm ≥ 10 (strictly enforced) |
| **Node** | ≥ 22.0.0 |
| **Frontend** | React 19 + TypeScript 5.8 + Vite 7 + TailwindCSS 3 |
| **Backend** | Rust (Tauri v2), `portable-pty` for PTY sessions |
| **State Management** | Zustand 5 |
| **UI Components** | shadcn/ui (Radix UI primitives) |
| **Testing** | Vitest 4 + React Testing Library + Playwright (e2e) |

---

## 2. Architecture Diagram

```mermaid
graph TB
    subgraph Frontend["Frontend (React + TypeScript)"]
        App["App.tsx"]
        CW["CharacterWidget"]
        SP["SessionPanel"]
        CB["CharacterBubble"]
        SSM["StatusSettingsModal"]
        
        App --> CW
        CW --> SP
        CW --> CB
        CW --> SSM
        
        subgraph Hooks["Custom Hooks"]
            UAS["useAgentSession"]
            UCM["useCharacterMovement"]
            UAC["useAppConfig"]
            UUS["useUserStatus"]
        end
        
        subgraph Stores["Zustand Stores"]
            SSS["useStatusSettingsStore"]
            USS["useUserStatusStore"]
        end
        
        CW --> UAS
        CW --> UCM
        CW --> UUS
        App --> UAC
        SSM --> SSS
        UUS --> USS
    end
    
    subgraph Backend["Backend (Rust / Tauri v2)"]
        LIB["lib.rs (Setup, Tray, Commands)"]
        SES["session.rs (Process Spawning)"]
        PRO["providers.rs (AI Detection)"]
    end
    
    Frontend -- "invoke() IPC" --> Backend
    Backend -- "emit() Events" --> Frontend
```

---

## 3. File-by-File Breakdown

### 3.1 Frontend — Entry & App Shell

#### [main.tsx](file:///c:/Users/arkte/OneDrive/Desktop/homies/src/main.tsx)
Standard React 19 entry point. Renders `<App />` inside `<React.StrictMode>`.

#### [App.tsx](file:///c:/Users/arkte/OneDrive/Desktop/homies/src/App.tsx) (44 lines)
- Applies the active CSS theme class (`theme-midnight`, etc.) to the container.
- Conditionally renders two `CharacterWidget` instances — **Ethan** and **Luna** — based on visibility toggles from `useAppConfig`.
- Each character gets its own initial X offset so they don't overlap.

---

### 3.2 Frontend — Components

#### [CharacterWidget.tsx](file:///c:/Users/arkte/OneDrive/Desktop/homies/src/components/CharacterWidget.tsx) (332 lines) ⭐ **Core Component**

This is the heart of the UI. Each character instance composes:

| Responsibility | Implementation |
|---|---|
| **AI Session** | `useAgentSession` hook — manages PTY session lifecycle |
| **Movement & Drag** | `useCharacterMovement` hook — walking animation + drag-and-drop |
| **Status System** | `useUserStatus` hook — user-defined statuses with reminders |
| **Click-through** | Global click handler + Tauri window focus listener |
| **Context Menu** | Right-click → custom status picker + settings launcher |
| **Session Panel** | Inline `<SessionPanel>` toggled on character click |
| **Speech Bubble** | `<CharacterBubble>` — shows AI thinking phrases or status messages |

**Key Design Decisions:**
- Uses `onMouseUp` (not `onClick`) to distinguish drag from click via `hasMoved` flag.
- Session stays alive in background when popover closes (intentional).
- Renders either an `<img>` (PNG sprite with CSS walking animation) or falls back to `<video>` (MOV) on image load error.

#### [SessionPanel.tsx](file:///c:/Users/arkte/OneDrive/Desktop/homies/src/components/SessionPanel.tsx) (283 lines)

Terminal-like chat panel with:
- **Header**: Provider selector dropdown + Theme selector dropdown + Restart/Copy buttons.
- **Output area**: Parses `sessionOutput` array into typed message rows:
  - `[You]:` → User messages (blue prefix)
  - `[Out]:` → AI responses (rendered via `ReactMarkdown`)
  - `[Tool]:` / `[Tool Result]:` / `[Tool Fail]:` → Tool call indicators
  - `[System]:` → System messages
  - `[Err]:` / `[Error]:` → Error messages (red)
- **Input**: Text input with Enter-to-send. Only visible when session is active.
- Auto-scrolls to bottom on new output.

#### [CharacterBubble.tsx](file:///c:/Users/arkte/OneDrive/Desktop/homies/src/components/CharacterBubble.tsx) (14 lines)

Simple presentational component — renders a speech bubble above the character if `text` is non-null.

#### [StatusSettingsModal.tsx](file:///c:/Users/arkte/OneDrive/Desktop/homies/src/components/StatusSettingsModal.tsx) (308 lines)

Full-featured settings modal (shadcn Dialog) for configuring user statuses:
- **Sidebar**: List of statuses with add/delete buttons.
- **Main panel**: Edit status name, icon (emoji), entry message, and reminders.
- **Reminders**: Support `interval` (minutes) or `fixed_time` (HH:mm) types.
- **Validation**: Uses Zod schemas from the store. Shows error banner with retry.
- **Save**: Calls `submit()` which validates → runs callback → closes. Shows toast on success/failure.

#### [UI Components](file:///c:/Users/arkte/OneDrive/Desktop/homies/src/components/ui) (shadcn/ui)

Standard shadcn/ui components: `button`, `dialog`, `form`, `input`, `label`, `scroll-area`, `select`, `skeleton`, `sonner` (toast).

---

### 3.3 Frontend — Hooks

#### [useAgentSession.ts](file:///c:/Users/arkte/OneDrive/Desktop/homies/src/hooks/useAgentSession.ts) (536 lines) ⭐ **Most Complex Hook**

Manages the full lifecycle of an AI CLI session:

| Feature | Detail |
|---|---|
| **Session lifecycle** | `startSession()` → `invoke("start_session")`, `sendMessage()` → `invoke("send_message")` |
| **Output parsing** | Listens to `session_output_{id}` and `session_stderr_{id}` Tauri events |
| **ANSI stripping** | Comprehensive regex to strip ANSI escape codes from raw terminal output |
| **JSON parsing** | Attempts to parse each line as JSON for structured AI responses (content/tool_call/tool_result/error) |
| **Plain text fallback** | If JSON parsing fails, applies heuristics to categorize plain text output |
| **Thinking bubbles** | Rotates random "thinking" phrases while waiting; shows "completion" phrases when done |
| **Sound effects** | Plays random ping sounds on completion (8 variants) |
| **Buffer management** | Line-buffered stdout/stderr with flush on session end |
| **Slash commands** | `/clear`, `/copy`, `/help` handled client-side |
| **Provider detection** | Calls `check_providers` Tauri command on mount + listens for `refresh_providers` |
| **Install flow** | `handleInstall()` → opens Terminal for installation, polls for completion every 5s |

**Notable patterns:**
- Uses refs (`isThinkingRef`, `hasStartedOutputtingRef`, `outputBufferRef`) to avoid stale closures in event listeners.
- Filters out noise: echoed input, REPL prompts ("Ask Gemini"), box-drawing characters, Keychain errors, telemetry lines.

#### [useCharacterMovement.ts](file:///c:/Users/arkte/OneDrive/Desktop/homies/src/hooks/useCharacterMovement.ts) (204 lines)

Physics-based walking animation system:

- **Walk cycle**: Characters pause (5-12s), then walk a random distance (35-65% of 500px).
- **Motion curve**: Custom trapezoidal velocity profile with ease-in (acceleration), linear cruise, and ease-out (deceleration).
- **Character-specific timing**: Ethan vs Luna have different acceleration/deceleration parameters.
- **Boundary awareness**: Characters detect screen edges and reverse direction.
- **Drag system**: Full drag-and-drop with `onMouseDown`/`onMouseMove`/`onMouseUp` on `window`.
- **Size scaling**: `getSizeScale()` returns 0.7/1.0/1.5 for small/medium/large.

#### [useAppConfig.ts](file:///c:/Users/arkte/OneDrive/Desktop/homies/src/hooks/useAppConfig.ts) (183 lines) ⭐ **Click-Through Logic**

Handles application-wide configuration and the critical **click-through** feature:

- **Pixel-perfect hit testing**: Every 100ms, gets the cursor position via `invoke("get_mouse_pos")`, then:
  1. Uses `document.elementFromPoint()` to find what's under the cursor.
  2. If over a character, reads the pixel alpha from the character's image/video using an offscreen `<canvas>`.
  3. If alpha > 10 → character is solid → block cursor events. If alpha ≤ 10 → transparent → let clicks pass through.
  4. Interactive elements (panels, bubbles, dialogs) always block click-through.
- **Tray events**: Listens for `tray_event` to toggle characters, change themes/sizes, toggle sounds.

#### [useUserStatus.ts](file:///c:/Users/arkte/OneDrive/Desktop/homies/src/hooks/useUserStatus.ts) (123 lines)

Per-character status management:
- Initializes config from the Zustand store (which reads from `localStorage`).
- Shows "on enter" message when a status is activated.
- Sets up interval/fixed-time reminders that trigger speech bubbles.
- Fixed-time reminders use a 1-second polling interval with dedup logic to prevent multiple triggers.

---

### 3.4 Frontend — State Management (Zustand)

#### [useStatusSettingsStore.ts](file:///c:/Users/arkte/OneDrive/Desktop/homies/src/store/useStatusSettingsStore.ts) (114 lines)

Global store for the StatusSettingsModal:
- **Zod validation schemas**: `ReminderSchema`, `StatusItemSchema`, `ConfigSchema`.
- **Actions**: `open()`, `close()`, `submit()`, `reset()`, `setConfig()`, `setSelectedId()`.
- **Submit flow**: 500ms debounce → Zod validation → optional error simulation (labels `error_500`/`error_422` trigger fake errors for testing) → callback → close.

#### [useUserStatusStore.ts](file:///c:/Users/arkte/OneDrive/Desktop/homies/src/store/useUserStatusStore.ts) (57 lines)

Persisted per-character status store:
- Stores `configs`, `activeStatusIds`, and `statusMessages` keyed by character name.
- Persists to `localStorage` under `codewalkers_status_config_{characterName}`.
- Lazy initialization — only loads config when a character is first rendered.

---

### 3.5 Frontend — Types & Constants

#### [agent.ts](file:///c:/Users/arkte/OneDrive/Desktop/homies/src/types/agent.ts)
```typescript
ProviderStatus { name, binary, is_installed, path }
CharacterName = "ethan" | "luna"
CharacterSize = "small" | "medium" | "large"
```

#### [userStatus.ts](file:///c:/Users/arkte/OneDrive/Desktop/homies/src/types/userStatus.ts)
```typescript
ReminderType = "interval" | "fixed_time"
ReminderConfig { id, type, value, message }
StatusItemConfig { id, label, icon, onEnterMessage, reminders }
```

#### [userStatus.ts (constants)](file:///c:/Users/arkte/OneDrive/Desktop/homies/src/constants/userStatus.ts)
Default statuses: Working (with stretch/water reminders), Off-work, Eating. Display durations: 8s default, 10s for reminders.

---

### 3.6 Backend — Rust (Tauri v2)

#### [main.rs](file:///c:/Users/arkte/OneDrive/Desktop/homies/src-tauri/src/main.rs) (7 lines)
Entry point — calls `homies_lib::run()`. Suppresses console window on Windows release builds.

#### [lib.rs](file:///c:/Users/arkte/OneDrive/Desktop/homies/src-tauri/src/lib.rs) (345 lines) ⭐ **Tauri Setup**

**Tauri Commands:**
| Command | Purpose |
|---|---|
| `greet` | Hello world placeholder |
| `set_ignore_cursor_events` | Enables/disables click-through on the main window |
| `get_mouse_pos` | Returns cursor position in client coordinates (handles DPI scaling) |
| `is_devtools_open` | Checks if DevTools are open (debug builds only) |
| `set_display_mode` | Moves/resizes window to primary monitor, all monitors, or specific monitor |

**System Tray:**
- Built with Tauri's `MenuBuilder` + `TrayIconBuilder`.
- Submenus: Characters (Ethan/Luna checkboxes), Sounds toggle, Provider selection, Size (S/M/L), Style (4 themes).
- All tray events emit `tray_event` to the frontend via `app.emit()`.
- Uses `Arc<Mutex<bool>>` for checkbox state tracking.

**Window Setup:**
- Transparent, undecorated, always-on-top, non-resizable.
- Auto-sizes to primary monitor on startup.

#### [session.rs](file:///c:/Users/arkte/OneDrive/Desktop/homies/src-tauri/src/session.rs) (223 lines)

> [!IMPORTANT]
> Despite `portable-pty` being listed as a dependency in Cargo.toml, the actual session management uses `std::process::Command` (not PTY). The README mentions PTY but the code doesn't use it.

**Session Architecture:**
- `SessionState`: Holds `HashMap<session_id, binary_path>` and `HashMap<session_id, Child>`.
- `start_session`: Stores the binary path; kills any existing session with the same ID.
- `send_message`: **Spawns a new process for each message** (not a persistent REPL session). 
  - For Gemini: passes `--yolo --resume latest -o stream-json -p <message>`.
  - For others: passes `-p <message>`.
  - Injects shell environment, `.codewalkers.env` file, and Gemini API key from `~/.gemini/settings.json`.
- Two threads read stdout and stderr in 1KB chunks, emitting events to the frontend.
- `stop_session`: Kills the child process and cleans up.

**Environment handling:**
- On Unix: Launches `zsh -l -i -c env` to capture the full login shell environment.
- On Windows: Uses `std::env::vars()` directly.
- Loads `.codewalkers.env` from CWD, parent dir, or HOME.

#### [providers.rs](file:///c:/Users/arkte/OneDrive/Desktop/homies/src-tauri/src/providers.rs) (139 lines)

**Provider detection:**
- Checks for 5 CLI tools: Claude, Codex, Copilot, Gemini, OpenCode.
- Searches `PATH` (via shell env on macOS) + fallback directories (`~/.npm-global/bin`, `~/.local/bin`, `~/.claude/local/bin`, `/usr/local/bin`, `/opt/homebrew/bin`).
- Uses `OnceLock` to cache the shell PATH (only fetched once).

**Installation:**
- Uses AppleScript to open a Terminal window and run the install command (macOS only).

> [!WARNING]
> `find_binary()` uses `:` as PATH separator (Unix). On Windows, PATH uses `;`, so provider detection will fail on Windows.

---

### 3.7 Configuration & Build

#### [tauri.conf.json](file:///c:/Users/arkte/OneDrive/Desktop/homies/src-tauri/tauri.conf.json)
- Window: transparent, no decorations, always-on-top, no shadow, not resizable.
- CSP: Allows `self`, IPC, localhost dev server, asset/data/blob for media.
- Uses `macOSPrivateApi: true` for transparency features.

#### [vite.config.ts](file:///c:/Users/arkte/OneDrive/Desktop/homies/vite.config.ts)
- Path alias: `@` → `./src`.
- Test config: `happy-dom` environment, 75% coverage thresholds.
- Build: Manual chunk splitting for vendor (react/zustand), UI (radix/lucide/tailwind), and Tauri packages.
- Fixed dev server port: 1430 (Tauri requirement).

#### [App.css](file:///c:/Users/arkte/OneDrive/Desktop/homies/src/App.css) (548 lines)
- shadcn/ui CSS variables (light + dark mode).
- Transparent backgrounds for Tauri overlay window.
- Character animations: idle breathing, drag tilt, walk bounce.
- Bubble animations: fade-in with scale.
- Popover panel: positioned above character, 420×310px.
- **4 complete theme systems**: Midnight (dark/orange), Peach (warm/pink), Cloud (light/blue), Moss (earthy/green).

---

## 4. Data Flow

```mermaid
sequenceDiagram
    participant User
    participant CharacterWidget
    participant useAgentSession
    participant Tauri IPC
    participant Rust Backend
    participant AI CLI Process

    User->>CharacterWidget: Click character
    CharacterWidget->>CharacterWidget: Toggle SessionPanel

    User->>CharacterWidget: Type message + Enter
    CharacterWidget->>useAgentSession: sendMessage()
    useAgentSession->>useAgentSession: Set thinking bubble
    useAgentSession->>Tauri IPC: invoke("send_message")
    Tauri IPC->>Rust Backend: send_message()
    Rust Backend->>AI CLI Process: Spawn process with -p "message"
    
    loop Stream output
        AI CLI Process-->>Rust Backend: stdout/stderr chunks
        Rust Backend-->>Tauri IPC: emit("session_output_{id}")
        Tauri IPC-->>useAgentSession: Event listener
        useAgentSession-->>useAgentSession: Parse, strip ANSI, categorize
        useAgentSession-->>CharacterWidget: Update sessionOutput state
        CharacterWidget-->>User: Render in SessionPanel
    end
    
    AI CLI Process-->>Rust Backend: Process exits
    Rust Backend-->>Tauri IPC: emit("session_ended_{id}")
    useAgentSession-->>useAgentSession: Show completion bubble + sound
```

---

## 5. Identified Issues & Concerns

### 🔴 Critical

| # | Issue | Location | Detail |
|---|---|---|---|
| 1 | **Windows PATH detection broken** | [providers.rs:53](file:///c:/Users/arkte/OneDrive/Desktop/homies/src-tauri/src/providers.rs#L53) | Uses `:` as separator; Windows uses `;`. Provider detection silently fails on Windows. |
| 2 | **macOS-only install command** | [providers.rs:115-126](file:///c:/Users/arkte/OneDrive/Desktop/homies/src-tauri/src/providers.rs#L115-L126) | `install_provider` uses AppleScript `osascript`, which doesn't exist on Windows/Linux. |
| 3 | **Non-persistent sessions** | [session.rs:80-83](file:///c:/Users/arkte/OneDrive/Desktop/homies/src-tauri/src/session.rs#L80-L83) | Each `send_message` kills the previous process and spawns a new one. Only works because Gemini CLI has `--resume latest`. Other providers may lose context. |
| 4 | **`portable-pty` unused** | [Cargo.toml:27](file:///c:/Users/arkte/OneDrive/Desktop/homies/src-tauri/Cargo.toml#L27) | Listed as dependency but never imported. Adds ~30s to compile time for no benefit. |

### 🟡 Moderate

| # | Issue | Location | Detail |
|---|---|---|---|
| 5 | **100ms polling for hit-testing** | [useAppConfig.ts:134](file:///c:/Users/arkte/OneDrive/Desktop/homies/src/hooks/useAppConfig.ts#L134) | Canvas pixel reading + IPC call 10×/sec. Could impact battery on laptops. Consider throttling or using pointer events. |
| 6 | **Memory leak potential** | [useAgentSession.ts:68-87](file:///c:/Users/arkte/OneDrive/Desktop/homies/src/hooks/useAgentSession.ts#L68-L87) | `handleInstall` creates a `setInterval` that's only cleaned up by a 5-minute `setTimeout`. If the component unmounts first, the interval leaks. |
| 7 | **Unbounded `sessionOutput`** | [useAgentSession.ts:25](file:///c:/Users/arkte/OneDrive/Desktop/homies/src/hooks/useAgentSession.ts#L25) | Array grows infinitely. Long sessions could cause performance degradation. |
| 8 | **Inline styles in CharacterWidget** | [CharacterWidget.tsx:192-305](file:///c:/Users/arkte/OneDrive/Desktop/homies/src/components/CharacterWidget.tsx#L192-L305) | Context menu uses 100+ lines of inline `style` objects instead of CSS classes. |
| 9 | **`zsh` hardcoded** | [session.rs:18](file:///c:/Users/arkte/OneDrive/Desktop/homies/src-tauri/src/session.rs#L18), [providers.rs:17](file:///c:/Users/arkte/OneDrive/Desktop/homies/src-tauri/src/providers.rs#L17) | Environment detection assumes `zsh`. Fails on Linux systems defaulting to `bash`. |
| 10 | **`bubbleType` state unused** | [useAgentSession.ts:22](file:///c:/Users/arkte/OneDrive/Desktop/homies/src/hooks/useAgentSession.ts#L22) | `bubbleType` is set but never returned/consumed by the UI — only `bubbleText` is used. |

### 🟢 Minor / Style

| # | Issue | Location | Detail |
|---|---|---|---|
| 11 | **Unused `greet` command** | [lib.rs:8](file:///c:/Users/arkte/OneDrive/Desktop/homies/src-tauri/src/lib.rs#L8) | Boilerplate from Tauri scaffolding, never called from frontend. |
| 12 | **Mixed naming** | Various | Chinese comments in CSS/Rust mixed with English. `sessionId` in frontend is actually `characterName`. |
| 13 | **Inconsistent indentation** | [SessionPanel.tsx:228-244](file:///c:/Users/arkte/OneDrive/Desktop/homies/src/components/SessionPanel.tsx#L228-L244) | Tool result/fail blocks are indented differently from surrounding code. |
| 14 | **`UserStatusConfig` type unused** | [userStatus.ts:22-24](file:///c:/Users/arkte/OneDrive/Desktop/homies/src/types/userStatus.ts#L22-L24) | Exported interface never imported anywhere. |
| 15 | **Test-only error simulation** | [useStatusSettingsStore.ts:86-94](file:///c:/Users/arkte/OneDrive/Desktop/homies/src/store/useStatusSettingsStore.ts#L86-L94) | Production code checks for magic labels `error_500`/`error_422` to simulate errors. Should be behind a flag or removed. |

---

## 6. Code Quality Summary

### Strengths ✅
- **Clean architecture**: Excellent separation of concerns — hooks handle logic, components handle UI, stores handle state.
- **Comprehensive output parsing**: The `useAgentSession` hook handles JSON + plain text + ANSI codes + noise filtering robustly.
- **Good UX details**: Thinking bubbles, random completion phrases, sound effects, smooth animations.
- **Type safety**: Strong TypeScript typing with Zod validation for user inputs.
- **Build optimization**: Manual chunk splitting in Vite config for efficient code splitting.
- **Theming system**: 4 complete, well-designed CSS themes with all variables properly scoped.

### Areas for Improvement ⚠️
- **Cross-platform support**: Despite being advertised as cross-platform, significant portions of the Rust backend are macOS-specific (PATH detection, AppleScript install, zsh assumption).
- **Session management**: The "spawn a new process per message" pattern is fragile. A true PTY session (the `portable-pty` crate is already in `Cargo.toml`) would be more robust.
- **Performance**: 100ms polling for hit-testing could be optimized. Session output should be capped.
- **Code organization**: The context menu in `CharacterWidget` (100+ lines of inline styles) should be extracted to its own component.
- **Testing**: Test files exist but coverage appears limited — only the settings modal, status store, app config, and user status have tests.

---

## 7. Technology Dependency Map

```mermaid
graph LR
    subgraph Core
        React["React 19"]
        TS["TypeScript 5.8"]
        Vite["Vite 7"]
        Tauri["Tauri v2"]
        Rust["Rust 2021"]
    end
    
    subgraph State
        Zustand["Zustand 5"]
        Zod["Zod 4"]
    end
    
    subgraph UI
        Radix["Radix UI"]
        Tailwind["TailwindCSS 3"]
        Lucide["Lucide React"]
        Sonner["Sonner (Toasts)"]
        RMD["React Markdown"]
    end
    
    subgraph Rust_Deps["Rust Dependencies"]
        Serde["serde / serde_json"]
        Dirs["dirs"]
        PTY["portable-pty (unused)"]
        Mouse["mouse_position (macOS)"]
        CG["core-graphics (macOS)"]
    end
    
    React --> Zustand
    React --> Radix
    React --> RMD
    Radix --> Tailwind
    Tauri --> Rust
    Rust --> Serde
    Rust --> Dirs
```

---

## 8. File Count & Size Summary

| Directory | Files | Purpose |
|---|---|---|
| `src/` | 4 root files | App shell, entry, CSS, env declaration |
| `src/components/` | 6 files + `ui/` (9 files) | UI components |
| `src/hooks/` | 6 files (3 hooks + 3 tests) | Business logic hooks |
| `src/store/` | 3 files (2 stores + 1 test) | Zustand state management |
| `src/types/` | 2 files | TypeScript type definitions |
| `src/constants/` | 1 file | Default status config |
| `src/lib/` | 1 file | `cn()` utility for className merging |
| `src-tauri/src/` | 4 Rust files | Backend logic |
| **Total** | **~36 source files** | **~4,500 lines of application code** |
