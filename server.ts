import express from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import dotenv from 'dotenv';
import { GoogleGenAI } from '@google/genai';
import { createServer as createViteServer } from 'vite';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;

interface IncomingMessage {
  role: 'user' | 'assistant' | 'system';
  content: string;
}

const ALLOWED_GEMINI_MODELS = new Set([
  'gemini-4-hydrogen',
  'gemini-3.1-flash-lite',
]);

function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    throw new Error('GEMINI_API_KEY no está configurada en los secretos del entorno.');
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

function validateRemoteUrl(rawUrl: string): URL {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
  } catch {
    throw new Error('URL de conexión inválida.');
  }

  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw new Error('Solo se permiten URLs con protocolo http o https.');
  }

  const host = parsed.hostname.toLowerCase();
  if (
    host === '169.254.169.254' ||
    host === 'metadata.google.internal' ||
    host.endsWith('.internal')
  ) {
    throw new Error('Host no permitido.');
  }

  return parsed;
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

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '4mb' }));

  app.get('/api/health', (_req, res) => {
    const geminiKey = process.env.GEMINI_API_KEY;
    res.json({
      ok: true,
      capabilities: {
        gemini: Boolean(geminiKey && geminiKey !== 'MY_GEMINI_API_KEY'),
        hermesKeyConfigured: Boolean(process.env.HERMES_API_KEY),
        externalKeyConfigured: Boolean(process.env.EXTERNAL_API_KEY),
      },
    });
  });

  app.post('/api/chat/gemini', async (req, res) => {
    try {
      const { messages, model, systemInstruction } = req.body as {
        messages?: IncomingMessage[];
        model?: string;
        systemInstruction?: string;
      };

      if (!Array.isArray(messages) || messages.length === 0) {
        res.status(400).json({ error: 'Se requiere al menos un mensaje.' });
        return;
      }

      const selectedModel =
        model && ALLOWED_GEMINI_MODELS.has(model) ? model : 'gemini-4-hydrogen';

      const ai = getGeminiClient();

      const contents = messages
        .filter((m) => m.role === 'user' || m.role === 'assistant')
        .map((m) => ({
          role: m.role === 'assistant' ? 'model' : 'user',
          parts: [{ text: String(m.content || '') }],
        }));

      res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
      res.setHeader('Cache-Control', 'no-cache, no-transform');
      res.setHeader('Connection', 'keep-alive');

      const stream = await ai.models.generateContentStream({
        model: selectedModel,
        contents,
        config: systemInstruction
          ? { systemInstruction: String(systemInstruction) }
          : undefined,
      });

      for await (const chunk of stream) {
        const delta = chunk.text;
        if (delta) {
          res.write(`data: ${JSON.stringify({ delta })}\n\n`);
        }
      }

      res.write('data: [DONE]\n\n');
      res.end();
    } catch (err) {
      const message =
        err instanceof Error ? err.message : 'Error al consultar Gemini API.';
      if (!res.headersSent) {
        res.status(500).json({ error: message });
      } else {
        res.write(`data: ${JSON.stringify({ error: message })}\n\n`);
        res.end();
      }
    }
  });

  app.post('/api/proxy/models', async (req, res) => {
    try {
      const { baseUrl, providerKind } = req.body as {
        baseUrl?: string;
        providerKind?: 'ollama' | 'hermes' | 'external';
      };

      if (!baseUrl) {
        res.status(400).json({ error: 'Falta la URL base del servidor.' });
        return;
      }

      validateRemoteUrl(baseUrl);

      const clean = baseUrl.replace(/\/+$/, '');
      const targetUrl =
        providerKind === 'ollama'
          ? `${clean}/api/tags`
          : resolveOpenAiEndpoint(clean, '/models');

      const headers: Record<string, string> = {
        'Content-Type': 'application/json',
      };

      const serverToken =
        providerKind === 'hermes'
          ? process.env.HERMES_API_KEY || process.env.EXTERNAL_API_KEY
          : process.env.EXTERNAL_API_KEY;

      if (serverToken) {
        headers['Authorization'] = `Bearer ${serverToken}`;
      }

      const upstream = await fetch(targetUrl, {
        method: 'GET',
        headers,
        signal: AbortSignal.timeout(10000),
      });

      if (!upstream.ok) {
        const bodyText = await upstream.text();
        res.status(upstream.status).json({
          error: `Error del servidor (${upstream.status}): ${bodyText.slice(0, 200)}`,
        });
        return;
      }

      const data = await upstream.json();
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

      res.json({ models });
    } catch (err) {
      const message =
        err instanceof Error ? err.message : 'No se pudo conectar con el servidor remoto.';
      res.status(502).json({ error: message });
    }
  });

  app.post('/api/proxy/chat', async (req, res) => {
    try {
      const {
        baseUrl,
        providerKind,
        model,
        messages,
        systemInstruction,
        temperature,
      } = req.body as {
        baseUrl?: string;
        providerKind?: 'ollama' | 'hermes' | 'external';
        model?: string;
        messages?: IncomingMessage[];
        systemInstruction?: string;
        temperature?: number;
      };

      if (!baseUrl || !model || !Array.isArray(messages)) {
        res.status(400).json({ error: 'Faltan parámetros de conexión o modelo.' });
        return;
      }

      validateRemoteUrl(baseUrl);
      const clean = baseUrl.replace(/\/+$/, '');

      const headers: Record<string, string> = {
        'Content-Type': 'application/json',
      };

      const serverToken =
        providerKind === 'hermes'
          ? process.env.HERMES_API_KEY || process.env.EXTERNAL_API_KEY
          : process.env.EXTERNAL_API_KEY;

      if (serverToken) {
        headers['Authorization'] = `Bearer ${serverToken}`;
      }

      const fullMessages: IncomingMessage[] = [];
      if (systemInstruction && systemInstruction.trim()) {
        fullMessages.push({ role: 'system', content: systemInstruction.trim() });
      }
      for (const m of messages) {
        if (m.role === 'user' || m.role === 'assistant') {
          fullMessages.push({ role: m.role, content: String(m.content || '') });
        }
      }

      const isOllamaNative = providerKind === 'ollama';
      const targetUrl = isOllamaNative
        ? `${clean}/api/chat`
        : resolveOpenAiEndpoint(clean, '/chat/completions');

      const payload = isOllamaNative
        ? {
            model,
            messages: fullMessages,
            stream: true,
            options: typeof temperature === 'number' ? { temperature } : undefined,
          }
        : {
            model,
            messages: fullMessages,
            stream: true,
            temperature: typeof temperature === 'number' ? temperature : 0.7,
          };

      const upstream = await fetch(targetUrl, {
        method: 'POST',
        headers,
        body: JSON.stringify(payload),
      });

      if (!upstream.ok || !upstream.body) {
        const errorText = await upstream.text().catch(() => '');
        res.status(upstream.status || 502).json({
          error: `Error remoto (${upstream.status}): ${errorText.slice(0, 240) || upstream.statusText}`,
        });
        return;
      }

      res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
      res.setHeader('Cache-Control', 'no-cache, no-transform');
      res.setHeader('Connection', 'keep-alive');

      const reader = upstream.body.getReader();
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

          if (isOllamaNative) {
            try {
              const parsed = JSON.parse(line);
              const delta = parsed?.message?.content;
              if (delta) {
                res.write(`data: ${JSON.stringify({ delta })}\n\n`);
              }
              if (parsed?.done) {
                res.write('data: [DONE]\n\n');
              }
            } catch {
              // Ignore partial NDJSON fragments
            }
          } else {
            if (!line.startsWith('data:')) continue;
            const dataStr = line.slice(5).trim();
            if (dataStr === '[DONE]') {
              res.write('data: [DONE]\n\n');
              continue;
            }
            try {
              const parsed = JSON.parse(dataStr);
              const delta = parsed?.choices?.[0]?.delta?.content;
              if (delta) {
                res.write(`data: ${JSON.stringify({ delta })}\n\n`);
              }
            } catch {
              // Ignore malformed SSE lines
            }
          }
        }
      }

      res.write('data: [DONE]\n\n');
      res.end();
    } catch (err) {
      const message =
        err instanceof Error ? err.message : 'Fallo en el proxy de chat.';
      if (!res.headersSent) {
        res.status(502).json({ error: message });
      } else {
        res.write(`data: ${JSON.stringify({ error: message })}\n\n`);
        res.end();
      }
    }
  });

  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      const indexFile = path.join(distPath, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send('Build not found');
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Nexo Asistente server running on http://0.0.0.0:${PORT}`);
  });
}

startServer();
