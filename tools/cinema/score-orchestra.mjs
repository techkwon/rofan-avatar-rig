// Original offline instruments. No samples, files, system synth or audio device.
export const rate = 48000;
const tau = 2 * Math.PI;
const frequency = midi => 440 * 2 ** ((midi - 69) / 12);
export function seed(value) {
  return () => {
    value = (Math.imul(1664525, value) + 1013904223) >>> 0;
    return value / 2147483648 - 1;
  };
}
export function ease(x) {
  return x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x);
}

// Free-decaying modes of a struck or plucked string. The initial, more
// rapidly damped energy represents the vertical motion at the bridge.
function mode(out, hz, amplitude, loss, phase) {
  if (hz > 17000 || Math.abs(amplitude) < .001) return;
  const omega = tau * hz / rate;
  const coeff = 2 * Math.cos(omega);
  let u = Math.sin(phase - omega), v = Math.sin(phase);
  let initial = amplitude * .56, sustain = amplitude * .44;
  const quick = Math.exp(-(loss * 2.4 + 4) / rate), slow = Math.exp(-loss / rate);
  const end = Math.min(out.length, Math.ceil(rate * 7 / loss));
  for (let i = 0; i < end; i++) {
    out[i] += (initial + sustain) * v;
    const next = coeff * v - u;
    u = v;
    v = next;
    initial *= quick;
    sustain *= slow;
  }
}

function keyboard(kind, pitch, duration, intensity, random) {
  const piano = kind === 'piano', glass = kind === 'glass', pizz = kind === 'pizz';
  const end = pizz ? .24 : glass ? 1.48 : .7;
  const voice = new Float32Array(Math.ceil((duration + end) * rate));
  const root = frequency(pitch);
  if (glass) {
    // A glass harmonic and its quiet, inharmonic rim modes.
    for (const [ratio, strength, loss] of [[1, .82, .91], [1.002, .35, 1.3],
      [2.004, .21, 1.38], [2.762, .063, 2.54], [4.115, .086, 3.1], [5.39, .034, 4]]) {
      mode(voice, root * ratio, strength, loss, .15);
    }
  } else {
    const strike = (piano ? .115 : pizz ? .245 : .175) + random() * .009;
    const unisons = piano && pitch >= 41 ? [-1.36, .15, 1.62] : [0];
    const stiffness = piano ? .000115 * 2 ** ((pitch - 54) / 18) : .000029;
    const brilliance = Math.min(1, intensity / .74);
    for (const cents of unisons) {
      const fundamental = root * 2 ** ((cents + random() * .29) / 1200);
      for (let n = 1; n <= 28; n++) {
        const partial = fundamental * n * Math.sqrt((1 + stiffness * n * n) / (1 + stiffness));
        if (partial > 17000) break;
        const strikeShape = Math.sin(n * Math.PI * strike) / Math.sin(Math.PI * strike);
        const cutoff = (piano ? 3800 : 5700) * (.64 + .56 * brilliance);
        const weight = strikeShape / n ** (piano ? 1.36 : 1.52) / (1 + (partial / cutoff) ** 2);
        const loss = (pizz ? 6.1 : piano ? .42 : .66) + .82 * Math.sqrt(root / 880) +
          (pizz ? .74 : piano ? .21 : .17) * (n - 1);
        mode(voice, partial, weight / unisons.length, loss * (1 + .075 * random()),
          random() * .14 * n + (piano ? 0 : Math.PI / 2));
      }
    }
  }
  // Felt / fingertip contact, followed by an independent damper release.
  const rise = glass ? .012 : pizz ? .006 : piano ? .0038 : .0027;
  const knock = glass ? 0 : pizz ? .19 : piano ? .24 : .115;
  let contact = 0, air = 0;
  for (let i = 0; i < voice.length; i++) {
    const t = i / rate;
    if (t < .072) {
      air += .62 * (random() - air);
      contact += .24 * (air - contact);
      voice[i] += knock * contact * Math.exp(-t * 93);
    }
    voice[i] *= ease(t / rise) * (1 - ease((t - duration) / end));
  }
  return voice;
}

