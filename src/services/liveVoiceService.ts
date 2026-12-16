/**
 * Gemini Live API Client-side Audio & WebSocket Service
 * Handles microphone capture (16kHz PCM), streaming over WebSocket to Gemini Live API,
 * and gapless audio playback (24kHz PCM) with interruption handling.
 */

export type LiveVoiceState =
  | "disconnected"
  | "connecting"
  | "connected"
  | "listening"
  | "speaking"
  | "error";

export interface LiveVoiceCallbacks {
  onStateChange: (state: LiveVoiceState) => void;
  onVolume: (volume: number) => void;
  onTranscript?: (text: string) => void;
  onError: (err: string) => void;
  onMicNotice?: (notice: string | null) => void;
}

export interface LiveVoicePlantContext {
  plantName?: string;
  scientificName?: string;
  height?: number;
  leaves?: number;
  voice?: "female" | "male" | "Aoede" | "Fenrir" | string;
}

// Convert Float32 audio samples to 16-bit PCM ArrayBuffer (Little Endian)
function floatTo16BitPCM(input: Float32Array): ArrayBuffer {
  const output = new DataView(new ArrayBuffer(input.length * 2));
  for (let i = 0; i < input.length; i++) {
    const s = Math.max(-1, Math.min(1, input[i]));
    output.setInt16(i * 2, s < 0 ? s * 0x8000 : s * 0x7fff, true);
  }
  return output.buffer;
}

