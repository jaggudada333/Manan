/* global AudioWorkletProcessor, sampleRate, registerProcessor */
// Same-origin AudioWorklet: mono PCM16, 16 kHz, 20 ms packets.
class MananVoiceCapture extends AudioWorkletProcessor {
  constructor() { super(); this.samples = []; this.phase = 0; }
  process(inputs) {
    const channel = inputs[0]?.[0];
    if (!channel) return true;
    const step = sampleRate / 16000;
    for (; this.phase < channel.length; this.phase += step) {
      const index = Math.floor(this.phase), fraction = this.phase - index;
      const sample = channel[index] + ((channel[index + 1] ?? channel[index]) - channel[index]) * fraction;
      this.samples.push(Math.round(Math.max(-1, Math.min(1, sample)) * 32767));
      if (this.samples.length === 320) {
        const bytes = new ArrayBuffer(640), view = new DataView(bytes);
        this.samples.forEach((value, i) => view.setInt16(i * 2, value, true));
        this.port.postMessage(bytes, [bytes]); this.samples = [];
      }
    }
    this.phase -= channel.length;
    return true;
  }
}
registerProcessor("manan-voice-capture", MananVoiceCapture);
