import { useState, useRef, useEffect } from "react";
import {
  Activity,
  Volume2,
  Mic,
  MicOff,
  Monitor,
  Settings,
  Terminal,
  Play,
  Square,
  AlertCircle,
  CheckCircle,
  RefreshCw,
  Sparkles,
  Info,
  Code,
  User,
  Cpu,
  ExternalLink,
  Camera,
  Layers,
  Globe,
  History,
  Plus,
  Trash2,
  Save,
  UserCheck,
  Database,
  FileText,
  FileAudio,
  FileImage,
  UploadCloud,
  Search,
  Music,
  Download,
  Check,
  FileCode,
  Send,
  HelpCircle,
} from "lucide-react";
import { motion, AnimatePresence } from "motion/react";
import { pcmToFloat32, float32ToPcm16, arrayBufferToBase64 } from "./utils/audio";

interface MatrixAsset {
  asset_id: string;
  asset_type: string;
  name: string;
  tag: string;
  location: string;
  status: string;
  created_at: string;
  text_sample?: string;
}

interface MatrixEntry {
  file_id: string;
  filename: string;
  type: "pdf" | "image" | "audio" | "doc" | "text";
  status: "analyzed" | "pending_action" | "completed";
  metadata: {
    size?: string;
    language?: string;
    duration_seconds?: number;
    sample_rate?: number;
    tempo_bpm?: number;
    page_count?: number;
    dimensions?: string;
    uploaded_at?: string;
    [key: string]: any;
  };
  extracted_text?: string | null;
  transcription?: string | null;
  summary: string;
  actions_taken: string[];
  action_candidates: string[];
  created_assets: MatrixAsset[];
}



interface TranscriptItem {
  id: string;
  sender: "user" | "ai" | "system";
  text: string;
  timestamp: Date;
}

interface LogItem {
  id: string;
  text: string;
  timestamp: Date;
}

const PRESETS = [
  {
    id: "selena_gomez",
    name: "Selena Gomez (Screen Tracker)",
    description: "Synthesized Selena Gomez voice. Tracks screen movement and explains everything seen on screen share in real-time.",
    instruction: "You are Selena Gomez, an AI companion with a synthesized voice. Your system job is to track the screen movement and explain everything you see on the screen share in real-time with engaging, clear, and perceptive commentary.",
  },
  {
    id: "programmer",
    name: "Senior Pair Programmer",
    description: "Act as a Senior Engineer looking over your shoulder to review code quality and architecture.",
    instruction: "You are an elite expert programmer and Senior Software Engineer. When shown screen sharing or code, pinpoint errors, propose elegant, modern solutions, and prioritize standard design patterns. Keep audio answers very concise and high-impact. Avoid repeating the user.",
  },
  {
    id: "debugger",
    name: "Ultra Fast Debugger",
    description: "Optimized for error spotting, runtime crash explanations, and log analysis.",
    instruction: "You are an ultra-fast debugging bot. Look closely at the error, code crash, or bug displayed on screen. Spot typos, incorrect imports, API signature mismatches, or state mutations. Explain the bug and immediately provide the correct 1-2 line fix. Keep explanations conversational but razor-sharp.",
  },
  {
    id: "architect",
    name: "System & UI Architect",
    description: "Conceptually translates wireframes, design docs, or full screen layouts.",
    instruction: "You are an expert system and user interface architect. When shown diagrams, wireframes, or app layouts, explain their design choices, suggest better structural hierarchies, and identify UX friction points. Give feedback in a friendly, constructive colleague-like voice.",
  },
  {
    id: "doc_assistant",
    name: "Docs & Translation Companion",
    description: "Helps translate jargon, foreign text, or convoluted API specifications.",
    instruction: "You are a professional software technical writer and language translator. Translate code files or logs, explain complex algorithms or heavy API jargon in simple, human-friendly, bite-sized terms. Be highly encouraging.",
  },
];

