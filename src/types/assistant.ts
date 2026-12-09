export type ProviderId = 'gemini' | 'ollama' | 'hermes' | 'external';

export type TransportMode = 'server' | 'direct' | 'proxy';

export type ThemeMode = 'light' | 'dark' | 'system';

export type AccentPreset = 'cobalt' | 'emerald' | 'amber' | 'rose' | 'slate' | 'violet';

export type ChatDensity = 'comfortable' | 'compact';

export type ChatWidth = 'standard' | 'wide';

export type FontScale = 'sm' | 'md' | 'lg';

export interface ProviderConfig {
  id: ProviderId;
  label: string;
  baseUrl: string;
  model: string;
  transport: TransportMode;
  temperature: number;
  discoveredModels: string[];
}

export interface PersonaPreset {
  id: string;
  name: string;
  roleTitle: string;
  systemPrompt: string;
  avatarUrl?: string;
  accentHex?: string;
}

export interface VoiceSettings {
  language: string;
  autoSendOnSilence: boolean;
  continuousListening: boolean;
  realtimeTts: boolean;
  voiceURI: string;
  rate: number;
  pitch: number;
}

export type BackgroundStyle = 'mesh' | 'stained_glass' | 'aurora' | 'clean';

export interface AppearanceSettings {
  theme: ThemeMode;
  accent: AccentPreset;
  backgroundStyle: BackgroundStyle;
  showPresenceBanner: boolean;
  density: ChatDensity;
  width: ChatWidth;
  fontScale: FontScale;
  assistantName: string;
  showTimestamps: boolean;
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  createdAt: number;
  providerId?: ProviderId;
  model?: string;
  isError?: boolean;
}

export interface Conversation {
  id: string;
  title: string;
  createdAt: number;
  updatedAt: number;
  pinned: boolean;
  providerId: ProviderId;
  model: string;
  personaId: string;
  messages: ChatMessage[];
}

export interface ServerCapabilities {
  gemini: boolean;
  hermesKeyConfigured: boolean;
  externalKeyConfigured: boolean;
}

export interface AppSettings {
  activeProviderId: ProviderId;
  providers: Record<ProviderId, ProviderConfig>;
  activePersonaId: string;
  personas: PersonaPreset[];
  voice: VoiceSettings;
  appearance: AppearanceSettings;
}
