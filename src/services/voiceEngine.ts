export type VoiceCommandAction =
  | { type: 'new_chat' }
  | { type: 'clear_chat' }
  | { type: 'stop_speaking' }
  | { type: 'read_last' }
  | { type: 'theme_dark' }
  | { type: 'theme_light' }
  | { type: 'toggle_realtime_tts'; enabled: boolean }
  | { type: 'send_now' }
  | { type: 'prompt'; text: string };

export function sanitizeTextForSpeech(markdown: string): string {
  return markdown
    .replace(/```[\s\S]*?```/g, ' bloque de código omitido. ')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/!\[.*?\]\(.*?\)/g, '')
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
    .replace(/^#{1,6}\s+/gm, '')
    .replace(/[*_~>-]{1,3}/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function parseVoiceCommand(rawTranscript: string): VoiceCommandAction {
  const normalized = rawTranscript
    .trim()
    .toLowerCase()
    .replace(/[.,!?¿¡]+$/g, '');

  if (
    normalized === 'nuevo chat' ||
    normalized === 'nueva conversación' ||
    normalized === 'nueva conversacion' ||
    normalized === 'crear nuevo chat'
  ) {
    return { type: 'new_chat' };
  }

  if (
    normalized === 'limpiar chat' ||
    normalized === 'borrar mensajes' ||
    normalized === 'vaciar chat'
  ) {
    return { type: 'clear_chat' };
  }

  if (
    normalized === 'silencio' ||
    normalized === 'callar' ||
    normalized === 'detener lectura' ||
    normalized === 'para de hablar' ||
    normalized === 'deja de hablar'
  ) {
    return { type: 'stop_speaking' };
  }

  if (
    normalized === 'leer último mensaje' ||
    normalized === 'leer ultimo mensaje' ||
    normalized === 'repetir respuesta' ||
    normalized === 'lee la respuesta'
  ) {
    return { type: 'read_last' };
  }

  if (
    normalized === 'modo oscuro' ||
    normalized === 'tema oscuro' ||
    normalized === 'cambiar a modo oscuro'
  ) {
    return { type: 'theme_dark' };
  }

  if (
    normalized === 'modo claro' ||
    normalized === 'tema claro' ||
    normalized === 'cambiar a modo claro'
  ) {
    return { type: 'theme_light' };
  }

  if (normalized === 'activar lectura' || normalized === 'activar voz') {
    return { type: 'toggle_realtime_tts', enabled: true };
  }

  if (normalized === 'desactivar lectura' || normalized === 'desactivar voz') {
    return { type: 'toggle_realtime_tts', enabled: false };
  }

  if (normalized === 'enviar' || normalized === 'enviar mensaje') {
    return { type: 'send_now' };
  }

  return { type: 'prompt', text: rawTranscript.trim() };
}

/**
 * Real-time streaming speech synthesizer.
 * Buffers streamed tokens and speaks sentence-by-sentence as soon as punctuation arrives.
 */
export class StreamingSpeechQueue {
  private buffer = '';
  private activeUtterances = 0;
  private onSpeakingChange?: (speaking: boolean) => void;
  private voiceURI = '';
  private language = 'es-ES';
  private rate = 1.05;
  private pitch = 1.0;

  constructor(onSpeakingChange?: (speaking: boolean) => void) {
    this.onSpeakingChange = onSpeakingChange;
  }

  public configure(opts: {
    voiceURI: string;
    language: string;
    rate: number;
    pitch: number;
  }) {
    this.voiceURI = opts.voiceURI;
    this.language = opts.language;
    this.rate = opts.rate;
    this.pitch = opts.pitch;
  }

  public isSupported(): boolean {
    return typeof window !== 'undefined' && 'speechSynthesis' in window;
  }

  public pushDelta(delta: string): void {
    if (!this.isSupported() || !delta) return;
    this.buffer += delta;

    // Avoid cutting inside fenced code blocks until closed
    const fenceCount = (this.buffer.match(/```/g) || []).length;
    if (fenceCount % 2 === 1) {
      return;
    }

    // Split on sentence boundaries (. ! ? \n) when segment is meaningful
    const boundaryRegex = /([\s\S]*?[.!?\n]+)(\s|$)/;
    let match = this.buffer.match(boundaryRegex);
    while (match && match[1].trim().length >= 8) {
      const sentence = match[1];
      this.buffer = this.buffer.slice(match[0].length);
      this.enqueueSentence(sentence);
      match = this.buffer.match(boundaryRegex);
    }
  }

  public flush(): void {
    if (!this.isSupported()) return;
    if (this.buffer.trim().length > 0) {
      this.enqueueSentence(this.buffer);
      this.buffer = '';
    }
  }

  public speakFull(text: string): void {
    this.stop();
    if (!this.isSupported()) return;
    const clean = sanitizeTextForSpeech(text);
    if (!clean) return;

    // Split long text into manageable chunks so browsers don't stall synthesis
    const chunks = clean.match(/[^.!?]+[.!?]*\s*/g) || [clean];
    for (const chunk of chunks) {
      if (chunk.trim()) {
        this.enqueueRaw(chunk.trim());
      }
    }
  }

  public stop(): void {
    this.buffer = '';
    this.activeUtterances = 0;
    if (this.isSupported()) {
      window.speechSynthesis.cancel();
    }
    this.onSpeakingChange?.(false);
  }

  private enqueueSentence(rawSegment: string): void {
    const clean = sanitizeTextForSpeech(rawSegment);
    if (clean) {
      this.enqueueRaw(clean);
    }
  }

  private enqueueRaw(text: string): void {
    if (!this.isSupported() || !text) return;
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = this.language;
    utterance.rate = this.rate;
    utterance.pitch = this.pitch;

    if (this.voiceURI) {
      const voices = window.speechSynthesis.getVoices();
      const matched = voices.find((v) => v.voiceURI === this.voiceURI);
      if (matched) {
        utterance.voice = matched;
      }
    }

    this.activeUtterances += 1;
    this.onSpeakingChange?.(true);

    const finalize = () => {
      this.activeUtterances = Math.max(0, this.activeUtterances - 1);
      if (this.activeUtterances === 0 && !window.speechSynthesis.speaking) {
        this.onSpeakingChange?.(false);
      }
    };

    utterance.onend = finalize;
    utterance.onerror = finalize;

    window.speechSynthesis.speak(utterance);
  }
}

export interface SpeechRecognitionLike extends EventTarget {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  start(): void;
  stop(): void;
  abort(): void;
  onresult: ((event: SpeechRecognitionEventLike) => void) | null;
  onerror: ((event: { error: string }) => void) | null;
  onend: (() => void) | null;
}

export interface SpeechRecognitionEventLike {
  resultIndex: number;
  results: {
    length: number;
    [index: number]: {
      isFinal: boolean;
      0: { transcript: string };
    };
  };
}

export function createSpeechRecognition(): SpeechRecognitionLike | null {
  if (typeof window === 'undefined') return null;
  const win = window as unknown as {
    SpeechRecognition?: new () => SpeechRecognitionLike;
    webkitSpeechRecognition?: new () => SpeechRecognitionLike;
  };
  const Ctor = win.SpeechRecognition || win.webkitSpeechRecognition;
  if (!Ctor) return null;
  return new Ctor();
}