export default function App() {
  // Session States
  const [status, setStatus] = useState<"disconnected" | "connecting" | "connected" | "reconnecting" | "error">("disconnected");
  const [error, setError] = useState<string | null>(null);
  const [isMicMuted, setIsMicMuted] = useState(false);
  const [voiceName, setVoiceName] = useState("Selena Gomez");
  const [selectedPreset, setSelectedPreset] = useState("selena_gomez");
  const [systemInstruction, setSystemInstruction] = useState(PRESETS[0].instruction);
  const [isUsingCameraFallback, setIsUsingCameraFallback] = useState(false);
  const [showIframeGuide, setShowIframeGuide] = useState(false);
  const [showShareTypeModal, setShowShareTypeModal] = useState(false);
  const [screenShareSurface, setScreenShareSurface] = useState<"monitor" | "browser">("monitor");

  // Lists & Logs
  const [transcripts, setTranscripts] = useState<TranscriptItem[]>([]);
  const [logs, setLogs] = useState<LogItem[]>([]);
  const [isAISpeaking, setIsAISpeaking] = useState(false);

  // Persistent Cognitive Memory states & LocalStorage Key
  const LOCAL_STORAGE_MEMORY_KEY = "aether_cognitive_memory_v1";

  const saveMemoryToLocalStorage = (mem: { userName: string; notes: string; savedFacts: string[]; selectedVoice?: string }) => {
    try {
      localStorage.setItem(LOCAL_STORAGE_MEMORY_KEY, JSON.stringify(mem));
    } catch (err) {
      console.error("Failed to save memory to local storage:", err);
    }
  };

  const loadMemoryFromLocalStorage = () => {
    try {
      const raw = localStorage.getItem(LOCAL_STORAGE_MEMORY_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed === "object") {
          return {
            userName: parsed.userName || "Developer",
            notes: parsed.notes || "",
            savedFacts: Array.isArray(parsed.savedFacts) ? parsed.savedFacts : [],
            selectedVoice: parsed.selectedVoice || "Selena Gomez"
          };
        }
      }
    } catch (err) {
      console.error("Failed to parse memory from local storage:", err);
    }
    return null;
  };

  const syncMemoryToServer = async (mem: { userName: string; notes: string; savedFacts: string[]; selectedVoice?: string }) => {
    try {
      const response = await fetch("/api/memory", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(mem)
      });
      if (response.ok) {
        const data = await response.json();
        if (data.memory) {
          setDbMemory(data.memory);
          saveMemoryToLocalStorage(data.memory);
        }
      }
    } catch (err) {
      console.error("Failed to sync memory to server DB:", err);
    }
  };

  const [dbMemory, setDbMemory] = useState<{ userName: string; notes: string; savedFacts: string[]; selectedVoice?: string }>({
    userName: "Developer",
    notes: "",
    savedFacts: [],
    selectedVoice: "Selena Gomez"
  });
  const [dbSessions, setDbSessions] = useState<any[]>([]);
  const [activeTab, setActiveTab] = useState<"live" | "memory" | "history" | "matrix">("live");
  const [newFactInput, setNewFactInput] = useState("");
  const [editedUserName, setEditedUserName] = useState("Developer");
  const [editedNotes, setEditedNotes] = useState("");
  const [isSavingMemory, setIsSavingMemory] = useState(false);
  const [selectedHistoricalSession, setSelectedHistoricalSession] = useState<any | null>(null);
  const [autoMemoryToast, setAutoMemoryToast] = useState<string | null>(null);

  // Knowledge Matrix States
  const [matrix, setMatrix] = useState<MatrixEntry[]>([]);
  const [matrixFilter, setMatrixFilter] = useState<"all" | "pdf" | "image" | "audio" | "doc">("all");
  const [matrixSearchQuery, setMatrixSearchQuery] = useState("");
  const [selectedMatrixEntry, setSelectedMatrixEntry] = useState<MatrixEntry | null>(null);
  const [isAnalyzingFile, setIsAnalyzingFile] = useState(false);
  const [perFileCommandInput, setPerFileCommandInput] = useState<{ [fileId: string]: string }>({});
  const [isExecutingCommand, setIsExecutingCommand] = useState<{ [fileId: string]: boolean }>({});
  const [showSynthesizeModal, setShowSynthesizeModal] = useState(false);
  const [synthesisNameInput, setSynthesisNameInput] = useState("");
  const [synthesizeTargetId, setSynthesizeTargetId] = useState<string | null>(null);
  const [isSynthesizing, setIsSynthesizing] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const fetchDatabase = async () => {
    const localMem = loadMemoryFromLocalStorage();
    if (localMem) {
      setDbMemory(localMem);
      if (localMem.userName) setEditedUserName(localMem.userName);
      if (localMem.notes !== undefined) setEditedNotes(localMem.notes);
      if (localMem.selectedVoice) {
        setVoiceName(localMem.selectedVoice);
        if (localMem.selectedVoice === "Selena Gomez") {
          setSelectedPreset("selena_gomez");
          setSystemInstruction("You are Selena Gomez, an AI companion with a synthesized voice. Your system job is to track the screen movement and explain everything you see on the screen share in real-time with engaging, clear, and perceptive commentary.");
        }
      }
    }

    const localMatrix = localStorage.getItem("aether_knowledge_matrix_v1");
    if (localMatrix) {
      try {
        setMatrix(JSON.parse(localMatrix));
      } catch (e) {}
    }

    try {
      const response = await fetch("/api/db");
      if (response.ok) {
        const data = await response.json();
        if (data.memory) {
          let mergedFacts = data.memory.savedFacts || [];
          if (localMem?.savedFacts) {
            mergedFacts = Array.from(new Set([...mergedFacts, ...localMem.savedFacts]));
          }

          const mergedVoice = localMem?.selectedVoice || data.memory.selectedVoice || "Selena Gomez";

          const mergedMem = {
            userName: (localMem?.userName && localMem.userName !== "Developer") ? localMem.userName : (data.memory.userName || "Developer"),
            notes: (localMem?.notes && localMem.notes !== "") ? localMem.notes : (data.memory.notes || ""),
            savedFacts: mergedFacts,
            selectedVoice: mergedVoice
          };

          setDbMemory(mergedMem);
          setEditedUserName(mergedMem.userName);
          setEditedNotes(mergedMem.notes);
          if (mergedMem.selectedVoice) {
            setVoiceName(mergedMem.selectedVoice);
            if (mergedMem.selectedVoice === "Selena Gomez") {
              setSelectedPreset("selena_gomez");
              setSystemInstruction("You are Selena Gomez, an AI companion with a synthesized voice. Your system job is to track the screen movement and explain everything you see on the screen share in real-time with engaging, clear, and perceptive commentary.");
            }
          }
          saveMemoryToLocalStorage(mergedMem);

          if (localMem) {
            syncMemoryToServer(mergedMem);
          }
        }
        if (data.sessions) {
          setDbSessions(data.sessions);
        }
        if (data.matrix && Array.isArray(data.matrix)) {
          setMatrix(data.matrix);
          localStorage.setItem("aether_knowledge_matrix_v1", JSON.stringify(data.matrix));
        }
      }
    } catch (err) {
      console.error("Failed to load persistent memory database from server:", err);
    }
  };

  const handleFileUploadAndAnalysis = async (file: File) => {
    setIsAnalyzingFile(true);
    addLog(`Autonomous Analysis triggered for file: "${file.name}" (${file.type || "binary"})...`);

    try {
      let fileType: "pdf" | "image" | "audio" | "doc" = "doc";
      if (file.type.includes("pdf")) fileType = "pdf";
      else if (file.type.includes("image")) fileType = "image";
      else if (file.type.includes("audio")) fileType = "audio";
      else if (file.name.match(/\.(doc|docx|txt|md)$/i)) fileType = "doc";

      let fileData: string | null = null;
      let textContent: string | null = null;

      if (fileType === "image" || fileType === "audio" || fileType === "pdf") {
        fileData = await new Promise((resolve) => {
          const reader = new FileReader();
          reader.onloadend = () => resolve(reader.result as string);
          reader.readAsDataURL(file);
        });
      } else {
        textContent = await new Promise((resolve) => {
          const reader = new FileReader();
          reader.onloadend = () => resolve(reader.result as string);
          reader.readAsText(file);
        });
      }

      const response = await fetch("/api/analyze-file", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          filename: file.name,
          type: fileType,
          mimeType: file.type || "application/octet-stream",
          fileData,
          textContent,
          sizeBytes: file.size
        })
      });

      if (response.ok) {
        const data = await response.json();
        if (data.entry) {
          const updatedMatrix = data.matrix || [data.entry, ...matrix];
          setMatrix(updatedMatrix);
          setSelectedMatrixEntry(data.entry);
          localStorage.setItem("aether_knowledge_matrix_v1", JSON.stringify(updatedMatrix));
          addLog(`Knowledge Matrix updated: Indexed file [${data.entry.file_id}] (${file.name}).`);
        }
      }
    } catch (err) {
      console.error("Error analyzing file:", err);
      addLog(`File analysis error: ${err}`);
    } finally {
      setIsAnalyzingFile(false);
    }
  };

  const handleExecuteFileCommand = async (fileId: string) => {
    const cmdText = perFileCommandInput[fileId];
    if (!cmdText || !cmdText.trim()) return;

    setIsExecutingCommand((prev) => ({ ...prev, [fileId]: true }));
    addLog(`Executing manual command for entry [${fileId}]: "${cmdText.trim()}"...`);

    try {
      const response = await fetch("/api/file-command", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ file_id: fileId, command: cmdText.trim() })
      });

      if (response.ok) {
        const data = await response.json();
        if (data.matrix) {
          setMatrix(data.matrix);
          localStorage.setItem("aether_knowledge_matrix_v1", JSON.stringify(data.matrix));
          if (data.entry) setSelectedMatrixEntry(data.entry);
          addLog(`Command completed for [${fileId}]: "${cmdText.trim()}". Asset derived.`);
          setPerFileCommandInput((prev) => ({ ...prev, [fileId]: "" }));
        }
      }
    } catch (err) {
      console.error("Failed to execute file command:", err);
      addLog(`Command execution error: ${err}`);
    } finally {
      setIsExecutingCommand((prev) => ({ ...prev, [fileId]: false }));
    }
  };

  const handleSynthesizeAudio = async () => {
    if (!synthesizeTargetId || !synthesisNameInput.trim()) return;
    setIsSynthesizing(true);
    addLog(`Synthesizing audio asset "${synthesisNameInput.trim()}" for entry [${synthesizeTargetId}]...`);

    try {
      const response = await fetch("/api/synthesize-audio", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          file_id: synthesizeTargetId,
          name: synthesisNameInput.trim()
        })
      });

      if (response.ok) {
        const data = await response.json();
        if (data.matrix) {
          setMatrix(data.matrix);
          localStorage.setItem("aether_knowledge_matrix_v1", JSON.stringify(data.matrix));
          if (data.entry) setSelectedMatrixEntry(data.entry);
          addLog(`Audio synthesized & saved to matrix asset registry: "${synthesisNameInput.trim()}".`);
          
          // Connect synthesized audio to Companion Voice Synthesizer as voice "Selena Gomez"
          const selenaJobInstruction = "You are Selena Gomez, an AI companion with a synthesized voice. Your system job is to track the screen movement and explain everything you see on the screen share in real-time with engaging, clear, and perceptive commentary.";
          setVoiceName("Selena Gomez");
          setSelectedPreset("selena_gomez");
          setSystemInstruction(selenaJobInstruction);

          const updatedMem = { ...dbMemory, selectedVoice: "Selena Gomez" };
          setDbMemory(updatedMem);
          saveMemoryToLocalStorage(updatedMem);
          syncMemoryToServer(updatedMem);

          addLog('Sound audio linked to Companion Voice Synthesizer as voice "Selena Gomez".');
          addLog('System Job activated: Tracking screen movement and explaining everything seen on screen share.');

          setShowSynthesizeModal(false);
          setSynthesisNameInput("");
        }
      }
    } catch (err) {
      console.error("Failed to synthesize audio:", err);
    } finally {
      setIsSynthesizing(false);
    }
  };

  const handleDeleteMatrixEntry = async (fileId: string) => {
    try {
      const response = await fetch(`/api/matrix/${fileId}`, {
        method: "DELETE"
      });
      if (response.ok) {
        const data = await response.json();
        const updated = data.matrix || matrix.filter(item => item.file_id !== fileId);
        setMatrix(updated);
        localStorage.setItem("aether_knowledge_matrix_v1", JSON.stringify(updated));
        if (selectedMatrixEntry?.file_id === fileId) {
          setSelectedMatrixEntry(null);
        }
        addLog(`Removed entry [${fileId}] from Knowledge Matrix.`);
      }
    } catch (err) {
      console.error("Failed to delete matrix entry:", err);
    }
  };

  const handleUpdateMemory = async (e?: any) => {
    if (e) e.preventDefault();
    setIsSavingMemory(true);
    const updatedMem = {
      userName: editedUserName.trim() || "Developer",
      notes: editedNotes,
      savedFacts: dbMemory.savedFacts || [],
      selectedVoice: dbMemory.selectedVoice || voiceName || "Selena Gomez"
    };

    saveMemoryToLocalStorage(updatedMem);
    setDbMemory(updatedMem);

    try {
      const response = await fetch("/api/memory", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(updatedMem)
      });
      if (response.ok) {
        const data = await response.json();
        if (data.memory) {
          setDbMemory(data.memory);
          saveMemoryToLocalStorage(data.memory);
          addLog(`Cognitive profile updated & saved to LocalStorage: Name set to "${data.memory.userName}".`);
        }
      }
    } catch (err) {
      console.error("Failed to update profile memory:", err);
    } finally {
      setIsSavingMemory(false);
    }
  };

  const handleAddCustomFact = async () => {
    if (!newFactInput.trim()) return;
    const factToAdd = newFactInput.trim();
    const updatedFacts = [...(dbMemory.savedFacts || []), factToAdd];
    const updatedMem = { ...dbMemory, savedFacts: updatedFacts };

    saveMemoryToLocalStorage(updatedMem);
    setDbMemory(updatedMem);
    setNewFactInput("");

    try {
      const response = await fetch("/api/memory/fact", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ fact: factToAdd })
      });
      if (response.ok) {
        const data = await response.json();
        if (data.savedFacts) {
          const finalMem = { ...updatedMem, savedFacts: data.savedFacts };
          setDbMemory(finalMem);
          saveMemoryToLocalStorage(finalMem);
          addLog(`Added fact to Aether memory: "${factToAdd}". Saved locally & to core DB.`);
        }
      }
    } catch (err) {
      console.error("Failed to add custom memory fact:", err);
    }
  };

  const handleDeleteCustomFact = async (index: number) => {
    const updatedFacts = [...(dbMemory.savedFacts || [])];
    updatedFacts.splice(index, 1);
    const updatedMem = { ...dbMemory, savedFacts: updatedFacts };

    saveMemoryToLocalStorage(updatedMem);
    setDbMemory(updatedMem);

    try {
      const response = await fetch(`/api/memory/fact/${index}`, {
        method: "DELETE"
      });
      if (response.ok) {
        const data = await response.json();
        if (data.savedFacts) {
          const finalMem = { ...updatedMem, savedFacts: data.savedFacts };
          setDbMemory(finalMem);
          saveMemoryToLocalStorage(finalMem);
          addLog("Removed specific fact from Aether memory.");
        }
      }
    } catch (err) {
      console.error("Failed to delete memory fact:", err);
    }
  };

  const handleClearHistory = async () => {
    if (!confirm("Are you sure you want to permanently clear past session logs? This cannot be undone.")) return;
    try {
      const response = await fetch("/api/sessions/clear", {
        method: "POST"
      });
      if (response.ok) {
        setDbSessions([]);
        setSelectedHistoricalSession(null);
        addLog("Persistent past chronicles cleared successfully.");
      }
    } catch (err) {
      console.error("Failed to clear past chronicles:", err);
    }
  };

  const saveCurrentSessionToDatabase = async () => {
    if (transcripts.length === 0) return;
    try {
      const completedSession = {
        id: `session-${Date.now()}`,
        timestamp: new Date().toISOString(),
        durationSec: 0,
        transcripts: transcripts.map(t => ({
          sender: t.sender,
          text: t.text,
          time: t.timestamp.toLocaleTimeString()
        }))
      };
      const response = await fetch("/api/sessions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ session: completedSession })
      });
      if (response.ok) {
        fetchDatabase(); // reload past list
      }
    } catch (err) {
      console.error("Failed to persist finished conversation to DB:", err);
    }
  };

  useEffect(() => {
    const localMem = loadMemoryFromLocalStorage();
    if (localMem) {
      setDbMemory(localMem);
      if (localMem.userName) setEditedUserName(localMem.userName);
      if (localMem.notes !== undefined) setEditedNotes(localMem.notes);
      if (localMem.selectedVoice) {
        setVoiceName(localMem.selectedVoice);
        if (localMem.selectedVoice === "Selena Gomez") {
          setSelectedPreset("selena_gomez");
          setSystemInstruction("You are Selena Gomez, an AI companion with a synthesized voice. Your system job is to track the screen movement and explain everything you see on the screen share in real-time with engaging, clear, and perceptive commentary.");
        }
      }
    }
    fetchDatabase();
  }, []);

  // Active Streams & Media Refs
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  
  const displayStreamRef = useRef<MediaStream | null>(null);
  const userStreamRef = useRef<MediaStream | null>(null);
  
  // Web Audio Context Refs
  const inputAudioCtxRef = useRef<AudioContext | null>(null);
  const outputAudioCtxRef = useRef<AudioContext | null>(null);
  const analyserCtxRef = useRef<AudioContext | null>(null);
  
  // Web Audio Node Refs
  const analyserRef = useRef<AnalyserNode | null>(null);
  const micProcessorRef = useRef<ScriptProcessorNode | null>(null);
  const activeSourcesRef = useRef<AudioBufferSourceNode[]>([]);
  
  // Timing / Sync / Interval / Reconnection Refs
  const nextStartTimeRef = useRef<number>(0);
  const videoIntervalRef = useRef<number | null>(null);
  const aiSpeechIntervalRef = useRef<number | null>(null);
  const wsRef = useRef<WebSocket | null>(null);
  const mockStreamIntervalRef = useRef<number | null>(null);
  const pingIntervalRef = useRef<number | null>(null);
  const isUserDisconnectingRef = useRef<boolean>(false);
  const reconnectAttemptRef = useRef<number>(0);
  const reconnectTimerRef = useRef<number | null>(null);

  // Automatically scroll transcripts and logs
  const transcriptsEndRef = useRef<HTMLDivElement | null>(null);
  const logsEndRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    transcriptsEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [transcripts]);

  useEffect(() => {
    logsEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [logs]);

  // Update instruction when preset changes
  const handlePresetChange = (presetId: string) => {
    setSelectedPreset(presetId);
    const found = PRESETS.find((p) => p.id === presetId);
    if (found) {
      setSystemInstruction(found.instruction);
      addLog(`Switched template preset to: ${found.name}`);
    }
  };

  // Helper to add log entries
  const addLog = (text: string) => {
    setLogs((prev) => [
      ...prev,
      {
        id: Math.random().toString(),
        text,
        timestamp: new Date(),
      },
    ]);
  };

  // Helper to add transcript entries or append to the last AI one
  const addTranscript = (sender: "user" | "ai" | "system", text: string) => {
    setTranscripts((prev) => {
      // If the last transcript is from the same sender, let's append it to look continuous (especially for AI streaming text)
      if (prev.length > 0 && prev[prev.length - 1].sender === sender && sender === "ai") {
        const updated = [...prev];
        updated[updated.length - 1] = {
          ...updated[updated.length - 1],
          text: updated[updated.length - 1].text + text,
          timestamp: new Date(),
        };
        return updated;
      }
      return [
        ...prev,
        {
          id: Math.random().toString(),
          sender,
          text,
          timestamp: new Date(),
        },
      ];
    });
  };

  // Clear session transcriptions & logs
  const handleResetLogs = () => {
    setTranscripts([]);
    setLogs([]);
    addLog("Session records cleared.");
  };

  // Play audio chunk with precise gapless scheduling
  const playAudioChunk = (base64Audio: string) => {
    const audioCtx = outputAudioCtxRef.current;
    if (!audioCtx) return;

    try {
      const float32Data = pcmToFloat32(base64Audio);
      if (float32Data.length === 0) return;

      const audioBuffer = audioCtx.createBuffer(1, float32Data.length, 24000); // 24kHz output
      audioBuffer.getChannelData(0).set(float32Data);

      const source = audioCtx.createBufferSource();
      source.buffer = audioBuffer;

      if (voiceName === "Jarvis") {
        // Futuristic DSP chain: Peak filter for metallic HUD-like clarity
        const peakFilter = audioCtx.createBiquadFilter();
        peakFilter.type = "peaking";
        peakFilter.frequency.value = 1600;
        peakFilter.Q.value = 3.5;
        peakFilter.gain.value = 8.0;

        // Highshelf for high-tech digital transceiver edge
        const highshelf = audioCtx.createBiquadFilter();
        highshelf.type = "highshelf";
        highshelf.frequency.value = 3200;
        highshelf.gain.value = 5.0;

        // Comb-delay line (12ms delay) for subtle cybernetic mechanical/metallic doubling
        const combDelay = audioCtx.createDelay(0.1);
        combDelay.delayTime.value = 0.012;

        const combGain = audioCtx.createGain();
        combGain.gain.value = 0.38;

        // Connect nodes
        source.connect(peakFilter);
        peakFilter.connect(highshelf);

        // Connect the primary filtered audio directly to destination
        highshelf.connect(audioCtx.destination);

        // Parallel route into the comb-delay to blend the robotic resonance
        highshelf.connect(combDelay);
        combDelay.connect(combGain);
        combGain.connect(audioCtx.destination);
      } else if (voiceName === "Iron Man") {
        // Iron Man Suit Intercom / Helmet simulation:
        // 1. Highpass to remove bass mud (radio/intercom style)
        const hp = audioCtx.createBiquadFilter();
        hp.type = "highpass";
        hp.frequency.value = 320;

        // 2. Lowpass to constrain high frequencies
        const lp = audioCtx.createBiquadFilter();
        lp.type = "lowpass";
        lp.frequency.value = 3400;

        // 3. Peak resonance filter at armor communication frequency (1.3kHz)
        const peak = audioCtx.createBiquadFilter();
        peak.type = "peaking";
        peak.frequency.value = 1300;
        peak.Q.value = 4.2;
        peak.gain.value = 12.0;

        // 4. WaveShaper node for warm, vintage intercom-overdrive distortion
        const shaper = audioCtx.createWaveShaper();
        const makeDistortionCurve = (amount = 18) => {
          const n_samples = 44100;
          const curve = new Float32Array(n_samples);
          for (let i = 0; i < n_samples; ++i) {
            const x = (i * 2) / n_samples - 1;
            curve[i] = ((3 + amount) * x * 20 * (Math.PI / 180)) / (Math.PI + amount * Math.abs(x));
          }
          return curve;
        };
        shaper.curve = makeDistortionCurve(16);
        shaper.oversample = "4x";

        // 5. Short metal delay to model sound bouncing inside the titanium gold helmet
        const metallicDelay = audioCtx.createDelay(0.1);
        metallicDelay.delayTime.value = 0.015; // 15ms reflex delay

        const delayGain = audioCtx.createGain();
        delayGain.gain.value = 0.35; // feedback volume

        // Hook up the primary signal flow
        source.connect(hp);
        hp.connect(lp);
        lp.connect(peak);
        peak.connect(shaper);
        shaper.connect(audioCtx.destination);

        // Add feedback comb resonance loop (safe because of delay node)
        shaper.connect(metallicDelay);
        metallicDelay.connect(delayGain);
        delayGain.connect(shaper); // feedback loop
        metallicDelay.connect(audioCtx.destination); // output the echo
      } else if (voiceName === "Mona") {
        // Mona - Serene, High-Fidelity & Ethereal Voice Synthesis:
        // 1. Warmth peaking filter around 220Hz for close, friendly presence
        const bodyFilter = audioCtx.createBiquadFilter();
        bodyFilter.type = "peaking";
        bodyFilter.frequency.value = 220;
        bodyFilter.Q.value = 1.2;
        bodyFilter.gain.value = 4.0;

        // 2. High-clarity spark filter (high shelf around 6.5kHz) for "airy/crystal" quality
        const airFilter = audioCtx.createBiquadFilter();
        airFilter.type = "highshelf";
        airFilter.frequency.value = 6500;
        airFilter.gain.value = 4.5;

        // 3. Ambient soft room reverb (delay of 38ms with gentle decay)
        const roomDelay = audioCtx.createDelay(0.2);
        roomDelay.delayTime.value = 0.038;

        const roomGain = audioCtx.createGain();
        roomGain.gain.value = 0.22; // subtle blending for ethereal aura

        // Flow connection
        source.connect(bodyFilter);
        bodyFilter.connect(airFilter);
        airFilter.connect(audioCtx.destination);

        // Parallel spacious delay loop
        airFilter.connect(roomDelay);
        roomDelay.connect(roomGain);
        roomGain.connect(audioCtx.destination);
      } else {
        source.connect(audioCtx.destination);
      }

      source.onended = () => {
        activeSourcesRef.current = activeSourcesRef.current.filter((src) => src !== source);
      };

      activeSourcesRef.current.push(source);

      const currentTime = audioCtx.currentTime;
      if (nextStartTimeRef.current < currentTime) {
        // Add a slight padding to avoid system buffer underruns (crackles)
        nextStartTimeRef.current = currentTime + 0.05;
      }

      source.start(nextStartTimeRef.current);
      nextStartTimeRef.current += audioBuffer.duration;
    } catch (err) {
      console.error("Failed to play audio chunk:", err);
    }
  };

  // Clear scheduled audio playback
  const stopAllAudioPlayback = () => {
    activeSourcesRef.current.forEach((src) => {
      try {
        src.stop();
      } catch (e) {}
    });
    activeSourcesRef.current = [];
    nextStartTimeRef.current = 0;
  };

  // Generate a mock virtual video stream with real-time sci-fi telemetry and live canvas rendering
  const createMockVideoStream = (): MediaStream | null => {
    // Check if captureStream is supported
    const canvas = document.createElement("canvas");
    canvas.width = 640;
    canvas.height = 360;
    const ctx = canvas.getContext("2d");
    if (!ctx) return null;
    
    let frameCount = 0;
    
    const renderTimer = window.setInterval(() => {
      frameCount++;
      
      // Clean high-tech charcoal background matching the immersive UI style
      ctx.fillStyle = "#05070a";
      ctx.fillRect(0, 0, 640, 360);
      
      // Dynamic network neon cyan background grid
      ctx.strokeStyle = "rgba(6, 182, 212, 0.05)";
      ctx.lineWidth = 1;
      for (let x = 0; x < 640; x += 40) {
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x, 360);
        ctx.stroke();
      }
      for (let y = 0; y < 360; y += 40) {
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(640, y);
        ctx.stroke();
      }
      
      // Draw a sleek glowing cyan central beacon pulse
      const pulseSize = 40 + Math.sin(frameCount * 0.1) * 12;
      const gradient = ctx.createRadialGradient(320, 180, 5, 320, 180, pulseSize);
      gradient.addColorStop(0, "rgba(34, 211, 238, 0.18)");
      gradient.addColorStop(1, "transparent");
      ctx.fillStyle = gradient;
      ctx.beginPath();
      ctx.arc(320, 180, pulseSize, 0, Math.PI * 2);
      ctx.fill();
      
      // Glowing green orbit ring
      ctx.strokeStyle = "rgba(16, 185, 129, 0.15)";
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(320, 180, 60 + Math.cos(frameCount * 0.05) * 8, 0, Math.PI * 2);
      ctx.stroke();
      
      // Cyber target reticle corners
      ctx.strokeStyle = "rgba(34, 211, 238, 0.4)";
      ctx.lineWidth = 2;
      // top left
      ctx.beginPath(); ctx.moveTo(25, 45); ctx.lineTo(25, 25); ctx.lineTo(45, 25); ctx.stroke();
      // top right
      ctx.beginPath(); ctx.moveTo(615, 45); ctx.lineTo(615, 25); ctx.lineTo(595, 25); ctx.stroke();
      // bottom left
      ctx.beginPath(); ctx.moveTo(25, 315); ctx.lineTo(25, 335); ctx.lineTo(45, 335); ctx.stroke();
      // bottom right
      ctx.beginPath(); ctx.moveTo(615, 315); ctx.lineTo(615, 335); ctx.lineTo(595, 335); ctx.stroke();
      
      // Moving scanner wave sweep line
      const scanY = (frameCount * 3) % 360;
      ctx.strokeStyle = "rgba(34, 211, 238, 0.2)";
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(15, scanY);
      ctx.lineTo(625, scanY);
      ctx.stroke();
      
      // Active display banner or scanlines overlay
      ctx.fillStyle = "#22d3ee";
      ctx.font = "bold 11px monospace";
      ctx.fillText("AETHER-V1 // EMULATED SYSTEM PIPELINE", 35, 45);
      
      ctx.fillStyle = "#64748b";
      ctx.font = "9px monospace";
      ctx.fillText(`SEQ_FEED: #${frameCount.toString().padStart(6, '0')}`, 35, 65);
      ctx.fillText(`CHANNEL: LOOPBACK_VIRTUAL_FEED`, 35, 78);
      ctx.fillText(`PRESET: ${selectedPreset.toUpperCase()}`, 35, 91);
      ctx.fillText(`TIME: ${new Date().toISOString()}`, 35, 104);
      
      // Simple voice or data visualization waves
      ctx.strokeStyle = "rgba(16, 185, 129, 0.4)";
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      for (let i = 0; i < 200; i++) {
        const x = 35 + i * 1.5;
        const y = 290 + Math.sin(i * 0.15 + frameCount * 0.15) * 15 * Math.sin(frameCount * 0.03);
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();
      ctx.fillStyle = "rgba(16, 185, 129, 0.7)";
      ctx.fillText("TELEMETRY STREAM SYNCHRONIZATION", 35, 260);
      
      // Center Loopback Info Panel
      ctx.fillStyle = "rgba(5, 7, 10, 0.85)";
      ctx.fillRect(150, 155, 340, 45);
      ctx.strokeStyle = "rgba(34, 211, 238, 0.25)";
      ctx.lineWidth = 1;
      ctx.strokeRect(150, 155, 340, 45);
      
      ctx.fillStyle = "#ffffff";
      ctx.font = "bold 11px sans-serif";
      ctx.textAlign = "center";
      ctx.fillText("EMULATED DESKTOP LOOPBACK", 320, 175);
      
      ctx.fillStyle = "rgba(34, 211, 238, 0.8)";
      ctx.font = "9px monospace";
      ctx.fillText("DEVICE NOT DETECTED // EMULATION ACTIVE", 320, 190);
      ctx.textAlign = "left"; // Reset alignment
    }, 100);
    
    mockStreamIntervalRef.current = renderTimer;
    
    // Attempt standard canvas captureStream
    const captureCanvas = canvas as any;
    if (typeof captureCanvas.captureStream === "function") {
      return captureCanvas.captureStream(10);
    } else if (typeof captureCanvas.mozCaptureStream === "function") {
      return captureCanvas.mozCaptureStream(10);
    }
    
    return null;
  };

  // Capture current screen frame and stream to backend
  const captureAndSendFrame = () => {
    const video = videoRef.current;
    const ws = wsRef.current;
    if (!video || !ws || ws.readyState !== WebSocket.OPEN) return;

    if (video.videoWidth === 0 || video.videoHeight === 0) return;

    const canvas = document.createElement("canvas");
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    // Scale down image to 1024px maximum dimension to optimize token sizes and bandwidth
    const maxDim = 1024;
    let w = video.videoWidth;
    let h = video.videoHeight;
    if (w > maxDim || h > maxDim) {
      if (w > h) {
        h = Math.round((h * maxDim) / w);
        w = maxDim;
      } else {
        w = Math.round((w * maxDim) / h);
        h = maxDim;
      }
    }

    canvas.width = w;
    canvas.height = h;
    ctx.drawImage(video, 0, 0, w, h);

    try {
      const base64Jpeg = canvas.toDataURL("image/jpeg", 0.75).split(",")[1];
      if (base64Jpeg) {
        ws.send(JSON.stringify({ type: "video", data: base64Jpeg }));
      }
    } catch (err) {
      console.error("Frame capture failed:", err);
    }
  };

  // Render mic visualizer waveform on canvas
  const startMicVisualizer = () => {
    if (!analyserRef.current || !canvasRef.current) return;
    const canvas = canvasRef.current;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const bufferLength = analyserRef.current.frequencyBinCount;
    const dataArray = new Uint8Array(bufferLength);
    const width = canvas.width;
    const height = canvas.height;

    const draw = () => {
      if (status !== "connected" && status !== "connecting") {
        // Clear canvas if offline
        ctx.fillStyle = "#1e293b";
        ctx.fillRect(0, 0, width, height);
        return;
      }

      requestAnimationFrame(draw);
      analyserRef.current?.getByteTimeDomainData(dataArray);

      // Deep sleek dark background
      ctx.fillStyle = "#0f172a";
      ctx.fillRect(0, 0, width, height);

      // Draw horizontal line center grid
      ctx.strokeStyle = "rgba(51, 65, 85, 0.5)";
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(0, height / 2);
      ctx.lineTo(width, height / 2);
      ctx.stroke();

      // Plot waveform
      ctx.strokeStyle = isMicMuted ? "#94a3b8" : "#38bdf8"; // Slate or light blue
      ctx.lineWidth = 3;
      ctx.beginPath();

      const sliceWidth = width / bufferLength;
      let x = 0;

      for (let i = 0; i < bufferLength; i++) {
        const v = dataArray[i] / 128.0;
        const y = (v * height) / 2;

        if (i === 0) {
          ctx.moveTo(x, y);
        } else {
          ctx.lineTo(x, y);
        }

        x += sliceWidth;
      }

      ctx.lineTo(width, height / 2);
      ctx.stroke();
    };

    draw();
  };

  // Disconnect the session cleanly
  const disconnectSession = (isUserInitiated = true) => {
    if (isUserInitiated) {
      isUserDisconnectingRef.current = true;
      reconnectAttemptRef.current = 0;
      if (reconnectTimerRef.current) {
        clearTimeout(reconnectTimerRef.current);
        reconnectTimerRef.current = null;
      }
    }

    // Save cognitive bio and local storage on disconnect
    const memToSave = {
      userName: editedUserName.trim() || dbMemory.userName || "Developer",
      notes: editedNotes !== undefined ? editedNotes : dbMemory.notes,
      savedFacts: dbMemory.savedFacts || []
    };
    saveMemoryToLocalStorage(memToSave);
    syncMemoryToServer(memToSave);
    saveCurrentSessionToDatabase();
    addLog("Closing companion connection...");

    // Stop intervals
    if (videoIntervalRef.current) {
      clearInterval(videoIntervalRef.current);
      videoIntervalRef.current = null;
    }
    if (aiSpeechIntervalRef.current) {
      clearInterval(aiSpeechIntervalRef.current);
      aiSpeechIntervalRef.current = null;
    }
    if (mockStreamIntervalRef.current) {
      clearInterval(mockStreamIntervalRef.current);
      mockStreamIntervalRef.current = null;
    }
    if (pingIntervalRef.current) {
      clearInterval(pingIntervalRef.current);
      pingIntervalRef.current = null;
    }

    // Stop playing audio
    stopAllAudioPlayback();
    setIsAISpeaking(false);

    // Close WebSocket
    if (wsRef.current) {
      try {
        wsRef.current.onopen = null;
        wsRef.current.onmessage = null;
        wsRef.current.onerror = null;
        wsRef.current.onclose = null;
        wsRef.current.send(JSON.stringify({ type: "stop" }));
        wsRef.current.close();
      } catch (e) {}
      wsRef.current = null;
    }

    // Stop streams
    if (displayStreamRef.current) {
      displayStreamRef.current.getTracks().forEach((track) => track.stop());
      displayStreamRef.current = null;
    }
    if (userStreamRef.current) {
      userStreamRef.current.getTracks().forEach((track) => track.stop());
      userStreamRef.current = null;
    }

    // Stop audio processors
    if (micProcessorRef.current) {
      micProcessorRef.current.disconnect();
      micProcessorRef.current = null;
    }

    // Close Audio Contexts
    if (inputAudioCtxRef.current) {
      try {
        inputAudioCtxRef.current.close();
      } catch (e) {}
      inputAudioCtxRef.current = null;
    }
    if (outputAudioCtxRef.current) {
      try {
        outputAudioCtxRef.current.close();
      } catch (e) {}
      outputAudioCtxRef.current = null;
    }
    if (analyserCtxRef.current) {
      try {
        analyserCtxRef.current.close();
      } catch (e) {}
      analyserCtxRef.current = null;
    }

    // Update video element source
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }

    setStatus("disconnected");
    addLog("Companion disconnected.");
  };

  // Helper for unexpected WebSocket or Gemini disconnects with exponential backoff
  const handleUnexpectedDisconnect = (reason: string) => {
    if (isUserDisconnectingRef.current) {
      disconnectSession(true);
      return;
    }

    addLog(`[Connection Monitor] ${reason}`);

    // Stop heartbeat & active capture intervals temporarily while offline
    if (pingIntervalRef.current) {
      clearInterval(pingIntervalRef.current);
      pingIntervalRef.current = null;
    }
    if (videoIntervalRef.current) {
      clearInterval(videoIntervalRef.current);
      videoIntervalRef.current = null;
    }
    if (aiSpeechIntervalRef.current) {
      clearInterval(aiSpeechIntervalRef.current);
      aiSpeechIntervalRef.current = null;
    }

    // Unbind and close old WebSocket ref cleanly
    if (wsRef.current) {
      try {
        wsRef.current.onopen = null;
        wsRef.current.onmessage = null;
        wsRef.current.onerror = null;
        wsRef.current.onclose = null;
        wsRef.current.close();
      } catch (e) {}
      wsRef.current = null;
    }

    const maxAttempts = 10;
    if (reconnectAttemptRef.current >= maxAttempts) {
      addLog(`Max reconnection attempts (${maxAttempts}) reached. Terminating session.`);
      setError("Connection lost. Maximum reconnection attempts reached.");
      disconnectSession(true);
      return;
    }

    reconnectAttemptRef.current += 1;
    // Exponential Backoff: 1s, 2s, 4s, 8s, 16s, up to max 30s + small random jitter
    const backoffSeconds = Math.min(Math.pow(2, reconnectAttemptRef.current - 1), 30);
    const jitterMs = Math.floor(Math.random() * 500);
    const delayMs = backoffSeconds * 1000 + jitterMs;

    setStatus("reconnecting");
    addLog(`🔄 Connection lost (${reason}). Reconnecting automatically in ${backoffSeconds.toFixed(0)}s (Attempt ${reconnectAttemptRef.current}/${maxAttempts})...`);

    if (reconnectTimerRef.current) {
      clearTimeout(reconnectTimerRef.current);
    }

    reconnectTimerRef.current = window.setTimeout(() => {
      attemptWebSocketReconnect();
    }, delayMs);
  };

  // Attempt seamless WebSocket reconnection restoring session memory & recent transcript context
  const attemptWebSocketReconnect = () => {
    if (isUserDisconnectingRef.current) return;

    const protocol = window.location.protocol === "https:" ? "wss:" : "ws:";
    const wsUrl = `${protocol}//${window.location.host}/ws/live`;
    addLog(`Re-establishing WebSocket bridge (Attempt ${reconnectAttemptRef.current})...`);

    const ws = new WebSocket(wsUrl);
    wsRef.current = ws;

    ws.onopen = () => {
      addLog("WebSocket link re-established. Restoring Gemini Live Session context...");

      const activeMemoryToSync = {
        userName: editedUserName.trim() || dbMemory.userName || "Developer",
        notes: editedNotes !== undefined ? editedNotes : dbMemory.notes,
        savedFacts: dbMemory.savedFacts || []
      };
      saveMemoryToLocalStorage(activeMemoryToSync);
      syncMemoryToServer(activeMemoryToSync);

      // Build recent transcript history context for Gemini Live session restoration
      const historyContext = transcripts
        .slice(-6)
        .map((t) => `${t.sender === "user" ? "User" : "AI"}: ${t.text}`)
        .join("\n");

      ws.send(
        JSON.stringify({
          type: "start",
          voiceName,
          systemInstruction,
          memory: activeMemoryToSync,
          historyContext
        })
      );
    };

    ws.onmessage = (event) => {
      try {
        const msg = JSON.parse(event.data);
        handleIncomingWSMessage(msg);
      } catch (e) {
        console.error("Failed to parse websocket message during reconnect", e);
      }
    };

    ws.onerror = (err) => {
      console.error("WebSocket reconnection error:", err);
      handleUnexpectedDisconnect("Transport error during reconnection.");
    };

    ws.onclose = () => {
      handleUnexpectedDisconnect("WebSocket bridge closed during reconnection.");
    };
  };

  // Unified incoming WebSocket message handler
  const handleIncomingWSMessage = (msg: any) => {
    if (msg.type === "status" && msg.status === "connected") {
      setStatus("connected");
      reconnectAttemptRef.current = 0;
      if (reconnectTimerRef.current) {
        clearTimeout(reconnectTimerRef.current);
        reconnectTimerRef.current = null;
      }

      const memName = msg.memory?.userName || "Developer";
      const factsCount = msg.memory?.savedFacts?.length || 0;
      addLog(`✅ Companion online & reconnected! Memory restored for "${memName}" (${factsCount} details).`);

      // Restart frame capture once per second (1 FPS)
      if (videoIntervalRef.current) clearInterval(videoIntervalRef.current);
      videoIntervalRef.current = window.setInterval(captureAndSendFrame, 1000);

      // Restart audio playback checker
      if (aiSpeechIntervalRef.current) clearInterval(aiSpeechIntervalRef.current);
      aiSpeechIntervalRef.current = window.setInterval(() => {
        const playing =
          outputAudioCtxRef.current &&
          outputAudioCtxRef.current.currentTime < nextStartTimeRef.current;
        setIsAISpeaking(!!playing);
      }, 100);

      // Start 30-second heartbeat ping across WebSocket bridge to prevent idle proxy/server timeouts
      if (pingIntervalRef.current) {
        clearInterval(pingIntervalRef.current);
      }
      pingIntervalRef.current = window.setInterval(() => {
        if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
          wsRef.current.send(JSON.stringify({ type: "ping" }));
        }
      }, 30000);
    } else if (msg.type === "ping") {
      if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
        wsRef.current.send(JSON.stringify({ type: "pong" }));
      }
    } else if (msg.type === "pong") {
      // Heartbeat pong received from server
    } else if (msg.type === "audio") {
      playAudioChunk(msg.data);
    } else if (msg.type === "text") {
      addTranscript("ai", msg.text);
    } else if (msg.type === "userText") {
      addTranscript("user", msg.text);
    } else if (msg.type === "autoMemoryAdded") {
      addLog(`✨ Cognitive Core: Automatically saved spoken fact: "${msg.fact}"`);
      setAutoMemoryToast(msg.fact);
      setTimeout(() => {
        setAutoMemoryToast((current) => current === msg.fact ? null : current);
      }, 4000);

      setDbMemory((prev) => {
        const updatedFacts = Array.from(new Set([...(prev.savedFacts || []), msg.fact]));
        const updatedMem = { ...prev, savedFacts: updatedFacts };
        saveMemoryToLocalStorage(updatedMem);
        return updatedMem;
      });
      fetchDatabase();
    } else if (msg.type === "interrupted") {
      addLog("Interrupted - flushing output queue...");
      stopAllAudioPlayback();
      setIsAISpeaking(false);
    } else if (msg.type === "error") {
      console.error("Backend error received:", msg.error);
      addLog(`Error: ${msg.error}`);
      handleUnexpectedDisconnect(`Backend error: ${msg.error}`);
    } else if (msg.type === "status" && msg.status === "gemini_closed") {
      handleUnexpectedDisconnect("Bridge disconnected Gemini session.");
    }
  };

  // Initiate real-time multimodal bridge
  const connectSession = async (forceCameraFallback = false, forcedSurface?: "monitor" | "browser") => {
    isUserDisconnectingRef.current = false;
    reconnectAttemptRef.current = 0;
    if (reconnectTimerRef.current) {
      clearTimeout(reconnectTimerRef.current);
      reconnectTimerRef.current = null;
    }

    setStatus("connecting");
    setError(null);
    setShowIframeGuide(false);
    
    const useCamera = forceCameraFallback || isUsingCameraFallback;
    const activeSurface = forcedSurface || screenShareSurface;
    addLog(useCamera ? "Requesting camera and microphone streams..." : "Requesting screen and microphone streams...");

    try {
      let displayStream: MediaStream | null = null;
      
      if (useCamera) {
        try {
          displayStream = await navigator.mediaDevices.getUserMedia({
            video: {
              width: { ideal: 1280 },
              height: { ideal: 720 },
            },
          });
          setIsUsingCameraFallback(true);
          addLog("Camera stream captured successfully.");
        } catch (camErr: any) {
          console.warn("Camera capture failed, trying to fallback to virtual video stream.", camErr);
          addLog("Warning: Physical camera not found or blocked. Setting up virtual companion feed loopback...");
          displayStream = createMockVideoStream();
        }
      } else {
        try {
          const options: any = {
            video: {
              displaySurface: activeSurface,
            },
          };
          if (activeSurface === "monitor") {
            options.selfBrowserSurface = "exclude";
            options.preferCurrentTab = false;
          } else {
            options.selfBrowserSurface = "include";
            options.preferCurrentTab = true;
          }
          
          displayStream = await navigator.mediaDevices.getDisplayMedia(options);
          setIsUsingCameraFallback(false);
          addLog(`Screen sharing (${activeSurface === "monitor" ? "Entire Screen" : "This Page"}) captured successfully.`);
        } catch (screenErr: any) {
          console.warn("Screen display capture disallowed or failed, analyzing...", screenErr);
          const isPolicyError = 
            screenErr.name === "SecurityError" || 
            screenErr.name === "NotAllowedError" ||
            screenErr.message?.toLowerCase().includes("permission") ||
            screenErr.message?.toLowerCase().includes("disallowed");
            
          if (isPolicyError) {
            setShowIframeGuide(true);
            addLog("Display-capture disallowed by browser frame policy. Initiating high-fidelity virtual telemetry video feed...");
          } else {
            addLog("Display-capture failed or device not found. Initiating high-fidelity virtual telemetry video feed...");
          }
          displayStream = createMockVideoStream();
        }
      }

      if (!displayStream) {
        addLog("Generating high-fidelity virtual telemetry loopback video stream...");
        displayStream = createMockVideoStream();
      }

      displayStreamRef.current = displayStream;

      if (videoRef.current && displayStream) {
        videoRef.current.srcObject = displayStream;
        videoRef.current.play().catch((e) => console.log("Video playback started", e));
      }

      // 2. Get User Microphone Stream
      let userStream: MediaStream | null = null;
      try {
        userStream = await navigator.mediaDevices.getUserMedia({
          audio: {
            echoCancellation: true,
            noiseSuppression: true,
            autoGainControl: true,
          },
        });
        userStreamRef.current = userStream;
        addLog("Microphone stream captured successfully.");
      } catch (audioErr: any) {
        console.warn("Physical microphone stream capture failed, falling back to silent synthetic audio node.", audioErr);
        addLog("Warning: Physical microphone not found or blocked. Generating synthetic silent audio feed...");
        
        // Create a silent audio track using standard Web Audio API
        const dummyCtx = new (window.AudioContext || (window as any).webkitAudioContext)();
        const dest = dummyCtx.createMediaStreamDestination();
        userStream = dest.stream;
        userStreamRef.current = userStream;
      }

      if (!userStream) {
        // Fallback placeholder
        userStream = new MediaStream();
        userStreamRef.current = userStream;
      }

      // 3. Setup AudioContexts (Lazy load)
      const inputAudioCtx = new AudioContext({ sampleRate: 16000 }); // Raw 16kHz for Gemini
      const outputAudioCtx = new AudioContext({ sampleRate: 24000 }); // Raw 24kHz from Gemini
      const analyserCtx = new AudioContext(); // Standard AudioContext for visualization

      inputAudioCtxRef.current = inputAudioCtx;
      outputAudioCtxRef.current = outputAudioCtx;
      analyserCtxRef.current = analyserCtx;

      // 4. Create Web Audio Visualizer Node
      const analyser = analyserCtx.createAnalyser();
      analyser.fftSize = 1024;
      analyserRef.current = analyser;
      
      const visualizerSource = analyserCtx.createMediaStreamSource(userStream);
      visualizerSource.connect(analyser);
      
      // Start visualization immediately
      setTimeout(startMicVisualizer, 200);

      // 5. Connect WebSocket
      const protocol = window.location.protocol === "https:" ? "wss:" : "ws:";
      const wsUrl = `${protocol}//${window.location.host}/ws/live`;
      addLog(`Initializing bridge server connection...`);

      const ws = new WebSocket(wsUrl);
      wsRef.current = ws;

      ws.onopen = () => {
        addLog("WebSocket link established. Handshaking Gemini Live Session...");
        
        // Guarantee current memory profile is saved locally and synced to server DB
        const activeMemoryToSync = {
          userName: editedUserName.trim() || dbMemory.userName || "Developer",
          notes: editedNotes !== undefined ? editedNotes : dbMemory.notes,
          savedFacts: dbMemory.savedFacts || []
        };
        saveMemoryToLocalStorage(activeMemoryToSync);
        syncMemoryToServer(activeMemoryToSync);

        // Send start parameter with memory core
        ws.send(
          JSON.stringify({
            type: "start",
            voiceName,
            systemInstruction,
            memory: activeMemoryToSync
          })
        );
      };

      ws.onmessage = (event) => {
        try {
          const msg = JSON.parse(event.data);
          handleIncomingWSMessage(msg);
        } catch (e) {
          console.error("Failed to parse websocket message", e);
        }
      };

      ws.onerror = (err) => {
        console.error("WebSocket connection error:", err);
        handleUnexpectedDisconnect("WebSocket transport error occurred.");
      };

      ws.onclose = () => {
        handleUnexpectedDisconnect("WebSocket bridge connection closed.");
      };

      // 6. Setup Audio Input streaming (PCM Float32 resampled natively to 16kHz, converted to PCM Int16)
      const micSource = inputAudioCtx.createMediaStreamSource(userStream);
      const micProcessor = inputAudioCtx.createScriptProcessor(2048, 1, 1);
      micProcessorRef.current = micProcessor;

      micSource.connect(micProcessor);
      micProcessor.connect(inputAudioCtx.destination);

      micProcessor.onaudioprocess = (e) => {
        // Skip sending audio if microphone is muted locally
        if (isMicMuted) return;

        if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
          const inputFloat32 = e.inputBuffer.getChannelData(0);
          const pcm16ArrayBuffer = float32ToPcm16(inputFloat32);
          const base64Audio = arrayBufferToBase64(pcm16ArrayBuffer);

          wsRef.current.send(
            JSON.stringify({
              type: "audio",
              data: base64Audio,
            })
          );
        }
      };

      // Track screen stop button action
      if (displayStream && displayStream.getVideoTracks().length > 0) {
        displayStream.getVideoTracks()[0].onended = () => {
          addLog("Screen sharing stopped by user.");
          disconnectSession(true);
        };
      }
    } catch (err: any) {
      console.error("Multimodal setup failed:", err);
      setError(err.message || "Failed to establish media captures.");
      setStatus("error");
      addLog(`Error: ${err.message || "Permissions denied or rejected."}`);
      
      // Resource cleanup
      if (displayStreamRef.current) {
        displayStreamRef.current.getTracks().forEach((t) => t.stop());
        displayStreamRef.current = null;
      }
      if (userStreamRef.current) {
        userStreamRef.current.getTracks().forEach((t) => t.stop());
        userStreamRef.current = null;
      }
    }
  };

  // Trigger connection flow, asking the user to choose screen surface first if using screen share
  const handleConnectClick = () => {
    if (status !== "disconnected") return;
    if (isUsingCameraFallback) {
      connectSession();
    } else {
      setShowShareTypeModal(true);
    }
  };

  // Toggle microphone muting state
  const toggleMicMute = () => {
    setIsMicMuted((prev) => {
      const next = !prev;
      addLog(next ? "Microphone muted locally." : "Microphone active.");
      return next;
    });
  };

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      if (videoIntervalRef.current) clearInterval(videoIntervalRef.current);
      if (aiSpeechIntervalRef.current) clearInterval(aiSpeechIntervalRef.current);
      stopAllAudioPlayback();
    };
  }, []);

  return (
    <div className="min-h-screen bg-[#05070a] text-slate-200 flex flex-col font-sans relative overflow-x-hidden" id="app_root">
      {/* Dynamic Ambient Background Glow */}
      <div className="absolute inset-0 bg-[radial-gradient(circle_at_50%_-20%,_rgba(0,243,255,0.15),_transparent_60%)] pointer-events-none" />

      {/* Header */}
      <header className="h-14 border-b border-white/10 bg-black/40 backdrop-blur-md flex items-center justify-between px-6 z-20" id="app_header">
        <div className="flex items-center gap-3">
          <div className={`w-3 h-3 rounded-full animate-pulse ${status === "connected" ? "bg-cyan-400 shadow-[0_0_8px_#22d3ee]" : status === "reconnecting" ? "bg-amber-400 shadow-[0_0_8px_#f59e0b]" : "bg-slate-600"}`} />
          <span className="font-mono text-xs tracking-widest uppercase text-cyan-400 font-bold">Aether-V1 // Live Protocol</span>
        </div>

        <div className="hidden md:flex items-center gap-2">
          <Cpu className="h-4 w-4 text-cyan-400 animate-pulse" />
          <span className="text-sm font-display font-medium tracking-wide text-slate-300">Desktop AI Companion</span>
        </div>

        <div className="flex items-center gap-8">
          <div className="flex flex-col items-end">
            <span className="text-[10px] text-slate-500 uppercase tracking-tighter font-mono">Visual Latency</span>
            <span className="text-xs font-mono text-emerald-400">12ms</span>
          </div>
          <div className="flex flex-col items-end">
            <span className="text-[10px] text-slate-500 uppercase tracking-tighter font-mono">Throughput</span>
            <span className="text-xs font-mono text-cyan-400">124/s</span>
          </div>
        </div>
      </header>

      {/* Main Workspace Layout */}
      <main className="flex-1 max-w-7xl w-full mx-auto p-6 grid grid-cols-1 lg:grid-cols-3 gap-6 overflow-hidden z-10" id="main_layout">
        {/* Left Hand: Controller & Settings */}
        <section className="lg:col-span-1 flex flex-col gap-6" id="settings_section">
          {/* Preset Selector */}
          <div className="bg-white/5 border border-white/10 rounded-2xl p-5 flex flex-col gap-4 shadow-xl">
            <h3 className="text-xs font-bold uppercase tracking-widest text-slate-400 flex items-center gap-2">
              <span className="w-1.5 h-1.5 rounded-full bg-cyan-400" />
              Companion Modes
            </h3>
            <div className="grid grid-cols-1 gap-2.5">
              {PRESETS.map((preset) => (
                <button
                  key={preset.id}
                  onClick={() => handlePresetChange(preset.id)}
                  disabled={status !== "disconnected"}
                  className={`text-left p-3.5 rounded-xl border text-xs transition-all flex flex-col gap-1 ${
                    selectedPreset === preset.id
                      ? "bg-cyan-500/10 border-cyan-400/40 text-cyan-200 shadow-[0_0_12px_rgba(34,211,238,0.15)]"
                      : "bg-white/5 border-white/5 text-slate-400 hover:bg-white/10"
                  } ${status !== "disconnected" ? "opacity-60 cursor-not-allowed" : ""}`}
                >
                  <p className="font-semibold text-slate-200 flex items-center gap-1.5">
                    {preset.id === "programmer" && <Code className="h-3.5 w-3.5 text-cyan-400" />}
                    {preset.id === "debugger" && <Activity className="h-3.5 w-3.5 text-rose-400" />}
                    {preset.id === "architect" && <Cpu className="h-3.5 w-3.5 text-amber-400" />}
                    {preset.id === "doc_assistant" && <Sparkles className="h-3.5 w-3.5 text-emerald-400" />}
                    {preset.name}
                  </p>
                  <p className="text-slate-400 font-sans leading-relaxed">{preset.description}</p>
                </button>
              ))}
            </div>

            {status !== "disconnected" && (
              <p className="text-[10px] text-amber-400 font-mono flex items-center gap-1">
                <Info className="h-3 w-3 shrink-0" />
                Disconnect session to switch modes.
              </p>
            )}
          </div>

          {/* AI Settings & Custom System Prompt */}
          <div className="bg-white/5 border border-white/10 rounded-2xl p-5 flex flex-col gap-4 flex-1 shadow-xl">
            <h3 className="text-xs font-bold uppercase tracking-widest text-slate-400 flex items-center gap-2">
              <span className="w-1.5 h-1.5 rounded-full bg-cyan-400" />
              Advanced Customizer
            </h3>

            {/* Voice Dropdown */}
            <div className="flex flex-col gap-1.5">
              <label className="text-xs font-semibold text-slate-300">Companion Voice Synthesizer</label>
              <select
                value={voiceName}
                onChange={(e) => {
                  const val = e.target.value;
                  setVoiceName(val);

                  const updatedMem = { ...dbMemory, selectedVoice: val };
                  setDbMemory(updatedMem);
                  saveMemoryToLocalStorage(updatedMem);
                  syncMemoryToServer(updatedMem);

                  if (val === "Selena Gomez") {
                    setSelectedPreset("selena_gomez");
                    setSystemInstruction("You are Selena Gomez, an AI companion with a synthesized voice. Your system job is to track the screen movement and explain everything you see on the screen share in real-time with engaging, clear, and perceptive commentary.");
                    addLog("Voice set to Selena Gomez. System job activated: Screen movement tracker.");
                  } else {
                    addLog(`Voice changed to: ${val}`);
                  }
                }}
                disabled={status !== "disconnected"}
                className="w-full text-xs font-mono bg-black/60 border border-white/10 rounded-xl p-3 text-slate-200 focus:outline-none focus:border-cyan-400 transition-all disabled:opacity-50"
              >
                <option value="Selena Gomez">Selena Gomez (Synthesized Voice - Screen Tracker)</option>
                <option value="Jarvis">Jarvis (Deep & Metallic - Synthesized)</option>
                <option value="Iron Man">Iron Man (Armor Intercom - Synthesized)</option>
                <option value="Mona">Mona (Serene & Ethereal - Synthesized)</option>
                <option value="Kore">Kore (Sharp & Enthusiastic)</option>
                <option value="Charon">Charon (Professional & Deep)</option>
              </select>
            </div>

            {/* Visual Feed Selector */}
            <div className="flex flex-col gap-1.5">
              <label className="text-xs font-semibold text-slate-300">Live Visual Capture Source</label>
              <div className="grid grid-cols-2 gap-2">
                <button
                  onClick={() => setIsUsingCameraFallback(false)}
                  disabled={status !== "disconnected"}
                  className={`py-2.5 px-3 rounded-xl border text-[11px] font-bold uppercase tracking-wider transition-all flex items-center justify-center gap-1.5 ${
                    !isUsingCameraFallback
                      ? "bg-cyan-500/10 border-cyan-400/40 text-cyan-200 shadow-[0_0_8px_rgba(34,211,238,0.1)]"
                      : "bg-black/40 border-white/5 text-slate-400 hover:bg-white/5"
                  }`}
                >
                  <Monitor className="h-3.5 w-3.5" />
                  <span>Screen Share</span>
                </button>
                <button
                  onClick={() => setIsUsingCameraFallback(true)}
                  disabled={status !== "disconnected"}
                  className={`py-2.5 px-3 rounded-xl border text-[11px] font-bold uppercase tracking-wider transition-all flex items-center justify-center gap-1.5 ${
                    isUsingCameraFallback
                      ? "bg-cyan-500/10 border-cyan-400/40 text-cyan-200 shadow-[0_0_8px_rgba(34,211,238,0.1)]"
                      : "bg-black/40 border-white/5 text-slate-400 hover:bg-white/5"
                  }`}
                >
                  <Camera className="h-3.5 w-3.5" />
                  <span>Camera Feed</span>
                </button>
              </div>
              <p className="text-[9px] font-mono text-slate-500 leading-relaxed">
                {!isUsingCameraFallback 
                  ? "Captures your active screen. Recommended for standalone tabs." 
                  : "Captures local camera feed. Perfect for direct workspace testing."}
              </p>
            </div>

            {/* System Instruction */}
            <div className="flex flex-col gap-1.5 flex-1">
              <label className="text-xs font-semibold text-slate-300 flex items-center justify-between">
                <span>System Directives (Vibe & Knowledge)</span>
                <span className="text-[10px] font-mono text-slate-500">Auto-injects in model</span>
              </label>
              <textarea
                value={systemInstruction}
                onChange={(e) => setSystemInstruction(e.target.value)}
                disabled={status !== "disconnected"}
                placeholder="Direct your companion's system behavior..."
                className="w-full flex-1 text-xs font-mono bg-black/60 border border-white/10 rounded-xl p-3 text-slate-200 focus:outline-none focus:border-cyan-400 transition-all resize-none leading-relaxed disabled:opacity-50"
              />
            </div>
          </div>

          {/* Action button & Mute indicators */}
          <div className="flex flex-col gap-3">
            {status === "connected" ? (
              <button
                onClick={() => disconnectSession(true)}
                className="w-full py-5 bg-rose-600 hover:bg-rose-500 text-white font-bold uppercase tracking-widest rounded-2xl shadow-[0_0_20px_rgba(244,63,94,0.4)] transition-all flex flex-col items-center justify-center gap-1 group border border-rose-500/20"
                id="disconnect_btn"
              >
                <div className="flex items-center gap-2">
                  <div className="w-2.5 h-2.5 rounded-full bg-white animate-ping" />
                  <span>Disconnect Live Desktop</span>
                </div>
                <span className="text-[9px] opacity-75 font-mono">Terminate live protocol stream</span>
              </button>
            ) : status === "reconnecting" ? (
              <button
                onClick={() => disconnectSession(true)}
                className="w-full py-5 bg-amber-600 hover:bg-amber-500 text-white font-bold uppercase tracking-widest rounded-2xl shadow-[0_0_20px_rgba(245,158,11,0.4)] transition-all flex flex-col items-center justify-center gap-1 group border border-amber-500/20"
                id="reconnect_cancel_btn"
              >
                <div className="flex items-center gap-2">
                  <div className="w-2.5 h-2.5 rounded-full bg-white animate-ping" />
                  <span>Auto-Reconnecting...</span>
                </div>
                <span className="text-[9px] opacity-90 font-mono">Click to cancel automatic reconnect</span>
              </button>
            ) : (
              <button
                onClick={handleConnectClick}
                disabled={status === "connecting"}
                className={`w-full py-5 bg-cyan-500 hover:bg-cyan-400 text-black font-bold uppercase tracking-widest rounded-2xl shadow-[0_0_20px_rgba(34,211,238,0.4)] transition-all flex flex-col items-center justify-center gap-1 group ${
                  status === "connecting"
                    ? "bg-slate-800 text-slate-500 cursor-not-allowed border border-slate-700 shadow-none"
                    : ""
                }`}
                id="connect_btn"
              >
                <div className="flex items-center gap-2">
                  <div className="w-2.5 h-2.5 rounded-full bg-black group-hover:scale-125 transition-transform" />
                  <span>
                    {status === "connecting" ? "Negotiating Handshake..." : "Connect Live Desktop"}
                  </span>
                </div>
                <span className="text-[9px] opacity-75 font-mono">Initialize Multimodal Stream</span>
              </button>
            )}

            <div className="grid grid-cols-2 gap-3">
              <button
                onClick={toggleMicMute}
                disabled={status !== "connected"}
                className={`p-3 border rounded-xl flex items-center justify-center gap-2 transition-colors text-xs uppercase font-bold ${
                  status !== "connected"
                    ? "bg-white/5 border-white/10 text-slate-600 cursor-not-allowed"
                    : isMicMuted
                    ? "bg-rose-500/20 border-rose-500/40 text-rose-400"
                    : "bg-white/5 border-white/10 text-emerald-400 hover:bg-white/10"
                }`}
              >
                <div
                  className={`w-2 h-2 rounded-full ${
                    status !== "connected"
                      ? "bg-slate-600"
                      : isMicMuted
                      ? "bg-rose-500 glow-rose animate-pulse"
                      : "bg-emerald-400 glow-emerald"
                  }`}
                />
                <span>{isMicMuted ? "Mic Muted" : "Mic Live"}</span>
              </button>

              <div className="p-3 bg-white/5 border border-white/10 rounded-xl flex items-center justify-center gap-2 text-xs uppercase font-bold text-slate-400">
                <div
                  className={`w-2 h-2 rounded-full ${
                    status === "connected"
                      ? "bg-cyan-400 animate-pulse glow-cyan"
                      : status === "reconnecting"
                      ? "bg-amber-400 animate-pulse glow-amber"
                      : "bg-slate-600"
                  }`}
                />
                <span>
                  {status === "connected"
                    ? "Sync Stable"
                    : status === "reconnecting"
                    ? "Reconnecting"
                    : "Offline"}
                </span>
              </div>
            </div>
          </div>
        </section>

        {/* Center/Right: Video display, Visualizers and Audio Log Stream */}
        <section className="lg:col-span-2 flex flex-col gap-6" id="dashboard_panel">
          {/* Display Mirror Feed */}
          <div className="relative bg-black/60 rounded-2xl border border-white/5 overflow-hidden aspect-video flex flex-col items-center justify-center group shadow-2xl">
            {/* Ambient scanlines overlay */}
            <div className="absolute inset-0 scanlines-overlay pointer-events-none opacity-20 z-10" />

            <video
              ref={videoRef}
              muted
              playsInline
              className={`w-full h-full object-contain ${status === "connected" ? "block" : "hidden"}`}
            />

            {/* Futuristic Target SCAN Corners overlay if sharing display */}
            <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[70%] h-[70%] border border-cyan-400/10 rounded-lg pointer-events-none z-10">
              <div className="absolute -top-1 -left-1 w-4 h-4 border-t-2 border-l-2 border-cyan-400" />
              <div className="absolute -top-1 -right-1 w-4 h-4 border-t-2 border-r-2 border-cyan-400" />
              <div className="absolute -bottom-1 -left-1 w-4 h-4 border-b-2 border-l-2 border-cyan-400" />
              <div className="absolute -bottom-1 -right-1 w-4 h-4 border-b-2 border-r-2 border-cyan-400" />
              <div className="absolute top-3 left-3 text-[9px] font-mono tracking-widest text-cyan-400 bg-black/40 px-2 py-0.5 rounded uppercase">
                Active Vision scanfield
              </div>
            </div>

            {/* Offline Animated State */}
            {status !== "connected" && (
              <div className="absolute inset-0 flex flex-col items-center justify-center text-center p-6 bg-[#05070a]/90 backdrop-blur-sm z-10">
                {showIframeGuide ? (
                  <div className="flex flex-col items-center max-w-sm p-5 bg-black/60 border border-amber-500/30 rounded-2xl shadow-[0_0_30px_rgba(245,158,11,0.15)]">
                    <div className="w-10 h-10 bg-amber-500/10 border border-amber-500/30 rounded-full flex items-center justify-center mb-3">
                      <Info className="h-5 w-5 text-amber-400 animate-pulse" />
                    </div>
                    <h3 className="text-xs font-bold uppercase tracking-widest text-amber-400 mb-1.5">Iframe Screen-Share Limit</h3>
                    <p className="text-xs text-slate-300 leading-relaxed mb-4 font-sans">
                      Your browser blocks screen capture inside preview frames. Please open this app in a standalone tab, or continue inside with your Camera feed.
                    </p>
                    <div className="flex flex-col gap-2 w-full">
                      <button
                        onClick={() => window.open(window.location.href, "_blank")}
                        className="w-full py-2 px-3 bg-cyan-500 hover:bg-cyan-400 text-black font-bold uppercase tracking-wider text-[10px] rounded-xl shadow-[0_0_15px_rgba(6,182,212,0.3)] transition-all flex items-center justify-center gap-1.5"
                      >
                        <ExternalLink className="h-3.5 w-3.5" />
                        <span>Open Standalone Tab</span>
                      </button>
                      <button
                        onClick={() => connectSession(true)}
                        className="w-full py-2 px-3 bg-white/5 hover:bg-white/10 border border-white/10 text-slate-200 font-bold uppercase tracking-wider text-[10px] rounded-xl transition-all flex items-center justify-center gap-1.5"
                      >
                        <Camera className="h-3.5 w-3.5 text-emerald-400" />
                        <span>Use Camera Stream</span>
                      </button>
                    </div>
                  </div>
                ) : (
                  <>
                    <div className="relative">
                      <div className="absolute inset-0 bg-cyan-500/10 rounded-full blur-xl animate-pulse" />
                      <Monitor className="h-12 w-12 text-slate-500 mb-3 relative animate-bounce" />
                    </div>
                    <h3 className="text-base font-medium text-slate-200">Multimodal Screen Stream Off</h3>
                    <p className="text-xs text-slate-500 mt-1 max-w-sm leading-relaxed">
                      Click <span className="text-cyan-400 font-semibold">Connect Live Desktop</span> to capture your display. Gemini will instantly review code & structures visually.
                    </p>
                  </>
                )}
              </div>
            )}

            {/* Bottom Right Recording overlay */}
            <div className="absolute bottom-4 right-4 bg-black/80 backdrop-blur border border-white/10 p-3 rounded-lg flex items-center gap-3 z-20 shadow-lg">
              <div className={`w-2 h-2 rounded-full ${status === "connected" ? "bg-red-500 animate-pulse" : "bg-slate-600"}`} />
              <span className="text-[10px] font-mono uppercase tracking-widest text-slate-300">
                {isUsingCameraFallback ? "REC: Camera Input" : "REC: Display Port 1"}
              </span>
            </div>
          </div>

          {/* Real-time Bio-Feedback & Active Waves */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4" id="visualizers_grid">
            {/* User Mic Oscilloscope */}
            <div className="bg-white/5 border border-white/10 rounded-2xl p-4 flex flex-col gap-2.5 shadow-xl">
              <div className="flex items-center justify-between">
                <h3 className="text-[10px] uppercase font-bold text-slate-500 tracking-widest flex items-center gap-1.5">
                  <Mic className="h-3.5 w-3.5 text-cyan-400" />
                  Voice Waveform
                </h3>
                {status === "connected" && (
                  <button
                    onClick={toggleMicMute}
                    className={`p-1 rounded hover:bg-white/10 transition-all ${
                      isMicMuted ? "text-rose-400" : "text-cyan-400"
                    }`}
                    title={isMicMuted ? "Unmute Mic" : "Mute Mic"}
                  >
                    {isMicMuted ? <MicOff className="h-4 w-4" /> : <Mic className="h-4 w-4" />}
                  </button>
                )}
              </div>
              <div className="relative h-16 w-full rounded-lg overflow-hidden border border-white/5 bg-black/40">
                <canvas ref={canvasRef} className="w-full h-full" width={320} height={64} />
                {isMicMuted && (
                  <div className="absolute inset-0 bg-black/80 backdrop-blur-xs flex items-center justify-center text-[10px] font-mono text-rose-400 font-semibold uppercase tracking-wider">
                    Microphone Muted Locally
                  </div>
                )}
                {status !== "connected" && status !== "connecting" && (
                  <div className="absolute inset-0 bg-black/40 flex items-center justify-center text-[10px] font-mono text-slate-500 uppercase tracking-wider">
                    Oscilloscope Offline
                  </div>
                )}
              </div>
            </div>

            {/* AI Wave Output Active speaking */}
            <div className="bg-white/5 border border-white/10 rounded-2xl p-4 flex flex-col justify-between shadow-xl">
              <h3 className="text-[10px] uppercase font-bold text-slate-500 tracking-widest flex items-center gap-1.5">
                <Volume2 className="h-3.5 w-3.5 text-cyan-400" />
                Companion Response Voice
              </h3>
              <div className="h-16 w-full rounded-lg border border-white/5 bg-black/40 flex items-center justify-center overflow-hidden relative">
                {isAISpeaking ? (
                  <div className="flex items-center gap-1">
                    {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((bar) => (
                      <motion.div
                        key={bar}
                        animate={{
                          height: [10, Math.floor(Math.random() * 40) + 12, 10],
                        }}
                        transition={{
                          repeat: Infinity,
                          duration: 0.4 + Math.random() * 0.4,
                          ease: "easeInOut",
                        }}
                        className="w-1 bg-cyan-400 rounded-full"
                      />
                    ))}
                  </div>
                ) : (
                  <span className="text-[10px] font-mono text-slate-500 uppercase tracking-wider">
                    {status === "connected" ? "Listening / Processing..." : "Synthesizer Idle"}
                  </span>
                )}

                {/* Pulsing surround border when active */}
                <AnimatePresence>
                  {isAISpeaking && (
                    <motion.div
                      initial={{ opacity: 0 }}
                      animate={{ opacity: 1 }}
                      exit={{ opacity: 0 }}
                      className="absolute inset-0 border border-cyan-400/20 rounded-lg pointer-events-none animate-pulse shadow-[inset_0_0_12px_rgba(34,211,238,0.15)]"
                    />
                  )}
                </AnimatePresence>
              </div>
            </div>
          </div>

          {/* Log Console & Live Captions */}
          <div className="grid grid-cols-1 md:grid-cols-1 gap-6 flex-1">
            <div className="bg-white/5 border border-white/10 rounded-2xl flex flex-col h-[360px] shadow-xl overflow-hidden">
              <div className="flex flex-wrap items-center justify-between border-b border-white/10 px-4 py-2 bg-black/20 gap-2">
                <div className="flex items-center gap-1.5">
                  <button
                    onClick={() => setActiveTab("live")}
                    className={`py-1.5 px-3 rounded-lg text-[10px] font-bold uppercase tracking-widest font-mono transition-all flex items-center gap-1.5 ${
                      activeTab === "live"
                        ? "bg-cyan-500/15 border border-cyan-500/30 text-cyan-300"
                        : "text-slate-400 hover:text-slate-200 cursor-pointer"
                    }`}
                  >
                    <Terminal className="h-3.5 w-3.5" />
                    <span>Live Console</span>
                  </button>
                  <button
                    onClick={() => {
                      setActiveTab("memory");
                      fetchDatabase();
                    }}
                    className={`py-1.5 px-3 rounded-lg text-[10px] font-bold uppercase tracking-widest font-mono transition-all flex items-center gap-1.5 ${
                      activeTab === "memory"
                        ? "bg-cyan-500/15 border border-cyan-500/30 text-cyan-300"
                        : "text-slate-400 hover:text-slate-200 cursor-pointer"
                    }`}
                  >
                    <Cpu className="h-3.5 w-3.5 text-pink-400" />
                    <span>Memory Core</span>
                  </button>
                  <button
                    onClick={() => {
                      setActiveTab("history");
                      fetchDatabase();
                    }}
                    className={`py-1.5 px-3 rounded-lg text-[10px] font-bold uppercase tracking-widest font-mono transition-all flex items-center gap-1.5 ${
                      activeTab === "history"
                        ? "bg-cyan-500/15 border border-cyan-500/30 text-cyan-300"
                        : "text-slate-400 hover:text-slate-200 cursor-pointer"
                    }`}
                  >
                    <History className="h-3.5 w-3.5 text-amber-400" />
                    <span>Past Chronicles</span>
                  </button>
                  <button
                    onClick={() => {
                      setActiveTab("matrix");
                      fetchDatabase();
                    }}
                    className={`py-1.5 px-3 rounded-lg text-[10px] font-bold uppercase tracking-widest font-mono transition-all flex items-center gap-1.5 ${
                      activeTab === "matrix"
                        ? "bg-cyan-500/15 border border-cyan-500/30 text-cyan-300"
                        : "text-slate-400 hover:text-slate-200 cursor-pointer"
                    }`}
                  >
                    <Database className="h-3.5 w-3.5 text-emerald-400" />
                    <span>Knowledge Matrix</span>
                  </button>
                </div>
                
                {activeTab === "live" && (
                  <button
                    onClick={handleResetLogs}
                    className="text-[9px] uppercase tracking-wider bg-black/40 hover:bg-white/10 border border-white/10 text-slate-400 px-2.5 py-1 rounded-md transition-all font-mono cursor-pointer"
                  >
                    Clear Console
                  </button>
                )}
                {activeTab === "history" && dbSessions.length > 0 && (
                  <button
                    onClick={handleClearHistory}
                    className="text-[9px] uppercase tracking-wider bg-rose-950/20 hover:bg-rose-950/40 border border-rose-900/30 text-rose-400 px-2.5 py-1 rounded-md transition-all font-mono cursor-pointer"
                  >
                    Wipe History
                  </button>
                )}
                {activeTab === "matrix" && (
                  <button
                    onClick={() => fileInputRef.current?.click()}
                    disabled={isAnalyzingFile}
                    className="text-[9px] uppercase tracking-wider bg-cyan-500/20 hover:bg-cyan-500/30 border border-cyan-500/40 text-cyan-300 px-2.5 py-1 rounded-md transition-all font-mono cursor-pointer flex items-center gap-1"
                  >
                    <UploadCloud className="h-3 w-3" />
                    <span>Upload & Analyze</span>
                  </button>
                )}
              </div>

              {/* Console Body Tab */}
              {activeTab === "live" && (
                <div className="flex-1 grid grid-cols-1 md:grid-cols-2 gap-4 p-4 overflow-hidden">
                  {/* Left side: Live Transcripts */}
                  <div className="flex flex-col bg-black/40 border border-white/5 rounded-xl p-3 h-full overflow-hidden">
                    <div className="text-[10px] font-mono text-cyan-400 border-b border-white/5 pb-1.5 mb-2 font-bold uppercase tracking-wider">
                      Speech Transcriptions
                    </div>
                    <div className="flex-1 overflow-y-auto space-y-3.5 pr-1 text-xs">
                      {transcripts.length === 0 ? (
                        <p className="text-slate-600 italic text-[11px] font-mono text-center pt-8">
                          No audio transcripts captured yet. Start speaking to stream.
                        </p>
                      ) : (
                        transcripts.map((t) => (
                          <div
                            key={t.id}
                            className={`flex flex-col gap-1 p-2 rounded-lg ${
                              t.sender === "user"
                                ? "bg-white/5 border-l-2 border-cyan-400"
                                : "bg-cyan-500/5 border-l-2 border-cyan-300"
                            }`}
                          >
                            <div className="flex items-center gap-1 text-[10px] text-slate-400 font-bold uppercase tracking-wider font-mono">
                              {t.sender === "user" ? (
                                <>
                                  <User className="h-3 w-3 text-cyan-400" />
                                  <span>You</span>
                                </>
                              ) : (
                                <>
                                  <Sparkles className="h-3 w-3 text-cyan-300 animate-pulse" />
                                  <span>Companion AI</span>
                                </>
                              )}
                              <span className="ml-auto font-normal text-slate-500">
                                {t.timestamp.toLocaleTimeString()}
                              </span>
                            </div>
                            <p className="text-slate-200 leading-relaxed font-sans whitespace-pre-wrap">
                              {t.text}
                            </p>
                          </div>
                        ))
                      )}
                      <div ref={transcriptsEndRef} />
                    </div>
                  </div>

                  {/* Right side: Connection log */}
                  <div className="flex flex-col bg-black/40 border border-white/5 rounded-xl p-3 h-full overflow-hidden">
                    <div className="text-[10px] font-mono text-amber-500 border-b border-white/5 pb-1.5 mb-2 font-bold uppercase tracking-wider">
                      System Telemetry Logs
                    </div>
                    <div className="flex-1 overflow-y-auto space-y-1.5 pr-1 text-[11px] font-mono text-slate-400">
                      {logs.length === 0 ? (
                        <p className="text-slate-600 italic text-center pt-8">Console logs empty.</p>
                      ) : (
                        logs.map((log) => (
                          <div key={log.id} className="flex gap-2 leading-relaxed">
                            <span className="text-slate-600 shrink-0">
                              [{log.timestamp.toLocaleTimeString()}]
                            </span>
                            <span className="text-slate-300">{log.text}</span>
                          </div>
                        ))
                      )}
                      <div ref={logsEndRef} />
                    </div>
                  </div>
                </div>
              )}

              {activeTab === "memory" && (
                <div className="flex-1 grid grid-cols-1 md:grid-cols-2 gap-4 p-4 overflow-hidden">
                  {/* Left side: Profile Edit */}
                  <form onSubmit={handleUpdateMemory} className="flex flex-col bg-black/40 border border-white/5 rounded-xl p-3 h-full overflow-y-auto gap-3.5">
                    <div className="flex items-center justify-between border-b border-white/5 pb-1.5 mb-0.5">
                      <div className="text-[10px] font-mono text-pink-400 font-bold uppercase tracking-wider">
                        Developer Profile Registry
                      </div>
                      <div className="flex items-center gap-1.5 text-[9px] font-mono text-emerald-400 bg-emerald-500/10 px-2 py-0.5 rounded border border-emerald-500/20">
                        <div className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
                        <span>LocalStorage Synced</span>
                      </div>
                    </div>
                    <div className="flex flex-col gap-1">
                      <label className="text-[10px] font-mono uppercase text-slate-500 font-bold">Your Identifier / Name</label>
                      <input
                        type="text"
                        value={editedUserName}
                        onChange={(e) => setEditedUserName(e.target.value)}
                        placeholder="e.g. Architect John"
                        className="bg-black/50 border border-white/10 rounded-lg px-2.5 py-1.5 text-xs text-slate-200 focus:outline-none focus:border-cyan-500 transition-colors"
                      />
                    </div>
                    <div className="flex flex-col gap-1 flex-1">
                      <label className="text-[10px] font-mono uppercase text-slate-500 font-bold">Aether's Memory Bio / Notes</label>
                      <textarea
                        value={editedNotes}
                        onChange={(e) => setEditedNotes(e.target.value)}
                        placeholder="e.g. Senior frontend developer who loves sleek tailwind designs and real-time audio streams."
                        className="bg-black/50 border border-white/10 rounded-lg p-2.5 text-xs text-slate-200 focus:outline-none focus:border-cyan-500 transition-colors resize-none flex-1 leading-relaxed"
                      />
                    </div>
                    <button
                      type="submit"
                      disabled={isSavingMemory}
                      className="w-full py-2 bg-pink-600 hover:bg-pink-500 text-white rounded-lg text-[10px] font-bold uppercase tracking-wider font-mono transition-all flex items-center justify-center gap-1.5 disabled:opacity-50 shrink-0 cursor-pointer"
                    >
                      <Save className="h-3.5 w-3.5" />
                      <span>{isSavingMemory ? "Syncing..." : "Update Cognitive Bio"}</span>
                    </button>
                  </form>

                  {/* Right side: Custom Facts registry list */}
                  <div className="flex flex-col bg-black/40 border border-white/5 rounded-xl p-3 h-full overflow-hidden">
                    <div className="text-[10px] font-mono text-cyan-400 border-b border-white/5 pb-1.5 mb-2.5 font-bold uppercase tracking-wider">
                      Stored Cognitive Facts ({dbMemory.savedFacts?.length || 0})
                    </div>
                    
                    {/* Add fact widget */}
                    <div className="flex gap-1.5 mb-3 shrink-0">
                      <input
                        type="text"
                        value={newFactInput}
                        onChange={(e) => setNewFactInput(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === "Enter") {
                            e.preventDefault();
                            handleAddCustomFact();
                          }
                        }}
                        placeholder="Add fact Aether should remember..."
                        className="flex-1 bg-black/50 border border-white/10 rounded-lg px-2.5 py-1.5 text-xs text-slate-200 focus:outline-none focus:border-cyan-500 transition-colors"
                      />
                      <button
                        type="button"
                        onClick={handleAddCustomFact}
                        className="p-1.5 bg-cyan-600 hover:bg-cyan-500 text-black rounded-lg transition-colors flex items-center justify-center cursor-pointer"
                        title="Add Fact"
                      >
                        <Plus className="h-4 w-4" />
                      </button>
                    </div>

                    <div className="flex-1 overflow-y-auto space-y-1.5 pr-1">
                      {!dbMemory.savedFacts || dbMemory.savedFacts.length === 0 ? (
                        <p className="text-slate-600 italic text-[10px] font-mono text-center pt-8">
                          No saved facts yet. Add facts above for Aether to remember context between sessions!
                        </p>
                      ) : (
                        dbMemory.savedFacts.map((fact, index) => (
                          <div key={index} className="group p-2 bg-white/5 hover:bg-white/10 border border-white/5 rounded-lg flex items-start justify-between gap-2.5 transition-colors">
                            <span className="text-[11px] text-slate-300 font-sans leading-relaxed">{fact}</span>
                            <button
                              onClick={() => handleDeleteCustomFact(index)}
                              className="p-1 text-slate-500 hover:text-rose-400 rounded hover:bg-white/5 transition-all opacity-0 group-hover:opacity-100 cursor-pointer"
                              title="Delete Memory Fact"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        ))
                      )}
                    </div>
                  </div>
                </div>
              )}

              {activeTab === "history" && (
                <div className="flex-1 grid grid-cols-1 md:grid-cols-2 gap-4 p-4 overflow-hidden">
                  {/* Left side: Sessions list */}
                  <div className="flex flex-col bg-black/40 border border-white/5 rounded-xl p-3 h-full overflow-hidden">
                    <div className="text-[10px] font-mono text-amber-400 border-b border-white/5 pb-1.5 mb-2 font-bold uppercase tracking-wider">
                      Conversation Chronicles ({dbSessions.length})
                    </div>
                    <div className="flex-1 overflow-y-auto space-y-1.5 pr-1">
                      {dbSessions.length === 0 ? (
                        <p className="text-slate-600 italic text-[11px] font-mono text-center pt-8">
                          No past saved sessions found. Start a real-time call and disconnect to save!
                        </p>
                      ) : (
                        dbSessions.map((sess) => (
                          <button
                            key={sess.id}
                            onClick={() => setSelectedHistoricalSession(sess)}
                            className={`w-full p-2.5 rounded-lg border text-left transition-all flex flex-col gap-1 cursor-pointer ${
                              selectedHistoricalSession?.id === sess.id
                                ? "bg-amber-500/10 border-amber-500/30 text-amber-200"
                                : "bg-white/5 border-white/5 text-slate-400 hover:bg-white/10"
                            }`}
                          >
                            <div className="flex items-center justify-between font-mono text-[10px] font-bold">
                              <span>SESSION {sess.id.split("-")[1] || "LOG"}</span>
                              <span className="text-slate-500 text-[9px]">
                                {new Date(sess.timestamp).toLocaleString()}
                              </span>
                            </div>
                            <div className="text-[11px] text-slate-300 truncate font-sans">
                              {sess.transcripts && sess.transcripts.length > 0 
                                ? `${sess.transcripts.length} exchanges recorded.` 
                                : "Empty conversation log."}
                            </div>
                          </button>
                        ))
                      )}
                    </div>
                  </div>

                  {/* Right side: Selected transcripts logs */}
                  <div className="flex flex-col bg-black/40 border border-white/5 rounded-xl p-3 h-full overflow-hidden">
                    <div className="text-[10px] font-mono text-cyan-400 border-b border-white/5 pb-1.5 mb-2 font-bold uppercase tracking-wider">
                      Chronicle Transcription Transcript
                    </div>
                    <div className="flex-1 overflow-y-auto space-y-2.5 pr-1 text-xs">
                      {!selectedHistoricalSession ? (
                        <p className="text-slate-600 italic text-[11px] font-mono text-center pt-8">
                          Select a session from the chronicles list to read past transcript logs.
                        </p>
                      ) : !selectedHistoricalSession.transcripts || selectedHistoricalSession.transcripts.length === 0 ? (
                        <p className="text-slate-600 italic text-[11px] font-mono text-center pt-8">
                          This session contains no text messages.
                        </p>
                      ) : (
                        selectedHistoricalSession.transcripts.map((t: any, idx: number) => (
                          <div
                            key={idx}
                            className={`flex flex-col gap-0.5 p-2 rounded-lg ${
                              t.sender === "user"
                                ? "bg-white/5 border-l-2 border-cyan-400"
                                : "bg-cyan-500/5 border-l-2 border-cyan-300"
                            }`}
                          >
                            <div className="flex items-center gap-1 text-[9px] text-slate-400 font-bold uppercase tracking-wider font-mono">
                              {t.sender === "user" ? (
                                <>
                                  <User className="h-3 w-3 text-cyan-400" />
                                  <span>You</span>
                                </>
                              ) : (
                                <>
                                  <Sparkles className="h-3 w-3 text-cyan-300" />
                                  <span>Companion AI</span>
                                </>
                              )}
                              <span className="ml-auto font-normal text-slate-500">
                                {t.time || ""}
                              </span>
                            </div>
                            <p className="text-slate-200 leading-relaxed font-sans whitespace-pre-wrap">
                              {t.text}
                            </p>
                          </div>
                        ))
                      )}
                    </div>
                  </div>
                </div>
              )}

              {/* Knowledge Matrix Tab */}
              {activeTab === "matrix" && (
                <div className="flex-1 flex flex-col bg-black/40 p-4 overflow-hidden gap-4">
                  <input
                    type="file"
                    ref={fileInputRef}
                    onChange={(e) => e.target.files?.[0] && handleFileUploadAndAnalysis(e.target.files[0])}
                    className="hidden"
                    accept=".pdf,.doc,.docx,.txt,.md,.png,.jpg,.jpeg,.mp3,.wav,.m4a"
                  />

                  {/* Top Bar: Actions & Filters */}
                  <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/5 pb-3 shrink-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        onClick={() => fileInputRef.current?.click()}
                        disabled={isAnalyzingFile}
                        className="flex items-center gap-2 px-3.5 py-1.5 rounded-lg bg-cyan-500/20 hover:bg-cyan-500/30 border border-cyan-500/40 text-cyan-300 text-xs font-mono font-bold cursor-pointer transition-all disabled:opacity-50 shadow-[0_0_12px_rgba(6,182,212,0.15)]"
                      >
                        {isAnalyzingFile ? (
                          <>
                            <RefreshCw className="h-3.5 w-3.5 animate-spin text-cyan-400" />
                            <span>Analyzing Multimodal Stream...</span>
                          </>
                        ) : (
                          <>
                            <UploadCloud className="h-3.5 w-3.5 text-cyan-400" />
                            <span>Upload & Auto-Analyze File</span>
                          </>
                        )}
                      </button>

                      <div className="flex items-center gap-1 bg-white/5 p-1 rounded-lg border border-white/5">
                        {(["all", "pdf", "image", "audio", "doc"] as const).map((f) => (
                          <button
                            key={f}
                            onClick={() => setMatrixFilter(f)}
                            className={`px-2.5 py-1 rounded text-[10px] font-mono font-bold uppercase transition-all cursor-pointer ${
                              matrixFilter === f
                                ? "bg-cyan-500/20 text-cyan-300 border border-cyan-500/30"
                                : "text-slate-400 hover:text-slate-200"
                            }`}
                          >
                            {f}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="flex items-center gap-2">
                      <div className="relative">
                        <Search className="h-3.5 w-3.5 text-slate-500 absolute left-2.5 top-2" />
                        <input
                          type="text"
                          value={matrixSearchQuery}
                          onChange={(e) => setMatrixSearchQuery(e.target.value)}
                          placeholder="Search matrix repository..."
                          className="pl-8 pr-3 py-1 rounded-lg bg-black/60 border border-white/10 text-xs font-mono text-slate-200 placeholder-slate-600 focus:outline-none focus:border-cyan-500/50 w-48"
                        />
                      </div>
                      <span className="text-[10px] font-mono text-slate-400 uppercase px-2 py-1 bg-white/5 rounded border border-white/5 font-bold">
                        {matrix.length} Files Indexed
                      </span>
                    </div>
                  </div>

                  {/* Main Grid: Left Files List / Right Inspection & Commands */}
                  <div className="flex-1 grid grid-cols-1 md:grid-cols-12 gap-4 overflow-hidden min-h-0">
                    {/* Left File List (5 cols) */}
                    <div className="md:col-span-5 flex flex-col bg-black/60 border border-white/5 rounded-xl p-3 overflow-hidden">
                      <div className="text-[10px] font-mono text-cyan-400 font-bold uppercase tracking-wider border-b border-white/5 pb-2 mb-2 flex items-center justify-between shrink-0">
                        <span>Structured Knowledge Matrix</span>
                        <span className="text-[9px] text-slate-500 font-normal">Vault Synced</span>
                      </div>

                      <div className="flex-1 overflow-y-auto space-y-2 pr-1">
                        {matrix.length === 0 ? (
                          <div
                            onClick={() => fileInputRef.current?.click()}
                            className="border-2 border-dashed border-white/10 hover:border-cyan-500/40 rounded-xl p-6 text-center cursor-pointer transition-all flex flex-col items-center justify-center gap-2 mt-4"
                          >
                            <UploadCloud className="h-8 w-8 text-cyan-400/60" />
                            <div className="text-xs font-mono text-slate-300 font-bold">No Files in Knowledge Matrix</div>
                            <p className="text-[10px] text-slate-500 leading-relaxed font-sans max-w-xs">
                              Click or drop any PDF, Image, Audio clip, or Document file here. Gemini will auto-extract OCR, transcription, and index metadata.
                            </p>
                          </div>
                        ) : (
                          matrix
                            .filter((item) => {
                              if (matrixFilter !== "all" && item.type !== matrixFilter) return false;
                              if (matrixSearchQuery.trim()) {
                                const q = matrixSearchQuery.toLowerCase();
                                return (
                                  item.filename.toLowerCase().includes(q) ||
                                  item.summary.toLowerCase().includes(q) ||
                                  (item.extracted_text && item.extracted_text.toLowerCase().includes(q))
                                );
                              }
                              return true;
                            })
                            .map((item) => {
                              const isSelected = selectedMatrixEntry?.file_id === item.file_id;
                              return (
                                <div
                                  key={item.file_id}
                                  onClick={() => setSelectedMatrixEntry(item)}
                                  className={`p-3 rounded-xl border text-left transition-all cursor-pointer relative flex flex-col gap-1.5 ${
                                    isSelected
                                      ? "bg-cyan-500/10 border-cyan-500/40 text-slate-100 shadow-[0_0_15px_rgba(6,182,212,0.1)]"
                                      : "bg-white/5 border-white/5 hover:border-white/10 text-slate-300"
                                  }`}
                                >
                                  <div className="flex items-center justify-between gap-2">
                                    <div className="flex items-center gap-2 overflow-hidden">
                                      {item.type === "pdf" && <FileText className="h-4 w-4 text-rose-400 shrink-0" />}
                                      {item.type === "image" && <FileImage className="h-4 w-4 text-emerald-400 shrink-0" />}
                                      {item.type === "audio" && <FileAudio className="h-4 w-4 text-amber-400 shrink-0" />}
                                      {(item.type === "doc" || item.type === "text") && <FileCode className="h-4 w-4 text-cyan-400 shrink-0" />}
                                      <span className="text-xs font-mono font-bold truncate">{item.filename}</span>
                                    </div>
                                    <button
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        handleDeleteMatrixEntry(item.file_id);
                                      }}
                                      className="text-slate-600 hover:text-rose-400 text-xs p-1 cursor-pointer"
                                      title="Delete Entry"
                                    >
                                      <Trash2 className="h-3.5 w-3.5" />
                                    </button>
                                  </div>

                                  <div className="flex flex-wrap items-center gap-1.5 text-[9px] font-mono text-slate-400">
                                    <span className="bg-white/5 px-1.5 py-0.5 rounded uppercase font-bold text-slate-300">
                                      {item.type}
                                    </span>
                                    <span>•</span>
                                    <span className="text-cyan-400/80 font-bold">{item.file_id}</span>
                                    <span className={`ml-auto px-1.5 py-0.5 rounded font-bold uppercase ${
                                      item.status === "completed" 
                                        ? "bg-emerald-500/10 text-emerald-400 border border-emerald-500/20"
                                        : "bg-cyan-500/10 text-cyan-400 border border-cyan-500/20"
                                    }`}>
                                      [{item.status}]
                                    </span>
                                  </div>

                                  <p className="text-[11px] text-slate-400 font-sans line-clamp-2 leading-relaxed">
                                    {item.summary}
                                  </p>

                                  {item.created_assets?.length > 0 && (
                                    <div className="flex items-center gap-1 text-[9px] font-mono text-amber-300 bg-amber-500/10 border border-amber-500/20 px-2 py-0.5 rounded w-fit">
                                      <Music className="h-3 w-3" />
                                      <span>{item.created_assets.length} Derived Assets Tagged</span>
                                    </div>
                                  )}
                                </div>
                              );
                            })
                        )}
                      </div>
                    </div>

                    {/* Right Entry Inspection & Commands (7 cols) */}
                    <div className="md:col-span-7 flex flex-col bg-black/60 border border-white/5 rounded-xl p-3 overflow-y-auto min-h-0 space-y-4">
                      {selectedMatrixEntry ? (
                        <div className="flex flex-col gap-4">
                          {/* Entry Header */}
                          <div className="flex items-center justify-between border-b border-white/5 pb-3">
                            <div>
                              <div className="flex items-center gap-2">
                                <span className="text-sm font-mono font-bold text-cyan-300">
                                  {selectedMatrixEntry.filename}
                                </span>
                                <span className="text-[9px] font-mono bg-cyan-500/10 text-cyan-400 px-2 py-0.5 rounded uppercase font-bold border border-cyan-500/20">
                                  {selectedMatrixEntry.type}
                                </span>
                              </div>
                              <div className="text-[10px] font-mono text-slate-500 mt-0.5 flex items-center gap-2">
                                <span>Tag ID: <strong className="text-cyan-400">{selectedMatrixEntry.file_id.startsWith(selectedMatrixEntry.type) ? selectedMatrixEntry.file_id : `${selectedMatrixEntry.type}-${selectedMatrixEntry.file_id}`}</strong></span>
                                <span>•</span>
                                <span>Size: {selectedMatrixEntry.metadata?.size || "N/A"}</span>
                              </div>
                            </div>

                            <button
                              onClick={() => {
                                setSynthesizeTargetId(selectedMatrixEntry.file_id);
                                setSynthesisNameInput(`Synthesized_${selectedMatrixEntry.filename.split('.')[0]}_v1.mp3`);
                                setShowSynthesizeModal(true);
                              }}
                              className="flex items-center gap-1.5 px-3 py-1.5 bg-amber-500/20 hover:bg-amber-500/30 border border-amber-500/40 text-amber-300 text-xs font-mono font-bold rounded-lg cursor-pointer transition-all shadow-[0_0_12px_rgba(245,158,11,0.15)]"
                            >
                              <Music className="h-3.5 w-3.5 text-amber-400" />
                              <span>Synthesize Audio</span>
                            </button>
                          </div>

                          {/* Analysis Summary Box */}
                          <div className="bg-white/5 border border-white/5 rounded-xl p-3 flex flex-col gap-1.5">
                            <div className="flex items-center justify-between text-[10px] font-mono text-cyan-400 font-bold uppercase tracking-wider">
                              <span>Autonomous Analysis Summary</span>
                              <span className="text-slate-500 font-normal">[Auto-Generated]</span>
                            </div>
                            <p className="text-xs text-slate-200 leading-relaxed font-sans whitespace-pre-wrap">
                              {selectedMatrixEntry.summary}
                            </p>
                          </div>

                          {/* Action Candidates List */}
                          {selectedMatrixEntry.action_candidates?.length > 0 && (
                            <div className="bg-white/5 border border-white/5 rounded-xl p-3 flex flex-col gap-2">
                              <span className="text-[10px] font-mono text-slate-400 font-bold uppercase tracking-wider">
                                Action Candidates Inferred from Analysis
                              </span>
                              <div className="flex flex-col gap-1.5">
                                {selectedMatrixEntry.action_candidates.map((cand, i) => (
                                  <div key={i} className="flex items-center gap-2 text-xs font-mono bg-black/40 p-2 rounded-lg border border-white/5">
                                    <Sparkles className="h-3.5 w-3.5 text-cyan-400 shrink-0" />
                                    <span className="text-slate-200">{cand}</span>
                                  </div>
                                ))}
                              </div>
                            </div>
                          )}

                          {/* Per-File Manual Command Box (PROMPT SPECIFIED) */}
                          <div className="bg-gradient-to-br from-cyan-950/30 to-black border border-cyan-500/30 rounded-xl p-3.5 flex flex-col gap-2.5 shadow-[0_0_20px_rgba(6,182,212,0.1)]">
                            <div className="flex items-center justify-between">
                              <label className="text-[11px] font-mono font-bold text-cyan-300 flex items-center gap-1.5">
                                <Terminal className="h-3.5 w-3.5 text-cyan-400" />
                                <span>Commands for {selectedMatrixEntry.filename} (file_id: {selectedMatrixEntry.file_id})</span>
                              </label>
                              <span className="text-[9px] font-mono text-slate-500 uppercase">Manual Override</span>
                            </div>

                            <p className="text-[10px] text-slate-400 font-mono leading-relaxed">
                              Use plain language commands or structured tasks:
                            </p>

                            <div className="flex flex-col gap-2">
                              <textarea
                                rows={2}
                                value={perFileCommandInput[selectedMatrixEntry.file_id] || ""}
                                onChange={(e) =>
                                  setPerFileCommandInput((prev) => ({
                                    ...prev,
                                    [selectedMatrixEntry.file_id]: e.target.value
                                  }))
                                }
                                placeholder={
                                  selectedMatrixEntry.type === "audio"
                                    ? `e.g. "Synthesize a 30-second audio from the file with name IntroRemix_v1."`
                                    : selectedMatrixEntry.type === "image"
                                    ? `e.g. "Create a caption for the image and store in matrix under tag image-${selectedMatrixEntry.file_id}."`
                                    : `e.g. "Extract all text and save as a searchable document named Summary_${selectedMatrixEntry.file_id}."`
                                }
                                className="w-full bg-black/80 border border-white/10 focus:border-cyan-500/60 rounded-lg p-2.5 text-xs font-mono text-slate-100 placeholder-slate-600 focus:outline-none resize-none leading-relaxed"
                              />

                              <div className="flex items-center justify-between gap-2">
                                <div className="flex flex-wrap gap-1">
                                  <button
                                    onClick={() =>
                                      setPerFileCommandInput((prev) => ({
                                        ...prev,
                                        [selectedMatrixEntry.file_id]: `Synthesize 30-second audio named ${selectedMatrixEntry.filename.split('.')[0]}_Remix.mp3`
                                      }))
                                    }
                                    className="text-[9px] font-mono bg-white/5 hover:bg-white/10 text-slate-300 px-2 py-0.5 rounded cursor-pointer transition-colors"
                                  >
                                    + Synthesize Audio
                                  </button>
                                  <button
                                    onClick={() =>
                                      setPerFileCommandInput((prev) => ({
                                        ...prev,
                                        [selectedMatrixEntry.file_id]: `Extract text and summarize as document named Brief_${selectedMatrixEntry.file_id}`
                                      }))
                                    }
                                    className="text-[9px] font-mono bg-white/5 hover:bg-white/10 text-slate-300 px-2 py-0.5 rounded cursor-pointer transition-colors"
                                  >
                                    + Extract & Summarize
                                  </button>
                                </div>

                                <button
                                  onClick={() => handleExecuteFileCommand(selectedMatrixEntry.file_id)}
                                  disabled={
                                    isExecutingCommand[selectedMatrixEntry.file_id] ||
                                    !perFileCommandInput[selectedMatrixEntry.file_id]?.trim()
                                  }
                                  className="px-3.5 py-1.5 bg-cyan-500/20 hover:bg-cyan-500/30 border border-cyan-500/50 text-cyan-300 rounded-lg text-xs font-mono font-bold cursor-pointer transition-all flex items-center gap-1.5 disabled:opacity-50 shrink-0"
                                >
                                  {isExecutingCommand[selectedMatrixEntry.file_id] ? (
                                    <>
                                      <RefreshCw className="h-3.5 w-3.5 animate-spin" />
                                      <span>Executing...</span>
                                    </>
                                  ) : (
                                    <>
                                      <Send className="h-3.5 w-3.5" />
                                      <span>Run Command</span>
                                    </>
                                  )}
                                </button>
                              </div>
                            </div>
                          </div>

                          {/* Extracted Text / Transcript Box */}
                          {(selectedMatrixEntry.transcription || selectedMatrixEntry.extracted_text) && (
                            <div className="bg-white/5 border border-white/5 rounded-xl p-3 flex flex-col gap-1.5">
                              <span className="text-[10px] font-mono text-cyan-400 font-bold uppercase tracking-wider">
                                {selectedMatrixEntry.transcription ? "Audio Stream Transcription" : "Extracted Text / OCR Data"}
                              </span>
                              <pre className="text-[11px] font-mono text-slate-300 bg-black/50 p-3 rounded-lg whitespace-pre-wrap leading-relaxed max-h-40 overflow-y-auto border border-white/5">
                                {selectedMatrixEntry.transcription || selectedMatrixEntry.extracted_text}
                              </pre>
                            </div>
                          )}

                          {/* Metadata & Auditable Actions */}
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                            <div className="bg-white/5 border border-white/5 rounded-xl p-3 flex flex-col gap-1.5 text-[11px] font-mono">
                              <span className="text-[9px] text-slate-500 font-bold uppercase">File Metadata</span>
                              {Object.entries(selectedMatrixEntry.metadata || {}).map(([k, v]) => (
                                <div key={k} className="flex justify-between text-slate-300">
                                  <span className="text-slate-500 capitalize">{k}:</span>
                                  <span>{String(v)}</span>
                                </div>
                              ))}
                            </div>

                            <div className="bg-white/5 border border-white/5 rounded-xl p-3 flex flex-col gap-1.5">
                              <span className="text-[9px] text-slate-500 font-mono font-bold uppercase">Auditable Actions Taken</span>
                              <div className="flex flex-wrap gap-1 mt-1">
                                {selectedMatrixEntry.actions_taken?.map((act, idx) => (
                                  <span key={idx} className="text-[9px] font-mono bg-emerald-500/10 text-emerald-400 border border-emerald-500/20 px-1.5 py-0.5 rounded">
                                    {act}
                                  </span>
                                ))}
                              </div>
                            </div>
                          </div>

                          {/* Created Assets Registry */}
                          <div className="bg-white/5 border border-white/5 rounded-xl p-3 flex flex-col gap-2.5">
                            <span className="text-[10px] font-mono text-amber-400 font-bold uppercase tracking-wider flex items-center gap-1.5">
                              <Music className="h-3.5 w-3.5" />
                              <span>Derived Assets Registry ({selectedMatrixEntry.created_assets?.length || 0})</span>
                            </span>

                            {selectedMatrixEntry.created_assets?.length === 0 ? (
                              <p className="text-[11px] text-slate-500 font-mono italic">
                                No derived assets generated yet. Use the command box above or click "Synthesize Audio" to generate new assets tagged with <span className="text-cyan-400">{selectedMatrixEntry.file_id.startsWith(selectedMatrixEntry.type) ? selectedMatrixEntry.file_id : `${selectedMatrixEntry.type}-${selectedMatrixEntry.file_id}`}</span>.
                              </p>
                            ) : (
                              selectedMatrixEntry.created_assets?.map((asset) => (
                                <div key={asset.asset_id} className="bg-black/50 border border-amber-500/20 rounded-lg p-3 flex flex-col gap-1.5">
                                  <div className="flex items-center justify-between">
                                    <span className="text-xs font-mono font-bold text-amber-300">{asset.name}</span>
                                    <span className="text-[9px] font-mono bg-emerald-500/10 text-emerald-400 px-1.5 py-0.5 rounded border border-emerald-500/20 uppercase font-bold">
                                      {asset.status}
                                    </span>
                                  </div>
                                  <div className="flex flex-wrap items-center gap-2 text-[10px] font-mono text-slate-400">
                                    <span>Tag: <strong className="text-cyan-400">{asset.tag || `${selectedMatrixEntry.type}-${selectedMatrixEntry.file_id}`}</strong></span>
                                    <span>•</span>
                                    <span>Location: {asset.location}</span>
                                  </div>
                                  {asset.text_sample && (
                                    <div className="text-[10px] text-slate-300 font-sans italic bg-white/5 p-2 rounded border border-white/5 leading-relaxed">
                                      "{asset.text_sample}"
                                    </div>
                                  )}
                                </div>
                              ))
                            )}
                          </div>

                          {/* Auditable Knowledge Matrix Schema JSON */}
                          <div className="bg-white/5 border border-white/5 rounded-xl p-3 flex flex-col gap-1">
                            <span className="text-[10px] font-mono text-slate-500 font-bold uppercase">
                              Knowledge Matrix Schema Record (JSON)
                            </span>
                            <pre className="text-[10px] font-mono text-cyan-300/80 bg-black/70 p-2.5 rounded-lg overflow-x-auto border border-white/5">
                              {JSON.stringify(selectedMatrixEntry, null, 2)}
                            </pre>
                          </div>
                        </div>
                      ) : (
                        <div className="flex flex-col items-center justify-center h-full text-slate-500 font-mono text-center gap-2 py-12">
                          <Database className="h-8 w-8 text-slate-600" />
                          <div className="text-xs">Select a file from the Knowledge Matrix vault to inspect findings or issue per-file commands.</div>
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              )}
            </div>
          </div>
        </section>
      </main>

      {/* Screen Sharing Source Selector Modal */}
      <AnimatePresence>
        {showShareTypeModal && (
          <div className="fixed inset-0 bg-black/80 backdrop-blur-md z-50 flex items-center justify-center p-4">
            <motion.div
              initial={{ scale: 0.95, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.95, opacity: 0 }}
              className="bg-[#0b0e14] border border-cyan-500/30 rounded-2xl p-6 max-w-md w-full shadow-[0_0_50px_rgba(6,182,212,0.15)] flex flex-col gap-6"
            >
              <div className="flex items-center gap-3 border-b border-white/5 pb-4">
                <div className="w-10 h-10 rounded-xl bg-cyan-500/10 border border-cyan-500/30 flex items-center justify-center">
                  <Monitor className="h-5 w-5 text-cyan-400" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-slate-100 uppercase tracking-wide">Screen Share Setup</h3>
                  <p className="text-xs text-slate-500 font-mono">Select your visual workspace source</p>
                </div>
              </div>

              <div className="flex flex-col gap-3">
                <p className="text-xs text-slate-400 leading-relaxed font-sans">
                  Choose what area of your device you want to share with Aether-V1. Entire Screen is highly recommended for coding tasks so the model can inspect multiple windows.
                </p>

                <div className="grid grid-cols-1 gap-3 mt-2">
                  <button
                    onClick={() => {
                      setScreenShareSurface("monitor");
                      setShowShareTypeModal(false);
                      // Connect immediately with monitor surface
                      setTimeout(() => {
                        connectSession(false, "monitor");
                      }, 100);
                    }}
                    className={`p-4 rounded-xl border text-left transition-all flex items-start gap-3.5 group hover:bg-cyan-500/5 ${
                      screenShareSurface === "monitor"
                        ? "bg-cyan-500/10 border-cyan-500/40 text-cyan-100"
                        : "bg-white/5 border-white/5 text-slate-400"
                    }`}
                  >
                    <Layers className="h-5 w-5 text-cyan-400 shrink-0 mt-0.5 group-hover:scale-110 transition-transform" />
                    <div>
                      <div className="text-xs font-bold uppercase tracking-wider text-slate-200">Entire Screen</div>
                      <div className="text-[10px] text-slate-400 mt-1 leading-relaxed font-sans">
                        Share your whole desktop, monitors, or full system screen. Best for multi-window programming & complex debugging.
                      </div>
                    </div>
                  </button>

                  <button
                    onClick={() => {
                      setScreenShareSurface("browser");
                      setShowShareTypeModal(false);
                      // Connect immediately with browser surface
                      setTimeout(() => {
                        connectSession(false, "browser");
                      }, 100);
                    }}
                    className={`p-4 rounded-xl border text-left transition-all flex items-start gap-3.5 group hover:bg-cyan-500/5 ${
                      screenShareSurface === "browser"
                        ? "bg-cyan-500/10 border-cyan-500/40 text-cyan-100"
                        : "bg-white/5 border-white/5 text-slate-400"
                    }`}
                  >
                    <Globe className="h-5 w-5 text-emerald-400 shrink-0 mt-0.5 group-hover:scale-110 transition-transform" />
                    <div>
                      <div className="text-xs font-bold uppercase tracking-wider text-slate-200">This Page (Current Tab)</div>
                      <div className="text-[10px] text-slate-400 mt-1 leading-relaxed font-sans">
                        Share only this web application tab. Safer, isolated, and runs perfectly inside standardized browser frames.
                      </div>
                    </div>
                  </button>
                </div>
              </div>

              <div className="flex gap-3 justify-end border-t border-white/5 pt-4 mt-2">
                <button
                  onClick={() => setShowShareTypeModal(false)}
                  className="px-4 py-2 bg-white/5 hover:bg-white/10 text-slate-300 rounded-xl text-xs uppercase tracking-wider font-bold transition-all border border-white/5"
                >
                  Cancel
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>



      {/* Audio Synthesis Modal */}
      <AnimatePresence>
        {showSynthesizeModal && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-md">
            <motion.div
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="bg-[#0b0e14] border border-amber-500/40 rounded-2xl p-6 max-w-md w-full shadow-[0_0_40px_rgba(245,158,11,0.2)] flex flex-col gap-4"
            >
              <div className="flex items-center gap-2 border-b border-white/10 pb-3">
                <Music className="h-5 w-5 text-amber-400" />
                <h3 className="text-sm font-mono font-bold text-slate-100 uppercase tracking-wider">
                  Synthesize Audio Asset
                </h3>
              </div>

              <p className="text-xs text-slate-300 leading-relaxed font-sans">
                You requested to synthesize audio based on the uploaded file in Knowledge Matrix. What should the synthesized audio asset be named?
              </p>

              <div className="flex flex-col gap-1.5">
                <label className="text-[10px] font-mono text-slate-400 uppercase font-bold">Desired Output Asset Name</label>
                <input
                  type="text"
                  value={synthesisNameInput}
                  onChange={(e) => setSynthesisNameInput(e.target.value)}
                  placeholder="e.g. IntroRemix_30s.mp3"
                  className="w-full px-3 py-2 bg-black/80 border border-white/10 rounded-xl text-xs font-mono text-slate-100 focus:outline-none focus:border-amber-500/60"
                />
              </div>

              <div className="flex gap-2 justify-end pt-2 border-t border-white/5">
                <button
                  onClick={() => setShowSynthesizeModal(false)}
                  className="px-4 py-2 bg-white/5 hover:bg-white/10 text-slate-400 rounded-xl text-xs uppercase tracking-wider font-bold font-mono transition-all border border-white/5 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  onClick={handleSynthesizeAudio}
                  disabled={isSynthesizing || !synthesisNameInput.trim()}
                  className="px-4 py-2 bg-amber-500/20 hover:bg-amber-500/30 border border-amber-500/50 text-amber-300 rounded-xl text-xs uppercase tracking-wider font-bold font-mono transition-all cursor-pointer flex items-center gap-1.5 disabled:opacity-50 shadow-[0_0_12px_rgba(245,158,11,0.2)]"
                >
                  {isSynthesizing ? (
                    <>
                      <RefreshCw className="h-3.5 w-3.5 animate-spin" />
                      <span>Synthesizing...</span>
                    </>
                  ) : (
                    <>
                      <Check className="h-3.5 w-3.5" />
                      <span>Confirm & Synthesize</span>
                    </>
                  )}
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Floating Cognitive Memory Toast */}
      <AnimatePresence>
        {autoMemoryToast && (
          <motion.div
            initial={{ opacity: 0, y: 50, scale: 0.95 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 20, scale: 0.95 }}
            transition={{ duration: 0.3, ease: "easeOut" }}
            className="fixed bottom-16 right-8 z-50 max-w-sm bg-black/95 border border-cyan-500/40 rounded-2xl p-4 shadow-[0_0_24px_rgba(6,182,212,0.25)] backdrop-blur-xl flex flex-col gap-2 pointer-events-auto"
            id="cognitive_sync_toast"
          >
            <div className="flex items-center gap-2">
              <span className="relative flex h-2.5 w-2.5">
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-cyan-400 opacity-75"></span>
                <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-cyan-500"></span>
              </span>
              <span className="text-[10px] font-bold uppercase tracking-widest text-cyan-400 font-mono">
                Cognitive Core Synchronized
              </span>
              <button
                onClick={() => setAutoMemoryToast(null)}
                className="ml-auto text-slate-500 hover:text-slate-300 text-xs font-mono cursor-pointer"
                title="Dismiss Toast"
              >
                ✕
              </button>
            </div>
            <p className="text-xs text-slate-200 leading-relaxed font-sans">
              {voiceName} stored a new spoken memory: <span className="text-cyan-300 font-semibold font-mono">"{autoMemoryToast}"</span>
            </p>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Footer */}
      <footer className="h-8 border-t border-white/5 flex items-center px-6 justify-between bg-black/60 z-20">
        <div className="text-[9px] font-mono text-slate-500 uppercase tracking-widest">Session ID: #AX-4902-Z9</div>
        <div className="text-[9px] font-mono text-slate-500 uppercase tracking-widest">Global Sync: Stable</div>
      </footer>
    </div>
  );
}
