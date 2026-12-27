import { post, reply } from "./api";

type Config = { org_id: string; workspace_id: string; app_id: string; user_identifier: string; user_identifier_type: string; initial_language_name: string; initial_bot_message: string; agent_variables: Record<string, string> };
type Callbacks = { state: (value: string) => void; transcript: (role: string, text: string) => void; error: (value: string) => void; audio: () => void };
// The real Samvaad runtime, not an STT/chat/TTS imitation of Voice Agents.
export class TeachbackSession {
  private socket: WebSocket | null = null;
  private stream: MediaStream | null = null;
  private context: AudioContext | null = null;
  private capture: AudioWorkletNode | null = null;
  private nodes = new Set<AudioBufferSourceNode>();
  private nextAudio = 0;
  private timer: ReturnType<typeof setTimeout> | null = null;
  private connectTimer: ReturnType<typeof setTimeout> | null = null;
  private stopped = false;
  private ready = false;
  private muted = false;
  private request = new AbortController();
  constructor(private callbacks: Callbacks) {}
  mute(value: boolean) { this.muted = value; }
  async start(input: { lines: string[]; to: string; book: string }) {
    try {
      this.callbacks.state("Allow microphone access…");
      this.stream = await navigator.mediaDevices.getUserMedia({ audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true }, video: false });
      if (this.stopped) { this.stream.getTracks().forEach((track) => track.stop()); return; }
      this.context = new AudioContext({ sampleRate: 16000 }); await this.context.resume();
      await this.context.audioWorklet.addModule("/manan-voice-capture.js");
      if (this.stopped) return;
      this.callbacks.state("Connecting…");
      const { lease, config } = await post<{ lease: string; config: Config }>("/api/agents/voice/start", { ...input, requestId: crypto.randomUUID() }, this.request.signal);
      if (this.stopped) return;
      const path = `orgs/${config.org_id}/workspaces/${config.workspace_id}/apps/${config.app_id}/url`;
      const data = await reply<{ url: string }>(await fetch(`/api/agents/voice/${path}?interaction_type=call`, { headers: { "x-manan-voice-lease": lease }, signal: this.request.signal }));
      if (this.stopped) return;
      const url = new URL(data.url);
      for (const [key, value] of Object.entries({ user_identifier: config.user_identifier, user_identifier_type: config.user_identifier_type, input_sample_rate: "16000", output_sample_rate: "16000", interaction_type: "call" })) url.searchParams.set(key, value);
      const socket = new WebSocket(url); this.socket = socket;
      this.connectTimer = setTimeout(() => { this.callbacks.error("The voice connection timed out. Please try later."); void this.stop(); }, 20000);
      socket.onopen = () => {
        if (this.stopped || !this.context || !this.stream) { void this.stop(); return; }
        this.send("client.action.interaction_start", { agent_variables: config.agent_variables, initial_language_name: config.initial_language_name, initial_bot_message: config.initial_bot_message });
        const source = this.context.createMediaStreamSource(this.stream); this.capture = new AudioWorkletNode(this.context, "manan-voice-capture");
        const gain = this.context.createGain(); gain.gain.value = 0;
        source.connect(this.capture); this.capture.connect(gain); gain.connect(this.context.destination);
        this.capture.port.onmessage = (event: MessageEvent<ArrayBuffer>) => {
          if (!this.ready || this.stopped || socket.readyState !== WebSocket.OPEN) return;
          if (socket.bufferedAmount > 128000) { this.callbacks.error("The connection is too slow for voice. Session stopped."); void this.stop(); return; }
          const bytes = this.muted ? new Uint8Array(640) : new Uint8Array(event.data);
          this.send("client.media.audio_chunk", { audio_base64: btoa(String.fromCharCode(...bytes)), format: "audio/wav", sample_rate: 16000 });
        };
      };
      socket.onmessage = (event) => {
        try { this.message(JSON.parse(String(event.data))); } catch { this.callbacks.error("The voice response could not be read. Session stopped."); void this.stop(); }
      };
      socket.onerror = () => { if (!this.stopped) this.callbacks.error("Voice connection failed. Your microphone has been released."); void this.stop(); };
      socket.onclose = () => { void this.stop(); };
    } catch (err) {
      if (!this.stopped) this.callbacks.error(err instanceof DOMException && err.name === "NotAllowedError" ? "Microphone access was denied. You can still use the written reading review." : (err as Error).message || "Could not start the voice session.");
      await this.stop();
    }
  }
  private send(type: string, fields: Record<string, unknown> = {}) { if (this.socket?.readyState === WebSocket.OPEN) this.socket.send(JSON.stringify({ type, origin: "client", timestamp: Date.now() / 1000, ...fields })); }
  private message(message: Record<string, unknown>) {
    if (this.stopped) return;
    if (message.type === "server.system.ping") this.send("client.system.pong", { event_id: message.event_id });
    else if (message.type === "server.action.interaction_connected") {
      this.ready = true; if (this.connectTimer) clearTimeout(this.connectTimer); this.callbacks.state("Listening");
      this.timer = setTimeout(() => { void this.stop(); }, 90000);
    } else if (message.type === "server.action.interaction_end") { void this.stop(); }
    else if (message.type === "server.event.user_interrupt" || message.type === "server.event.user_speech_start") { this.interrupt(); this.callbacks.state("Listening"); }
    else if (message.type === "server.event.transcription" && typeof message.content === "string") this.callbacks.transcript(String(message.role), message.content.slice(0, 4000));
    else if (message.type === "server.media.text" && typeof message.text === "string") this.callbacks.transcript("bot", message.text.slice(0, 4000));
    else if (message.type === "server.media.audio_chunk" && typeof message.audio_base64 === "string") this.play(message.audio_base64);
  }
  private play(base64: string) {
    if (!this.context || base64.length > 512000) return;
    const bytes = Uint8Array.from(atob(base64), (char) => char.charCodeAt(0)); if (!bytes.length || bytes.length % 2) return;
    const view = new DataView(bytes.buffer), buffer = this.context.createBuffer(1, bytes.length / 2, 16000), channel = buffer.getChannelData(0);
    for (let i = 0; i < channel.length; i++) channel[i] = view.getInt16(i * 2, true) / 32768;
    const node = this.context.createBufferSource(); node.buffer = buffer; node.connect(this.context.destination);
    this.nextAudio = Math.max(this.context.currentTime + 0.03, this.nextAudio);
    if (this.nextAudio - this.context.currentTime > 12) { this.callbacks.error("Audio fell too far behind. Session stopped."); void this.stop(); return; }
    node.start(this.nextAudio); this.nextAudio += buffer.duration; this.nodes.add(node); this.callbacks.state("Speaking"); this.callbacks.audio();
    node.onended = () => { this.nodes.delete(node); if (!this.nodes.size && !this.stopped) this.callbacks.state("Listening"); };
  }
  private interrupt() { for (const node of this.nodes) { try { node.stop(); } catch {} } this.nodes.clear(); this.nextAudio = 0; }
  async stop() {
    if (this.stopped) return; this.stopped = true; this.request.abort();
    if (this.timer) clearTimeout(this.timer); if (this.connectTimer) clearTimeout(this.connectTimer);
    this.send("client.action.interaction_end"); this.socket?.close(); this.socket = null;
    this.capture?.disconnect(); this.capture = null; this.interrupt();
    this.stream?.getTracks().forEach((track) => track.stop()); this.stream = null;
    const context = this.context; this.context = null; if (context && context.state !== "closed") await context.close().catch(() => {});
    this.callbacks.state("Stopped");
  }
}
