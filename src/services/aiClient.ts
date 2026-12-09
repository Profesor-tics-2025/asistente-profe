import { ChatMessage, ProviderConfig } from '../types/assistant';

export interface StreamChatParams {
  provider: ProviderConfig;
  messages: ChatMessage[];
  systemInstruction?: string;
  signal: AbortSignal;
  onDelta: (chunk: string) => void;
}

function resolveOpenAiEndpoint(baseUrl: string, suffix: string): string {
  const clean = baseUrl.replace(/\/+$/, '');
  if (clean.endsWith('/chat/completions') && suffix === '/chat/completions') {
    return clean;
  }
  if (clean.endsWith('/v1')) {
    return `${clean}${suffix}`;
  }
  return `${clean}/v1${suffix}`;
}

export async function testAndFetchModels(
  provider: ProviderConfig
): Promise<{ models: string[]; message: string }> {
  if (provider.id === 'gemini') {
    const res = await fetch('/api/health');
    if (!res.ok) throw new Error('No se pudo verificar el servicio Gemini.');
    const data = await res.json();
    if (!data?.capabilities?.gemini) {
      throw new Error('GEMINI_API_KEY no configurada en el servidor.');
    }
    return {
      models: ['gemini-4-hydrogen', 'gemini-3.1-flash-lite'],
      message: 'Conectado al servidor Gemini integrado.',
    };
  }

  if (provider.transport === 'proxy') {
    const res = await fetch('/api/proxy/models', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        baseUrl: provider.baseUrl,
        providerKind: provider.id,
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      throw new Error(data?.error || 'Error al consultar el proxy del servidor.');
    }
    const models = Array.isArray(data?.models) ? data.models : [];
    return {
      models,
      message:
        models.length > 0
          ? `${models.length} modelos detectados vía proxy.`
          : 'Conexión correcta. Introduce el ID del modelo manualmente.',
    };
  }

  // Direct browser fetch (for localhost Ollama, local Hermes / LM Studio, or CORS-enabled endpoints)
  const clean = provider.baseUrl.replace(/\/+$/, '');
  const url =
    provider.id === 'ollama'
      ? `${clean}/api/tags`
      : resolveOpenAiEndpoint(clean, '/models');

  let res: Response;
  try {
    res = await fetch(url, {
      method: 'GET',
      signal: AbortSignal.timeout(6000),
    });
  } catch {
    throw new Error(
      provider.id === 'ollama'
        ? 'No se pudo conectar con Ollama en el navegador. Verifica que esté ejecutándose y con OLLAMA_ORIGINS="*" si accedes desde HTTPS.'
        : 'No se pudo conectar directamente con la URL. Si es una API remota, cambia el modo de transporte a "Proxy servidor".'
    );
  }

  if (!res.ok) {
    throw new Error(`El servidor respondió con estado ${res.status}.`);
  }

  const data = await res.json();
  let models: string[] = [];
  if (Array.isArray(data?.models)) {
    models = data.models
      .map((m: { name?: string; id?: string }) => m.name || m.id || '')
      .filter(Boolean);
  } else if (Array.isArray(data?.data)) {
    models = data.data
      .map((m: { id?: string; name?: string }) => m.id || m.name || '')
      .filter(Boolean);
  }

  return {
    models,
    message:
      models.length > 0
        ? `${models.length} modelos locales disponibles.`
        : 'Servidor accesible, pero no devolvió lista de modelos.',
  };
}

async function consumeSseStream(
  response: Response,
  onDelta: (delta: string) => void
): Promise<void> {
  if (!response.body) {
    throw new Error('La respuesta no contiene flujo de datos.');
  }

  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;

    buffer += decoder.decode(value, { stream: true });
    const lines = buffer.split('\n');
    buffer = lines.pop() ?? '';

    for (const rawLine of lines) {
      const line = rawLine.trim();
      if (!line.startsWith('data:')) continue;
      const dataStr = line.slice(5).trim();
      if (dataStr === '[DONE]') return;

      try {
        const parsed = JSON.parse(dataStr);
        if (parsed.error) {
          throw new Error(parsed.error);
        }
        if (typeof parsed.delta === 'string' && parsed.delta.length > 0) {
          onDelta(parsed.delta);
        } else if (typeof parsed?.choices?.[0]?.delta?.content === 'string') {
          onDelta(parsed.choices[0].delta.content);
        }
      } catch (e) {
        if (e instanceof Error && e.message && !e.message.includes('JSON')) {
          throw e;
        }
      }
    }
  }
}

