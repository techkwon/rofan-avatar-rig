import { spawnSync } from 'node:child_process';
import { writeFileSync } from 'node:fs';
import { rate, ease, seed } from './score-orchestra.mjs';

function diffuse(samples, length, gain) {
  const delay = new Float32Array(length);
  for (let i = 0, j = 0; i < samples.length; i++) {
    const out = delay[j] - samples[i] * gain;
    delay[j] = samples[i] + gain * out;
    samples[i] = out;
    if (++j === length) j = 0;
  }
}

// A stereo chamber with opposite side-wall returns, followed by an
// eight-line energy-preserving Householder reflection. The dark hall
// in the second scene has a slightly longer low-frequency tail.
function hall([left, right], [l, r]) {
  for (let i = 0; i < left.length; i++) {
    if (i >= 761) left[i] += .28 * r[i - 761];
    if (i >= 967) right[i] += .27 * l[i - 967];
    if (i >= 1511) left[i] += .18 * l[i - 1511];
    if (i >= 1699) right[i] += .19 * r[i - 1699];
    if (i >= 2311) left[i] -= .12 * r[i - 2311];
    if (i >= 2539) right[i] -= .13 * l[i - 2539];
  }
  for (const [a, b, gain] of [[197, 241, .69], [353, 431, .61], [587, 563, .56], [809, 743, .54]]) {
    diffuse(l, a, gain);
    diffuse(r, b, gain);
  }
  const lines = [1579, 1777, 1987, 2213, 2389, 2633, 2851, 3191].map(n => new Float32Array(n));
  const cursor = new Uint32Array(8), low = new Float64Array(8), value = new Float64Array(8);
  const decay = seconds => lines.map(x => 10 ** (-3 * x.length / (rate * seconds)));
  const salon = decay(2.52), castle = decay(3.28);
  for (let i = 0; i < left.length; i++) {
    const crossfade = ease((i / rate - 26.5) / 2);
    let total = 0;
    for (let k = 0; k < 8; k++) {
      low[k] += (.53 - .17 * crossfade) * (lines[k][cursor[k]] - low[k]);
      value[k] = low[k] * (salon[k] + crossfade * (castle[k] - salon[k]));
      total += value[k];
    }
    left[i] += .38 * (value[0] + value[1] - value[2] - value[3] + value[4] - value[5] + value[6] - value[7]);
    right[i] += .38 * (value[0] - value[1] + value[2] - value[3] - value[4] - value[5] + value[6] + value[7]);
    for (let k = 0; k < 8; k++) {
      const feed = (k % 2 ? r[i] : l[i]) * (k < 4 ? .37 : -.37);
      lines[k][cursor[k]] = feed + value[k] - .25 * total;
      if (++cursor[k] === lines[k].length) cursor[k] = 0;
    }
  }
}

// Second-order Butterworth rumble filter. The ending is tapered *after*
// the room return, including the release of the final glass harmonic.
function clean(signal) {
  const k = Math.tan(Math.PI * 29 / rate), q = Math.SQRT2 * k;
  const a = 1 / (1 + q + k * k), b = 2 * (k * k - 1) * a, c = (1 - q + k * k) * a;
  let x1 = 0, x2 = 0, y1 = 0, y2 = 0;
  for (let i = 0; i < signal.length; i++) {
    const x = signal[i], y = a * (x - 2 * x1 + x2) - b * y1 - c * y2;
    x2 = x1; x1 = x; y2 = y1; y1 = y;
    signal[i] = y * ease(i / (rate * .046)) * ease((signal.length - i - 1) / (rate * 1.23));
  }
}
const db = gain => 20 * Math.log10(gain);
const gain = decibels => 10 ** (decibels / 20);

