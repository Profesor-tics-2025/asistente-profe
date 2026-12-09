import React, { useEffect, useState } from 'react';
import {
  Check,
  Mic,
  Palette,
  RefreshCw,
  Server,
  Volume2,
  X,
} from 'lucide-react';
import {
  AccentPreset,
  AppSettings,
  BackgroundStyle,
  ProviderId,
  ServerCapabilities,
  ThemeMode,
} from '../types/assistant';
import { ACCENT_THEMES, PROVIDER_VISUALS } from '../services/storage';
import { testAndFetchModels } from '../services/aiClient';
import { AssistantAvatar } from './AssistantAvatar';

export type SettingsTab = 'connections' | 'appearance' | 'voice';

interface SettingsDrawerProps {
  isOpen: boolean;
  initialTab: SettingsTab;
  settings: AppSettings;
  capabilities: ServerCapabilities;
  onClose: () => void;
  onUpdateSettings: (updater: (prev: AppSettings) => AppSettings) => void;
  onTestVoice: () => void;
}

const PROVIDER_ORDER: ProviderId[] = ['gemini', 'ollama', 'hermes', 'external'];

const PROVIDER_DESCRIPTIONS: Record<ProviderId, string> = {
  gemini:
    'Motor integrado en el servidor mediante @google/genai. Funciona al instante sin configuración adicional.',
  ollama:
    'Conexión directa a tu instancia local o en red de Ollama (/api/chat y /api/tags).',
  hermes:
    'Compatible con modelos Nous Hermes locales (LM Studio, llama.cpp, Ollama) o endpoint remoto compatible OpenAI.',
  external:
    'Cualquier API externa compatible con OpenAI (/v1/chat/completions), ya sea directa o vía proxy del servidor.',
};

const VOICE_COMMAND_LIST = [
  { phrase: '«Nuevo chat»', action: 'Crea una nueva conversación vacía' },
  { phrase: '«Limpiar chat»', action: 'Vacía los mensajes del chat actual' },
  { phrase: '«Silencio» / «Detener lectura»', action: 'Detiene la lectura en voz alta al instante' },
  { phrase: '«Leer último mensaje»', action: 'Vuelve a leer la última respuesta' },
  { phrase: '«Modo oscuro» / «Modo claro»', action: 'Cambia el tema visual al momento' },
  { phrase: '«Activar lectura» / «Desactivar lectura»', action: 'Activa o pausa la lectura en tiempo real' },
];

