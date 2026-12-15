// 3/4, D minor. Each bar holds the bass, three harmony notes and six melody slots.
// A zero extends the preceding melody note.
/** @type {Array<[number, number, number, number, number[]]>} */
export const score = [
  [38, 57, 62, 65, [81, 0, 77, 76, 74, 0]],
  [46, 53, 62, 65, [77, 0, 74, 0, 72, 74]],
  [45, 53, 60, 65, [72, 0, 0, 69, 72, 77]],
  [43, 55, 60, 64, [76, 0, 0, 0, 0, 72]],
  [43, 58, 62, 65, [74, 0, 70, 74, 77, 79]],
  [41, 57, 62, 65, [81, 0, 0, 77, 76, 74]],
  [40, 55, 58, 62, [70, 0, 74, 0, 76, 79]],
  [45, 52, 61, 64, [76, 0, 73, 0, 69, 0]],
  [38, 57, 62, 65, [81, 0, 77, 76, 74, 81]],
  [46, 53, 62, 65, [82, 0, 81, 0, 77, 74]],
  [41, 57, 60, 65, [84, 0, 0, 81, 79, 77]],
  [40, 55, 60, 64, [79, 0, 0, 0, 76, 72]],
  [43, 58, 62, 65, [74, 0, 77, 0, 82, 81]],
  [46, 53, 62, 65, [77, 0, 0, 74, 72, 70]],
  [45, 55, 61, 64, [69, 0, 73, 0, 76, 0]],
  [38, 57, 62, 65, [74, 0, 0, 0, 0, 0]]
];
const halfBeat = 30 / 82;
let ctx, master, piano, strings, enabled = false;
let timer, pauseTimer, next = 0, step = 0;

function createAudio() {
  ctx = new AudioContext();
  const wave = partials => ctx.createPeriodicWave(new Float32Array(partials.length), new Float32Array(partials));
  piano = wave([0, 1, .42, .19, .08, .055, .02]);
  strings = wave([0, 1, .33, .12, .16, .07, .04, .035]);
  master = ctx.createGain();
  master.gain.value = 0;
  master.connect(ctx.destination);

  // A short, damped stereo hall. The impulse is only built on the first click.
  const room = ctx.createConvolver();
  const impulse = ctx.createBuffer(2, Math.floor(ctx.sampleRate * 2.8), ctx.sampleRate);
  for (let i = 0; i < 2; i++) {
    const data = impulse.getChannelData(i);
    let sample = 0;
    for (let j = Math.floor(ctx.sampleRate * .027); j < data.length; j++) {
      sample = .78 * sample + .22 * (Math.random() * 2 - 1);
      data[j] = sample * (1 - j / data.length) ** 3;
    }
  }
  room.buffer = impulse;
  const wet = ctx.createGain();
  wet.gain.value = .27;
  master.connect(room).connect(wet).connect(ctx.destination);
}

function note(key, start, length, level, instrument = piano, pan = 0, cents = 0) {
  const voice = ctx.createOscillator();
  voice.setPeriodicWave(instrument);
  voice.frequency.value = 440 * 2 ** ((key - 69 + cents / 100) / 12);
  const volume = ctx.createGain();
  const envelope = volume.gain;
  const stereo = ctx.createStereoPanner();
  stereo.pan.value = pan;
  envelope.setValueAtTime(0, start);
  if (instrument === strings) {
    envelope.linearRampToValueAtTime(level, start + .65);
    envelope.linearRampToValueAtTime(level * .72, start + length - .95);
  } else {
    envelope.linearRampToValueAtTime(level, start + .009);
    envelope.exponentialRampToValueAtTime(level * .34, start + length * .2);
  }
  envelope.exponentialRampToValueAtTime(.00001, start + length);
  voice.connect(volume).connect(stereo).connect(master);
  voice.start(start);
  voice.stop(start + length + .03);
}

function playStep(index, time) {
  const beat = index % 6;
  const bar = Math.floor(index / 6);
  const secondPass = bar >= score.length;
  const [bass, low, middle, high, melody] = score[bar % score.length];
  const chord = [bass, low, middle, high, middle, low];
  if (beat === 0) {
    note(low, time, 3.15, .036, strings, -.36, -4);
    note(middle, time, 3.35, .028, strings, .38, 5);
    if (secondPass) note(high, time, 3.05, .021, strings, .1, -2);
  }
  const volume = [.094, .047, .06, .04, .048, .033][beat];
  note(chord[beat], time, beat ? 1.74 : 2.8, volume, piano, -.21);
  if (melody[beat]) {
    const gap = melody.slice(beat + 1).findIndex(Boolean);
    const duration = (gap < 0 ? 6 - beat : gap + 1) * halfBeat + 1.17;
    note(melody[beat], time + .015, duration, beat ? .091 : .116, piano, .13);
    if (secondPass && beat % 2 === 0) {
      note(melody[beat] + 12, time + .04, 1.7, .017, piano, .41);
    }
  }
}

function schedule() {
  if (!enabled || document.hidden || ctx.state !== 'running') return;
  const now = ctx.currentTime;
  if (next < now) next = now + .035;
  while (next < now + .18) {
    playStep(step, next);
    next += halfBeat;
    step = (step + 1) % (score.length * 12);
  }
  timer = setTimeout(schedule, 90);
}

async function syncPlayback() {
  clearTimeout(timer);
  clearTimeout(pauseTimer);
  const gain = master.gain;
  gain.cancelScheduledValues(ctx.currentTime);
  if (!enabled || document.hidden) {
    gain.setTargetAtTime(0, ctx.currentTime, .014);
    if (document.hidden) await ctx.suspend();
    else pauseTimer = setTimeout(() => ctx.suspend(), 100);
    return;
  }
  await ctx.resume();
  if (!enabled || document.hidden) return;
  gain.setTargetAtTime(.32, ctx.currentTime, .07);
  clearTimeout(timer);
  schedule();
}

export async function setSound(on) {
  if (on && !ctx) {
    createAudio();
    document.addEventListener('visibilitychange', () => {
      if (enabled) syncPlayback();
    });
  }
  enabled = Boolean(on);
  if (ctx) await syncPlayback();
  return enabled;
}

const motifs = {
  click: [86, 93],
  scene: [74, 81, 86, 89, 93],
  switch: [81, 77, 86],
  photo: [93, 98, 105]
};

export function chime(kind = 'click') {
  if (!enabled || document.hidden || ctx.state !== 'running') return;
  const notes = motifs[kind] ?? motifs.click;
  const spacing = kind === 'scene' ? .108 : .044;
  const start = ctx.currentTime + .005;
  notes.forEach((key, i) => {
    note(key, start + i * spacing, kind === 'scene' ? 1.64 : .59, .087 / (1 + i * .24), piano, i * .1 - .13);
  });
}

// Route only the synthesizer mix to the exported clip.
export function recordOutput(){
  if(!enabled||!ctx?.createMediaStreamDestination)return null;
  const output=ctx.createMediaStreamDestination();
  master.connect(output);
  return {track:output.stream.getAudioTracks()[0],release:()=>master.disconnect(output)};
}
