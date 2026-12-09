import {
  AccentPreset,
  AppSettings,
  Conversation,
  PersonaPreset,
  ProviderConfig,
  ProviderId,
} from '../types/assistant';

const CONVERSATIONS_KEY = 'nexo_conversations_v1';
const SETTINGS_KEY = 'nexo_settings_v1';
const ACTIVE_CHAT_KEY = 'nexo_active_chat_v1';

export const HERO_BACKDROP_URL =
  '/src/assets/images/hero_atelier_backdrop_1796833925064.jpg';

export const PROVIDER_VISUALS: Record<
  ProviderId,
  { color: string; gradient: string; tagline: string }
> = {
  gemini: {
    color: '#2563eb',
    gradient: 'linear-gradient(135deg, #2563eb 0%, #0284c7 100%)',
    tagline: 'Nube integrada',
  },
  ollama: {
    color: '#059669',
    gradient: 'linear-gradient(135deg, #059669 0%, #0d9488 100%)',
    tagline: 'Local en tu equipo',
  },
  hermes: {
    color: '#d97706',
    gradient: 'linear-gradient(135deg, #d97706 0%, #ea580c 100%)',
    tagline: 'Razonamiento abierto',
  },
  external: {
    color: '#7c3aed',
    gradient: 'linear-gradient(135deg, #7c3aed 0%, #db2777 100%)',
    tagline: 'Endpoint OpenAI',
  },
};

export const ACCENT_THEMES: Record<
  AccentPreset,
  {
    label: string;
    hex: string;
    secondaryHex: string;
    tertiaryHex: string;
    hover: string;
    gradient: string;
    softLight: string;
    softDark: string;
    strongLight: string;
    strongDark: string;
    wash1Light: string;
    wash2Light: string;
    wash3Light: string;
    wash1Dark: string;
    wash2Dark: string;
    wash3Dark: string;
  }
> = {
  cobalt: {
    label: 'Océano Vivo',
    hex: '#2563eb',
    secondaryHex: '#0891b2',
    tertiaryHex: '#f59e0b',
    hover: '#1d4ed8',
    gradient: 'linear-gradient(135deg, #2563eb 0%, #0284c7 55%, #0d9488 100%)',
    softLight: 'rgba(37, 99, 235, 0.11)',
    softDark: 'rgba(59, 130, 246, 0.2)',
    strongLight: '#1e40af',
    strongDark: '#93c5fd',
    wash1Light: 'rgba(37, 99, 235, 0.22)',
    wash2Light: 'rgba(13, 148, 136, 0.18)',
    wash3Light: 'rgba(245, 158, 11, 0.14)',
    wash1Dark: 'rgba(37, 99, 235, 0.30)',
    wash2Dark: 'rgba(6, 182, 212, 0.22)',
    wash3Dark: 'rgba(245, 158, 11, 0.14)',
  },
  emerald: {
    label: 'Selva Jade',
    hex: '#059669',
    secondaryHex: '#0d9488',
    tertiaryHex: '#eab308',
    hover: '#047857',
    gradient: 'linear-gradient(135deg, #059669 0%, #0d9488 55%, #0284c7 100%)',
    softLight: 'rgba(5, 150, 105, 0.12)',
    softDark: 'rgba(16, 185, 129, 0.22)',
    strongLight: '#065f46',
    strongDark: '#6ee7b7',
    wash1Light: 'rgba(5, 150, 105, 0.22)',
    wash2Light: 'rgba(14, 165, 233, 0.17)',
    wash3Light: 'rgba(234, 179, 8, 0.14)',
    wash1Dark: 'rgba(16, 185, 129, 0.28)',
    wash2Dark: 'rgba(14, 165, 233, 0.20)',
    wash3Dark: 'rgba(234, 179, 8, 0.14)',
  },
  amber: {
    label: 'Sol de Ámbar',
    hex: '#d97706',
    secondaryHex: '#ea580c',
    tertiaryHex: '#e11d48',
    hover: '#b45309',
    gradient: 'linear-gradient(135deg, #f59e0b 0%, #ea580c 55%, #e11d48 100%)',
    softLight: 'rgba(217, 119, 6, 0.13)',
    softDark: 'rgba(245, 158, 11, 0.22)',
    strongLight: '#92400e',
    strongDark: '#fcd34d',
    wash1Light: 'rgba(245, 158, 11, 0.24)',
    wash2Light: 'rgba(234, 88, 12, 0.18)',
    wash3Light: 'rgba(225, 29, 72, 0.13)',
    wash1Dark: 'rgba(245, 158, 11, 0.26)',
    wash2Dark: 'rgba(234, 88, 12, 0.21)',
    wash3Dark: 'rgba(225, 29, 72, 0.16)',
  },
  rose: {
    label: 'Coral Carmín',
    hex: '#e11d48',
    secondaryHex: '#c026d3',
    tertiaryHex: '#f97316',
    hover: '#be123c',
    gradient: 'linear-gradient(135deg, #e11d48 0%, #db2777 55%, #f97316 100%)',
    softLight: 'rgba(225, 29, 72, 0.12)',
    softDark: 'rgba(244, 63, 94, 0.22)',
    strongLight: '#9f1239',
    strongDark: '#fda4af',
    wash1Light: 'rgba(225, 29, 72, 0.22)',
    wash2Light: 'rgba(249, 115, 22, 0.18)',
    wash3Light: 'rgba(192, 38, 211, 0.14)',
    wash1Dark: 'rgba(225, 29, 72, 0.28)',
    wash2Dark: 'rgba(249, 115, 22, 0.20)',
    wash3Dark: 'rgba(192, 38, 211, 0.18)',
  },
  violet: {
    label: 'Aurora Índigo',
    hex: '#4f46e5',
    secondaryHex: '#9333ea',
    tertiaryHex: '#06b6d4',
    hover: '#4338ca',
    gradient: 'linear-gradient(135deg, #4f46e5 0%, #7c3aed 55%, #0891b2 100%)',
    softLight: 'rgba(79, 70, 229, 0.12)',
    softDark: 'rgba(99, 102, 241, 0.22)',
    strongLight: '#3730a3',
    strongDark: '#a5b4fc',
    wash1Light: 'rgba(79, 70, 229, 0.22)',
    wash2Light: 'rgba(8, 145, 178, 0.18)',
    wash3Light: 'rgba(217, 70, 239, 0.14)',
    wash1Dark: 'rgba(79, 70, 229, 0.30)',
    wash2Dark: 'rgba(8, 145, 178, 0.22)',
    wash3Dark: 'rgba(217, 70, 239, 0.17)',
  },
  slate: {
    label: 'Prisma Urbano',
    hex: '#334155',
    secondaryHex: '#2563eb',
    tertiaryHex: '#d97706',
    hover: '#1e293b',
    gradient: 'linear-gradient(135deg, #334155 0%, #2563eb 60%, #0d9488 100%)',
    softLight: 'rgba(51, 65, 85, 0.10)',
    softDark: 'rgba(148, 163, 184, 0.18)',
    strongLight: '#0f172a',
    strongDark: '#cbd5e1',
    wash1Light: 'rgba(37, 99, 235, 0.14)',
    wash2Light: 'rgba(217, 119, 6, 0.11)',
    wash3Light: 'rgba(13, 148, 136, 0.10)',
    wash1Dark: 'rgba(59, 130, 246, 0.20)',
    wash2Dark: 'rgba(245, 158, 11, 0.14)',
    wash3Dark: 'rgba(20, 184, 166, 0.14)',
  },
};