export const SettingsDrawer: React.FC<SettingsDrawerProps> = ({
  isOpen,
  initialTab,
  settings,
  capabilities,
  onClose,
  onUpdateSettings,
  onTestVoice,
}) => {
  const [activeTab, setActiveTab] = useState<SettingsTab>(initialTab);
  const [testingProvider, setTestingProvider] = useState(false);
  const [testResult, setTestResult] = useState<{
    ok: boolean;
    message: string;
  } | null>(null);
  const [systemVoices, setSystemVoices] = useState<SpeechSynthesisVoice[]>([]);

  useEffect(() => {
    setActiveTab(initialTab);
    setTestResult(null);
  }, [initialTab, isOpen]);

  useEffect(() => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    const loadVoices = () => {
      const voices = window.speechSynthesis.getVoices();
      const sorted = [...voices].sort((a, b) => {
        const aEs = a.lang.toLowerCase().startsWith('es') ? 0 : 1;
        const bEs = b.lang.toLowerCase().startsWith('es') ? 0 : 1;
        if (aEs !== bEs) return aEs - bEs;
        return a.name.localeCompare(b.name);
      });
      setSystemVoices(sorted);
    };
    loadVoices();
    window.speechSynthesis.onvoiceschanged = loadVoices;
    return () => {
      window.speechSynthesis.onvoiceschanged = null;
    };
  }, []);

  if (!isOpen) return null;

  const activeProvider = settings.providers[settings.activeProviderId];
  const activePersona =
    settings.personas.find((p) => p.id === settings.activePersonaId) ||
    settings.personas[0];

  const handleTestConnection = async () => {
    setTestingProvider(true);
    setTestResult(null);
    try {
      const result = await testAndFetchModels(activeProvider);
      onUpdateSettings((prev) => {
        const current = prev.providers[prev.activeProviderId];
        const mergedModels = Array.from(
          new Set([...result.models, ...current.discoveredModels])
        ).filter(Boolean);
        return {
          ...prev,
          providers: {
            ...prev.providers,
            [prev.activeProviderId]: {
              ...current,
              discoveredModels: mergedModels,
              model:
                result.models.length > 0 && !result.models.includes(current.model)
                  ? result.models[0]
                  : current.model,
            },
          },
        };
      });
      setTestResult({ ok: true, message: result.message });
    } catch (err) {
      setTestResult({
        ok: false,
        message:
          err instanceof Error ? err.message : 'No se pudo verificar la conexión.',
      });
    } finally {
      setTestingProvider(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex justify-end">
      <div
        className="fixed inset-0 bg-zinc-950/45 backdrop-blur-[2px]"
        onClick={onClose}
        aria-hidden="true"
      />

      <div className="relative z-10 flex h-full w-full max-w-[470px] flex-col overflow-x-hidden border-l border-zinc-200 bg-white shadow-2xl dark:border-zinc-800 dark:bg-zinc-950">
        <div
          className="h-1 w-full shrink-0"
          style={{ background: 'var(--accent-gradient)' }}
        />

        {/* Drawer Header */}
        <div className="flex items-center justify-between gap-2 border-b border-zinc-200 px-4 py-3.5 dark:border-zinc-800 sm:px-5 sm:py-4">
          <div className="min-w-0">
            <h2 className="font-display truncate text-base font-semibold text-zinc-900 dark:text-zinc-50 sm:text-lg">
              Personalización y conexiones
            </h2>
            <p className="truncate text-xs text-zinc-500 dark:text-zinc-400">
              Motores de IA, atmósferas de color y voz en vivo
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-lg text-zinc-500 transition-colors hover:bg-zinc-100 hover:text-zinc-900 dark:text-zinc-400 dark:hover:bg-zinc-800 dark:hover:text-zinc-100"
            aria-label="Cerrar configuración"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Segmented Tab Bar */}
        <div className="border-b border-zinc-200 px-4 py-2.5 dark:border-zinc-800 sm:px-5">
          <div className="grid grid-cols-3 gap-1 rounded-xl bg-zinc-100 p-1 dark:bg-zinc-900">
            <button
              type="button"
              onClick={() => setActiveTab('connections')}
              className={`inline-flex min-h-[36px] items-center justify-center gap-1.5 rounded-lg px-2 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                activeTab === 'connections'
                  ? 'bg-white text-zinc-900 shadow-xs dark:bg-zinc-800 dark:text-zinc-50'
                  : 'text-zinc-600 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-100'
              }`}
            >
              <Server className="h-3.5 w-3.5 shrink-0" />
              <span className="truncate">Conexiones</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('appearance')}
              className={`inline-flex min-h-[36px] items-center justify-center gap-1.5 rounded-lg px-2 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                activeTab === 'appearance'
                  ? 'bg-white text-zinc-900 shadow-xs dark:bg-zinc-800 dark:text-zinc-50'
                  : 'text-zinc-600 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-100'
              }`}
            >
              <Palette className="h-3.5 w-3.5 shrink-0" />
              <span className="truncate">Colores</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('voice')}
              className={`inline-flex min-h-[36px] items-center justify-center gap-1.5 rounded-lg px-2 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                activeTab === 'voice'
                  ? 'bg-white text-zinc-900 shadow-xs dark:bg-zinc-800 dark:text-zinc-50'
                  : 'text-zinc-600 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-100'
              }`}
            >
              <Mic className="h-3.5 w-3.5 shrink-0" />
              <span className="truncate">Voz</span>
            </button>
          </div>
        </div>

        {/* Tab Body */}
        <div className="flex-1 space-y-6 overflow-y-auto px-4 py-4 sm:px-5 sm:py-5">
          {activeTab === 'connections' && (
            <>
              <section className="space-y-2.5">
                <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300">
                  Motor activo
                </label>
                <div className="grid grid-cols-1 gap-2.5 min-[360px]:grid-cols-2">
                  {PROVIDER_ORDER.map((id) => {
                    const p = settings.providers[id];
                    const pVis = PROVIDER_VISUALS[id];
                    const selected = settings.activeProviderId === id;
                    return (
                      <button
                        key={id}
                        type="button"
                        onClick={() => {
                          setTestResult(null);
                          onUpdateSettings((prev) => ({
                            ...prev,
                            activeProviderId: id,
                          }));
                        }}
                        className={`relative overflow-hidden rounded-xl border p-3 text-left transition-colors ${
                          selected
                            ? 'border-transparent text-zinc-900 shadow-sm ring-2 dark:text-zinc-50'
                            : 'border-zinc-200 bg-white text-zinc-700 hover:border-zinc-300 dark:border-zinc-800 dark:bg-zinc-900/50 dark:text-zinc-300 dark:hover:border-zinc-700'
                        }`}
                        style={
                          selected
                            ? {
                                borderColor: pVis.color,
                                boxShadow: `0 0 0 1px ${pVis.color}`,
                              }
                            : undefined
                        }
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-semibold">{p.label}</span>
                          <span
                            className="h-2.5 w-6 rounded-full"
                            style={{ background: pVis.gradient }}
                          />
                        </div>
                        <span className="mt-1 block w-full truncate font-mono text-[11px] text-zinc-500 dark:text-zinc-400">
                          {p.model}
                        </span>
                      </button>
                    );
                  })}
                </div>
                <p className="text-xs leading-relaxed text-zinc-500 dark:text-zinc-400">
                  {PROVIDER_DESCRIPTIONS[activeProvider.id]}
                </p>
              </section>

              {activeProvider.id !== 'gemini' && (
                <section className="space-y-3 border-t border-zinc-200 pt-4 dark:border-zinc-800">
                  <div>
                    <label className="mb-1.5 block text-xs font-medium text-zinc-700 dark:text-zinc-300">
                      URL del servidor
                    </label>
                    <input
                      type="url"
                      value={activeProvider.baseUrl}
                      onChange={(e) => {
                        const val = e.target.value;
                        onUpdateSettings((prev) => ({
                          ...prev,
                          providers: {
                            ...prev.providers,
                            [prev.activeProviderId]: {
                              ...prev.providers[prev.activeProviderId],
                              baseUrl: val,
                            },
                          },
                        }));
                      }}
                      placeholder={
                        activeProvider.id === 'ollama'
                          ? 'http://localhost:11434'
                          : 'http://localhost:1234/v1'
                      }
                      className="w-full rounded-lg border border-zinc-200 bg-white px-3 py-2 font-mono text-xs text-zinc-900 focus:border-[var(--accent)] focus:outline-none dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-100"
                    />
                  </div>

                  <div>
                    <label className="mb-1.5 block text-xs font-medium text-zinc-700 dark:text-zinc-300">
                      Modo de conexión
                    </label>
                    <div className="grid grid-cols-2 gap-1.5 rounded-lg bg-zinc-100 p-1 dark:bg-zinc-900">
                      <button
                        type="button"
                        onClick={() =>
                          onUpdateSettings((prev) => ({
                            ...prev,
                            providers: {
                              ...prev.providers,
                              [prev.activeProviderId]: {
                                ...prev.providers[prev.activeProviderId],
                                transport: 'direct',
                              },
                            },
                          }))
                        }
                        className={`rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors ${
                          activeProvider.transport === 'direct'
                            ? 'bg-white text-zinc-900 shadow-xs dark:bg-zinc-800 dark:text-zinc-50'
                            : 'text-zinc-600 dark:text-zinc-400'
                        }`}
                      >
                        Directo (Local / LAN)
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          onUpdateSettings((prev) => ({
                            ...prev,
                            providers: {
                              ...prev.providers,
                              [prev.activeProviderId]: {
                                ...prev.providers[prev.activeProviderId],
                                transport: 'proxy',
                              },
                            },
                          }))
                        }
                        className={`rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors ${
                          activeProvider.transport === 'proxy'
                            ? 'bg-white text-zinc-900 shadow-xs dark:bg-zinc-800 dark:text-zinc-50'
                            : 'text-zinc-600 dark:text-zinc-400'
                        }`}
                      >
                        Proxy servidor (Remoto)
                      </button>
                    </div>
                  </div>
                </section>
              )}

              {/* Model selection & discovery */}
              <section className="space-y-3 border-t border-zinc-200 pt-4 dark:border-zinc-800">
                <div className="flex items-center justify-between gap-2">
                  <label className="text-xs font-medium text-zinc-700 dark:text-zinc-300">
                    Modelo
                  </label>
                  <button
                    type="button"
                    disabled={testingProvider}
                    onClick={handleTestConnection}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-200 bg-white px-2.5 py-1 text-xs font-medium text-zinc-700 transition-colors hover:bg-zinc-50 disabled:opacity-50 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-200 dark:hover:bg-zinc-800 whitespace-nowrap"
                  >
                    <RefreshCw
                      className={`h-3 w-3 ${testingProvider ? 'animate-spin' : ''}`}
                    />
                    <span>
                      {activeProvider.id === 'gemini'
                        ? 'Verificar estado'
                        : 'Probar y detectar'}
                    </span>
                  </button>
                </div>

                {activeProvider.id === 'gemini' ? (
                  <div className="grid grid-cols-1 gap-2">
                    {[
                      {
                        id: 'gemini-4-hydrogen',
                        desc: 'Rápido y versátil para uso diario',
                      },
                      {
                        id: 'gemini-3.1-flash-lite',
                        desc: 'Ultra ligero de mínima latencia',
                      },
                    ].map((m) => (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() =>
                          onUpdateSettings((prev) => ({
                            ...prev,
                            providers: {
                              ...prev.providers,
                              gemini: { ...prev.providers.gemini, model: m.id },
                            },
                          }))
                        }
                        className={`flex items-center justify-between rounded-xl border px-3 py-2.5 text-left text-xs transition-colors ${
                          activeProvider.model === m.id
                            ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-zinc-900 dark:text-zinc-50'
                            : 'border-zinc-200 bg-white text-zinc-700 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-300'
                        }`}
                      >
                        <div>
                          <div className="font-mono font-medium">{m.id}</div>
                          <div className="text-[11px] text-zinc-500 dark:text-zinc-400">
                            {m.desc}
                          </div>
                        </div>
                        {activeProvider.model === m.id && (
                          <Check className="h-4 w-4 text-[var(--accent)]" />
                        )}
                      </button>
                    ))}
                  </div>
                ) : (
                  <div className="space-y-2">
                    <input
                      type="text"
                      value={activeProvider.model}
                      onChange={(e) => {
                        const val = e.target.value;
                        onUpdateSettings((prev) => ({
                          ...prev,
                          providers: {
                            ...prev.providers,
                            [prev.activeProviderId]: {
                              ...prev.providers[prev.activeProviderId],
                              model: val,
                            },
                          },
                        }));
                      }}
                      placeholder="Nombre exacto del modelo (ej. llama3.2, Hermes-3-Llama-3.1-8B)"
                      className="w-full rounded-lg border border-zinc-200 bg-white px-3 py-2 font-mono text-xs text-zinc-900 focus:border-[var(--accent)] focus:outline-none dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-100"
                    />
                    {activeProvider.discoveredModels.length > 0 && (
                      <div className="flex flex-wrap gap-1.5">
                        {activeProvider.discoveredModels.slice(0, 10).map((m) => (
                          <button
                            key={m}
                            type="button"
                            onClick={() =>
                              onUpdateSettings((prev) => ({
                                ...prev,
                                providers: {
                                  ...prev.providers,
                                  [prev.activeProviderId]: {
                                    ...prev.providers[prev.activeProviderId],
                                    model: m,
                                  },
                                },
                              }))
                            }
                            className={`rounded-md border px-2 py-1 font-mono text-[11px] transition-colors ${
                              activeProvider.model === m
                                ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-zinc-900 dark:text-zinc-50'
                                : 'border-zinc-200 bg-zinc-50 text-zinc-600 hover:bg-zinc-100 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-400 dark:hover:bg-zinc-800'
                            }`}
                          >
                            {m}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                )}

                {testResult && (
                  <div
                    className={`rounded-lg border px-3 py-2 text-xs ${
                      testResult.ok
                        ? 'border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-900/60 dark:bg-emerald-950/40 dark:text-emerald-300'
                        : 'border-red-200 bg-red-50 text-red-800 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-300'
                    }`}
                  >
                    {testResult.message}
                  </div>
                )}

                {activeProvider.id !== 'gemini' && (
                  <div>
                    <div className="mb-1.5 flex items-center justify-between text-xs">
                      <span className="font-medium text-zinc-700 dark:text-zinc-300">
                        Temperatura
                      </span>
                      <span className="font-mono tabular-nums text-zinc-500">
                        {activeProvider.temperature.toFixed(1)}
                      </span>
                    </div>
                    <input
                      type="range"
                      min="0"
                      max="1.5"
                      step="0.1"
                      value={activeProvider.temperature}
                      onChange={(e) => {
                        const temp = parseFloat(e.target.value);
                        onUpdateSettings((prev) => ({
                          ...prev,
                          providers: {
                            ...prev.providers,
                            [prev.activeProviderId]: {
                              ...prev.providers[prev.activeProviderId],
                              temperature: temp,
                            },
                          },
                        }));
                      }}
                      className="w-full accent-[var(--accent)]"
                    />
                  </div>
                )}

                {activeProvider.id === 'ollama' && (
                  <div className="rounded-xl border border-emerald-200/80 bg-emerald-50/70 p-3 text-xs leading-relaxed text-emerald-900 dark:border-emerald-900/50 dark:bg-emerald-950/30 dark:text-emerald-200">
                    Para conectar desde el navegador con Ollama local, inicia Ollama con CORS habilitado:{' '}
                    <code className="break-all rounded bg-white/80 px-1.5 py-0.5 font-mono text-[11px] text-emerald-950 dark:bg-zinc-900 dark:text-emerald-200">
                      OLLAMA_ORIGINS="*" ollama serve
                    </code>
                  </div>
                )}

                {(activeProvider.id === 'hermes' || activeProvider.id === 'external') && (
                  <div className="rounded-xl border border-zinc-200 bg-zinc-50 p-3 text-xs leading-relaxed text-zinc-600 dark:border-zinc-800 dark:bg-zinc-900/60 dark:text-zinc-400">
                    Las instancias locales (LM Studio, Ollama, llama.cpp) funcionan sin clave. Para APIs remotas que requieran autenticación, el proxy del servidor utiliza{' '}
                    <code className="font-mono text-[11px]">
                      {activeProvider.id === 'hermes' ? 'HERMES_API_KEY' : 'EXTERNAL_API_KEY'}
                    </code>{' '}
                    desde las variables secretas del entorno (
                    {activeProvider.id === 'hermes'
                      ? capabilities.hermesKeyConfigured
                        ? 'configurada'
                        : 'no detectada'
                      : capabilities.externalKeyConfigured
                        ? 'configurada'
                        : 'no detectada'}
                    ).
                  </div>
                )}
              </section>
            </>
          )}

          {activeTab === 'appearance' && (
            <>
              <section className="space-y-3">
                <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300">
                  Modo de luminosidad
                </label>
                <div className="grid grid-cols-3 gap-1.5 rounded-xl bg-zinc-100 p-1 dark:bg-zinc-900">
                  {(
                    [
                      { id: 'light', label: 'Claro' },
                      { id: 'dark', label: 'Oscuro' },
                      { id: 'system', label: 'Sistema' },
                    ] as { id: ThemeMode; label: string }[]
                  ).map((t) => (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() =>
                        onUpdateSettings((prev) => ({
                          ...prev,
                          appearance: { ...prev.appearance, theme: t.id },
                        }))
                      }
                      className={`rounded-lg px-3 py-1.5 text-xs font-medium transition-colors ${
                        settings.appearance.theme === t.id
                          ? 'bg-white text-zinc-900 shadow-xs dark:bg-zinc-800 dark:text-zinc-50'
                          : 'text-zinc-600 dark:text-zinc-400'
                      }`}
                    >
                      {t.label}
                    </button>
                  ))}
                </div>
              </section>

              <section className="space-y-3 border-t border-zinc-200 pt-4 dark:border-zinc-800">
                <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300">
                  Atmósfera cromática
                </label>
                <div className="grid grid-cols-1 gap-2.5 min-[360px]:grid-cols-2">
                  {(Object.keys(ACCENT_THEMES) as AccentPreset[]).map((key) => {
                    const item = ACCENT_THEMES[key];
                    const active = settings.appearance.accent === key;
                    return (
                      <button
                        key={key}
                        type="button"
                        onClick={() =>
                          onUpdateSettings((prev) => ({
                            ...prev,
                            appearance: { ...prev.appearance, accent: key },
                          }))
                        }
                        className={`flex items-center justify-between gap-2 rounded-xl border p-2.5 text-left text-xs font-medium transition-colors ${
                          active
                            ? 'border-zinc-900 bg-zinc-50 text-zinc-900 dark:border-zinc-200 dark:bg-zinc-900 dark:text-zinc-50'
                            : 'border-zinc-200 text-zinc-700 hover:bg-zinc-50 dark:border-zinc-800 dark:text-zinc-300 dark:hover:bg-zinc-900'
                        }`}
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <span
                            className="h-5 w-5 shrink-0 rounded-lg shadow-xs"
                            style={{ background: item.gradient }}
                          />
                          <span className="truncate">{item.label}</span>
                        </div>
                        <div className="flex shrink-0 -space-x-1">
                          <span
                            className="h-2.5 w-2.5 rounded-full ring-1 ring-white dark:ring-zinc-950"
                            style={{ backgroundColor: item.hex }}
                          />
                          <span
                            className="h-2.5 w-2.5 rounded-full ring-1 ring-white dark:ring-zinc-950"
                            style={{ backgroundColor: item.secondaryHex }}
                          />
                          <span
                            className="h-2.5 w-2.5 rounded-full ring-1 ring-white dark:ring-zinc-950"
                            style={{ backgroundColor: item.tertiaryHex }}
                          />
                        </div>
                      </button>
                    );
                  })}
                </div>
              </section>

              <section className="space-y-3 border-t border-zinc-200 pt-4 dark:border-zinc-800">
                <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300">
                  Estilo de fondo visual
                </label>
                <div className="grid grid-cols-2 gap-2">
                  {(
                    [
                      { id: 'mesh', label: 'Malla cromática' },
                      { id: 'aurora', label: 'Aurora intensa' },
                      { id: 'stained_glass', label: 'Vitral artístico' },
                      { id: 'clean', label: 'Minimalista limpio' },
                    ] as { id: BackgroundStyle; label: string }[]
                  ).map((bg) => (
                    <button
                      key={bg.id}
                      type="button"
                      onClick={() =>
                        onUpdateSettings((prev) => ({
                          ...prev,
                          appearance: { ...prev.appearance, backgroundStyle: bg.id },
                        }))
                      }
                      className={`rounded-xl border px-3 py-2 text-left text-xs font-medium transition-colors ${
                        settings.appearance.backgroundStyle === bg.id
                          ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-zinc-900 dark:text-zinc-50'
                          : 'border-zinc-200 text-zinc-700 hover:bg-zinc-50 dark:border-zinc-800 dark:text-zinc-300 dark:hover:bg-zinc-900'
                      }`}
                    >
                      {bg.label}
                    </button>
                  ))}
                </div>

                <label className="flex cursor-pointer items-center justify-between rounded-xl border border-zinc-200 px-3 py-2.5 text-xs text-zinc-700 dark:border-zinc-800 dark:text-zinc-300">
                  <span>Franja de ondas en vivo sobre el chat</span>
                  <input
                    type="checkbox"
                    checked={settings.appearance.showPresenceBanner}
                    onChange={(e) =>
                      onUpdateSettings((prev) => ({
                        ...prev,
                        appearance: {
                          ...prev.appearance,
                          showPresenceBanner: e.target.checked,
                        },
                      }))
                    }
                    className="h-4 w-4 accent-[var(--accent)]"
                  />
                </label>
              </section>

              <section className="space-y-3 border-t border-zinc-200 pt-4 dark:border-zinc-800">
                <div>
                  <label className="mb-1.5 block text-xs font-medium text-zinc-700 dark:text-zinc-300">
                    Nombre del asistente
                  </label>
                  <input
                    type="text"
                    value={settings.appearance.assistantName}
                    onChange={(e) =>
                      onUpdateSettings((prev) => ({
                        ...prev,
                        appearance: {
                          ...prev.appearance,
                          assistantName: e.target.value,
                        },
                      }))
                    }
                    className="w-full rounded-lg border border-zinc-200 bg-white px-3 py-2 text-xs text-zinc-900 focus:border-[var(--accent)] focus:outline-none dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-100"
                  />
                </div>

                <div>
                  <label className="mb-1.5 block text-xs font-medium text-zinc-700 dark:text-zinc-300">
                    Personalidad visual e instrucciones
                  </label>
                  <div className="mb-2.5 grid grid-cols-1 gap-2 min-[360px]:grid-cols-2">
                    {settings.personas.map((persona) => (
                      <button
                        key={persona.id}
                        type="button"
                        onClick={() =>
                          onUpdateSettings((prev) => ({
                            ...prev,
                            activePersonaId: persona.id,
                          }))
                        }
                        className={`flex items-center gap-2.5 rounded-xl border p-2 text-left text-xs transition-colors ${
                          settings.activePersonaId === persona.id
                            ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-zinc-900 dark:text-zinc-50'
                            : 'border-zinc-200 text-zinc-700 hover:bg-zinc-50 dark:border-zinc-800 dark:text-zinc-300 dark:hover:bg-zinc-900'
                        }`}
                      >
                        <AssistantAvatar
                          src={persona.avatarUrl}
                          name={persona.name}
                          size="sm"
                        />
                        <div className="min-w-0">
                          <div className="truncate font-semibold">{persona.name}</div>
                          <div className="truncate text-[10px] text-zinc-500 dark:text-zinc-400">
                            {persona.roleTitle}
                          </div>
                        </div>
                      </button>
                    ))}
                  </div>
                  <textarea
                    rows={4}
                    value={activePersona.systemPrompt}
                    onChange={(e) => {
                      const val = e.target.value;
                      onUpdateSettings((prev) => ({
                        ...prev,
                        personas: prev.personas.map((p) =>
                          p.id === activePersona.id ? { ...p, systemPrompt: val } : p
                        ),
                      }));
                    }}
                    className="w-full rounded-xl border border-zinc-200 bg-white p-3 text-xs leading-relaxed text-zinc-900 focus:border-[var(--accent)] focus:outline-none dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-100"
                  />
                </div>
              </section>

              <section className="space-y-3 border-t border-zinc-200 pt-4 dark:border-zinc-800">
                <div className="grid grid-cols-1 gap-3 min-[360px]:grid-cols-2">
                  <div>
                    <label className="mb-1.5 block text-xs font-medium text-zinc-700 dark:text-zinc-300">
                      Densidad
                    </label>
                    <select
                      value={settings.appearance.density}
                      onChange={(e) =>
                        onUpdateSettings((prev) => ({
                          ...prev,
                          appearance: {
                            ...prev.appearance,
                            density: e.target.value as 'comfortable' | 'compact',
                          },
                        }))
                      }
                      className="w-full rounded-lg border border-zinc-200 bg-white px-2.5 py-2 text-xs text-zinc-900 focus:border-[var(--accent)] focus:outline-none dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-100"
                    >
                      <option value="comfortable">Cómoda</option>
                      <option value="compact">Compacta</option>
                    </select>
                  </div>
                  <div>
                    <label className="mb-1.5 block text-xs font-medium text-zinc-700 dark:text-zinc-300">
                      Ancho de lectura
                    </label>
                    <select
                      value={settings.appearance.width}
                      onChange={(e) =>
                        onUpdateSettings((prev) => ({
                          ...prev,
                          appearance: {
                            ...prev.appearance,
                            width: e.target.value as 'standard' | 'wide',
                          },
                        }))
                      }
                      className="w-full rounded-lg border border-zinc-200 bg-white px-2.5 py-2 text-xs text-zinc-900 focus:border-[var(--accent)] focus:outline-none dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-100"
                    >
                      <option value="standard">Estándar</option>
                      <option value="wide">Amplia</option>
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-3 min-[360px]:grid-cols-2">
                  <div>
                    <label className="mb-1.5 block text-xs font-medium text-zinc-700 dark:text-zinc-300">
                      Tamaño de letra
                    </label>
                    <select
                      value={settings.appearance.fontScale}
                      onChange={(e) =>
                        onUpdateSettings((prev) => ({
                          ...prev,
                          appearance: {
                            ...prev.appearance,
                            fontScale: e.target.value as 'sm' | 'md' | 'lg',
                          },
                        }))
                      }
                      className="w-full rounded-lg border border-zinc-200 bg-white px-2.5 py-2 text-xs text-zinc-900 focus:border-[var(--accent)] focus:outline-none dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-100"
                    >
                      <option value="sm">Pequeña</option>
                      <option value="md">Normal</option>
                      <option value="lg">Grande</option>
                    </select>
                  </div>
                  <div className="flex items-end">
                    <label className="flex w-full cursor-pointer items-center justify-between rounded-lg border border-zinc-200 px-3 py-2 text-xs text-zinc-700 dark:border-zinc-800 dark:text-zinc-300">
                      <span>Mostrar horas</span>
                      <input
                        type="checkbox"
                        checked={settings.appearance.showTimestamps}
                        onChange={(e) =>
                          onUpdateSettings((prev) => ({
                            ...prev,
                            appearance: {
                              ...prev.appearance,
                              showTimestamps: e.target.checked,
                            },
                          }))
                        }
                        className="h-4 w-4 accent-[var(--accent)]"
                      />
                    </label>
                  </div>
                </div>
              </section>
            </>
          )}

          {activeTab === 'voice' && (
            <>
              <section className="space-y-3">
                <label className="flex cursor-pointer items-center justify-between rounded-xl border border-zinc-200 p-3.5 dark:border-zinc-800">
                  <div>
                    <div className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">
                      Lectura en tiempo real
                    </div>
                    <div className="mt-0.5 text-[11px] text-zinc-500 dark:text-zinc-400">
                      Lee cada oración en voz alta mientras llega la respuesta
                    </div>
                  </div>
                  <input
                    type="checkbox"
                    checked={settings.voice.realtimeTts}
                    onChange={(e) =>
                      onUpdateSettings((prev) => ({
                        ...prev,
                        voice: { ...prev.voice, realtimeTts: e.target.checked },
                      }))
                    }
                    className="h-4 w-4 accent-[var(--accent)]"
                  />
                </label>

                <label className="flex cursor-pointer items-center justify-between rounded-xl border border-zinc-200 p-3.5 dark:border-zinc-800">
                  <div>
                    <div className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">
                      Enviar al terminar de hablar
                    </div>
                    <div className="mt-0.5 text-[11px] text-zinc-500 dark:text-zinc-400">
                      Envía el dictado automáticamente tras detectar una pausa
                    </div>
                  </div>
                  <input
                    type="checkbox"
                    checked={settings.voice.autoSendOnSilence}
                    onChange={(e) =>
                      onUpdateSettings((prev) => ({
                        ...prev,
                        voice: {
                          ...prev.voice,
                          autoSendOnSilence: e.target.checked,
                        },
                      }))
                    }
                    className="h-4 w-4 accent-[var(--accent)]"
                  />
                </label>

                <label className="flex cursor-pointer items-center justify-between rounded-xl border border-zinc-200 p-3.5 dark:border-zinc-800">
                  <div>
                    <div className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">
                      Escucha continua (manos libres)
                    </div>
                    <div className="mt-0.5 text-[11px] text-zinc-500 dark:text-zinc-400">
                      Mantiene el micrófono activo para encadenar comandos y preguntas
                    </div>
                  </div>
                  <input
                    type="checkbox"
                    checked={settings.voice.continuousListening}
                    onChange={(e) =>
                      onUpdateSettings((prev) => ({
                        ...prev,
                        voice: {
                          ...prev.voice,
                          continuousListening: e.target.checked,
                        },
                      }))
                    }
                    className="h-4 w-4 accent-[var(--accent)]"
                  />
                </label>
              </section>

              <section className="space-y-3 border-t border-zinc-200 pt-4 dark:border-zinc-800">
                <div>
                  <label className="mb-1.5 block text-xs font-medium text-zinc-700 dark:text-zinc-300">
                    Idioma de reconocimiento
                  </label>
                  <select
                    value={settings.voice.language}
                    onChange={(e) =>
                      onUpdateSettings((prev) => ({
                        ...prev,
                        voice: { ...prev.voice, language: e.target.value },
                      }))
                    }
                    className="w-full rounded-lg border border-zinc-200 bg-white px-3 py-2 text-xs text-zinc-900 focus:border-[var(--accent)] focus:outline-none dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-100"
                  >
                    <option value="es-ES">Español (España)</option>
                    <option value="es-MX">Español (México)</option>
                    <option value="es-AR">Español (Argentina)</option>
                    <option value="en-US">Inglés (EE. UU.)</option>
                  </select>
                </div>

                <div>
                  <div className="mb-1.5 flex items-center justify-between">
                    <label className="text-xs font-medium text-zinc-700 dark:text-zinc-300">
                      Voz de síntesis
                    </label>
                    <button
                      type="button"
                      onClick={onTestVoice}
                      className="inline-flex items-center gap-1 text-xs font-medium text-[var(--accent)] hover:underline"
                    >
                      <Volume2 className="h-3.5 w-3.5" />
                      <span>Probar voz</span>
                    </button>
                  </div>
                  <select
                    value={settings.voice.voiceURI}
                    onChange={(e) =>
                      onUpdateSettings((prev) => ({
                        ...prev,
                        voice: { ...prev.voice, voiceURI: e.target.value },
                      }))
                    }
                    className="w-full rounded-lg border border-zinc-200 bg-white px-3 py-2 text-xs text-zinc-900 focus:border-[var(--accent)] focus:outline-none dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-100"
                  >
                    <option value="">Voz predeterminada del sistema</option>
                    {systemVoices.map((v) => (
                      <option key={v.voiceURI} value={v.voiceURI}>
                        {v.name} ({v.lang})
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <div className="mb-1 flex items-center justify-between text-xs">
                    <span className="font-medium text-zinc-700 dark:text-zinc-300">
                      Velocidad de lectura
                    </span>
                    <span className="font-mono tabular-nums text-zinc-500">
                      {settings.voice.rate.toFixed(2)}x
                    </span>
                  </div>
                  <input
                    type="range"
                    min="0.7"
                    max="1.7"
                    step="0.05"
                    value={settings.voice.rate}
                    onChange={(e) =>
                      onUpdateSettings((prev) => ({
                        ...prev,
                        voice: { ...prev.voice, rate: parseFloat(e.target.value) },
                      }))
                    }
                    className="w-full accent-[var(--accent)]"
                  />
                </div>

                <div>
                  <div className="mb-1 flex items-center justify-between text-xs">
                    <span className="font-medium text-zinc-700 dark:text-zinc-300">
                      Tono
                    </span>
                    <span className="font-mono tabular-nums text-zinc-500">
                      {settings.voice.pitch.toFixed(2)}
                    </span>
                  </div>
                  <input
                    type="range"
                    min="0.8"
                    max="1.2"
                    step="0.05"
                    value={settings.voice.pitch}
                    onChange={(e) =>
                      onUpdateSettings((prev) => ({
                        ...prev,
                        voice: { ...prev.voice, pitch: parseFloat(e.target.value) },
                      }))
                    }
                    className="w-full accent-[var(--accent)]"
                  />
                </div>
              </section>

              <section className="space-y-2 border-t border-zinc-200 pt-4 dark:border-zinc-800">
                <h3 className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">
                  Comandos de voz disponibles
                </h3>
                <div className="divide-y divide-zinc-100 rounded-xl border border-zinc-200 dark:divide-zinc-800/80 dark:border-zinc-800">
                  {VOICE_COMMAND_LIST.map((cmd) => (
                    <div key={cmd.phrase} className="px-3 py-2 text-xs">
                      <div className="font-medium text-zinc-900 dark:text-zinc-100">
                        {cmd.phrase}
                      </div>
                      <div className="text-[11px] text-zinc-500 dark:text-zinc-400">
                        {cmd.action}
                      </div>
                    </div>
                  ))}
                </div>
              </section>
            </>
          )}
        </div>
      </div>
    </div>
  );
};
