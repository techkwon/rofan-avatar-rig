// Two Courts — 55-second through-composed variation on the studio's own waltz.
// Run with node tools/cinema/score.mjs. The only external utility is the
// local FFmpeg loudness meter. The renderer never opens an audio device.
import { mkdirSync } from 'node:fs';
import { score } from '../../public/music.js';
import { orchestra } from './score-orchestra.mjs';
import { master } from './score-master.mjs';

const directory = new URL('../../qa/3d/', import.meta.url);
mkdirSync(directory, { recursive: true });
const band = orchestra(55);

// Rubato is anchored at the close-up, the turn and the first spoken line.
// The fifth bar starts the dance. A shorter second beat and a little air
// before beat three give the accompaniment a Viennese lift.
const bars = [
  .07, 1.82, 3.6, 5.33, 7, 8.64, 10.25, 11.9,
  13.7, 15.44, 17.12, 18.8, 20.49, 22.12, 23.75, 25.46, 27.5
];
const pulse = [0, .48, .95, 1.49, 2.013, 2.51, 3];
const dynamics = [.87, .88, .95, .94, 1.07, 1.12, 1.17, 1.08,
  .8, .82, .9, .83, .93, .97, 1.01, .94];
const answer = [
  [62, 60], [58, 57], [57, 60], [60, 64],
  [58, 62], [65, 62], [67, 64], [64, 61],
  [62, 65], [65, 62], [60, 57], [55, 60],
  [62, 65], [65, 62], [61, 64], [62, 62]
];

function court(north) {
  // D minor -> G minor. The second statement is carried by the lower
  // strings, with a glass harmonic standing in for the prince's high piano.
  const offset = north ? 27.5 : 0, shift = north ? -7 : 0;
  for (let bar = 0; bar < score.length; bar++) {
    const [root, low, mid, high, melody] = score[bar];
    const time = offset + bars[bar], beat = (bars[bar + 1] - bars[bar]) / 3;
    const dance = bar >= 4 && bar < 8, speech = bar >= 8 && bar < 15;
    const final = bar === 15, accent = bar === 0 || bar === 2 || bar === 4 || bar === 8;
    const intensity = dynamics[bar] * (north ? 1.035 : 1);
    const key = (type, index, note, beats, weight, pan, lag = 0) =>
      band.strike(type, time + pulse[index] * beat + lag, note + shift, beats * beat,
        weight * intensity, pan);
    const string = (index, note, beats, weight, pan, solo = false, lag = 0) =>
      band.bow(time + pulse[index] * beat + lag, note + shift, beats * beat,
        weight * intensity, pan, solo);

    // The left hand strikes the root. Bowed double bass crosses the
    // barline while the short pizzicato on two and three releases early.
    key('piano', 0, root, final ? 1.61 : 2.25, .46, -.14);
    string(0, root, final ? 1.43 : 2.76, north ? .34 : .23, .08);
    if (north) key('harp', 0, root + 12, 1.71, .214, .24, .043);
    const span = final ? 1.35 : 2.78;
    string(0, low, span, north ? .21 : .158, .44, false, .036);
    string(0, mid, span, north ? .15 : .18, -.45, false, .063);
    if (dance || bar >= 12 || bar < 2) {
      string(0, high, span, north ? .14 : .136, -.17, false, .086);
    }
    if (dance || bar === 12 || bar === 13) {
      for (const index of [2, 4]) {
        const level = index === 2 ? .235 : .174;
        key('pizz', index, low, .47, level, .36);
        key('pizz', index, mid, .48, level * .92, -.34, .011);
        key('pizz', index, high, .41, level * .64, .06, .021);
      }
    }

    // The harp moves across the room in the turning shot, and retreats
    // into an intimate, narrow ostinato under the dialogue.
    const arpeggio = bar % 2 === 0 ? [low, mid, high, mid, low] : [mid, high, mid + 12, high, mid];
    if (!final) {
      for (let k = 1; k < 6; k++) {
        if (north && !dance && k === 4 || speech && bar % 2 && k === 5) continue;
        const sweep = dance ? .55 * Math.cos(((bar - 4) + k / 6) * Math.PI / 2) : -.35;
        const strength = [.22, .306, .195, .252, .165][k - 1] * (speech ? .79 : 1);
        key(north && !dance ? 'piano' : 'harp', k, arpeggio[k - 1], 1.24, strength, sweep, .013);
      }
    }

    // Rearticulation follows the rests of the original six-slot melody.
    // On the second pass the solo cello answers an octave below the piano.
    for (let i = 0; i < 6; i++) {
      if (!melody[i]) continue;
      let next = i + 1;
      while (next < 6 && !melody[next]) next++;
      const length = pulse[next] - pulse[i];
      const strength = [.76, .55, .61, .51, .59, .52][i];
      const solo = north && (!speech || bar >= 12);
      const pan = .11 + .011 * (melody[i] - 74);
      key('piano', i, melody[i], final ? 1.36 : length + .39, strength * (solo ? .65 : 1), pan, .017);
      if (solo || dance && !north || bar === 14) {
        string(i, melody[i] - 12, final ? 1.33 : length * .95, solo ? .435 : .263, north ? .16 : -.25, true, -.019);
      }
      if (!north && (bar === 9 || bar === 10) && i === 0) {
        key('harp', i, melody[i] - 12, 1.48, .217, -.17, .041);
      }
    }

    if (!final && (!north && !dance || north && speech)) {
      const [a, b] = answer[bar];
      string(0, a, 1.96, north ? .195 : .183, .27, true, .12);
      string(4, b, .83, north ? .177 : .15, .28, true);
    }
    if (accent || bar === 10 || bar === 12) {
      key('glass', 0, melody[0] + 12, 1.68, north ? .105 : .083, .43, .046);
    }
    if (bar === 3 || bar === 7 || bar === 11 || bar === 14) {
      const run = [low, mid, high, low + 12, mid + 12, high + 12];
      const gesture = bar === 7 || bar === 14 ? .164 : .11;
      for (let i = 0; i < run.length; i++) {
        band.strike('harp', time + beat * (2.15 + .133 * i), run[i] + shift,
          .54, gesture * (.73 + .067 * i), -.55 + i * .13);
      }
    }
    if (final) {
      const fan = [low, mid, high, low + 12, mid + 12, high + 12, low + 24, mid + 24];
      for (let i = 0; i < fan.length; i++) {
        band.strike('harp', time + .057 * i, fan[i] + shift, .73, .18 - .009 * i, -.5 + i * .105);
      }
      key('glass', 1, 86, 1.05, .097, .25);
      if (!north) {
        // D minor pivots into a dominant D7, opening the northern scene.
        string(3, 54, 1.32, .153, .27, true);
        string(3, 60, 1.32, .158, -.32);
        for (const [index, pitch] of [[3, 57], [4, 60], [5, 66]]) {
          key('piano', index, pitch, .62, .27, .055);
        }
      }
    }
  }
}

court(false);
court(true);
master(band, new URL('soundtrack.wav', directory));
