# Nexo Asistente

Asistente virtual web moderno, visual y personalizable con soporte multi-motor (**Gemini**, **Ollama**, **Hermes** y **APIs externas compatibles con OpenAI**), comandos de voz, lectura en tiempo real mediante síntesis de voz e historial persistente almacenado localmente en el navegador.

---

## Características principales

### 1. Conexión multi-motor con streaming en tiempo real
- **Gemini Integrado**: Conexión directa desde el servidor mediante `@google/genai` (`gemini-4-hydrogen` y `gemini-3.1-flash-lite`) con streaming SSE.
- **Ollama**: Conexión directa desde el navegador a instancias locales (`http://localhost:11434`) o mediante proxy del servidor para instancias remotas, con detección automática de modelos (`/api/tags`).
- **Hermes**: Soporte para endpoints locales (LM Studio, llama.cpp, Ollama) o APIs remotas compatibles con OpenAI (`/v1/chat/completions`), con credencial opcional en servidor (`HERMES_API_KEY`).
- **API Externa**: Compatible con cualquier proveedor estándar OpenAI (`https://api.openai.com/v1` u otros endpoints), con modo directo o proxy servidor (`EXTERNAL_API_KEY`).

### 2. Voz en tiempo real y comandos hablados
- **Dictado y escucha continua**: Reconocimiento de voz basado en Web Speech API (`es-ES`, `es-MX`, `es-AR`, `en-US`) con envío automático opcional al detectar silencio y modo manos libres.
- **Lectura en tiempo real (TTS)**: `StreamingSpeechQueue` lee cada oración en voz alta a medida que llegan los fragmentos de respuesta, limpiando el formato Markdown para una locución natural.
- **Personalización de voz**: Selección de voz del sistema, velocidad (`0.7x` – `1.7x`) y tono (`0.8` – `1.2`).

### 3. Interfaz visual, cromática y responsiva
- **6 atmósferas cromáticas**: *Océano Vivo*, *Selva Jade*, *Sol de Ámbar*, *Coral Carmín*, *Aurora Índigo* y *Prisma Urbano*, además de modo claro, oscuro y automático según el sistema.
- **4 estilos de fondo visual**: *Malla cromática*, *Aurora intensa*, *Vitral artístico* y *Minimalista limpio*.
- **Personalidades visuales**: 4 perfiles preconfigurados (*Asistente Integral*, *Arquitecto de Software*, *Modo Voz Breve* y *Editor y Redactor*) con avatares propios y prompt de sistema editable.
- **Modo Escenario e indicadores reactivos**: Lienzo HTML5 animado en tiempo real que reacciona según el estado del asistente (en espera, escuchando, pensando o hablando) y visualizador de voz multicolor.
- **Diseño adaptable**: Optimizado para móviles, tabletas y escritorio, con acciones táctiles accesibles, soporte de área segura y barra lateral colapsable.

### 4. Historial local y gestión de conversaciones
- Almacenamiento persistente en `localStorage` sin necesidad de base de datos externa.
- Búsqueda instantánea en el historial, fijado de conversaciones, renombrado inline, exportación a Markdown (`.md`) y eliminación.
- Renderizado enriquecido con `react-markdown` y `remark-gfm` (tablas, enlaces, citas y bloques de código con botón de copia).

---

## Stack tecnológico

- **Frontend**: React 19, TypeScript, Vite 8, Tailwind CSS v4, Lucide React, Motion
- **Backend**: Node.js, Express 4, `@google/genai`, `dotenv`, `tsx`
- **Voz**: Web Speech API (`SpeechRecognition` / `speechSynthesis`)

---

## Requisitos e instalación

1. **Clonar e instalar dependencias**:
   ```bash
   npm install
   ```