// Convert ArrayBuffer to Base64
function arrayBufferToBase64(buffer: ArrayBuffer): string {
  let binary = "";
  const bytes = new Uint8Array(buffer);
  const len = bytes.byteLength;
  for (let i = 0; i < len; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return window.btoa(binary);
}

// Convert Base64 16-bit PCM back to Float32Array for AudioContext playback
function base64ToFloat32PCM(base64: string): Float32Array {
  const binary = window.atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  const int16 = new Int16Array(bytes.buffer);
  const float32 = new Float32Array(int16.length);
  for (let i = 0; i < int16.length; i++) {
    float32[i] = int16[i] / 32768.0;
  }
  return float32;
}

export class LiveVoiceSession {
  private ws: WebSocket | null = null;
  private inputAudioCtx: AudioContext | null = null;
  private outputAudioCtx: AudioContext | null = null;
  private mediaStream: MediaStream | null = null;
  private processor: ScriptProcessorNode | null = null;
  private activeSources: AudioBufferSourceNode[] = [];
  private nextPlayTime: number = 0;
  private isMuted: boolean = false;
  private callbacks: LiveVoiceCallbacks;
  private currentState: LiveVoiceState = "disconnected";

  constructor(callbacks: LiveVoiceCallbacks) {
    this.callbacks = callbacks;
  }

  public getState(): LiveVoiceState {
    return this.currentState;
  }

  private setState(state: LiveVoiceState) {
    this.currentState = state;
    this.callbacks.onStateChange(state);
  }

  public hasMediaStream(): boolean {
    return !!this.mediaStream && this.mediaStream.active && this.mediaStream.getAudioTracks().some((t) => t.readyState === "live");
  }

  private setupMicrophoneInput(): boolean {
    if (!this.mediaStream) return false;
    try {
      const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
      if (!AudioCtx) return false;

      if (this.inputAudioCtx) {
        try {
          this.inputAudioCtx.close().catch(() => {});
        } catch (_) {}
      }

      this.inputAudioCtx = new AudioCtx({ sampleRate: 16000 });
      const sourceNode = this.inputAudioCtx.createMediaStreamSource(this.mediaStream);

      // 4096 buffer size at 16kHz is ~256ms per audio frame
      this.processor = this.inputAudioCtx.createScriptProcessor(4096, 1, 1);
      sourceNode.connect(this.processor);
      this.processor.connect(this.inputAudioCtx.destination);

      this.processor.onaudioprocess = (e) => {
        if (this.isMuted || !this.ws || this.ws.readyState !== WebSocket.OPEN) {
          return;
        }

        const inputData = e.inputBuffer.getChannelData(0);

        // Compute volume level (RMS) for visualizer
        let sum = 0;
        for (let i = 0; i < inputData.length; i++) {
          sum += inputData[i] * inputData[i];
        }
        const rms = Math.sqrt(sum / inputData.length);
        const normalizedVolume = Math.min(1, rms * 4.5);
        this.callbacks.onVolume(normalizedVolume);

        // Convert to 16-bit PCM Little-Endian
        const pcmBuffer = floatTo16BitPCM(inputData);
        const base64Audio = arrayBufferToBase64(pcmBuffer);

        // Send to server
        try {
          this.ws.send(JSON.stringify({ audio: base64Audio }));
        } catch (err) {
          console.warn("Could not send live audio chunk:", err);
        }
      };
      return true;
    } catch (err) {
      console.warn("Failed to configure audio input processor:", err);
      return false;
    }
  }

  public async requestMicrophone(): Promise<boolean> {
    try {
      if (typeof navigator !== "undefined" && navigator.mediaDevices?.getUserMedia) {
        this.mediaStream = await navigator.mediaDevices.getUserMedia({
          audio: {
            channelCount: 1,
            sampleRate: 16000,
            echoCancellation: true,
            noiseSuppression: true,
            autoGainControl: true,
          },
        });
        const configured = this.setupMicrophoneInput();
        if (configured) {
          this.isMuted = false;
          if (this.callbacks.onMicNotice) {
            this.callbacks.onMicNotice(null);
          }
          return true;
        }
      }
    } catch (err: any) {
      console.warn("Microphone access prompt not accepted:", err?.message || err);
      this.isMuted = true;
      if (this.callbacks.onMicNotice) {
        this.callbacks.onMicNotice(
          "Microphone permission dismissed or unavailable. You can still type questions below!"
        );
      }
    }
    return false;
  }

  public async connect(context?: LiveVoicePlantContext) {
    if (this.ws && (this.ws.readyState === WebSocket.OPEN || this.ws.readyState === WebSocket.CONNECTING)) {
      return;
    }

    this.setState("connecting");

    // 1. Request microphone permission gracefully
    try {
      if (typeof navigator !== "undefined" && navigator.mediaDevices?.getUserMedia) {
        this.mediaStream = await navigator.mediaDevices.getUserMedia({
          audio: {
            channelCount: 1,
            sampleRate: 16000,
            echoCancellation: true,
            noiseSuppression: true,
            autoGainControl: true,
          },
        });
        this.isMuted = false;
        if (this.callbacks.onMicNotice) {
          this.callbacks.onMicNotice(null);
        }
      } else {
        console.warn("Microphone not supported on this browser context.");
        this.isMuted = true;
        if (this.callbacks.onMicNotice) {
          this.callbacks.onMicNotice("Microphone is not supported in this browser environment. You can type messages below.");
        }
      }
    } catch (err: any) {
      // Permission dismissed or denied - handled smoothly without error console noise
      console.warn("Microphone access dismissed or denied:", err?.message || err);
      this.isMuted = true;
      this.mediaStream = null;
      if (this.callbacks.onMicNotice) {
        this.callbacks.onMicNotice(
          "Microphone access was dismissed or muted. You can type questions below or tap Unmute to try again."
        );
      }
    }

    // 2. Build WebSocket URL
    const protocol = window.location.protocol === "https:" ? "wss:" : "ws:";
    const host = window.location.host;
    const searchParams = new URLSearchParams();
    if (context?.plantName) searchParams.set("plantName", context.plantName);
    if (context?.scientificName) searchParams.set("scientificName", context.scientificName);
    if (context?.height) searchParams.set("height", String(context.height));
    if (context?.leaves) searchParams.set("leaves", String(context.leaves));
    if (context?.voice) searchParams.set("voice", context.voice);

    const wsUrl = `${protocol}//${host}/live?${searchParams.toString()}`;

    try {
      this.ws = new WebSocket(wsUrl);
    } catch (e: any) {
      console.warn("WebSocket initialization notice:", e);
      this.setState("error");
      this.callbacks.onError(e?.message || "Failed to initialize WebSocket connection.");
      return;
    }

    // 3. Initialize 24kHz Output AudioContext for playback (independent of mic)
    try {
      const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
      if (AudioCtx) {
        this.outputAudioCtx = new AudioCtx({ sampleRate: 24000 });
        this.nextPlayTime = this.outputAudioCtx.currentTime;
      }
    } catch (e) {
      console.warn("Could not create audio context for playback:", e);
    }

    // 4. Initialize microphone streaming if stream was acquired
    if (this.mediaStream) {
      this.setupMicrophoneInput();
    }

    // 5. WebSocket events
    this.ws.onopen = () => {
      this.setState("connected");
    };

    this.ws.onmessage = (event) => {
      try {
        const msg = JSON.parse(event.data);

        if (msg.error) {
          this.callbacks.onError(msg.error);
          return;
        }

        if (msg.status === "ready") {
          this.setState("listening");
        }

        if (msg.interrupted) {
          this.stopAudioPlayback();
          this.setState("listening");
        }

        if (msg.text && this.callbacks.onTranscript) {
          this.callbacks.onTranscript(msg.text);
        }

        if (msg.audio) {
          this.setState("speaking");
          this.playAudioChunk(msg.audio);
        }
      } catch (err) {
        console.error("Error handling live message from server:", err);
      }
    };

    this.ws.onerror = (err) => {
      console.error("WebSocket error:", err);
      this.setState("error");
      this.callbacks.onError("Live connection error occurred.");
    };

    this.ws.onclose = () => {
      this.setState("disconnected");
    };
  }

  // Gapless Audio Playback for 24kHz incoming PCM chunks
  private playAudioChunk(base64Chunk: string) {
    if (!this.outputAudioCtx) return;

    if (this.outputAudioCtx.state === "suspended") {
      this.outputAudioCtx.resume();
    }

    const float32Samples = base64ToFloat32PCM(base64Chunk);
    const audioBuffer = this.outputAudioCtx.createBuffer(1, float32Samples.length, 24000);
    audioBuffer.getChannelData(0).set(float32Samples);

    const source = this.outputAudioCtx.createBufferSource();
    source.buffer = audioBuffer;
    source.connect(this.outputAudioCtx.destination);

    const now = this.outputAudioCtx.currentTime;
    if (this.nextPlayTime < now) {
      this.nextPlayTime = now + 0.03; // Tiny lookahead buffer to absorb jitter
    }

    source.start(this.nextPlayTime);
    this.nextPlayTime += audioBuffer.duration;

    this.activeSources.push(source);

    source.onended = () => {
      const idx = this.activeSources.indexOf(source);
      if (idx !== -1) {
        this.activeSources.splice(idx, 1);
      }
      if (this.activeSources.length === 0) {
        // Returned to listening state
        if (this.currentState === "speaking") {
          this.setState("listening");
        }
      }
    };
  }

  public stopAudioPlayback() {
    this.activeSources.forEach((s) => {
      try {
        s.stop();
      } catch (e) {}
    });
    this.activeSources = [];
    if (this.outputAudioCtx) {
      this.nextPlayTime = this.outputAudioCtx.currentTime;
    }
  }

  public sendTextMessage(text: string) {
    if (!text.trim() || !this.ws || this.ws.readyState !== WebSocket.OPEN) return;
    this.ws.send(JSON.stringify({ text: text.trim() }));
  }

  public toggleMute(): boolean {
    this.isMuted = !this.isMuted;
    return this.isMuted;
  }

  public getIsMuted(): boolean {
    return this.isMuted;
  }

  public disconnect() {
    this.stopAudioPlayback();

    if (this.processor) {
      this.processor.disconnect();
      this.processor.onaudioprocess = null;
      this.processor = null;
    }

    if (this.inputAudioCtx) {
      this.inputAudioCtx.close().catch(() => {});
      this.inputAudioCtx = null;
    }

    if (this.outputAudioCtx) {
      this.outputAudioCtx.close().catch(() => {});
      this.outputAudioCtx = null;
    }

    if (this.mediaStream) {
      this.mediaStream.getTracks().forEach((track) => track.stop());
      this.mediaStream = null;
    }

    if (this.ws) {
      this.ws.close();
      this.ws = null;
    }

    this.setState("disconnected");
  }
}
