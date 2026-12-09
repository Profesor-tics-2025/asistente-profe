import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowUp,
  AudioWaveform,
  Check,
  Code2,
  Compass,
  Copy,
  Layers,
  Maximize2,
  Menu,
  Mic,
  MicOff,
  Minimize2,
  Moon,
  Palette,
  PanelLeft,
  RotateCcw,
  SlidersHorizontal,
  Square,
  Sun,
  Volume2,
  VolumeX,
} from 'lucide-react';
import {
  AccentPreset,
  AppSettings,
  BackgroundStyle,
  ChatMessage,
  Conversation,
  ProviderId,
  ServerCapabilities,
} from './types/assistant';
import {
  ACCENT_THEMES,
  createNewConversation,
  HERO_BACKDROP_URL,
  loadActiveChatId,
  loadConversations,
  loadSettings,
  PROVIDER_VISUALS,
  saveActiveChatId,
  saveConversations,
  saveSettings,
} from './services/storage';
import { streamAssistantResponse } from './services/aiClient';
import {
  createSpeechRecognition,
  parseVoiceCommand,
  SpeechRecognitionLike,
  StreamingSpeechQueue,
} from './services/voiceEngine';
import { Sidebar } from './components/Sidebar';
import { SettingsDrawer, SettingsTab } from './components/SettingsDrawer';
import { MarkdownMessage } from './components/MarkdownMessage';
import { AssistantAvatar } from './components/AssistantAvatar';
import { VoiceVisualizer } from './components/VoiceVisualizer';
import {
  AssistantStageCanvas,
  AssistantVisualState,
} from './components/AssistantStageCanvas';

const STARTER_PROMPTS = [
  {
    title: 'Resumir un tema técnico',
    prompt:
      'Explícame de forma clara cómo funciona el streaming de tokens en modelos de lenguaje locales.',
    color: '#2563eb',
    bgSoft: 'rgba(37, 99, 235, 0.14)',
    icon: Compass,
  },
  {
    title: 'Preparar código en TypeScript',
    prompt:
      'Escribe una función en TypeScript con manejo de errores y reintentos exponenciales para peticiones fetch.',
    color: '#059669',
    bgSoft: 'rgba(5, 150, 105, 0.14)',
    icon: Code2,
  },
  {
    title: 'Probar modo conversación por voz',
    prompt:
      'Dame 3 consejos breves y prácticos para mantener el enfoque trabajando desde casa.',
    color: '#ea580c',
    bgSoft: 'rgba(234, 88, 12, 0.14)',
    icon: AudioWaveform,
  },
  {
    title: 'Comparar modelos locales',
    prompt:
      '¿Qué diferencias prácticas hay entre usar Ollama con Llama 3.2 y un modelo Hermes 3 para tareas de asistente?',
    color: '#9333ea',
    bgSoft: 'rgba(147, 51, 234, 0.14)',
    icon: Layers,
  },
];

const PROVIDER_CARDS: { id: ProviderId; subtitle: string }[] = [
  { id: 'gemini', subtitle: 'Nube integrada' },
  { id: 'ollama', subtitle: 'Local en tu equipo' },
  { id: 'hermes', subtitle: 'Hermes / OpenAI' },
  { id: 'external', subtitle: 'API personalizada' },
];

function formatTime(ts: number): string {
  return new Date(ts).toLocaleTimeString('es-ES', {
    hour: '2-digit',
    minute: '2-digit',
  });
}

