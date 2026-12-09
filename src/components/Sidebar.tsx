import React, { useMemo, useRef, useState } from 'react';
import {
  Download,
  MessageSquarePlus,
  Pencil,
  Pin,
  Search,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { Conversation } from '../types/assistant';
import { PROVIDER_VISUALS } from '../services/storage';
import { AssistantAvatar } from './AssistantAvatar';

interface SidebarProps {
  conversations: Conversation[];
  activeId: string;
  isOpen: boolean;
  assistantName: string;
  avatarUrl?: string;
  onCloseMobile: () => void;
  onSelect: (id: string) => void;
  onNewChat: () => void;
  onDelete: (id: string) => void;
  onRename: (id: string, title: string) => void;
  onTogglePin: (id: string) => void;
  onExportAll: () => void;
  onImportAll: (file: File) => void;
  onClearAll: () => void;
}

function getDateBucket(timestamp: number): 'Hoy' | 'Ayer' | 'Últimos 7 días' | 'Anteriores' {
  const now = new Date();
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const startOfYesterday = startOfToday - 86_400_000;
  const startOf7Days = startOfToday - 7 * 86_400_000;

  if (timestamp >= startOfToday) return 'Hoy';
  if (timestamp >= startOfYesterday) return 'Ayer';
  if (timestamp >= startOf7Days) return 'Últimos 7 días';
  return 'Anteriores';
}

export const Sidebar: React.FC<SidebarProps> = ({
  conversations,
  activeId,
  isOpen,
  assistantName,
  avatarUrl,
  onCloseMobile,
  onSelect,
  onNewChat,
  onDelete,
  onRename,
  onTogglePin,
  onExportAll,
  onImportAll,
  onClearAll,
}) => {
  const [search, setSearch] = useState('');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draftTitle, setDraftTitle] = useState('');
  const [confirmClearAll, setConfirmClearAll] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = q
      ? conversations.filter(
          (c) =>
            c.title.toLowerCase().includes(q) ||
            c.messages.some((m) => m.content.toLowerCase().includes(q))
        )
      : conversations;

    return [...list].sort((a, b) => b.updatedAt - a.updatedAt);
  }, [conversations, search]);

  const grouped = useMemo(() => {
    const pinned = filtered.filter((c) => c.pinned);
    const unpinned = filtered.filter((c) => !c.pinned);

    const groups: { label: string; items: Conversation[] }[] = [];
    if (pinned.length > 0) {
      groups.push({ label: 'Fijados', items: pinned });
    }

    const buckets: Record<string, Conversation[]> = {
      Hoy: [],
      Ayer: [],
      'Últimos 7 días': [],
      Anteriores: [],
    };

    for (const chat of unpinned) {
      buckets[getDateBucket(chat.updatedAt)].push(chat);
    }

    for (const label of ['Hoy', 'Ayer', 'Últimos 7 días', 'Anteriores']) {
      if (buckets[label].length > 0) {
        groups.push({ label, items: buckets[label] });
      }
    }

    return groups;
  }, [filtered]);

  const startRename = (chat: Conversation) => {
    setEditingId(chat.id);
    setDraftTitle(chat.title);
  };

  const commitRename = (id: string) => {
    const trimmed = draftTitle.trim();
    if (trimmed) {
      onRename(id, trimmed);
    }
    setEditingId(null);
  };

  const handleExportSingle = (chat: Conversation) => {
    const lines = [
      `# ${chat.title}`,
      `Motor: ${chat.providerId} · Modelo: ${chat.model}`,
      `Fecha: ${new Date(chat.updatedAt).toLocaleString('es-ES')}`,
      '',
      ...chat.messages.map((m) => {
        const who = m.role === 'user' ? 'Usuario' : assistantName;
        return `### ${who}\n\n${m.content}\n`;
      }),
    ];
    const blob = new Blob([lines.join('\n')], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${chat.title.slice(0, 36).replace(/[^a-z0-9áéíóúñ_-]/gi, '_') || 'chat'}.md`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <>
      {isOpen && (
        <div
          className="fixed inset-0 z-30 bg-zinc-950/45 backdrop-blur-[2px] lg:hidden"
          onClick={onCloseMobile}
          aria-hidden="true"
        />
      )}

      <aside
        className={`fixed inset-y-0 left-0 z-40 flex w-[280px] shrink-0 flex-col border-r border-zinc-200/80 bg-zinc-50/95 backdrop-blur-md transition-transform duration-200 ease-out dark:border-zinc-800/90 dark:bg-zinc-950/95 lg:static lg:translate-x-0 ${
          isOpen ? 'translate-x-0' : '-translate-x-full lg:hidden'
        }`}
      >
        {/* Top Chromatic Strip */}
        <div
          className="h-1 w-full shrink-0"
          style={{ background: 'var(--accent-gradient)' }}
        />

        {/* Sidebar Header */}
        <div className="flex items-center justify-between gap-2 border-b border-zinc-200/80 px-4 py-3 dark:border-zinc-800/80">
          <div className="flex min-w-0 items-center gap-2.5">
            <AssistantAvatar src={avatarUrl} name={assistantName} size="sm" />
            <span className="font-display truncate text-base font-semibold tracking-tight text-zinc-900 dark:text-zinc-50">
              {assistantName}
            </span>
          </div>

          <div className="flex shrink-0 items-center gap-1">
            <button
              type="button"
              onClick={onNewChat}
              title="Nueva conversación"
              className="inline-flex h-8 items-center gap-1.5 rounded-lg px-2.5 text-xs font-medium text-white shadow-xs transition-opacity hover:opacity-95 whitespace-nowrap"
              style={{ background: 'var(--accent-gradient)' }}
            >
              <MessageSquarePlus className="h-3.5 w-3.5" />
              <span>Nuevo</span>
            </button>
            <button
              type="button"
              onClick={onCloseMobile}
              className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-zinc-500 hover:bg-zinc-200/70 lg:hidden dark:text-zinc-400 dark:hover:bg-zinc-800"
              aria-label="Cerrar barra lateral"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Search Input */}
        <div className="px-3 pt-3 pb-2">
          <div className="relative">
            <Search className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-zinc-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Buscar en historiales..."
              className="w-full rounded-xl border border-zinc-200/90 bg-white py-2 pr-8 pl-8 text-xs text-zinc-800 placeholder:text-zinc-400 focus:border-[var(--accent)] focus:outline-none dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-100"
            />
            {search && (
              <button
                type="button"
                onClick={() => setSearch('')}
                className="absolute top-1/2 right-2 -translate-y-1/2 rounded p-0.5 text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200"
                aria-label="Limpiar búsqueda"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
        </div>

        {/* Conversation List */}
        <div className="flex-1 space-y-4 overflow-y-auto px-2.5 py-2">
          {grouped.length === 0 ? (
            <div className="px-3 py-8 text-center text-xs text-zinc-500 dark:text-zinc-400">
              {search
                ? 'No hay conversaciones que coincidan.'
                : 'Tus conversaciones se guardan localmente en este navegador.'}
            </div>
          ) : (
            grouped.map((group) => (
              <div key={group.label} className="space-y-1">
                <div className="px-2.5 py-1 text-[11px] font-semibold text-zinc-500 dark:text-zinc-400">
                  {group.label}
                </div>
                {group.items.map((chat) => {
                  const isActive = chat.id === activeId;
                  const isEditing = editingId === chat.id;
                  const msgCount = chat.messages.length;
                  const pVisual = PROVIDER_VISUALS[chat.providerId] || PROVIDER_VISUALS.gemini;

                  return (
                    <div
                      key={chat.id}
                      className={`group relative rounded-xl transition-colors ${
                        isActive
                          ? 'bg-[var(--accent-soft)] text-zinc-900 ring-1 ring-[var(--accent)]/30 dark:text-zinc-50'
                          : 'text-zinc-700 hover:bg-zinc-200/60 dark:text-zinc-300 dark:hover:bg-zinc-900/70'
                      }`}
                    >
                      {isEditing ? (
                        <div className="p-2">
                          <input
                            type="text"
                            autoFocus
                            value={draftTitle}
                            onChange={(e) => setDraftTitle(e.target.value)}
                            onBlur={() => commitRename(chat.id)}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') commitRename(chat.id);
                              if (e.key === 'Escape') setEditingId(null);
                            }}
                            className="w-full rounded-lg border border-[var(--accent)] bg-white px-2 py-1 text-xs text-zinc-900 focus:outline-none dark:bg-zinc-950 dark:text-zinc-100"
                          />
                        </div>
                      ) : (
                        <div className="flex items-start gap-1">
                          <button
                            type="button"
                            onClick={() => {
                              onSelect(chat.id);
                              onCloseMobile();
                            }}
                            className="min-w-0 flex-1 px-2.5 py-2 text-left"
                          >
                            <div className="flex items-center gap-1.5">
                              {chat.pinned && (
                                <Pin className="h-3 w-3 shrink-0 text-[var(--accent)]" />
                              )}
                              <span className="truncate text-[13px] font-medium">
                                {chat.title}
                              </span>
                            </div>
                            <div className="mt-0.5 flex items-center gap-1.5 text-[11px] tabular-nums text-zinc-500 dark:text-zinc-400">
                              <span
                                className="font-medium"
                                style={{ color: pVisual.color }}
                              >
                                {chat.providerId}
                              </span>
                              <span aria-hidden="true">·</span>
                              <span className="max-w-[95px] truncate">{chat.model}</span>
                              <span aria-hidden="true">·</span>
                              <span className="shrink-0">
                                {msgCount} {msgCount === 1 ? 'msg' : 'msgs'}
                              </span>
                            </div>
                          </button>

                          <div
                            className={`flex shrink-0 items-center gap-0.5 pt-1.5 pr-1.5 transition-opacity ${
                              isActive
                                ? 'opacity-100'
                                : 'opacity-75 sm:opacity-0 sm:group-hover:opacity-100 sm:focus-within:opacity-100'
                            }`}
                          >
                            <button
                              type="button"
                              onClick={() => onTogglePin(chat.id)}
                              title={chat.pinned ? 'Desfijar' : 'Fijar'}
                              className="rounded-md p-1.5 text-zinc-400 hover:bg-white hover:text-zinc-700 dark:hover:bg-zinc-800 dark:hover:text-zinc-200"
                            >
                              <Pin className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => startRename(chat)}
                              title="Renombrar"
                              className="rounded-md p-1.5 text-zinc-400 hover:bg-white hover:text-zinc-700 dark:hover:bg-zinc-800 dark:hover:text-zinc-200"
                            >
                              <Pencil className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleExportSingle(chat)}
                              title="Exportar Markdown"
                              className="rounded-md p-1.5 text-zinc-400 hover:bg-white hover:text-zinc-700 dark:hover:bg-zinc-800 dark:hover:text-zinc-200"
                            >
                              <Download className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => onDelete(chat.id)}
                              title="Eliminar conversación"
                              className="rounded-md p-1.5 text-zinc-400 hover:bg-red-50 hover:text-red-600 dark:hover:bg-red-950/60 dark:hover:text-red-400"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            ))
          )}
        </div>

        {/* Local Storage Management Footer */}
        <div className="border-t border-zinc-200/80 p-3 dark:border-zinc-800/80">
          <div className="mb-2 flex items-center justify-between text-[11px] tabular-nums text-zinc-500 dark:text-zinc-400">
            <span>Historial local</span>
            <span>
              {conversations.length}{' '}
              {conversations.length === 1 ? 'conversación' : 'conversaciones'}
            </span>
          </div>

          <input
            ref={fileInputRef}
            type="file"
            accept="application/json"
            className="hidden"
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) {
                onImportAll(file);
                e.target.value = '';
              }
            }}
          />

          {confirmClearAll ? (
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => {
                  onClearAll();
                  setConfirmClearAll(false);
                }}
                className="flex-1 rounded-lg bg-red-600 px-2.5 py-1.5 text-xs font-medium text-white transition-colors hover:bg-red-700"
              >
                Confirmar borrado
              </button>
              <button
                type="button"
                onClick={() => setConfirmClearAll(false)}
                className="rounded-lg border border-zinc-200 bg-white px-2.5 py-1.5 text-xs font-medium text-zinc-700 hover:bg-zinc-100 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200"
              >
                Cancelar
              </button>
            </div>
          ) : (
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={onExportAll}
                title="Exportar respaldo JSON"
                className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg border border-zinc-200 bg-white px-2.5 py-1.5 text-xs font-medium text-zinc-700 transition-colors hover:bg-zinc-100 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-200 dark:hover:bg-zinc-800 whitespace-nowrap"
              >
                <Download className="h-3.5 w-3.5" />
                <span>Exportar</span>
              </button>
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                title="Importar respaldo JSON"
                className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg border border-zinc-200 bg-white px-2.5 py-1.5 text-xs font-medium text-zinc-700 transition-colors hover:bg-zinc-100 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-200 dark:hover:bg-zinc-800 whitespace-nowrap"
              >
                <Upload className="h-3.5 w-3.5" />
                <span>Importar</span>
              </button>
              <button
                type="button"
                onClick={() => setConfirmClearAll(true)}
                title="Vaciar todo el historial local"
                className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-zinc-200 bg-white text-zinc-500 transition-colors hover:border-red-200 hover:bg-red-50 hover:text-red-600 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-400 dark:hover:border-red-900 dark:hover:bg-red-950/60 dark:hover:text-red-400"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            </div>
          )}
        </div>
      </aside>
    </>
  );
};
