export const MAX_SECONDS = 5 * 60;
const PEAKS = 48;
const SAMPLE_MS = 100;
// Speech needs no more. Some browsers use more for AAC anyway.
const BITS_PER_SECOND = 48_000;

// Every browser plays the first one. Firefox cannot record it, but others play what it can.
const FORMATS = [
  ['audio/mp4;codecs=mp4a.40.2', 'm4a'],
  ['audio/webm;codecs=opus', 'webm'],
  ['audio/ogg;codecs=opus', 'ogg'],
];

const findFormat = () => FORMATS.find(([type]) => MediaRecorder.isTypeSupported(type));

export const canRecord = () =>
  Boolean(navigator.mediaDevices?.getUserMedia && globalThis.MediaRecorder && findFormat());

/** Sums up all levels in few bars. The loudest one gets the full height, so soft voices show too. */
export function toPeaks(levels, count = PEAKS) {
  if (levels.length === 0) return Array(count).fill(0);
  const bars = Array.from({ length: count }, (_, i) => {
    const from = Math.floor((i * levels.length) / count);
    const to = Math.max(from + 1, Math.floor(((i + 1) * levels.length) / count));
    return Math.max(...levels.slice(from, to));
  });
  const loudest = Math.max(...bars, 0.02);
  return bars.map((level) => Math.round((level / loudest) * 100));
}

/** Measures how loud the microphone is right now, from 0 to 1. */
function createMeter(stream) {
  const context = new AudioContext();
  const analyser = context.createAnalyser();
  context.createMediaStreamSource(stream).connect(analyser);
  const samples = new Float32Array(analyser.fftSize);
  return {
    read() {
      analyser.getFloatTimeDomainData(samples);
      return Math.sqrt(samples.reduce((sum, value) => sum + value * value, 0) / samples.length);
    },
    close: () => context.close(),
  };
}

/**
 * Asks for the microphone and starts. onTick({ seconds, levels }) runs while recording. onEnd
 * runs when it stops by itself: at the limit, or when the microphone is unplugged.
 */
export async function startRecording({ onTick, onEnd }) {
  const [mimeType, format] = findFormat();
  const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
  const release = () => stream.getTracks().forEach((track) => track.stop());
  try {
    const recorder = new MediaRecorder(stream, { mimeType, audioBitsPerSecond: BITS_PER_SECOND });
    const meter = createMeter(stream);
    const levels = [];
    const parts = [];
    const startedAt = performance.now();
    const elapsed = () => (performance.now() - startedAt) / 1000;
    let duration = null;

    const timer = setInterval(() => {
      levels.push(meter.read());
      onTick({ seconds: elapsed(), levels });
      if (elapsed() >= MAX_SECONDS) recorder.stop();
    }, SAMPLE_MS);

    recorder.ondataavailable = ({ data }) => parts.push(data);
    let isWanted = false;
    const stopped = new Promise((resolve) => {
      recorder.onstop = () => {
        duration ??= elapsed();
        clearInterval(timer);
        meter.close();
        release();
        resolve({
          blob: new Blob(parts, { type: mimeType.split(';')[0] }),
          format,
          duration: Math.round(duration * 10) / 10,
          peaks: toPeaks(levels),
        });
        if (!isWanted) onEnd();
      };
    });
    recorder.start();

    return {
      /** Returns { blob, format, duration, peaks }, also after it stopped by itself. */
      stop() {
        isWanted = true;
        if (recorder.state !== 'inactive') {
          duration = elapsed();
          recorder.stop();
        }
        return stopped;
      },
    };
  } catch (error) {
    release();
    throw error;
  }
}