2. **Configurar variables de entorno**:
   Crea un archivo `.env` a partir de `.env.example` según los motores que desees usar:
   ```env
   GEMINI_API_KEY="TU_API_KEY_DE_GEMINI"
   APP_URL="http://localhost:3000"

   # Opcionales para APIs remotas en el proxy del servidor
   HERMES_API_KEY=""
   EXTERNAL_API_KEY=""
   ```

3. **Ejecutar en desarrollo** (puerto `3000`):
   ```bash
   npm run dev
   ```

4. **Compilar y ejecutar en producción**:
   ```bash
   npm run build
   npm start
   ```

5. **Comprobar tipos (lint)**:
   ```bash
   npm run lint
   ```

---

## Conexión con Ollama local

Si accedes a la aplicación desde el navegador y deseas conectar con Ollama ejecutándose en tu equipo (`http://localhost:11434`), inicia el servicio habilitando CORS:

```bash
OLLAMA_ORIGINS="*" ollama serve
```

Para servidores remotos (Ollama, Hermes o APIs compatibles con OpenAI en otro host o con clave de API en servidor), selecciona el modo de conexión **Proxy servidor (Remoto)** dentro de la pestaña *Conexiones* en los ajustes.

---

## Comandos de voz disponibles

Al dictar cualquiera de las siguientes frases, el asistente ejecuta la acción correspondiente:

| Comando de voz | Acción |
| --- | --- |
| `Nuevo chat` / `Nueva conversación` | Crea una nueva conversación |
| `Limpiar chat` / `Vaciar chat` | Borra los mensajes del chat activo |
| `Silencio` / `Detener lectura` | Detiene la síntesis de voz en curso |
| `Leer último mensaje` / `Repetir respuesta` | Lee en voz alta la última respuesta |
| `Modo oscuro` / `Modo claro` | Cambia el tema visual |
| `Activar lectura` / `Desactivar lectura` | Activa o desactiva la lectura en tiempo real |
| `Enviar` / `Enviar mensaje` | Envía el texto redactado en el compositor |

---

## Estructura del proyecto

```text
.
├── server.ts                      # Servidor Express, proxy CORS-free, streaming Gemini y Vite middleware
├── index.html                     # Entrada HTML, fuentes y metadatos
├── metadata.json                  # Metadatos y permisos de la aplicación
├── .env.example                   # Plantilla de variables de entorno
└── src/
    ├── App.tsx                    # Orquestación principal, chat, modo escenario y cabecera
    ├── index.css                  # Estilos Tailwind CSS v4 y fondos visuales
    ├── types/assistant.ts         # Tipos de proveedores, mensajes, voz y apariencia
    ├── services/
    │   ├── aiClient.ts            # Cliente unificado de streaming y detección de modelos
    │   ├── storage.ts             # Persistencia local, temas, avatares y personalidades
    │   └── voiceEngine.ts         # Reconocimiento de voz, comandos y cola TTS por oraciones
    └── components/
        ├── AssistantAvatar.tsx    # Avatar del asistente con respaldo tipográfico
        ├── AssistantStageCanvas.tsx # Lienzo Canvas animado reactivo al estado
        ├── MarkdownMessage.tsx    # Renderizado Markdown GFM y bloques de código copiables
        ├── SettingsDrawer.tsx     # Panel lateral de conexiones, colores y voz
        ├── Sidebar.tsx            # Historial local, búsqueda, fijado y exportación
        └── VoiceVisualizer.tsx    # Barras animadas para escucha, pensamiento y locución
```

---

## Endpoints del servidor (`server.ts`)

- `GET /api/health`: Estado del servidor y disponibilidad de credenciales (`gemini`, `hermesKeyConfigured`, `externalKeyConfigured`).
- `POST /api/chat/gemini`: Streaming SSE con `@google/genai` e instrucciones de sistema.
- `POST /api/proxy/models`: Descubrimiento de modelos en servidores remotos Ollama o compatibles con OpenAI.
- `POST /api/proxy/chat`: Proxy SSE sin problemas de CORS para streaming de chat con servidores remotos.