export const DEFAULT_PERSONAS: PersonaPreset[] = [
  {
    id: 'general',
    name: 'Asistente Integral',
    roleTitle: 'Respuestas claras y estructuradas',
    avatarUrl: '/src/assets/images/avatar_nexo_general_1796833923378.jpg',
    accentHex: '#2563eb',
    systemPrompt:
      'Eres Nexo, un asistente virtual claro, preciso y amable. Responde siempre en el idioma del usuario (por defecto español) con explicaciones prácticas y bien organizadas.',
  },
  {
    id: 'coder',
    name: 'Arquitecto de Software',
    roleTitle: 'Código limpio y depuración técnica',
    avatarUrl: '/src/assets/images/avatar_nexo_coder_1796833923929.jpg',
    accentHex: '#059669',
    systemPrompt:
      'Eres un ingeniero de software senior. Ofrece soluciones directas, código limpio y seguro con buenas prácticas, evitando rodeos innecesarios.',
  },
  {
    id: 'voice_concise',
    name: 'Modo Voz Breve',
    roleTitle: 'Ideal para lectura en tiempo real',
    avatarUrl: '/src/assets/images/avatar_nexo_voice_1796833924253.jpg',
    accentHex: '#ea580c',
    systemPrompt:
      'Eres un asistente optimizado para conversación hablada. Responde de forma concisa en 2 a 4 oraciones naturales, evitando tablas complejas o bloques extensos salvo que se pidan explícitamente.',
  },
  {
    id: 'editorial',
    name: 'Editor y Redactor',
    roleTitle: 'Síntesis, tono y estilo profesional',
    avatarUrl: '/src/assets/images/avatar_nexo_editorial_1796833924312.jpg',
    accentHex: '#be185d',
    systemPrompt:
      'Eres un editor profesional especializado en redacción clara, corrección de estilo y comunicación ejecutiva en español.',
  },
];