async function consumeOllamaNdjson(
  response: Response,
  onDelta: (delta: string) => void
): Promise<void> {
  if (!response.body) {
    throw new Error('Ollama no devolvió flujo de respuesta.');
  }

  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;

    buffer += decoder.decode(value, { stream: true });
    const lines = buffer.split('\n');
    buffer = lines.pop() ?? '';

    for (const rawLine of lines) {
      const line = rawLine.trim();
      if (!line) continue;
      try {
        const parsed = JSON.parse(line);
        if (parsed.error) {
          throw new Error(parsed.error);
        }
        if (typeof parsed?.message?.content === 'string' && parsed.message.content) {
          onDelta(parsed.message.content);
        }
      } catch (e) {
        if (e instanceof Error && !e.message.includes('JSON')) {
          throw e;
        }
      }
    }
  }
}

export async function streamAssistantResponse({
  provider,
  messages,
  systemInstruction,
  signal,
  onDelta,
}: StreamChatParams): Promise<void> {
  const cleanMessages = messages.map((m) => ({
    role: m.role,
    content: m.content,
  }));

  if (provider.id === 'gemini' || provider.transport === 'server') {
    const res = await fetch('/api/chat/gemini', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model: provider.model,
        messages: cleanMessages,
        systemInstruction,
      }),
      signal,
    });

    if (!res.ok) {
      const errData = await res.json().catch(() => ({}));
      throw new Error(errData?.error || `Error del servidor Gemini (${res.status}).`);
    }

    await consumeSseStream(res, onDelta);
    return;
  }

  if (provider.transport === 'proxy') {
    const res = await fetch('/api/proxy/chat', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        baseUrl: provider.baseUrl,
        providerKind: provider.id,
        model: provider.model,
        messages: cleanMessages,
        systemInstruction,
        temperature: provider.temperature,
      }),
      signal,
    });

    if (!res.ok) {
      const errData = await res.json().catch(() => ({}));
      throw new Error(errData?.error || `Error en proxy remoto (${res.status}).`);
    }

    await consumeSseStream(res, onDelta);
    return;
  }

  // Direct browser transport (Ollama native /api/chat or OpenAI-compatible /v1/chat/completions)
  const clean = provider.baseUrl.replace(/\/+$/, '');
  const fullMessages = systemInstruction?.trim()
    ? [{ role: 'system', content: systemInstruction.trim() }, ...cleanMessages]
    : cleanMessages;

  if (provider.id === 'ollama') {
    let res: Response;
    try {
      res = await fetch(`${clean}/api/chat`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          model: provider.model,
          messages: fullMessages,
          stream: true,
          options: { temperature: provider.temperature },
        }),
        signal,
      });
    } catch (err) {
      if ((err as Error).name === 'AbortError') throw err;
      throw new Error(
        `No se pudo conectar con Ollama en ${clean}. Comprueba que Ollama esté activo y permita orígenes CORS (OLLAMA_ORIGINS="*").`
      );
    }

    if (!res.ok) {
      const text = await res.text().catch(() => '');
      throw new Error(`Ollama (${res.status}): ${text.slice(0, 180) || res.statusText}`);
    }

    await consumeOllamaNdjson(res, onDelta);
    return;
  }

  // Direct OpenAI-compatible (Hermes / LM Studio / LocalAI / vLLM)
  const endpoint = resolveOpenAiEndpoint(clean, '/chat/completions');
  let res: Response;
  try {
    res = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model: provider.model,
        messages: fullMessages,
        stream: true,
        temperature: provider.temperature,
      }),
      signal,
    });
  } catch (err) {
    if ((err as Error).name === 'AbortError') throw err;
    throw new Error(
      `No se pudo conectar con ${endpoint}. Verifica que el servidor esté encendido o usa el modo "Proxy servidor".`
    );
  }

  if (!res.ok) {
    const text = await res.text().catch(() => '');
    throw new Error(`Error (${res.status}): ${text.slice(0, 180) || res.statusText}`);
  }

  await consumeSseStream(res, onDelta);
}
