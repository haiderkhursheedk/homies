import { useState, useEffect, useRef } from "react";
import { invoke } from "@tauri-apps/api/core";
import { emit, listen } from "@tauri-apps/api/event";
import type { ProviderStatus } from "../types/agent";

type SpeechRecognitionResultLike = {
  isFinal: boolean;
  0: { transcript: string };
};

type SpeechRecognitionLike = {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  maxAlternatives: number;
  start: () => void;
  stop: () => void;
  onresult: ((event: { resultIndex: number; results: ArrayLike<SpeechRecognitionResultLike> }) => void) | null;
  onend: (() => void) | null;
  onerror: ((event: { error: string }) => void) | null;
};

type SpeechRecognitionConstructor = new () => SpeechRecognitionLike;
type VoiceEngine = "local" | "browser";
export type AgentChatMessage = {
  role: "user" | "assistant";
  content: string;
};

const THINKING_PHRASES = [
  "hmm...", "thinking...", "one sec...", "ok hold on",
  "let me check", "working on it", "almost...", "bear with me",
  "on it!", "gimme a sec", "brb", "processing...",
  "hang tight", "just a moment", "figuring it out",
  "crunching...", "reading...", "looking...",
  "cooking...", "vibing...", "digging in",
];

const COMPLETION_PHRASES = [
  "done!", "all set!", "ready!", "here you go", "got it!",
  "finished!", "ta-da!", "voila!", "boom!",
];