export const DEFAULT_PROVIDERS: Record<ProviderId, ProviderConfig> = {
  gemini: {
    id: 'gemini',
    label: 'Gemini Integrado',
    baseUrl: '/api/chat/gemini',
    model: 'gemini-4-hydrogen',
    transport: 'server',
    temperature: 0.7,
    discoveredModels: ['gemini-4-hydrogen', 'gemini-3.1-flash-lite'],
  },
  ollama: {
    id: 'ollama',
    label: 'Ollama',
    baseUrl: 'http://localhost:11434',
    model: 'llama3.2',
    transport: 'direct',
    temperature: 0.7,
    discoveredModels: ['llama3.2', 'qwen2.5:7b', 'mistral', 'hermes3'],
  },
  hermes: {
    id: 'hermes',
    label: 'Hermes',
    baseUrl: 'http://localhost:1234/v1',
    model: 'Hermes-3-Llama-3.1-8B',
    transport: 'direct',
    temperature: 0.7,
    discoveredModels: [
      'Hermes-3-Llama-3.1-8B',
      'Hermes-3-Llama-3.1-70B',
      'NousResearch/Hermes-3-Llama-3.1-405B',
      'hermes3:8b',
    ],
  },
  external: {
    id: 'external',
    label: 'API Externa',
    baseUrl: 'https://api.openai.com/v1',
    model: 'gpt-4o-mini',
    transport: 'proxy',
    temperature: 0.7,
    discoveredModels: [],
  },
};

export const DEFAULT_SETTINGS: AppSettings = {
  activeProviderId: 'gemini',
  providers: DEFAULT_PROVIDERS,
  activePersonaId: 'general',
  personas: DEFAULT_PERSONAS,
  voice: {
    language: 'es-ES',
    autoSendOnSilence: true,
    continuousListening: false,
    realtimeTts: false,
    voiceURI: '',
    rate: 1.05,
    pitch: 1.0,
  },
  appearance: {
    theme: 'light',
    accent: 'cobalt',
    backgroundStyle: 'mesh',
    showPresenceBanner: true,
    density: 'comfortable',
    width: 'standard',
    fontScale: 'md',
    assistantName: 'Nexo',
    showTimestamps: true,
  },
};

function mergePersonas(saved?: PersonaPreset[]): PersonaPreset[] {
  if (!Array.isArray(saved) || saved.length === 0) return DEFAULT_PERSONAS;
  return saved.map((p) => {
    const def = DEFAULT_PERSONAS.find((d) => d.id === p.id);
    return def
      ? {
          ...def,
          ...p,
          avatarUrl: p.avatarUrl || def.avatarUrl,
          accentHex: p.accentHex || def.accentHex,
        }
      : p;
  });
}

export function loadSettings(): AppSettings {
  try {
    const raw = localStorage.getItem(SETTINGS_KEY);
    if (!raw) return DEFAULT_SETTINGS;
    const parsed = JSON.parse(raw) as Partial<AppSettings>;
    return {
      activeProviderId: parsed.activeProviderId || DEFAULT_SETTINGS.activeProviderId,
      providers: {
        gemini: { ...DEFAULT_PROVIDERS.gemini, ...parsed.providers?.gemini },
        ollama: { ...DEFAULT_PROVIDERS.ollama, ...parsed.providers?.ollama },
        hermes: { ...DEFAULT_PROVIDERS.hermes, ...parsed.providers?.hermes },
        external: { ...DEFAULT_PROVIDERS.external, ...parsed.providers?.external },
      },
      activePersonaId: parsed.activePersonaId || DEFAULT_SETTINGS.activePersonaId,
      personas: mergePersonas(parsed.personas),
      voice: { ...DEFAULT_SETTINGS.voice, ...parsed.voice },
      appearance: { ...DEFAULT_SETTINGS.appearance, ...parsed.appearance },
    };
  } catch {
    return DEFAULT_SETTINGS;
  }
}

export function saveSettings(settings: AppSettings): void {
  try {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
  } catch {
    // Ignore storage quota errors gracefully
  }
}

export function loadConversations(): Conversation[] {
  try {
    const raw = localStorage.getItem(CONVERSATIONS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveConversations(conversations: Conversation[]): void {
  try {
    localStorage.setItem(CONVERSATIONS_KEY, JSON.stringify(conversations));
  } catch {
    // Ignore storage quota errors gracefully
  }
}

export function loadActiveChatId(): string | null {
  try {
    return localStorage.getItem(ACTIVE_CHAT_KEY);
  } catch {
    return null;
  }
}

export function saveActiveChatId(id: string | null): void {
  try {
    if (id) {
      localStorage.setItem(ACTIVE_CHAT_KEY, id);
    } else {
      localStorage.removeItem(ACTIVE_CHAT_KEY);
    }
  } catch {
    // Ignore
  }
}

export function createNewConversation(
  provider: ProviderConfig,
  personaId: string
): Conversation {
  const now = Date.now();
  return {
    id: `chat_${now}_${Math.random().toString(36).slice(2, 7)}`,
    title: 'Nueva conversación',
    createdAt: now,
    updatedAt: now,
    pinned: false,
    providerId: provider.id,
    model: provider.model,
    personaId,
    messages: [],
  };
}