// FFmpeg is only used as a BS.1770 meter. No resampling or transcoding
// is in the audio path. Stereo gain is linked throughout.
function measure(mix) {
  const { status, stderr } = spawnSync('ffmpeg', [
    '-hide_banner', '-nostats', '-f', 'f32le', '-ar', String(rate), '-ac', '2', '-i', 'pipe:0',
    '-af', 'loudnorm=I=-16:TP=-1.8:LRA=12:print_format=json', '-f', 'null', '-'
  ], { input: Buffer.from(mix.buffer), encoding: 'utf8' });
  const data = stderr?.match(/\{\s*"input_i"[^}]+\}/);
  if (status || !data) throw new Error('FFmpeg loudness scan failed ' + stderr);
  const { input_i, input_tp, input_lra } = JSON.parse(data[0]);
  return { LUFS: +input_i, dBTP: +input_tp, LRA: +input_lra };
}

function limit(mix, level) {
  const threshold = gain(-1.98);
  const peaks = new Float32Array(mix.length / 2);
  const attack = Math.exp(-1 / (.027 * rate)), release = Math.exp(-1 / (.175 * rate));
  let envelope = 0, min = 1;
  for (let i = peaks.length - 1; i >= 0; i--) {
    const peak = Math.max(Math.abs(mix[2 * i]), Math.abs(mix[2 * i + 1])) * level;
    envelope = peaks[i] = Math.max(peak, envelope * attack);
  }
  for (let i = 0; i < peaks.length; i++) {
    envelope = Math.max(peaks[i], envelope * release);
    const value = threshold / Math.max(envelope, threshold);
    min = Math.min(min, value);
    mix[2 * i] *= level * value;
    mix[2 * i + 1] *= level * value;
  }
  return -db(min);
}

function pcm(path, mix) {
  const buffer = Buffer.alloc(44 + mix.length * 2);
  buffer.write('RIFF');
  buffer.writeUInt32LE(buffer.length - 8, 4);
  buffer.write('WAVEfmt ', 8);
  buffer.writeUInt32LE(16, 16);
  buffer.writeUInt16LE(1, 20);
  buffer.writeUInt16LE(2, 22);
  buffer.writeUInt32LE(rate, 24);
  buffer.writeUInt32LE(rate * 4, 28);
  buffer.writeUInt16LE(4, 32);
  buffer.writeUInt16LE(16, 34);
  buffer.write('data', 36);
  buffer.writeUInt32LE(buffer.length - 44, 40);
  const noise = seed(118);
  for (let i = 0; i < mix.length; i++) {
    if (!Number.isFinite(mix[i]) || Math.abs(mix[i]) >= 1) throw new Error('Invalid mix at sample ' + i);
    const dither = .5 * (noise() + noise());
    const sample = mix[i] === 0 ? 0 : Math.round(mix[i] * 32767 + dither);
    buffer.writeInt16LE(sample, 44 + i * 2);
  }
  writeFileSync(path, buffer);
}

export function master({ dry, room }, path) {
  hall(dry, room);
  dry.forEach(clean);
  // Match the integrated energy of the two microphone positions. Keeping
  // a common gain for each complete channel preserves the moving harp.
  const [left, right] = dry;
  const energy = samples => samples.reduce((sum, x) => sum + x * x, 0);
  const balance = (energy(right) / energy(left)) ** .25;
  const mix = new Float32Array(dry[0].length * 2);
  for (let i = 0; i < left.length; i++) {
    const l = left[i] * balance, r = right[i] / balance;
    const width = .075 * (l - r);
    mix[i * 2] = l + width;
    mix[i * 2 + 1] = r - width;
  }
  const raw = measure(mix);
  const reduction = limit(mix, gain(-16.05 - raw.LUFS));
  const result = measure(mix);
  if (Math.abs(result.LUFS + 16) > .28 || result.dBTP > -1.6) {
    throw new Error('Check mastering limits ' + JSON.stringify(result));
  }
  pcm(path, mix);
  console.log({ raw, peakReductionDb: +reduction.toFixed(2), result });
}