export function useAgentSession(sessionId: string, isSoundsEnabled: boolean) {
  const [bubbleText, setBubbleText] = useState<string | null>(null);
  const [bubbleType, setBubbleType] = useState<'thinking' | 'completion' | 'info' | null>(null);
  const [providers, setProviders] = useState<ProviderStatus[]>([]);
  const [inputText, setInputText] = useState("");
  const [sessionOutput, setSessionOutput] = useState<string[]>([]);
  const [liveChatMessages, setLiveChatMessages] = useState<AgentChatMessage[]>([]);
  const [isSessionActive, setIsSessionActive] = useState(false);
  const [isVoiceEnabled, setIsVoiceEnabled] = useState(() => localStorage.getItem("homies_voice_enabled") === "true");
  const [isWakeListening, setIsWakeListening] = useState(false);
  const [isPushToTalk, setIsPushToTalk] = useState(false);
  // Local faster-whisper/Kokoro is temporarily disabled because the Python
  // worker can terminate the desktop app on machines without a stable runtime.
  const [voiceEngine, setVoiceEngine] = useState<VoiceEngine>(() => localStorage.getItem("homies_voice_engine") === "local" ? "local" : "browser");
  const [localVoice, setLocalVoice] = useState(() => localStorage.getItem("homies_local_voice") ?? "af_heart");

  const isSoundsEnabledRef = useRef(isSoundsEnabled);
  useEffect(() => {
    isSoundsEnabledRef.current = isSoundsEnabled;
  }, [isSoundsEnabled]);

  const isThinkingRef = useRef(false);
  const hasStartedOutputtingRef = useRef(false);
  const lastSentMessageRef = useRef("");
  const clearBubbleTimeoutRef = useRef<NodeJS.Timeout | null>(null);
  const thinkingIntervalRef = useRef<NodeJS.Timeout | null>(null);
  const outputBufferRef = useRef<string>("");
  const isVoiceEnabledRef = useRef(isVoiceEnabled);
  const lastSpokenReplyRef = useRef("");
  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);
  const isWakeListeningRef = useRef(false);
  const awaitingWakeCommandRef = useRef(false);
  const localListeningRef = useRef(false);
  const pushRecognitionRef = useRef<SpeechRecognitionLike | null>(null);
  const pushTranscriptRef = useRef("");
  const pushStopRequestedRef = useRef(false);
  const isPushToTalkRef = useRef(false);
  const sendMessageRef = useRef<(messageOverride?: string) => Promise<void>>(async () => {});
  const lastPersistedAssistantRef = useRef("");

  const persistChatMessage = async (role: "user" | "assistant", content: string) => {
    if (!content.trim()) return;
    try {
      await invoke("save_chat_message", { id: null, role, content: content.trim() });
    } catch (error) {
      console.error("Could not persist chat message", error);
    }
  };

  const appendUserMessage = (text: string) => {
    setSessionOutput(prev => [...prev, `[You]: ${text}`]);
    setLiveChatMessages(prev => [...prev, { role: "user", content: text }]);
  };

  const appendAssistantMessage = (text: string, separator = "") => {
    setSessionOutput(prev => {
      const newOut = [...prev];
      const last = newOut[newOut.length - 1];
      if (last && last.startsWith("[Out]: ")) {
        newOut[newOut.length - 1] = `${last}${separator}${text}`;
      } else {
        newOut.push(`[Out]: ${text}`);
      }
      return newOut;
    });
    setLiveChatMessages(prev => {
      const next = [...prev];
      const last = next[next.length - 1];
      if (last?.role === "assistant") {
        next[next.length - 1] = { ...last, content: `${last.content}${separator}${text}` };
      } else {
        next.push({ role: "assistant", content: text });
      }
      return next;
    });
  };

  useEffect(() => {
    isVoiceEnabledRef.current = isVoiceEnabled;
    localStorage.setItem("homies_voice_enabled", String(isVoiceEnabled));
    if (!isVoiceEnabled) window.speechSynthesis?.cancel();
  }, [isVoiceEnabled]);

  useEffect(() => { localStorage.setItem("homies_voice_engine", voiceEngine); }, [voiceEngine]);
  useEffect(() => { localStorage.setItem("homies_local_voice", localVoice); }, [localVoice]);

  const speakReply = async (reply: string) => {
    if (!isVoiceEnabledRef.current || !reply || reply === lastSpokenReplyRef.current) return;
    const spokenText = reply
      .replace(/```[\s\S]*?```/g, "code block")
      .replace(/[`*_>#]/g, "")
      .replace(/\[(.*?)\]\([^)]*\)/g, "$1")
      .slice(0, 2_000);
    if (!spokenText.trim()) return;

    lastSpokenReplyRef.current = reply;
    if (voiceEngine === "local") {
      try {
        const audioUrl = await invoke<string>("local_speak", { text: spokenText, voice: localVoice });
        const audio = new Audio(audioUrl);
        await audio.play();
        return;
      } catch (error) {
        console.warn("Local Farza voice unavailable; falling back to browser speech", error);
      }
    }
    if (!("speechSynthesis" in window)) return;
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(spokenText);
    utterance.rate = 1.02;
    utterance.pitch = 1.04;
    window.speechSynthesis.speak(utterance);
  };

  const playCompletionSound = () => {
    if (!isSoundsEnabledRef.current) return;
    const sounds = ['ping-aa.mp3', 'ping-bb.mp3', 'ping-cc.mp3', 'ping-dd.mp3', 'ping-ee.mp3', 'ping-ff.mp3', 'ping-gg.mp3', 'ping-hh.mp3'];
    const randomSound = sounds[Math.floor(Math.random() * sounds.length)];
    const audio = new Audio(`/sounds/${randomSound}`);
    audio.volume = 0.5;
    audio.play().catch(e => console.error("Error playing completion sound:", e));
  };

  const startSession = async (binaryPath: string) => {
    try {
      await invoke("stop_session", { sessionId }).catch(() => {});
      await invoke("start_session", { sessionId, binaryPath });
      setIsSessionActive(true);
      setSessionOutput(prev => [...prev, `Started session with ${binaryPath}`]);
    } catch (err) {
      console.error(err);
      setSessionOutput(prev => [...prev, `Failed to start session: ${err}`]);
    }
  };

  const handleInstall = async (binary: string, name: string) => {
    try {
        setSessionOutput(prev => [...prev, `[System]: Opening Terminal to install ${name}...`]);
        const res = await invoke<string>("install_provider", { binary });
        setSessionOutput(prev => [...prev, `[System]: ${res}`]);
        
        // Move interval start here to ensure it runs even if install_provider has issues
        const checkInterval = setInterval(async () => {
            const updatedProviders = await invoke<ProviderStatus[]>("check_providers");
            setProviders(updatedProviders);
            
            const isNowInstalled = updatedProviders.find(p => p.binary === binary)?.is_installed;
            if (isNowInstalled) {
                clearInterval(checkInterval);
                emit("refresh_providers");
                setSessionOutput(prev => [...prev, `[System]: Detected ${name} installation successful!`]);
                const available = updatedProviders.filter(p => p.is_installed);
                setBubbleText(`Found ${available.map(a => a.name).join(", ")}`);
                setBubbleType('info');
                clearBubbleTimeoutRef.current = setTimeout(() => {
                  setBubbleText(null);
                  setBubbleType(null);
                }, 5000);
            }
        }, 5000);

        setTimeout(() => clearInterval(checkInterval), 300000);
        
    } catch (err) {
      console.error(err);
      setSessionOutput(prev => [...prev, `[System]: Failed to launch installation for ${name}: ${err}`]);
    }
  };

  useEffect(() => {
    const unlistenOut = listen<string>(`session_output_${sessionId}`, (event) => {
      // 1. Buffer the raw payload first. Normalize \r\n and \r to \n so we can process progress frames.
      const normalizedPayload = event.payload.replace(/\r\n/g, '\n').replace(/\r/g, '\n');
      outputBufferRef.current += normalizedPayload;

      let newlineIndex;
      let hasRealOutput = false;
      while ((newlineIndex = outputBufferRef.current.indexOf('\n')) !== -1) {
        const rawLine = outputBufferRef.current.slice(0, newlineIndex);
        outputBufferRef.current = outputBufferRef.current.slice(newlineIndex + 1);

        // 2. Strip ANSI escape codes from the complete line to prevent chunk-split corruption
        // Using a comprehensive regex for ANSI codes including truecolor
        const noAnsi = rawLine.replace(/[\u001b\u009b][[()#;?]*(?:(?:[a-zA-Z\d]*(?:;[-a-zA-Z\d/#&.:=?%@~_]*)*)?\u0007|(?:(?:\d{1,4}(?:;\d{0,4})*)?[\dA-PR-TZcf-nq-uy=><~]))/g, '');
        // Strip remaining control characters that React might render as "tofu" boxes (except \n, \t)
        const cleanLine = noAnsi.replace(/[\x00-\x08\x0B-\x0C\x0E-\x1F\x7F]/g, '');
        const line = cleanLine.trim();

        if (!line) continue;

        if (line === lastSentMessageRef.current || line === `* ${lastSentMessageRef.current}`) {
          continue; // ignore echoed input
        }
        
        hasRealOutput = true;

        try {
          const json = JSON.parse(line);
          const type = json?.type || json?.event || "";
          const data = json?.data || json;

          if (["content", "text", "delta", "message"].includes(type)) {
            let text = "";
            if (typeof data === "string") {
              text = data;
            } else {
              text = data.text || data.content || data.value || data.output || json.text || json.content || "";
            }
            
            if (text) {
              appendAssistantMessage(text);
            }
          } else if (["tool_call", "function_call", "tool_use"].includes(type)) {
            const toolName = data.name || json.tool_name || "Tool";
            if (toolName !== "activate_skill") {
              const args = data.args || json.args || {};
              const argsStr = Object.keys(args).length > 0 ? ` with ${JSON.stringify(args)}` : "";
              setSessionOutput(prev => [...prev, `[Tool]: ${toolName}${argsStr}`]);
              
              if (isThinkingRef.current) {
                setBubbleText(`Running ${toolName}...`);
                setBubbleType('thinking');
              }
            }
          } else if (["tool_result", "function_result"].includes(type)) {
            const isError = !!(data.error || json.error || data.is_error || json.is_error);
            const output = data.output || data.result || json.output || data.error || json.error || "";
            const summary = typeof output === 'string' ? output.substring(0, 50).replace(/\n/g, ' ') : "";
            if (isError) {
              setSessionOutput(prev => [...prev, `[Tool Fail]: ${summary}...`]);
            } else {
              setSessionOutput(prev => [...prev, `[Tool Result]: ${summary}...`]);
            }
          } else if (["done", "end", "complete", "turn_end", "result"].includes(type)) {
            // turn complete
          } else if (type === "error") {
            const msg = data.message || data.error || "Error";
            setSessionOutput(prev => [...prev, `[Error]: ${msg}`]);
          } else {
            const text = json.text || json.content || json.message;
            if (text) {
              appendAssistantMessage(text);
            } else if (type !== "progress" && type !== "status") {
              // fallback for unknown json structure
              console.log("Unhandled JSON from gemini:", json);
              setSessionOutput(prev => {
                const newOut = [...prev];
                newOut.push(`[Out]: ${JSON.stringify(json, null, 2)}`);
                return newOut;
              });
            }
          }
        } catch {
          // Attempt plain text parsing for stdout
          const trimmedLine = line.trim();
          
          if (trimmedLine.includes("Keychain initialization encountered an error")) continue;

          // Ignore REPL UI noise
          if (trimmedLine.match(/^workspace\s*\(.*\)/)) continue;
          if (trimmedLine.match(/^Ask Gemini/) || trimmedLine.includes("Auto (Gemini") || trimmedLine.match(/^.*Auto\s*\(Gemini/) || trimmedLine.match(/^Ask Copilot/i) || trimmedLine.match(/^Ask .*/i) || trimmedLine === ">") {
            if (isThinkingRef.current) {
              isThinkingRef.current = false;
              hasStartedOutputtingRef.current = false;
              if (thinkingIntervalRef.current) clearInterval(thinkingIntervalRef.current);
              const phrase = COMPLETION_PHRASES[Math.floor(Math.random() * COMPLETION_PHRASES.length)];
              setBubbleText(phrase);
              setBubbleType('completion');
              playCompletionSound();
              
              if (clearBubbleTimeoutRef.current) clearTimeout(clearBubbleTimeoutRef.current);
              clearBubbleTimeoutRef.current = setTimeout(() => {
                setBubbleText(null);
                setBubbleType(null);
              }, 3000);
            }
            continue;
          }
          if (trimmedLine.match(/^YOLO Ctrl\+Y/)) continue;
          
          // Ignore lines that consist entirely of box-drawing, block elements, or common markdown divider characters
          if (trimmedLine.match(/^[=─━_\-\s\u2500-\u259F\u25A0-\u25FF]+$/) && trimmedLine.length > 3) continue;
          
          const textWithoutStar = trimmedLine.replace(/^\*\s*/, '').trim();
          if (textWithoutStar.length > 2 && lastSentMessageRef.current.includes(textWithoutStar)) {
            continue;
          }
          
          const toolMatch = trimmedLine.match(/^\*\s+([a-zA-Z0-9_]+(?:_tool|search|execute|read|write)?(?:[( ].*)?)$/);
          if (toolMatch) {
            const tool = toolMatch[1];
            if (isThinkingRef.current) {
              setBubbleText(`Running ${tool}...`);
              setBubbleType('thinking');
            }
            setSessionOutput(prev => [...prev, `[Tool]: ${tool}`]);
            continue;
          }

          if (!trimmedLine) continue;

          appendAssistantMessage(trimmedLine, "\n");
        }
      }
      
      if (hasRealOutput && isThinkingRef.current) {
        hasStartedOutputtingRef.current = true;
        if (thinkingIntervalRef.current) {
          clearInterval(thinkingIntervalRef.current);
          thinkingIntervalRef.current = null;
        }
      }
    });

    const stderrBufferRef = { current: "" };
    const unlistenStderr = listen<string>(`session_stderr_${sessionId}`, (event) => {
      console.log("Raw stderr payload:", JSON.stringify(event.payload));
      const normalizedPayload = event.payload.replace(/\r\n/g, '\n').replace(/\r/g, '\n');
      stderrBufferRef.current += normalizedPayload;

      let newlineIndex;
      while ((newlineIndex = stderrBufferRef.current.indexOf('\n')) !== -1) {
        const rawLine = stderrBufferRef.current.slice(0, newlineIndex);
        stderrBufferRef.current = stderrBufferRef.current.slice(newlineIndex + 1);

        const noAnsi = rawLine.replace(/[\u001b\u009b][[()#;?]*(?:(?:[a-zA-Z\d]*(?:;[-a-zA-Z\d/#&.:=?%@~_]*)*)?\u0007|(?:(?:\d{1,4}(?:;\d{0,4})*)?[\dA-PR-TZcf-nq-uy=><~]))/g, '');
        const cleanLine = noAnsi.replace(/[\x00-\x08\x0B-\x0C\x0E-\x1F\x7F]/g, '');
        const trimmedLine = cleanLine.trim();

        console.log("Parsed stderr line:", trimmedLine);

        if (!trimmedLine) continue;

        // Handle known progress noise by updating the bubble instead of ignoring
        const progressMatch = trimmedLine.match(/^([✓→◆⠋⠙⠹⠸⠼⠴⠦⠧⠇⠏])\s+(.*)/);
        if (progressMatch) {
          const [, icon, text] = progressMatch;
          if (isThinkingRef.current) {
            setBubbleText(`${icon} ${text}`);
            setBubbleType('thinking');
          }
          continue;
        }
        
        // Ignore any remaining standalone progress noise
        if (trimmedLine.match(/^[✓→◆⠋⠙⠹⠸⠼⠴⠦⠧⠇⠏]/)) continue;

        if (trimmedLine.includes("Keychain initialization encountered an error")) continue;

        // Copilot CLI / Aider telemetry and usage stats usually print to stderr
        const isTelemetry = 
          trimmedLine.startsWith("Total usage est:") ||
          trimmedLine.startsWith("API time spent:") ||
          trimmedLine.startsWith("Total session time:") ||
          trimmedLine.startsWith("Total code changes:") ||
          trimmedLine.startsWith("Breakdown by AI model:") ||
          trimmedLine.match(/^claude-[\w.-]+\s+\d+(?:\.\d+)?[kK]? in, \d+ out/i);

        if (isTelemetry) {
          setSessionOutput(prev => [...prev, `[System]: ${trimmedLine}`]);
          continue;
        }

        // Output real stderr errors to console or UI
        setSessionOutput(prev => {
          const newOut = [...prev];
          const last = newOut[newOut.length - 1];
          if (last && last.startsWith("[Err]: ")) {
            newOut[newOut.length - 1] = last + "\n" + trimmedLine;
          } else {
            newOut.push(`[Err]: ${trimmedLine}`);
          }
          return newOut;
        });
      }
    });

    const unlistenErr = listen<string>("session_error", (event) => {
      setSessionOutput(prev => [...prev, `[Err]: ${event.payload}`]);
      if (event.payload.startsWith(`${sessionId}:`)) {
        setIsSessionActive(false);
      }
    });

    const unlistenEnded = listen<string>(`session_ended_${sessionId}`, () => {
      // Flush any remaining stdout buffer that didn't end in a newline
      if (outputBufferRef.current.trim()) {
        const rawLine = outputBufferRef.current;
        outputBufferRef.current = "";
        
        const noAnsi = rawLine.replace(/[\u001b\u009b][[()#;?]*(?:(?:[a-zA-Z\d]*(?:;[-a-zA-Z\d/#&.:=?%@~_]*)*)?\u0007|(?:(?:\d{1,4}(?:;\d{0,4})*)?[\dA-PR-TZcf-nq-uy=><~]))/g, '');
        const cleanLine = noAnsi.replace(/[\x00-\x08\x0B-\x0C\x0E-\x1F\x7F]/g, '');
        const trimmedLine = cleanLine.trim();
        
        if (trimmedLine && trimmedLine !== lastSentMessageRef.current && !trimmedLine.startsWith(`* ${lastSentMessageRef.current}`)) {
          appendAssistantMessage(trimmedLine, "\n");
        }
      }

      // Flush stderr buffer
      if (stderrBufferRef.current.trim()) {
        const rawLine = stderrBufferRef.current;
        stderrBufferRef.current = "";
        const noAnsi = rawLine.replace(/[\u001b\u009b][[()#;?]*(?:(?:[a-zA-Z\d]*(?:;[-a-zA-Z\d/#&.:=?%@~_]*)*)?\u0007|(?:(?:\d{1,4}(?:;\d{0,4})*)?[\dA-PR-TZcf-nq-uy=><~]))/g, '');
        const cleanLine = noAnsi.replace(/[\x00-\x08\x0B-\x0C\x0E-\x1F\x7F]/g, '');
        const trimmedLine = cleanLine.trim();
        
        if (trimmedLine) {
          const progressMatch = trimmedLine.match(/^([✓→◆⠋⠙⠹⠸⠼⠴⠦⠧⠇⠏])\s+(.*)/);
          if (progressMatch && isThinkingRef.current) {
            const [, icon, text] = progressMatch;
            setBubbleText(`${icon} ${text}`);
            setBubbleType('thinking');
          } else if (!trimmedLine.match(/^[✓→◆⠋⠙⠹⠸⠼⠴⠦⠧⠇⠏]/) && !trimmedLine.includes("Keychain initialization encountered an error")) {
            setSessionOutput(prev => {
              const newOut = [...prev];
              const last = newOut[newOut.length - 1];
              if (last && last.startsWith("[Err]: ")) {
                newOut[newOut.length - 1] = last + "\n" + trimmedLine;
              } else {
                newOut.push(`[Err]: ${trimmedLine}`);
              }
              return newOut;
            });
          }
        }
      }

      if (isThinkingRef.current) {
        isThinkingRef.current = false;
        hasStartedOutputtingRef.current = false;
        if (thinkingIntervalRef.current) clearInterval(thinkingIntervalRef.current);
        const phrase = COMPLETION_PHRASES[Math.floor(Math.random() * COMPLETION_PHRASES.length)];
        setBubbleText(phrase);
        setBubbleType('completion');
        playCompletionSound();
        
        if (clearBubbleTimeoutRef.current) clearTimeout(clearBubbleTimeoutRef.current);
        clearBubbleTimeoutRef.current = setTimeout(() => {
          setBubbleText(null);
          setBubbleType(null);
        }, 3000);
      }

      setSessionOutput(prev => {
        const lastReply = [...prev].reverse().find(line => line.startsWith("[Out]: "));
        if (lastReply) speakReply(lastReply.replace("[Out]: ", "").trim());
        return prev;
      });
    });

    const checkProviders = (showBubble: boolean = false) => {
      invoke<ProviderStatus[]>("check_providers")
        .then((res) => {
          setProviders(res);
          
          if (showBubble) {
            const available = res.filter(p => p.is_installed);
            if (available.length > 0) {
              setBubbleText(`Found ${available.map(a => a.name).join(", ")}`);
              setBubbleType('info');
            } else {
              setBubbleText("No AI providers found. Please install one.");
              setBubbleType('info');
            }
            
            clearBubbleTimeoutRef.current = setTimeout(() => {
              setBubbleText(null);
              setBubbleType(null);
            }, 5000);
          }
        })
        .catch(console.error);
    };

    checkProviders(true); // Show bubble on initial load

    // Listen for global provider check event
    const unlistenCheck = listen("refresh_providers", () => {
      checkProviders(false); // Don't show bubble on refresh
    });

    return () => {
      unlistenOut.then(f => f());
      unlistenStderr.then(f => f());
      unlistenErr.then(f => f());
      unlistenEnded.then(f => f());
      unlistenCheck.then(f => f());
      invoke("stop_session", { sessionId }).catch(() => {});
      if (thinkingIntervalRef.current) clearInterval(thinkingIntervalRef.current);
      const clearBubbleTimeout = clearBubbleTimeoutRef.current;
      if (clearBubbleTimeout) clearTimeout(clearBubbleTimeout);
      window.speechSynthesis?.cancel();
      isWakeListeningRef.current = false;
      awaitingWakeCommandRef.current = false;
      recognitionRef.current?.stop();
    };
  }, [sessionId]);

  // 2. Clear output when a new query starts
  const sendMessage = async (messageOverride?: string) => {
    const requestedText = messageOverride ?? inputText;
    if (!requestedText.trim()) return;
    
    const text = requestedText.trim();
    if (messageOverride === undefined) setInputText("");

    // Persist the completed reply from the previous turn exactly once, before
    // adding the next user message. This keeps the database order user -> AI.
    const previousReply = [...sessionOutput]
      .reverse()
      .find((line) => line.startsWith("[Out]: "))
      ?.slice(7)
      .trim();
    if (previousReply && previousReply !== lastPersistedAssistantRef.current) {
      lastPersistedAssistantRef.current = previousReply;
      await persistChatMessage("assistant", previousReply);
    }

    const lowerText = text.toLowerCase();
    const requestedTab = lowerText.match(/^(?:open|show|go to|switch to)\s+(chat|today|todo|todos|freewrite|timer|memory|history|cockpit|projects|tasks|people|decisions|journal|documents|meetings|context|approvals|integrations|workflows)/)?.[1];
    if (requestedTab) {
      const tabMap: Record<string, string> = { todos: "Tasks", todo: "Tasks", cockpit: "Cockpit", approvals: "Actions", integrations: "Plugins", workflows: "Workflows" };
      const tab = tabMap[requestedTab] ?? requestedTab[0].toUpperCase() + requestedTab.slice(1);
      await emit("workspace_tab", tab);
      appendUserMessage(text);
      setSessionOutput(prev => [...prev, `[System]: Opened ${tab}`]);
      persistChatMessage("user", text);
      return;
    }

    const rememberMatch = text.match(/^(?:remember|save this(?: in memory)?)\s*:?[\s]+(.+)$/i);
    if (rememberMatch) {
      await invoke("request_action", { actionType: "remember", summary: `Remember: ${rememberMatch[1].trim()}`, payload: JSON.stringify({ title: "Voice capture", content: rememberMatch[1].trim(), memoryType: "note" }) });
      await emit("workspace_tab", "Actions");
      appendUserMessage(text);
      setSessionOutput(prev => [...prev, "[System]: I queued that memory for your approval."]);
      await persistChatMessage("user", text);
      return;
    }

    const voiceTaskMatch = text.match(/^(?:create|add)\s+(?:a\s+)?task\s*:?[\s]+(.+)$/i);
    if (voiceTaskMatch) {
      await invoke("request_action", { actionType: "create_task", summary: `Create task: ${voiceTaskMatch[1].trim()}`, payload: JSON.stringify({ title: voiceTaskMatch[1].trim() }) });
      await emit("workspace_tab", "Actions");
      appendUserMessage(text);
      setSessionOutput(prev => [...prev, "[System]: I queued that task for your approval."]);
      await persistChatMessage("user", text);
      return;
    }

    const todoMatch = text.match(/^(?:add|create)\s+(.+?)\s+(?:to|in)\s+(?:my\s+)?(?:todo|todos|task list)$/i);
    if (todoMatch) {
      await invoke("save_todo", { id: null, title: todoMatch[1].trim(), priority: 0, completed: false });
      await emit("workspace_tab", "Todo");
      appendUserMessage(text);
      setSessionOutput(prev => [...prev, `[System]: Added todo: ${todoMatch[1].trim()}`]);
      persistChatMessage("user", text);
      return;
    }

    const timerMatch = text.match(/^(?:start|set)\s+(?:a\s+)?(\d+)\s*(?:minute|min)\s*(?:timer|focus)?/i);
    if (timerMatch) {
      const minutes = Math.max(1, Number(timerMatch[1]));
      await invoke("save_timer", { label: "Focus session", durationSeconds: minutes * 60 });
      await emit("workspace_tab", "Timer");
      appendUserMessage(text);
      setSessionOutput(prev => [...prev, `[System]: Started a ${minutes}-minute focus timer`]);
      persistChatMessage("user", text);
      return;
    }
    
    if (text === "/clear") {
      setSessionOutput([]);
      setLiveChatMessages([]);
      return;
    }

    if (text === "/copy") {
      const lastOut = [...sessionOutput].reverse().find(line => line.startsWith("[Out]: "));
      if (lastOut) {
        const textToCopy = lastOut.replace("[Out]: ", "").trim();
        navigator.clipboard.writeText(textToCopy);
        setSessionOutput(prev => [...prev, `[System]: ✓ copied to clipboard`]);
      } else {
        setSessionOutput(prev => [...prev, `[System]: nothing to copy yet`]);
      }
      return;
    }

    if (text === "/help") {
      setSessionOutput(prev => [
        ...prev, 
        `[System]: CodeWalkers — slash commands`, 
        `  /clear  clear chat history`, 
        `  /copy   copy last response`, 
        `  /help   show this message`
      ]);
      return;
    }
    
    lastSentMessageRef.current = text;
    hasStartedOutputtingRef.current = false;
    isThinkingRef.current = true;
    outputBufferRef.current = ""; // clear buffer on new message
    
    // Force a "thinking" bubble immediately
    const initialPhrase = THINKING_PHRASES[Math.floor(Math.random() * THINKING_PHRASES.length)];
    setBubbleText(initialPhrase);
    setBubbleType('thinking');
    
    if (thinkingIntervalRef.current) clearInterval(thinkingIntervalRef.current);
    thinkingIntervalRef.current = setInterval(() => {
      setBubbleText(prev => {
        let next = THINKING_PHRASES[Math.floor(Math.random() * THINKING_PHRASES.length)];
        while (next === prev && THINKING_PHRASES.length > 1) {
          next = THINKING_PHRASES[Math.floor(Math.random() * THINKING_PHRASES.length)];
        }
        return next;
      });
    }, Math.floor(Math.random() * 2000) + 3000); // 3-5 seconds
    
    if (clearBubbleTimeoutRef.current) {
      clearTimeout(clearBubbleTimeoutRef.current);
    }

    // Add and persist the user turn before starting the request. The provider
    // can emit its first token before send_message resolves, which otherwise
    // lets the AI reply appear above the user's message.
    appendUserMessage(text);
    await persistChatMessage("user", text);

    try {
      await invoke("send_message", { sessionId, message: text });
    } catch (err) {
      console.error(err);
      setSessionOutput(prev => [...prev, `Failed to send message: ${err}`]);
      isThinkingRef.current = false;
      if (thinkingIntervalRef.current) clearInterval(thinkingIntervalRef.current);
      setBubbleText(null);
      setBubbleType(null);
    }
  };

  sendMessageRef.current = sendMessage;

  const stopWakeListening = () => {
    isWakeListeningRef.current = false;
    awaitingWakeCommandRef.current = false;
    recognitionRef.current?.stop();
    localListeningRef.current = false;
    setIsWakeListening(false);
  };

  const startPushToTalk = () => {
    if (isPushToTalkRef.current) return;
    const speechWindow = window as unknown as { SpeechRecognition?: SpeechRecognitionConstructor; webkitSpeechRecognition?: SpeechRecognitionConstructor };
    const Recognition = speechWindow.SpeechRecognition ?? speechWindow.webkitSpeechRecognition;
    if (!Recognition) {
      setSessionOutput(prev => [...prev, "[System]: Microphone recognition is unavailable in this WebView."]);
      return;
    }
    const recognition = new Recognition();
    pushTranscriptRef.current = "";
    pushStopRequestedRef.current = false;
    recognition.continuous = true;
    recognition.interimResults = true;
    recognition.lang = navigator.language || "en-US";
    recognition.maxAlternatives = 1;
    recognition.onresult = (event) => {
      let transcript = "";
      for (let index = event.resultIndex; index < event.results.length; index += 1) {
        if (event.results[index].isFinal) transcript += `${event.results[index][0].transcript} `;
      }
      if (transcript.trim()) pushTranscriptRef.current = `${pushTranscriptRef.current} ${transcript}`.trim();
    };
    recognition.onerror = (event) => setSessionOutput(prev => [...prev, `[System]: Microphone error: ${event.error}`]);
    recognition.onend = () => {
      pushRecognitionRef.current = null;
      if (!pushStopRequestedRef.current) return;
      pushStopRequestedRef.current = false;
      const transcript = pushTranscriptRef.current.trim();
      pushTranscriptRef.current = "";
      if (transcript) {
        setSessionOutput(prev => [...prev, `[System]: Heard: ${transcript}`]);
        void sendMessageRef.current(transcript);
      }
    };
    pushRecognitionRef.current = recognition;
    isPushToTalkRef.current = true;
    setIsPushToTalk(true);
    setIsVoiceEnabled(true);
    try { recognition.start(); } catch { isPushToTalkRef.current = false; }
  };

  const stopPushToTalk = () => {
    if (!isPushToTalkRef.current) return;
    isPushToTalkRef.current = false;
    setIsPushToTalk(false);
    pushStopRequestedRef.current = true;
    pushRecognitionRef.current?.stop();
    pushRecognitionRef.current = null;
  };

  useEffect(() => {
    let unlisten: (() => void) | undefined;
    void listen<string>("push_to_talk", (event) => {
      if (event.payload === "pressed") startPushToTalk();
      else stopPushToTalk();
    }).then((dispose) => { unlisten = dispose; });
    return () => { unlisten?.(); pushRecognitionRef.current?.stop(); };
  }, []);

  const handleVoiceTranscript = (transcript: string) => {
    const wakeMatch = transcript.toLowerCase().match(/^farza\b[\s,.:!?-]*(.*)$/i);
    if (awaitingWakeCommandRef.current) {
      awaitingWakeCommandRef.current = false;
      setSessionOutput(prev => [...prev, `[System]: Heard: ${transcript}`]);
      void sendMessageRef.current(transcript);
    } else if (wakeMatch) {
      const command = wakeMatch[1].trim();
      setIsVoiceEnabled(true);
      if (command) {
        setSessionOutput(prev => [...prev, `[System]: Farza heard: ${command}`]);
        void sendMessageRef.current(command);
      } else {
        awaitingWakeCommandRef.current = true;
        if (voiceEngine === "browser") window.speechSynthesis?.speak(new SpeechSynthesisUtterance("I'm listening."));
      }
    }
  };

  const toggleWakeListening = () => {
    if (isWakeListeningRef.current) {
      stopWakeListening();
      return;
    }

    // Local faster-whisper listening is temporarily disabled.

    const speechWindow = window as unknown as {
      SpeechRecognition?: SpeechRecognitionConstructor;
      webkitSpeechRecognition?: SpeechRecognitionConstructor;
    };
    const Recognition = speechWindow.SpeechRecognition ?? speechWindow.webkitSpeechRecognition;
    if (!Recognition) {
      setSessionOutput(prev => [...prev, "[System]: Voice recognition is unavailable in this WebView. Use a Chromium-based WebView or we can add offline Whisper input next."]);
      return;
    }

    const recognition = new Recognition();
    recognition.continuous = true;
    recognition.interimResults = false;
    recognition.lang = navigator.language || "en-US";
    recognition.maxAlternatives = 1;
    recognition.onresult = (event) => {
      for (let index = event.resultIndex; index < event.results.length; index += 1) {
        const result = event.results[index];
        if (!result.isFinal) continue;

        const transcript = result[0].transcript.trim();
        if (!transcript) continue;
        handleVoiceTranscript(transcript);
      }
    };
    recognition.onerror = (event) => {
      isWakeListeningRef.current = false;
      setIsWakeListening(false);
      recognition.stop();
      if (event.error !== "aborted") setSessionOutput(prev => [...prev, `[System]: Microphone error: ${event.error}`]);
    };
    recognition.onend = () => {
      if (!isWakeListeningRef.current) return;
      window.setTimeout(() => {
        if (!isWakeListeningRef.current) return;
        try {
          recognition.start();
        } catch {
          // The browser can reject a duplicate start while it is restarting.
        }
      }, 250);
    };

    recognitionRef.current = recognition;
    isWakeListeningRef.current = true;
    setIsWakeListening(true);
    setIsVoiceEnabled(true);
    setSessionOutput(prev => [...prev, "[System]: Listening for commands starting with ‘Farza’. Click the microphone to stop."]);
    try {
      recognition.start();
    } catch (error) {
      stopWakeListening();
      setSessionOutput(prev => [...prev, `[System]: Could not start the microphone: ${String(error)}`]);
    }
  };

  return {
    bubbleText,
    bubbleType,
    providers,
    inputText,
    setInputText,
    sessionOutput,
    setSessionOutput,
    liveChatMessages,
    isSessionActive,
    isVoiceEnabled,
    setIsVoiceEnabled,
    isWakeListening,
    isPushToTalk,
    startPushToTalk,
    stopPushToTalk,
    voiceEngine,
    setVoiceEngine,
    localVoice,
    setLocalVoice,
    stopSpeaking: () => { window.speechSynthesis?.cancel(); },
    toggleWakeListening,
    startSession,
    handleInstall,
    sendMessage,
  };
}
