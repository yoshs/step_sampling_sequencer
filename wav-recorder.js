class WavRecorder extends AudioWorkletProcessor {
  constructor({ processorOptions }) {
    super();
    this.startFrame = processorOptions.startFrame;
    this.frameCount = processorOptions.frameCount;
    this.pcm = new DataView(new ArrayBuffer(this.frameCount * 4));
  }

  process(inputs, outputs) {
    if (!this.pcm) return false;
    const left = inputs[0][0];
    const right = inputs[0][1] ?? left;
    const blockLength = outputs[0][0].length;
    const first = Math.max(0, this.startFrame - currentFrame);
    const last = Math.min(blockLength, this.startFrame + this.frameCount - currentFrame);
    for (let index = first; index < last; index += 1) {
      const offset = (currentFrame + index - this.startFrame) * 4;
      this.pcm.setInt16(offset, this.encode(left?.[index] ?? 0), true);
      this.pcm.setInt16(offset + 2, this.encode(right?.[index] ?? 0), true);
    }
    if (currentFrame + blockLength >= this.startFrame + this.frameCount) {
      const buffer = this.pcm.buffer;
      this.pcm = null;
      this.port.postMessage(buffer, [buffer]);
      return false;
    }
    return true;
  }

  encode(value) {
    const sample = Math.max(-1, Math.min(1, value));
    return Math.round(sample * (sample < 0 ? 32768 : 32767));
  }
}

registerProcessor('wav-recorder', WavRecorder);