export default function App() {
  const [settings, setSettings] = useState<AppSettings>(() => loadSettings());
  const [conversations, setConversations] = useState<Conversation[]>(() => {
    const stored = loadConversations();
    if (stored.length > 0) return stored;
    const initialSettings = loadSettings();
    const initialProvider = initialSettings.providers[initialSettings.activeProviderId];
    return [createNewConversation(initialProvider, initialSettings.activePersonaId)];
  });

  const [activeChatId, setActiveChatId] = useState<string>(() => {
    const saved = loadActiveChatId();
    const stored = loadConversations();
    if (saved && stored.some((c) => c.id === saved)) return saved;
    if (stored.length > 0) return stored[0].id;
    return '';
  });

  useEffect(() => {
    if (!conversations.some((c) => c.id === activeChatId) && conversations.length > 0) {
      setActiveChatId(conversations[0].id);
    }
  }, [conversations, activeChatId]);

  const [capabilities, setCapabilities] = useState<ServerCapabilities>({
    gemini: true,
    hermesKeyConfigured: false,
    externalKeyConfigured: false,
  });

  const [sidebarOpen, setSidebarOpen] = useState<boolean>(() =>
    typeof window !== 'undefined' ? window.innerWidth >= 1024 : true
  );
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [drawerTab, setDrawerTab] = useState<SettingsTab>('connections');
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [visualStageOpen, setVisualStageOpen] = useState(false);
  const [heroImageError, setHeroImageError] = useState(false);

  const [input, setInput] = useState('');
  const [isStreaming, setIsStreaming] = useState(false);
  const [isListening, setIsListening] = useState(false);
  const [interimTranscript, setInterimTranscript] = useState('');
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [speakingMessageId, setSpeakingMessageId] = useState<string | null>(null);
  const [copiedMessageId, setCopiedMessageId] = useState<string | null>(null);
  const [bannerNotice, setBannerNotice] = useState<string | null>(null);
  const [isDarkEffective, setIsDarkEffective] = useState(false);

  const abortControllerRef = useRef<AbortController | null>(null);
  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);
  const keepListeningRef = useRef(false);
  const speechQueueRef = useRef<StreamingSpeechQueue | null>(null);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const noticeTimerRef = useRef<number | null>(null);

  const showNotice = useCallback((msg: string) => {
    setBannerNotice(msg);
    if (noticeTimerRef.current) {
      window.clearTimeout(noticeTimerRef.current);
    }
    noticeTimerRef.current = window.setTimeout(() => {
      setBannerNotice(null);
    }, 3600);
  }, []);

  useEffect(() => {
    speechQueueRef.current = new StreamingSpeechQueue((speaking) => {
      setIsSpeaking(speaking);
      if (!speaking) {
        setSpeakingMessageId(null);
      }
    });
    return () => {
      speechQueueRef.current?.stop();
    };
  }, []);

  useEffect(() => {
    speechQueueRef.current?.configure({
      voiceURI: settings.voice.voiceURI,
      language: settings.voice.language,
      rate: settings.voice.rate,
      pitch: settings.voice.pitch,
    });
  }, [settings.voice]);

  useEffect(() => {
    fetch('/api/health')
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (data?.capabilities) {
          setCapabilities(data.capabilities);
        }
      })
      .catch(() => {
        // Ignore offline health check failures
      });
  }, []);

  useEffect(() => {
    saveSettings(settings);
  }, [settings]);

  useEffect(() => {
    saveConversations(conversations);
  }, [conversations]);

  useEffect(() => {
    saveActiveChatId(activeChatId);
  }, [activeChatId]);

  const activeAccentTheme =
    ACCENT_THEMES[settings.appearance.accent] || ACCENT_THEMES.cobalt;

  useEffect(() => {
    const root = document.documentElement;
    const applyTheme = () => {
      const prefersDark = window.matchMedia('(prefers-color-scheme: dark)').matches;
      const shouldDark =
        settings.appearance.theme === 'dark' ||
        (settings.appearance.theme === 'system' && prefersDark);

      root.classList.toggle('dark', shouldDark);
      setIsDarkEffective(shouldDark);

      const accent = ACCENT_THEMES[settings.appearance.accent] || ACCENT_THEMES.cobalt;
      root.style.setProperty('--accent', accent.hex);
      root.style.setProperty('--accent-secondary', accent.secondaryHex);
      root.style.setProperty('--accent-tertiary', accent.tertiaryHex);
      root.style.setProperty('--accent-hover', accent.hover);
      root.style.setProperty('--accent-gradient', accent.gradient);
      root.style.setProperty(
        '--accent-soft',
        shouldDark ? accent.softDark : accent.softLight
      );
      root.style.setProperty(
        '--accent-strong',
        shouldDark ? accent.strongDark : accent.strongLight
      );
      root.style.setProperty(
        '--canvas-wash-1',
        shouldDark ? accent.wash1Dark : accent.wash1Light
      );
      root.style.setProperty(
        '--canvas-wash-2',
        shouldDark ? accent.wash2Dark : accent.wash2Light
      );
      root.style.setProperty(
        '--canvas-wash-3',
        shouldDark ? accent.wash3Dark : accent.wash3Light
      );
    };

    applyTheme();
    const media = window.matchMedia('(prefers-color-scheme: dark)');
    media.addEventListener('change', applyTheme);
    return () => media.removeEventListener('change', applyTheme);
  }, [settings.appearance.theme, settings.appearance.accent]);

  const activeConversation = useMemo(
    () => conversations.find((c) => c.id === activeChatId) || conversations[0],
    [conversations, activeChatId]
  );

  const activeProvider = settings.providers[settings.activeProviderId];
  const activeProviderVisual = PROVIDER_VISUALS[activeProvider.id];
  const activePersona =
    settings.personas.find((p) => p.id === settings.activePersonaId) ||
    settings.personas[0];

  const visualState: AssistantVisualState = isListening
    ? 'listening'
    : isSpeaking
      ? 'speaking'
      : isStreaming
        ? 'thinking'
        : 'idle';

  const latestAssistantMessage = useMemo(() => {
    const msgs = activeConversation?.messages || [];
    return [...msgs].reverse().find((m) => m.role === 'assistant');
  }, [activeConversation]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [activeConversation?.messages.length, isStreaming]);

  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.min(el.scrollHeight, 180)}px`;
  }, [input]);

  const handleNewChat = useCallback(() => {
    if (isStreaming) {
      abortControllerRef.current?.abort();
    }
    speechQueueRef.current?.stop();
    const fresh = createNewConversation(activeProvider, settings.activePersonaId);
    setConversations((prev) => [fresh, ...prev]);
    setActiveChatId(fresh.id);
    setInput('');
  }, [activeProvider, settings.activePersonaId, isStreaming]);

  const handleClearCurrentChat = useCallback(() => {
    if (!activeConversation) return;
    speechQueueRef.current?.stop();
    setConversations((prev) =>
      prev.map((c) =>
        c.id === activeConversation.id
          ? { ...c, messages: [], title: 'Nueva conversación', updatedAt: Date.now() }
          : c
      )
    );
  }, [activeConversation]);

  const sendMessage = useCallback(
    async (rawText: string, baseMessagesOverride?: ChatMessage[]) => {
      const content = rawText.trim();
      if (!content || isStreaming || !activeConversation) return;

      speechQueueRef.current?.stop();

      const now = Date.now();
      const userMsg: ChatMessage = {
        id: `msg_${now}_u`,
        role: 'user',
        content,
        createdAt: now,
      };

      const assistantMsgId = `msg_${now}_a`;
      const assistantPlaceholder: ChatMessage = {
        id: assistantMsgId,
        role: 'assistant',
        content: '',
        createdAt: now + 1,
        providerId: activeProvider.id,
        model: activeProvider.model,
      };

      const priorMessages = baseMessagesOverride ?? activeConversation.messages;
      const historyForApi = [...priorMessages, userMsg];
      const nextTitle =
        priorMessages.length === 0
          ? content.slice(0, 48) + (content.length > 48 ? '...' : '')
          : activeConversation.title;

      setConversations((prev) =>
        prev.map((c) =>
          c.id === activeConversation.id
            ? {
                ...c,
                title: nextTitle,
                updatedAt: now,
                providerId: activeProvider.id,
                model: activeProvider.model,
                messages: [...historyForApi, assistantPlaceholder],
              }
            : c
        )
      );

      setInput('');
      setIsStreaming(true);

      const controller = new AbortController();
      abortControllerRef.current = controller;

      let accumulated = '';
      const ttsEnabled = settings.voice.realtimeTts;

      try {
        await streamAssistantResponse({
          provider: activeProvider,
          messages: historyForApi,
          systemInstruction: activePersona.systemPrompt,
          signal: controller.signal,
          onDelta: (delta) => {
            accumulated += delta;
            if (ttsEnabled) {
              setSpeakingMessageId(assistantMsgId);
              speechQueueRef.current?.pushDelta(delta);
            }
            setConversations((prev) =>
              prev.map((c) =>
                c.id === activeConversation.id
                  ? {
                      ...c,
                      updatedAt: Date.now(),
                      messages: c.messages.map((m) =>
                        m.id === assistantMsgId ? { ...m, content: accumulated } : m
                      ),
                    }
                  : c
              )
            );
          },
        });

        if (ttsEnabled) {
          speechQueueRef.current?.flush();
        }
      } catch (err) {
        if ((err as Error).name === 'AbortError') {
          if (ttsEnabled) speechQueueRef.current?.stop();
        } else {
          const errMessage =
            err instanceof Error
              ? err.message
              : 'Ocurrió un error al obtener la respuesta.';
          setConversations((prev) =>
            prev.map((c) =>
              c.id === activeConversation.id
                ? {
                    ...c,
                    messages: c.messages.map((m) =>
                      m.id === assistantMsgId
                        ? {
                            ...m,
                            content: accumulated
                              ? `${accumulated}\n\n*Error: ${errMessage}*`
                              : errMessage,
                            isError: true,
                          }
                        : m
                    ),
                  }
                : c
            )
          );
        }
      } finally {
        setIsStreaming(false);
        abortControllerRef.current = null;
      }
    },
    [
      isStreaming,
      activeConversation,
      activeProvider,
      activePersona.systemPrompt,
      settings.voice.realtimeTts,
    ]
  );

  const handleRegenerateLast = useCallback(() => {
    if (!activeConversation || isStreaming) return;
    const msgs = activeConversation.messages;
    const lastUserIndex = [...msgs].reverse().findIndex((m) => m.role === 'user');
    if (lastUserIndex === -1) return;
    const actualUserIdx = msgs.length - 1 - lastUserIndex;
    const lastUserMsg = msgs[actualUserIdx];
    const prior = msgs.slice(0, actualUserIdx);
    sendMessage(lastUserMsg.content, prior);
  }, [activeConversation, isStreaming, sendMessage]);

  const handleStopGenerating = () => {
    abortControllerRef.current?.abort();
    speechQueueRef.current?.stop();
  };

  const handleSpeakMessage = (msg: ChatMessage) => {
    if (isSpeaking && speakingMessageId === msg.id) {
      speechQueueRef.current?.stop();
      return;
    }
    setSpeakingMessageId(msg.id);
    speechQueueRef.current?.speakFull(msg.content);
  };

  const executeVoiceTranscript = useCallback(
    (transcript: string) => {
      const action = parseVoiceCommand(transcript);
      switch (action.type) {
        case 'new_chat':
          handleNewChat();
          showNotice('Comando de voz: nueva conversación');
          break;
        case 'clear_chat':
          handleClearCurrentChat();
          showNotice('Comando de voz: chat limpiado');
          break;
        case 'stop_speaking':
          speechQueueRef.current?.stop();
          showNotice('Lectura detenida');
          break;
        case 'read_last': {
          const lastAssistant = [...(activeConversation?.messages || [])]
            .reverse()
            .find((m) => m.role === 'assistant' && m.content.trim());
          if (lastAssistant) {
            setSpeakingMessageId(lastAssistant.id);
            speechQueueRef.current?.speakFull(lastAssistant.content);
            showNotice('Leyendo último mensaje');
          } else {
            showNotice('No hay mensajes del asistente para leer');
          }
          break;
        }
        case 'theme_dark':
          setSettings((prev) => ({
            ...prev,
            appearance: { ...prev.appearance, theme: 'dark' },
          }));
          showNotice('Tema cambiado a oscuro');
          break;
        case 'theme_light':
          setSettings((prev) => ({
            ...prev,
            appearance: { ...prev.appearance, theme: 'light' },
          }));
          showNotice('Tema cambiado a claro');
          break;
        case 'toggle_realtime_tts':
          setSettings((prev) => ({
            ...prev,
            voice: { ...prev.voice, realtimeTts: action.enabled },
          }));
          showNotice(
            action.enabled
              ? 'Lectura en tiempo real activada'
              : 'Lectura en tiempo real desactivada'
          );
          break;
        case 'send_now':
          if (input.trim()) {
            sendMessage(input);
          }
          break;
        case 'prompt':
          if (settings.voice.autoSendOnSilence) {
            sendMessage(action.text);
          } else {
            setInput((prev) => (prev ? `${prev} ${action.text}` : action.text));
          }
          break;
      }
    },
    [
      handleNewChat,
      handleClearCurrentChat,
      activeConversation,
      input,
      sendMessage,
      settings.voice.autoSendOnSilence,
      showNotice,
    ]
  );

  const stopVoiceRecognition = useCallback(() => {
    keepListeningRef.current = false;
    recognitionRef.current?.stop();
    recognitionRef.current = null;
    setIsListening(false);
    setInterimTranscript('');
  }, []);

  const startVoiceRecognition = useCallback(() => {
    const rec = createSpeechRecognition();
    if (!rec) {
      showNotice('Tu navegador no admite reconocimiento de voz (Web Speech API).');
      return;
    }

    rec.lang = settings.voice.language;
    rec.continuous = settings.voice.continuousListening;
    rec.interimResults = true;

    keepListeningRef.current = settings.voice.continuousListening;
    recognitionRef.current = rec;
    setIsListening(true);

    rec.onresult = (event) => {
      let interim = '';
      let finalChunk = '';
      for (let i = event.resultIndex; i < event.results.length; i++) {
        const res = event.results[i];
        const txt = res[0]?.transcript || '';
        if (res.isFinal) {
          finalChunk += txt;
        } else {
          interim += txt;
        }
      }
      setInterimTranscript(interim);
      if (finalChunk.trim()) {
        setInterimTranscript('');
        executeVoiceTranscript(finalChunk);
      }
    };

    rec.onerror = (ev) => {
      if (ev.error === 'not-allowed' || ev.error === 'service-not-allowed') {
        keepListeningRef.current = false;
        showNotice('Permiso de micrófono denegado por el navegador.');
      }
      setIsListening(false);
      setInterimTranscript('');
    };

    rec.onend = () => {
      if (keepListeningRef.current) {
        try {
          rec.start();
          return;
        } catch {
          // Ignore restart race condition
        }
      }
      setIsListening(false);
      setInterimTranscript('');
    };

    try {
      rec.start();
    } catch {
      setIsListening(false);
    }
  }, [
    settings.voice.language,
    settings.voice.continuousListening,
    executeVoiceTranscript,
    showNotice,
  ]);

  const toggleMicrophone = () => {
    if (isListening) {
      stopVoiceRecognition();
    } else {
      startVoiceRecognition();
    }
  };

  const handleExportAll = () => {
    const payload = {
      version: 1,
      exportedAt: new Date().toISOString(),
      conversations,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `nexo-historial-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    showNotice('Historial exportado en formato JSON.');
  };

  const handleImportAll = async (file: File) => {
    try {
      const text = await file.text();
      const parsed = JSON.parse(text);
      const list = Array.isArray(parsed)
        ? parsed
        : Array.isArray(parsed?.conversations)
          ? parsed.conversations
          : null;

      if (!list) {
        showNotice('El archivo JSON no contiene un historial válido.');
        return;
      }

      const valid = list.filter(
        (c: Partial<Conversation>) =>
          typeof c.id === 'string' &&
          typeof c.title === 'string' &&
          Array.isArray(c.messages)
      ) as Conversation[];

      if (valid.length === 0) {
        showNotice('No se encontraron conversaciones válidas en el archivo.');
        return;
      }

      setConversations((prev) => {
        const existingIds = new Set(prev.map((p) => p.id));
        const merged = [...valid.filter((v) => !existingIds.has(v.id)), ...prev];
        return merged.length > 0 ? merged : prev;
      });
      setActiveChatId(valid[0].id);
      showNotice(`Se importaron ${valid.length} conversaciones.`);
    } catch {
      showNotice('No se pudo leer el archivo JSON.');
    }
  };

  const handleClearAll = () => {
    const fresh = createNewConversation(activeProvider, settings.activePersonaId);
    setConversations([fresh]);
    setActiveChatId(fresh.id);
    showNotice('Historial local eliminado.');
  };

  const handleDeleteConversation = (id: string) => {
    setConversations((prev) => {
      const remaining = prev.filter((c) => c.id !== id);
      if (remaining.length === 0) {
        const fresh = createNewConversation(activeProvider, settings.activePersonaId);
        setActiveChatId(fresh.id);
        return [fresh];
      }
      if (activeChatId === id) {
        setActiveChatId(remaining[0].id);
      }
      return remaining;
    });
  };

  const handleCopyMessage = async (msg: ChatMessage) => {
    try {
      await navigator.clipboard.writeText(msg.content);
      setCopiedMessageId(msg.id);
      setTimeout(() => setCopiedMessageId(null), 1600);
    } catch {
      // Ignore
    }
  };

  const fontSizeClass =
    settings.appearance.fontScale === 'sm'
      ? 'text-[13.5px]'
      : settings.appearance.fontScale === 'lg'
        ? 'text-[16px]'
        : 'text-[14.5px]';

  const densitySpacing =
    settings.appearance.density === 'compact' ? 'space-y-4 py-4' : 'space-y-6 py-6';

  const containerWidthClass =
    settings.appearance.width === 'wide' ? 'max-w-4xl' : 'max-w-3xl';

  const bgClass =
    settings.appearance.backgroundStyle === 'aurora'
      ? 'nexo-bg-aurora'
      : settings.appearance.backgroundStyle === 'mesh'
        ? 'nexo-bg-mesh'
        : '';

  const stateLabel =
    visualState === 'listening'
      ? 'Escuchando tu voz...'
      : visualState === 'speaking'
        ? 'Leyendo en tiempo real'
        : visualState === 'thinking'
          ? 'Procesando respuesta...'
          : 'Listo para conversar';

  return (
    <div
      className={`relative flex h-dvh w-full overflow-hidden bg-white text-zinc-900 dark:bg-zinc-950 dark:text-zinc-100 ${bgClass}`}
    >
      {/* Optional Stained Glass Full Workspace Backdrop */}
      {settings.appearance.backgroundStyle === 'stained_glass' && !heroImageError && (
        <div className="pointer-events-none fixed inset-0 z-0 overflow-hidden">
          <img
            src={HERO_BACKDROP_URL}
            alt=""
            referrerPolicy="no-referrer"
            onError={() => setHeroImageError(true)}
            className="h-full w-full scale-105 object-cover opacity-25 blur-2xl saturate-150 dark:opacity-20"
          />
          <div className="absolute inset-0 bg-white/65 dark:bg-zinc-950/75" />
        </div>
      )}

      <div className="relative z-10 flex h-full w-full overflow-hidden">
        <Sidebar
          conversations={conversations}
          activeId={activeConversation?.id || ''}
          isOpen={sidebarOpen}
          assistantName={settings.appearance.assistantName || 'Nexo'}
          avatarUrl={activePersona.avatarUrl}
          onCloseMobile={() => setSidebarOpen(false)}
          onSelect={(id) => setActiveChatId(id)}
          onNewChat={handleNewChat}
          onDelete={handleDeleteConversation}
          onRename={(id, title) =>
            setConversations((prev) =>
              prev.map((c) => (c.id === id ? { ...c, title } : c))
            )
          }
          onTogglePin={(id) =>
            setConversations((prev) =>
              prev.map((c) => (c.id === id ? { ...c, pinned: !c.pinned } : c))
            )
          }
          onExportAll={handleExportAll}
          onImportAll={handleImportAll}
          onClearAll={handleClearAll}
        />

        {/* Main Workspace */}
        <div className="relative flex min-w-0 flex-1 flex-col">
          {/* Top Bar */}
          <header className="relative z-20 flex h-13 shrink-0 items-center justify-between gap-2 border-b border-zinc-200/80 bg-white/75 px-3 backdrop-blur-xl dark:border-zinc-800/80 dark:bg-zinc-950/75 sm:h-14 sm:gap-3 sm:px-6">
            <div className="flex min-w-0 items-center gap-1.5 sm:gap-2.5">
              <button
                type="button"
                onClick={() => setSidebarOpen((v) => !v)}
                className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-lg text-zinc-600 transition-colors hover:bg-zinc-100 hover:text-zinc-900 dark:text-zinc-400 dark:hover:bg-zinc-900 dark:hover:text-zinc-100"
                aria-label="Alternar barra lateral"
              >
                <PanelLeft className="hidden h-4 w-4 lg:block" />
                <Menu className="h-4 w-4 lg:hidden" />
              </button>

              <button
                type="button"
                onClick={() => {
                  setDrawerTab('connections');
                  setDrawerOpen(true);
                }}
                className="flex min-w-0 items-center gap-1.5 rounded-xl border border-zinc-200/80 bg-white/80 px-2.5 py-1.5 text-left transition-colors hover:border-[var(--accent)]/50 hover:bg-white dark:border-zinc-800 dark:bg-zinc-900/80 dark:hover:bg-zinc-900 sm:gap-2 sm:px-3"
                title="Cambiar motor o modelo"
              >
                <span
                  className="h-2.5 w-2.5 shrink-0 rounded-full"
                  style={{ background: activeProviderVisual.gradient }}
                  aria-hidden="true"
                />
                <span className="font-display truncate text-xs font-semibold text-zinc-900 dark:text-zinc-50 sm:text-sm">
                  {activeProvider.label}
                </span>
                <span className="hidden text-zinc-300 dark:text-zinc-700 sm:inline" aria-hidden="true">
                  /
                </span>
                <span className="hidden max-w-[140px] truncate font-mono text-xs text-zinc-500 dark:text-zinc-400 sm:inline md:max-w-[190px]">
                  {activeProvider.model}
                </span>
              </button>

              {(isSpeaking || isListening || isStreaming) && (
                <div className="hidden items-center gap-2 rounded-lg bg-[var(--accent-soft)] px-2.5 py-1 md:inline-flex">
                  <VoiceVisualizer
                    active={true}
                    mode={
                      isListening ? 'listening' : isSpeaking ? 'speaking' : 'thinking'
                    }
                    bars={5}
                  />
                </div>
              )}
            </div>

            <div className="flex shrink-0 items-center gap-1 sm:gap-2">
              <button
                type="button"
                onClick={() => setVisualStageOpen(true)}
                title="Abrir modo escenario visual interactivo"
                className="inline-flex h-9 w-9 items-center justify-center gap-1.5 rounded-lg border border-zinc-200/80 bg-white/80 text-xs font-medium text-zinc-700 transition-colors hover:bg-zinc-100 dark:border-zinc-800 dark:bg-zinc-900/80 dark:text-zinc-200 dark:hover:bg-zinc-800 whitespace-nowrap shrink-0 sm:w-auto sm:px-2.5"
              >
                <Maximize2 className="h-3.5 w-3.5 text-[var(--accent)]" />
                <span className="hidden sm:inline">Escenario</span>
              </button>

              {/* Quick Color Palette & Background Popover */}
              <div className="relative">
                <button
                  type="button"
                  onClick={() => setPaletteOpen((v) => !v)}
                  title="Cambiar paleta y fondo visual"
                  className="inline-flex h-9 w-9 items-center justify-center gap-1.5 rounded-lg border border-zinc-200/80 bg-white/80 text-xs font-medium text-zinc-700 transition-colors hover:bg-zinc-100 dark:border-zinc-800 dark:bg-zinc-900/80 dark:text-zinc-200 dark:hover:bg-zinc-800 whitespace-nowrap shrink-0 md:w-auto md:px-2.5"
                >
                  <span
                    className="h-3.5 w-3.5 rounded-full shadow-xs"
                    style={{ background: 'var(--accent-gradient)' }}
                  />
                  <span className="hidden md:inline">Colores</span>
                </button>

                {paletteOpen && (
                  <>
                    <div
                      className="fixed inset-0 z-30"
                      onClick={() => setPaletteOpen(false)}
                      aria-hidden="true"
                    />
                    <div className="fixed right-3 top-14 z-40 w-[min(16rem,calc(100vw-1.5rem))] rounded-2xl border border-zinc-200 bg-white/95 p-3 shadow-xl backdrop-blur-xl dark:border-zinc-800 dark:bg-zinc-900/95 sm:absolute sm:right-0 sm:top-auto sm:mt-2 sm:w-64">
                      <div className="mb-2 flex items-center justify-between px-1">
                        <span className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">
                          Paleta cromática
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            setSettings((prev) => ({
                              ...prev,
                              appearance: {
                                ...prev.appearance,
                                theme: isDarkEffective ? 'light' : 'dark',
                              },
                            }))
                          }
                          className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-[11px] font-medium text-zinc-600 hover:bg-zinc-100 dark:text-zinc-300 dark:hover:bg-zinc-800"
                        >
                          {isDarkEffective ? (
                            <>
                              <Sun className="h-3 w-3 text-amber-400" />
                              <span>Claro</span>
                            </>
                          ) : (
                            <>
                              <Moon className="h-3 w-3 text-indigo-500" />
                              <span>Oscuro</span>
                            </>
                          )}
                        </button>
                      </div>

                      <div className="grid grid-cols-1 gap-1">
                        {(Object.keys(ACCENT_THEMES) as AccentPreset[]).map((key) => {
                          const t = ACCENT_THEMES[key];
                          const active = settings.appearance.accent === key;
                          return (
                            <button
                              key={key}
                              type="button"
                              onClick={() =>
                                setSettings((prev) => ({
                                  ...prev,
                                  appearance: { ...prev.appearance, accent: key },
                                }))
                              }
                              className={`flex items-center justify-between rounded-xl px-2.5 py-2 text-xs font-medium transition-colors ${
                                active
                                  ? 'bg-[var(--accent-soft)] text-zinc-900 dark:text-zinc-50'
                                  : 'text-zinc-700 hover:bg-zinc-100 dark:text-zinc-300 dark:hover:bg-zinc-800'
                              }`}
                            >
                              <div className="flex items-center gap-2">
                                <span
                                  className="h-4 w-4 rounded-md"
                                  style={{ background: t.gradient }}
                                />
                                <span>{t.label}</span>
                              </div>
                              <div className="flex -space-x-1">
                                <span
                                  className="h-2.5 w-2.5 rounded-full ring-1 ring-white dark:ring-zinc-900"
                                  style={{ backgroundColor: t.hex }}
                                />
                                <span
                                  className="h-2.5 w-2.5 rounded-full ring-1 ring-white dark:ring-zinc-900"
                                  style={{ backgroundColor: t.secondaryHex }}
                                />
                                <span
                                  className="h-2.5 w-2.5 rounded-full ring-1 ring-white dark:ring-zinc-900"
                                  style={{ backgroundColor: t.tertiaryHex }}
                                />
                              </div>
                            </button>
                          );
                        })}
                      </div>

                      <div className="mt-2.5 border-t border-zinc-200/80 pt-2.5 dark:border-zinc-800">
                        <div className="mb-1.5 px-1 text-[11px] font-semibold text-zinc-500 dark:text-zinc-400">
                          Fondo visual
                        </div>
                        <div className="grid grid-cols-2 gap-1">
                          {(
                            [
                              { id: 'mesh', label: 'Malla' },
                              { id: 'aurora', label: 'Aurora' },
                              { id: 'stained_glass', label: 'Vitral' },
                              { id: 'clean', label: 'Limpio' },
                            ] as { id: BackgroundStyle; label: string }[]
                          ).map((bg) => (
                            <button
                              key={bg.id}
                              type="button"
                              onClick={() =>
                                setSettings((prev) => ({
                                  ...prev,
                                  appearance: {
                                    ...prev.appearance,
                                    backgroundStyle: bg.id,
                                  },
                                }))
                              }
                              className={`rounded-lg px-2 py-1.5 text-[11px] font-medium transition-colors ${
                                settings.appearance.backgroundStyle === bg.id
                                  ? 'bg-[var(--accent-soft)] text-[var(--accent-strong)]'
                                  : 'text-zinc-600 hover:bg-zinc-100 dark:text-zinc-400 dark:hover:bg-zinc-800'
                              }`}
                            >
                              {bg.label}
                            </button>
                          ))}
                        </div>
                      </div>
                    </div>
                  </>
                )}
              </div>

              {isSpeaking ? (
                <button
                  type="button"
                  onClick={() => speechQueueRef.current?.stop()}
                  className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-zinc-200 bg-white px-2.5 text-xs font-medium text-zinc-800 transition-colors hover:bg-zinc-100 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-100 dark:hover:bg-zinc-800 whitespace-nowrap shrink-0 sm:px-3"
                >
                  <VolumeX className="h-3.5 w-3.5 text-[var(--accent)]" />
                  <span className="hidden sm:inline">Silenciar</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() =>
                    setSettings((prev) => ({
                      ...prev,
                      voice: {
                        ...prev.voice,
                        realtimeTts: !prev.voice.realtimeTts,
                      },
                    }))
                  }
                  title="Lectura automática en tiempo real"
                  className={`inline-flex h-9 w-9 items-center justify-center gap-1.5 rounded-lg border text-xs font-medium transition-colors whitespace-nowrap shrink-0 lg:w-auto lg:px-3 ${
                    settings.voice.realtimeTts
                      ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-zinc-900 dark:text-zinc-50'
                      : 'border-zinc-200/80 bg-white/80 text-zinc-600 hover:bg-zinc-100 dark:border-zinc-800 dark:bg-zinc-900/80 dark:text-zinc-300 dark:hover:bg-zinc-800'
                  }`}
                >
                  <Volume2 className="h-3.5 w-3.5" />
                  <span className="hidden lg:inline">
                    {settings.voice.realtimeTts ? 'Lectura activa' : 'Lectura en vivo'}
                  </span>
                </button>
              )}

              <button
                type="button"
                onClick={() => {
                  setDrawerTab('appearance');
                  setDrawerOpen(true);
                }}
                title="Abrir ajustes"
                className="inline-flex h-9 w-9 items-center justify-center gap-1.5 rounded-lg border border-zinc-200/80 bg-white/80 text-xs font-medium text-zinc-700 transition-colors hover:bg-zinc-100 dark:border-zinc-800 dark:bg-zinc-900/80 dark:text-zinc-300 dark:hover:bg-zinc-800 whitespace-nowrap shrink-0 lg:w-auto lg:px-3"
              >
                <SlidersHorizontal className="h-3.5 w-3.5" />
                <span className="hidden lg:inline">Ajustes</span>
              </button>

              <button
                type="button"
                onClick={handleNewChat}
                className="inline-flex h-9 items-center justify-center rounded-lg px-2.5 text-xs font-medium text-white shadow-xs transition-opacity hover:opacity-95 whitespace-nowrap shrink-0 sm:px-3.5"
                style={{ background: 'var(--accent-gradient)' }}
              >
                <span className="sm:hidden">Nuevo</span>
                <span className="hidden sm:inline">Nuevo chat</span>
              </button>
            </div>
          </header>

          {/* Ephemeral Feedback Notice */}
          {bannerNotice && (
            <div className="border-b border-zinc-200/80 bg-[var(--accent-soft)] px-4 py-2 text-center text-xs font-medium text-[var(--accent-strong)] backdrop-blur-md dark:border-zinc-800/80">
              {bannerNotice}
            </div>
          )}

          {/* Conversation Viewport */}
          <main className="flex-1 overflow-x-hidden overflow-y-auto px-3 sm:px-6">
            {/* Live Reactive Presence Strip inside scrollable viewport */}
            {activeConversation &&
              activeConversation.messages.length > 0 &&
              settings.appearance.showPresenceBanner && (
                <div className={`mx-auto mt-3 w-full ${containerWidthClass}`}>
                  <div className="flex h-12 items-center justify-between gap-2.5 rounded-2xl border border-zinc-200/70 bg-white/70 px-3 backdrop-blur-md dark:border-zinc-800/70 dark:bg-zinc-900/65 sm:h-14 sm:gap-4 sm:px-4">
                    <div className="flex min-w-0 items-center gap-2.5">
                      <AssistantAvatar
                        src={activePersona.avatarUrl}
                        name={settings.appearance.assistantName || 'Nexo'}
                        size="sm"
                      />
                      <div className="hidden min-w-0 min-[420px]:block">
                        <div className="truncate text-xs font-semibold text-zinc-900 dark:text-zinc-100">
                          {activePersona.name}
                        </div>
                        <div className="truncate text-[11px] text-zinc-500 dark:text-zinc-400">
                          {stateLabel}
                        </div>
                      </div>
                    </div>

                    <div className="relative h-8 min-w-[80px] flex-1 max-w-md overflow-hidden rounded-xl border border-zinc-200/60 bg-white/50 dark:border-zinc-800/70 dark:bg-zinc-950/50 sm:h-10">
                      <AssistantStageCanvas
                        state={visualState}
                        primaryColor={activeAccentTheme.hex}
                        secondaryColor={activeAccentTheme.secondaryHex}
                        tertiaryColor={activeAccentTheme.tertiaryHex}
                        mode="banner"
                        className="h-full w-full"
                      />
                    </div>

                    <button
                      type="button"
                      onClick={() => setVisualStageOpen(true)}
                      className="shrink-0 rounded-lg border border-zinc-200/80 bg-white/85 px-2.5 py-1.5 text-[11px] font-medium text-zinc-700 transition-colors hover:bg-white dark:border-zinc-800 dark:bg-zinc-900/85 dark:text-zinc-300 dark:hover:bg-zinc-900"
                    >
                      <span className="sm:hidden">Vista</span>
                      <span className="hidden sm:inline">Ampliar vista</span>
                    </button>
                  </div>
                </div>
              )}

            {!activeConversation || activeConversation.messages.length === 0 ? (
              <div className="mx-auto flex min-h-full max-w-4xl flex-col justify-center py-4 sm:py-8">
                {/* Visual Hero Stage with Artwork + Reactive Canvas */}
                <div className="relative mb-5 overflow-hidden rounded-2xl border border-zinc-200/80 shadow-xl dark:border-zinc-800 sm:mb-6 sm:rounded-3xl">
                  <div className="relative flex min-h-[220px] w-full flex-col justify-end sm:min-h-[268px]">
                    {!heroImageError ? (
                      <img
                        src={HERO_BACKDROP_URL}
                        alt="Espacio creativo luminoso con vitrales de colores"
                        referrerPolicy="no-referrer"
                        onError={() => setHeroImageError(true)}
                        className="absolute inset-0 h-full w-full object-cover"
                      />
                    ) : (
                      <div
                        className="absolute inset-0 h-full w-full"
                        style={{ background: 'var(--accent-gradient)' }}
                      />
                    )}
                    <div className="absolute inset-0 bg-gradient-to-t from-zinc-950/92 via-zinc-950/55 to-zinc-950/20" />

                    {/* Live Reactive Wave Overlay */}
                    <AssistantStageCanvas
                      state={visualState}
                      primaryColor={activeAccentTheme.hex}
                      secondaryColor={activeAccentTheme.secondaryHex}
                      tertiaryColor={activeAccentTheme.tertiaryHex}
                      mode="banner"
                      className="pointer-events-none absolute inset-x-0 bottom-0 h-24 w-full opacity-75 sm:h-28"
                    />

                    <div className="relative z-10 flex flex-col gap-3.5 p-4 sm:flex-row sm:items-end sm:justify-between sm:p-7">
                      <div className="flex items-end gap-3 sm:gap-4">
                        <AssistantAvatar
                          src={activePersona.avatarUrl}
                          name={settings.appearance.assistantName || 'Nexo'}
                          size="lg"
                          className="h-14 w-14 shrink-0 ring-2 ring-white/50 sm:h-20 sm:w-20"
                        />
                        <div className="min-w-0">
                          <div className="mb-1 flex flex-wrap items-center gap-1.5 text-[11px] text-zinc-200/95 sm:mb-1.5 sm:gap-2 sm:text-xs">
                            <span>{activeProvider.label}</span>
                            <span aria-hidden="true">·</span>
                            <span className="truncate font-mono max-w-[140px] sm:max-w-none">{activeProvider.model}</span>
                            <span className="hidden sm:inline" aria-hidden="true">·</span>
                            <span className="hidden sm:inline">{activePersona.name}</span>
                          </div>
                          <h1 className="font-display text-xl font-semibold tracking-tight text-white sm:text-3xl text-balance">
                            Hola, soy {settings.appearance.assistantName || 'Nexo'}. ¿Creamos algo hoy?
                          </h1>
                        </div>
                      </div>

                      <div className="flex shrink-0 items-center gap-2">
                        <button
                          type="button"
                          onClick={() => setVisualStageOpen(true)}
                          className="inline-flex h-9 items-center gap-1.5 rounded-xl px-3.5 text-xs font-medium text-white shadow-sm transition-opacity hover:opacity-95 whitespace-nowrap"
                          style={{ background: 'var(--accent-gradient)' }}
                        >
                          <AudioWaveform className="h-3.5 w-3.5" />
                          <span>Modo Escenario</span>
                        </button>
                      </div>
                    </div>
                  </div>
                </div>

                {/* 1-Click Color-Coded Engine Bar */}
                <div className="mb-6">
                  <div className="mb-2 flex flex-wrap items-center justify-between gap-2 text-xs">
                    <span className="font-semibold text-zinc-700 dark:text-zinc-300">
                      Motores disponibles
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        setDrawerTab('connections');
                        setDrawerOpen(true);
                      }}
                      className="font-medium text-[var(--accent)] hover:underline whitespace-nowrap"
                    >
                      Configurar URLs y modelos
                    </button>
                  </div>
                  <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                    {PROVIDER_CARDS.map((card) => {
                      const p = settings.providers[card.id];
                      const pVis = PROVIDER_VISUALS[card.id];
                      const isActive = settings.activeProviderId === card.id;
                      return (
                        <button
                          key={card.id}
                          type="button"
                          onClick={() =>
                            setSettings((prev) => ({
                              ...prev,
                              activeProviderId: card.id,
                            }))
                          }
                          className={`group relative overflow-hidden rounded-2xl border p-3 text-left backdrop-blur-md transition-all ${
                            isActive
                              ? 'bg-white/95 shadow-sm dark:bg-zinc-900/95'
                              : 'border-zinc-200/80 bg-white/75 hover:bg-white/95 dark:border-zinc-800/80 dark:bg-zinc-900/60 dark:hover:bg-zinc-900/90'
                          }`}
                          style={
                            isActive
                              ? {
                                  borderColor: pVis.color,
                                  boxShadow: `0 0 0 1px ${pVis.color}`,
                                }
                              : undefined
                          }
                        >
                          <div
                            className="mb-2 h-1.5 w-10 rounded-full"
                            style={{ background: pVis.gradient }}
                          />
                          <div className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">
                            {p.label}
                          </div>
                          <div className="mt-0.5 truncate font-mono text-[11px] text-zinc-500 dark:text-zinc-400">
                            {p.model}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Visual Persona Gallery Strip */}
                <div className="mb-6">
                  <div className="mb-2 flex flex-wrap items-center justify-between gap-2 text-xs">
                    <span className="font-semibold text-zinc-700 dark:text-zinc-300">
                      Personalidad visual del asistente
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        setDrawerTab('voice');
                        setDrawerOpen(true);
                      }}
                      className="font-medium text-[var(--accent)] hover:underline whitespace-nowrap"
                    >
                      Ver comandos de voz
                    </button>
                  </div>
                  <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                    {settings.personas.map((persona) => {
                      const selected = persona.id === settings.activePersonaId;
                      return (
                        <button
                          key={persona.id}
                          type="button"
                          onClick={() =>
                            setSettings((prev) => ({
                              ...prev,
                              activePersonaId: persona.id,
                            }))
                          }
                          className={`group overflow-hidden rounded-2xl border text-left backdrop-blur-md transition-all ${
                            selected
                              ? 'border-[var(--accent)] bg-[var(--accent-soft)] shadow-sm ring-1 ring-[var(--accent)]'
                              : 'border-zinc-200/80 bg-white/80 hover:border-zinc-300 hover:bg-white dark:border-zinc-800/80 dark:bg-zinc-900/65 dark:hover:border-zinc-700'
                          }`}
                        >
                          <div className="relative h-24 w-full overflow-hidden bg-zinc-100 dark:bg-zinc-900">
                            {persona.avatarUrl ? (
                              <img
                                src={persona.avatarUrl}
                                alt={persona.name}
                                referrerPolicy="no-referrer"
                                className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                              />
                            ) : (
                              <div
                                className="h-full w-full"
                                style={{ background: 'var(--accent-gradient)' }}
                              />
                            )}
                          </div>
                          <div className="p-2.5">
                            <div className="truncate text-xs font-semibold text-zinc-900 dark:text-zinc-100">
                              {persona.name}
                            </div>
                            <div className="truncate text-[11px] text-zinc-500 dark:text-zinc-400">
                              {persona.roleTitle}
                            </div>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Colorful Starter Prompt Cards */}
                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                  {STARTER_PROMPTS.map((item) => {
                    const Icon = item.icon;
                    return (
                      <button
                        key={item.title}
                        type="button"
                        onClick={() => sendMessage(item.prompt)}
                        className="group flex items-start gap-3.5 rounded-2xl border border-zinc-200/80 bg-white/85 p-4 text-left backdrop-blur-md transition-all hover:-translate-y-0.5 hover:border-zinc-300 hover:shadow-md dark:border-zinc-800/80 dark:bg-zinc-900/75 dark:hover:border-zinc-700"
                      >
                        <span
                          className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl transition-transform group-hover:scale-105"
                          style={{
                            backgroundColor: item.bgSoft,
                            color: item.color,
                          }}
                        >
                          <Icon className="h-4.5 w-4.5" />
                        </span>
                        <div className="min-w-0">
                          <span className="block text-xs font-semibold text-zinc-900 dark:text-zinc-100">
                            {item.title}
                          </span>
                          <span className="mt-1 line-clamp-2 block text-xs leading-relaxed text-zinc-500 dark:text-zinc-400">
                            {item.prompt}
                          </span>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            ) : (
              <div className={`mx-auto w-full ${containerWidthClass} ${densitySpacing}`}>
                {activeConversation.messages.map((msg, idx) => {
                  const isUser = msg.role === 'user';
                  const isLastAssistant =
                    !isUser && idx === activeConversation.messages.length - 1;

                  if (isUser) {
                    return (
                      <div key={msg.id} className="flex justify-end">
                        <div className="max-w-[85%] sm:max-w-[78%]">
                          <div
                            className="rounded-2xl rounded-br-sm px-4 py-2.5 text-white shadow-sm"
                            style={{ background: 'var(--accent-gradient)' }}
                          >
                            <p className={`whitespace-pre-wrap leading-relaxed ${fontSizeClass}`}>
                              {msg.content}
                            </p>
                          </div>
                          {settings.appearance.showTimestamps && (
                            <div className="mt-1 text-right font-mono text-[11px] tabular-nums text-zinc-400">
                              {formatTime(msg.createdAt)}
                            </div>
                          )}
                        </div>
                      </div>
                    );
                  }

                  const readingThis = isSpeaking && speakingMessageId === msg.id;

                  return (
                    <article key={msg.id} className="group flex min-w-0 items-start gap-2.5 sm:gap-3.5">
                      <AssistantAvatar
                        src={activePersona.avatarUrl}
                        name={settings.appearance.assistantName || 'Nexo'}
                        size="md"
                        className="mt-0.5 h-8 w-8 sm:h-9 sm:w-9"
                      />

                      <div className="min-w-0 flex-1">
                        <div className="mb-1.5 flex flex-wrap items-center gap-1.5 text-xs text-zinc-500 dark:text-zinc-400 sm:gap-2">
                          <span className="font-semibold text-zinc-900 dark:text-zinc-100">
                            {settings.appearance.assistantName || 'Nexo'}
                          </span>
                          {msg.model && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="truncate font-mono text-[11px] max-w-[140px] sm:max-w-none">{msg.model}</span>
                            </>
                          )}
                          {settings.appearance.showTimestamps && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="font-mono text-[11px] tabular-nums">
                                {formatTime(msg.createdAt)}
                              </span>
                            </>
                          )}
                          {readingThis && (
                            <>
                              <span aria-hidden="true">·</span>
                              <VoiceVisualizer active={true} mode="speaking" bars={5} />
                            </>
                          )}
                        </div>

                        <div
                          className={`min-w-0 overflow-hidden ${fontSizeClass} ${
                            msg.isError
                              ? 'rounded-2xl border border-red-200 bg-red-50/90 px-3.5 py-2.5 text-red-800 backdrop-blur-md dark:border-red-900/60 dark:bg-red-950/50 dark:text-red-300 sm:px-4 sm:py-3'
                              : 'rounded-2xl border border-zinc-200/80 bg-white/85 px-3.5 py-2.5 text-zinc-800 shadow-xs backdrop-blur-md dark:border-zinc-800/80 dark:bg-zinc-900/80 dark:text-zinc-200 sm:px-4 sm:py-3'
                          }`}
                        >
                          {msg.content ? (
                            <MarkdownMessage content={msg.content} />
                          ) : (
                            <div className="flex items-center gap-2.5 py-0.5 text-xs text-zinc-500 dark:text-zinc-400">
                              <VoiceVisualizer active={true} mode="thinking" bars={5} />
                              <span>Pensando respuesta...</span>
                            </div>
                          )}
                        </div>

                        {msg.content && !(isStreaming && isLastAssistant) && (
                          <div className="mt-1.5 flex flex-wrap items-center gap-1 opacity-100 transition-opacity sm:mt-2 sm:opacity-0 sm:group-hover:opacity-100 sm:focus-within:opacity-100">
                            <button
                              type="button"
                              onClick={() => handleSpeakMessage(msg)}
                              className="inline-flex min-h-[34px] items-center gap-1 rounded-md px-2 py-1 text-[11px] font-medium text-zinc-600 transition-colors hover:bg-white/80 hover:text-zinc-900 dark:text-zinc-400 dark:hover:bg-zinc-900 dark:hover:text-zinc-100"
                            >
                              {readingThis ? (
                                <>
                                  <VolumeX className="h-3.5 w-3.5 text-[var(--accent)]" />
                                  <span>Detener</span>
                                </>
                              ) : (
                                <>
                                  <Volume2 className="h-3.5 w-3.5" />
                                  <span>Escuchar</span>
                                </>
                              )}
                            </button>

                            <button
                              type="button"
                              onClick={() => handleCopyMessage(msg)}
                              className="inline-flex min-h-[34px] items-center gap-1 rounded-md px-2 py-1 text-[11px] font-medium text-zinc-600 transition-colors hover:bg-white/80 hover:text-zinc-900 dark:text-zinc-400 dark:hover:bg-zinc-900 dark:hover:text-zinc-100"
                            >
                              {copiedMessageId === msg.id ? (
                                <>
                                  <Check className="h-3.5 w-3.5 text-emerald-500" />
                                  <span>Copiado</span>
                                </>
                              ) : (
                                <>
                                  <Copy className="h-3.5 w-3.5" />
                                  <span>Copiar</span>
                                </>
                              )}
                            </button>

                            {isLastAssistant && (
                              <button
                                type="button"
                                onClick={handleRegenerateLast}
                                className="inline-flex min-h-[34px] items-center gap-1 rounded-md px-2 py-1 text-[11px] font-medium text-zinc-600 transition-colors hover:bg-white/80 hover:text-zinc-900 dark:text-zinc-400 dark:hover:bg-zinc-900 dark:hover:text-zinc-100"
                              >
                                <RotateCcw className="h-3.5 w-3.5" />
                                <span>Regenerar</span>
                              </button>
                            )}
                          </div>
                        )}
                      </div>
                    </article>
                  );
                })}
                <div ref={messagesEndRef} className="h-2" />
              </div>
            )}
          </main>

          {/* Composer */}
          <footer className="shrink-0 border-t border-zinc-200/80 bg-white/75 px-3 pt-2.5 pb-[max(0.65rem,env(safe-area-inset-bottom))] backdrop-blur-xl dark:border-zinc-800/80 dark:bg-zinc-950/75 sm:px-6 sm:py-3">
            <div className={`mx-auto w-full ${containerWidthClass}`}>
              {isListening && (
                <div className="mb-2 flex items-center justify-between gap-3 rounded-xl border border-[var(--accent)]/30 bg-[var(--accent-soft)] px-3 py-2 text-xs backdrop-blur-md sm:px-3.5">
                  <div className="flex min-w-0 items-center gap-2.5 sm:gap-3">
                    <VoiceVisualizer active={true} mode="listening" bars={7} />
                    <span className="truncate font-medium text-zinc-800 dark:text-zinc-100">
                      {interimTranscript
                        ? interimTranscript
                        : 'Escuchando comando o mensaje...'}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={stopVoiceRecognition}
                    className="shrink-0 font-semibold text-[var(--accent-strong)] hover:underline"
                  >
                    Detener
                  </button>
                </div>
              )}

              <div className="flex items-end gap-2 rounded-2xl border border-zinc-200/90 bg-white/95 p-1.5 shadow-xs focus-within:border-[var(--accent)] focus-within:ring-2 focus-within:ring-[var(--accent-soft)] dark:border-zinc-800 dark:bg-zinc-900/90 sm:p-2">
                <button
                  type="button"
                  onClick={toggleMicrophone}
                  title={
                    isListening
                      ? 'Detener micrófono'
                      : 'Dictado y comandos de voz'
                  }
                  className={`inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl transition-colors sm:h-10 sm:w-10 ${
                    isListening
                      ? 'text-white shadow-xs'
                      : 'bg-zinc-100 text-zinc-600 hover:bg-[var(--accent-soft)] hover:text-[var(--accent-strong)] dark:bg-zinc-800 dark:text-zinc-300'
                  }`}
                  style={
                    isListening ? { background: 'var(--accent-gradient)' } : undefined
                  }
                  aria-label={isListening ? 'Detener micrófono' : 'Activar micrófono'}
                >
                  {isListening ? (
                    <MicOff className="h-4 w-4" />
                  ) : (
                    <Mic className="h-4 w-4" />
                  )}
                </button>

                <textarea
                  ref={textareaRef}
                  rows={1}
                  value={input}
                  onChange={(e) => setInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && !e.shiftKey) {
                      e.preventDefault();
                      sendMessage(input);
                    }
                  }}
                  placeholder={`Escribe a ${settings.appearance.assistantName || 'Nexo'} o habla por el micrófono...`}
                  className="max-h-44 min-h-[42px] flex-1 resize-none bg-transparent py-2 text-sm text-zinc-900 placeholder:text-zinc-400 focus:outline-none dark:text-zinc-100 sm:min-h-[40px]"
                />

                {isStreaming ? (
                  <button
                    type="button"
                    onClick={handleStopGenerating}
                    title="Detener respuesta"
                    className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-zinc-900 text-white transition-colors hover:bg-zinc-700 dark:bg-zinc-100 dark:text-zinc-900 dark:hover:bg-zinc-300 sm:h-10 sm:w-10"
                    aria-label="Detener generación"
                  >
                    <Square className="h-3.5 w-3.5 fill-current" />
                  </button>
                ) : (
                  <button
                    type="button"
                    disabled={!input.trim()}
                    onClick={() => sendMessage(input)}
                    title="Enviar mensaje"
                    className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-white shadow-xs transition-opacity disabled:opacity-35 sm:h-10 sm:w-10"
                    style={{ background: 'var(--accent-gradient)' }}
                    aria-label="Enviar mensaje"
                  >
                    <ArrowUp className="h-4 w-4" />
                  </button>
                )}
              </div>

              <div className="mt-1.5 hidden items-center justify-between px-1 text-[11px] text-zinc-500 dark:text-zinc-400 sm:flex">
                <span>Enter para enviar · Shift + Enter salto de línea</span>
                <span>
                  Historial guardado localmente en el navegador
                </span>
              </div>
            </div>
          </footer>
        </div>
      </div>

      {/* Full-Screen Interactive Visual Stage Overlay */}
      {visualStageOpen && (
        <div className="nexo-bg-aurora fixed inset-0 z-50 flex flex-col bg-zinc-950/95 text-zinc-50 backdrop-blur-2xl">
          <div
            className="h-1 w-full shrink-0"
            style={{ background: 'var(--accent-gradient)' }}
          />

          <div className="flex items-center justify-between gap-3 px-4 py-3 sm:px-6 sm:py-4">
            <div className="flex min-w-0 items-center gap-2.5 sm:gap-3">
              <AssistantAvatar
                src={activePersona.avatarUrl}
                name={settings.appearance.assistantName || 'Nexo'}
                size="sm"
              />
              <div className="min-w-0">
                <div className="font-display truncate text-sm font-semibold text-white">
                  {settings.appearance.assistantName || 'Nexo'} · {activePersona.name}
                </div>
                <div className="truncate font-mono text-[11px] text-zinc-400">
                  {activeProvider.label} / {activeProvider.model}
                </div>
              </div>
            </div>

            <button
              type="button"
              onClick={() => setVisualStageOpen(false)}
              className="inline-flex h-9 shrink-0 items-center gap-2 rounded-xl border border-white/15 bg-white/10 px-3 text-xs font-medium text-white transition-colors hover:bg-white/20 sm:px-3.5"
            >
              <Minimize2 className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Volver al chat</span>
              <span className="sm:hidden">Cerrar</span>
            </button>
          </div>

          <div className="relative flex flex-1 flex-col items-center justify-center overflow-y-auto px-4 py-4 sm:px-6">
            <div className="relative flex h-56 w-56 shrink-0 items-center justify-center sm:h-80 sm:w-80 md:h-96 md:w-96">
              <AssistantStageCanvas
                state={visualState}
                primaryColor={activeAccentTheme.hex}
                secondaryColor={activeAccentTheme.secondaryHex}
                tertiaryColor={activeAccentTheme.tertiaryHex}
                mode="stage"
                className="h-full w-full"
              />

              <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
                <div
                  className="overflow-hidden rounded-full p-1 shadow-2xl ring-2 ring-white/25"
                  style={{ background: 'var(--accent-gradient)' }}
                >
                  <AssistantAvatar
                    src={activePersona.avatarUrl}
                    name={settings.appearance.assistantName || 'Nexo'}
                    size="lg"
                    className="h-24 w-24 rounded-full sm:h-32 sm:w-32 md:h-36 md:w-36"
                  />
                </div>
              </div>
            </div>

            <div className="mt-2 text-center">
              <div className="font-display text-lg font-semibold text-white sm:text-xl">
                {stateLabel}
              </div>
              {isListening && interimTranscript && (
                <p className="mt-2 max-w-xl text-sm text-zinc-200">
                  «{interimTranscript}»
                </p>
              )}
            </div>

            {latestAssistantMessage && latestAssistantMessage.content && (
              <div className="mt-4 max-h-36 w-full max-w-2xl overflow-y-auto rounded-2xl border border-white/15 bg-white/10 p-3.5 text-xs leading-relaxed text-zinc-100 backdrop-blur-md sm:mt-6 sm:max-h-44 sm:p-4 sm:text-sm">
                {latestAssistantMessage.content}
              </div>
            )}
          </div>

          <div className="flex flex-wrap items-center justify-center gap-2.5 border-t border-white/10 px-4 pt-3.5 pb-[max(1rem,env(safe-area-inset-bottom))] sm:gap-3 sm:px-6 sm:py-5">
            <button
              type="button"
              onClick={toggleMicrophone}
              className="inline-flex h-11 items-center gap-2 rounded-2xl px-5 text-sm font-semibold text-white shadow-lg transition-transform active:scale-95 sm:h-12 sm:px-6"
              style={{
                background: isListening
                  ? '#e11d48'
                  : 'var(--accent-gradient)',
              }}
            >
              {isListening ? (
                <>
                  <MicOff className="h-4 w-4" />
                  <span>Detener micrófono</span>
                </>
              ) : (
                <>
                  <Mic className="h-4 w-4" />
                  <span>Hablar ahora</span>
                </>
              )}
            </button>

            <button
              type="button"
              onClick={() =>
                setSettings((prev) => ({
                  ...prev,
                  voice: {
                    ...prev.voice,
                    realtimeTts: !prev.voice.realtimeTts,
                  },
                }))
              }
              className={`inline-flex h-11 items-center gap-2 rounded-2xl border px-4 text-xs font-medium transition-colors sm:h-12 ${
                settings.voice.realtimeTts
                  ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-white'
                  : 'border-white/15 bg-white/5 text-zinc-300 hover:bg-white/10'
              }`}
            >
              <Volume2 className="h-4 w-4" />
              <span>
                {settings.voice.realtimeTts
                  ? 'Lectura activa'
                  : 'Lectura en vivo'}
              </span>
            </button>

            {isSpeaking && (
              <button
                type="button"
                onClick={() => speechQueueRef.current?.stop()}
                className="inline-flex h-11 items-center gap-2 rounded-2xl border border-white/15 bg-white/10 px-4 text-xs font-medium text-white hover:bg-white/20 sm:h-12"
              >
                <VolumeX className="h-4 w-4" />
                <span>Silenciar</span>
              </button>
            )}
          </div>
        </div>
      )}

      <SettingsDrawer
        isOpen={drawerOpen}
        initialTab={drawerTab}
        settings={settings}
        capabilities={capabilities}
        onClose={() => setDrawerOpen(false)}
        onUpdateSettings={(updater) => setSettings(updater)}
        onTestVoice={() =>
          speechQueueRef.current?.speakFull(
            `Hola, soy ${settings.appearance.assistantName || 'Nexo'}. La lectura en tiempo real está lista.`
          )
        }
      />
    </div>
  );
}