// A bowed string excites instrument-body resonances rather than a fixed
// saw spectrum. Two neighbouring timbres crossfade with the bow pressure.
const size = 2048;
function bowedTable(hz, warm, pressure, random) {
  const table = new Float32Array(size + 1);
  const formant = (f, centre, width) => Math.exp(-(((f - centre) / width) ** 2));
  const bridge = (warm ? .118 : .092) + random() * .009;
  for (let n = 1; n <= 56 && hz * n < 15800; n++) {
    const f = hz * n;
    const body = warm
      ? .58 + .68 * formant(f, 205, 148) + .44 * formant(f, 510, 249) + .32 * formant(f, 1730, 634)
      : .61 + .48 * formant(f, 441, 198) + .31 * formant(f, 1050, 404) + .68 * formant(f, 2580, 804);
    const comb = .7 + .3 * Math.sin(bridge * n * Math.PI);
    const weight = body * comb * (1 + .14 * random()) / n ** (1.18 - .37 * pressure)
      / (1 + (f / (2300 + pressure * 3200)) ** 2);
    const phase = .12 * random() * Math.min(n, 6);
    for (let i = 0; i < size; i++) table[i] += weight * Math.sin(tau * n * i / size + phase);
  }
  table[size] = table[0];
  return table;
}

function bowed(pitch, duration, detune, solo, random) {
  const hz = frequency(pitch + detune / 100);
  const soft = bowedTable(hz, pitch < 58, .14, random);
  const bright = bowedTable(hz, pitch < 58, solo ? .91 : .73, random);
  const attack = Math.min(duration * .37, (solo ? .103 : .245) * (1 + .16 * random()));
  const release = Math.min(.52, duration * .41 + .072);
  const voice = new Float32Array(Math.ceil((duration + release) * rate));
  const vibrato = (solo ? 5.38 : 4.89) + .52 * random(), start = random() * Math.PI;
  const vibratoDepth = (solo ? .0077 : .0043) * (1 + .16 * random());
  let phase = size * (.5 + .48 * random()), rosin = 0, dry = 0;
  for (let i = 0; i < voice.length; i++) {
    const t = i / rate, pressure = Math.sin(Math.PI * Math.min(1, t / (duration + .1)));
    const tremor = Math.sin(tau * vibrato * t + start + .29 * Math.sin(7 * t));
    const shift = vibratoDepth * tremor * ease(t / .29) + .0012 * Math.sin(7.15 * t + start) -
      .0042 * (1 - ease(t / .145));
    phase += size * hz / rate * (1 + shift);
    if (phase >= size) phase -= size;
    const j = phase | 0, f = phase - j;
    const dark = soft[j] + f * (soft[j + 1] - soft[j]);
    const light = bright[j] + f * (bright[j + 1] - bright[j]);
    rosin += .37 * (random() - rosin);
    dry += .086 * (rosin - dry);
    const tone = dark + (.19 + .64 * pressure) * (light - dark) + (rosin - dry) * .039;
    const envelope = ease(t / attack) * (1 - ease((t - duration) / release));
    voice[i] = tone * envelope * (.63 + .37 * pressure + .028 * tremor);
  }
  return voice;
}

export function orchestra(seconds) {
  const random = seed(0x15257bc);
  const pair = () => [new Float32Array(rate * seconds), new Float32Array(rate * seconds)];
  const dry = pair(), room = pair();
  function seat(voice, time, level, pan, send) {
    const angle = (1 + Math.max(-.94, Math.min(.94, pan))) * Math.PI / 4;
    const start = Math.round(time * rate);
    const l = level * Math.cos(angle), r = level * Math.sin(angle);
    for (let i = Math.max(0, -start); i < voice.length && start + i < dry[0].length; i++) {
      const a = voice[i] * l, b = voice[i] * r;
      dry[0][i + start] += a;
      dry[1][i + start] += b;
      room[0][i + start] += a * send;
      room[1][i + start] += b * send;
    }
  }
  return {
    dry, room,
    strike(kind, time, pitch, duration, level, pan) {
      const send = { piano: .27, harp: .4, pizz: .31, glass: .58 }[kind];
      if (!send) throw new Error('Unknown voice ' + kind);
      seat(keyboard(kind, pitch, duration, level, random), time + random() * .005,
        level * (1 + .042 * random()), pan, send);
    },
    bow(time, pitch, duration, level, pan, solo = false) {
      const players = solo ? [0] : [-5.2, 1.3, 6.2];
      for (const cents of players) {
        const voice = bowed(pitch, duration, cents + random() * 1.28, solo, random);
        seat(voice, time + .022 * random(), level / Math.sqrt(players.length),
          pan + cents * .023, solo ? .33 : .42);
      }
    }
  };
}
