// All poses are offsets from the resting rig. Time is in seconds.
export const expressions = ['기본', '미소', '설렘', '질투', '슬픔', '윙크', '놀람', '졸림', '자신감'];
export const motions = ['끄덕임', '갸웃', '말하기', '바람', '인사', '한 걸음', '왈츠', '점프', '맹세'];

export const scenes = {
  prince: [
    {
      title: '첫 춤의 초대',
      lines: [
        { text: '제 첫 춤을 받아 주시겠습니까?', duration: 4.1, zoom: 0, emotion: 1,
          pose: { bow: .48, salute: .94, stepL: .65, twist: .32, armR: .5, lookY: -.32 } },
        { text: '황실 예법에 어긋난다고요?', duration: 3.4, zoom: 1, emotion: 6,
          pose: { roll: -.52, yaw: -.26, browL: -.18, lookX: .26, twist: -.26 } },
        { text: '그럼 오늘은 제가 그대의 예법을 배우죠.', duration: 4.8, zoom: 2, emotion: 5,
          pose: { yaw: .4, lookX: -.28, pitch: .23, roll: .33, blush: .25 } }
      ]
    },
    {
      title: '위조된 파혼장',
      lines: [
        { text: '폐하, 이 파혼장에는 제 인장이 없습니다.', duration: 4.6, zoom: 1, emotion: 3,
          pose: { yaw: -.76, lookX: -.38, pitch: -.32, twist: -.53, armL: .6, wind: .28 } },
        { text: '내가 그대를 버렸다는 말을 믿었어?', duration: 4.2, zoom: 2, emotion: 4,
          pose: { yaw: .15, pitch: .17, roll: -.25, browL: -.32, lookY: -.15 } },
        { text: '이 약혼을 끝낼 권리는 그대에게만 있어.', duration: 4.7, zoom: 1, emotion: 8,
          pose: { salute: 1, bow: .35, twist: .2, pitch: .28, smile: -.46, wind: .38 } }
      ]
    },
    {
      title: '비밀 정원의 고백',
      lines: [
        { text: '그대가 떠나던 날, 여기 장미를 심었어.', duration: 4.4, zoom: 0, emotion: 4,
          pose: { yaw: .63, lookX: .3, pitch: .2, stepR: .6, twist: .57, armR: .68, tears: -.44 } },
        { text: '매일 아침 내가 직접 물을 줬지.', duration: 3.9, zoom: 1, emotion: 1,
          pose: { yaw: .32, pitch: .47, roll: -.25, lookY: .42, blush: .32, smile: -.36 } },
        { text: '그대가 돌아올 이유가 하나쯤은 있기를.', duration: 4.9, zoom: 2, emotion: 2,
          pose: { pitch: -.39, roll: -.22, lookX: .22, lookY: -.18, tears: .54, smile: .21 } }
      ]
    }
  ],
  duke: [
    {
      title: '계약 결혼',
      lines: [
        { text: '일 년만 북부의 대공비가 되어 주시오.', duration: 4.3, zoom: 0, emotion: 8,
          pose: { stepL: .71, armR: .54, twist: -.36, pitch: .21, smile: -.46, wind: .38 } },
        { text: '조건이 하나 더 있다고? 말해 보시오.', duration: 4.2, zoom: 1, emotion: 0,
          pose: { yaw: -.38, roll: .36, browL: -.52, eyeR: -.22, lookX: .25 } },
        { text: '사랑에 빠지지 말라니… 그건 이미 늦었군.', duration: 5.1, zoom: 2, emotion: 2,
          pose: { blush: -.34, yaw: .26, roll: -.42, lookX: .19, smile: .32, pitch: -.17 } }
      ]
    },
    {
      title: '무도회의 질투',
      lines: [
        { text: '그자와 벌써 세 곡이나 췄더군.', duration: 3.8, zoom: 1, emotion: 3,
          pose: { yaw: .57, roll: -.15, lookX: .4, twist: .36, armL: .55, wind: .25 } },
        { text: '질투냐고? …그래, 질투다.', duration: 3.9, zoom: 2, emotion: 2,
          pose: { smile: -.55, browAngle: .61, yaw: -.23, lookX: -.24, eyeL: -.16 } },
        { text: '그러니 다음 곡은 내게 주겠나?', duration: 4.2, zoom: 0, emotion: 1,
          pose: { bow: .45, armR: .85, salute: .95, stepL: .83, roll: .28, smile: -.25, twist: -.32 } }
      ]
    },
    {
      title: '눈보라 속 고백',
      lines: [
        { text: '북부의 봉화를 전부 밝히라 했다.', duration: 4, zoom: 0, emotion: 0,
          pose: { wind: .97, yaw: -.64, stepR: .91, twist: -.61, armL: .5, browAngle: .35 } },
        { text: '그대가 돌아오는 길을 잃을까 봐.', duration: 4.3, zoom: 1, emotion: 4,
          pose: { wind: .53, pitch: -.15, roll: .38, salute: .77, tears: -.24, lookY: -.26 } },
        { text: '내가 돌아갈 곳도, 이제는 그대뿐이니.', duration: 4.8, zoom: 2, emotion: 1,
          pose: { wind: .32, pitch: .31, roll: -.37, smile: -.37, blush: .37, tears: .63, browAngle: -.5 } }
      ]
    }
  ]
};

const clamp = (x, low = 0, high = 1) => Math.min(high, Math.max(low, x));
const ease = x => clamp(x) ** 2 * (3 - 2 * clamp(x));
const hold = (t, a, b, c, d) => ease((t - a) / (b - a)) * ease((d - t) / (d - c));
const pulse = (t, center, radius) => ease(1 - Math.abs(t - center) / radius);
const wave = (t, period, lag = 0) => Math.sin(2 * Math.PI * (t - lag) / period);

function add(dest, offset, weight = 1) {
  for (const key in offset) dest[key] = (dest[key] || 0) + offset[key] * weight;
}

function expression(id, t, duke) {
  const slow = wave(t, duke ? 4.5 : 3.8);
  const glance = hold(t % 5.7, .4, .64, 1.68, 2.21);
  const nod = wave(t, 3.9, .35);
  switch (id) {
    case 1:
      return { smile: .83 + .13 * slow, eyeL: -.22, eyeR: -.24, blush: .2,
        browL: -.27, browR: -.21, pitch: -.09 + .12 * nod, roll: .17 * slow, bodyY: -.09 * slow };
    case 2:
      return { blush: .85 + .12 * slow, smile: .24, mouth: .09, iris: .13, pitch: .23 + .13 * nod,
        roll: .19, browAngle: -.32, lookX: -.72 * glance, lookY: .48 * glance, yaw: -.22 * glance,
        armL: -.23, armR: -.22, twist: -.15 + .14 * slow };
    case 3:
      return { browAngle: .86, browL: .19, browR: .32, eyeL: -.27, eyeR: -.22, smile: -.66,
        pitch: .14, iris: -.17, roll: -.16, yaw: -.22 + .1 * slow, lookX: .48 + .22 * glance,
        lookY: -.27, bodyX: -.16, twist: -.22, armR: .22 + .1 * nod, wristR: -.34 };
    case 4:
      return { tears: .65 + .23 * slow, browAngle: -.95, browL: -.16, browR: -.23, smile: -.8,
        eyeL: -.2, eyeR: -.17, mouth: .04 + .035 * wave(t, .34), pitch: .39 + .14 * slow,
        lookY: .29 + .18 * nod, roll: -.19, bodyY: .18, bow: .12, armL: -.13, armR: -.13 };
    case 5:
      return { eyeR: -1, eyeL: .05, browR: .26, browL: -.34, smile: .82, blush: .32,
        roll: .42 + .11 * slow, yaw: -.19, twist: .18, pitch: .13 * nod, lookX: .22 };
    case 6: {
      const catchBreath = pulse(t % 3.6, .7, .64);
      return { eyeL: .34, eyeR: .34, browL: -.88, browR: -.81, iris: -.29,
        mouth: .36 + .25 * catchBreath, pitch: -.23 - .21 * catchBreath, bodyY: -.18,
        armL: .22 + .14 * catchBreath, armR: .22 + .14 * catchBreath, wristR: .23 };
    }
    case 7: {
      const doze = hold(t % 5, 1.1, 2.7, 3.4, 4.2);
      return { eyeL: -.56 - .44 * doze, eyeR: -.61 - .39 * doze, browL: .15, browR: .15,
        pitch: .32 + .51 * doze, mouth: .13 * doze, roll: .34 + .14 * slow,
        bodyX: .12 + .11 * slow, bow: .21 * doze, bodyY: .18 * doze };
    }
    case 8:
      return { eyeL: -.17, eyeR: -.27, browL: -.44, browR: .13, browAngle: .3,
        smile: .54 + .08 * slow, pitch: -.38, yaw: .21, lookX: -.26, lookY: .23,
        roll: -.2, twist: .34, armR: .3, wristR: -.48, bodyX: .12 * nod };
    default: return {};
  }
}

// Syllable nuclei drive the jaw. Closed final consonants shorten the opening.
const aperture = [.94, .75, .97, .81, .85, .7, .87, .74, .46, .77, .68, .48, .5, .41, .7, .57, .47, .45, .34, .39, .37];
function syllables(text) {
  let length = 0;
  const notes = Array.from(text, char => {
    const n = char.charCodeAt(0) - 0xac00;
    const vowel = n >= 0 && n < 11172 ? aperture[Math.floor(n / 28) % 21] : 0;
    const closed = vowel && n % 28 !== 0;
    const duration = vowel ? (closed ? 1.14 : 1) : (char === ' ' ? .39 : char === '…' ? 3.5 : 1.6);
    const start = length;
    length += duration;
    return { start, duration, vowel, closed };
  });
  return t => {
    const unit = t * length;
    const note = notes.find(n => n.start + n.duration > unit);
    if (!note?.vowel || t < 0) return 0;
    const u = (unit - note.start) / note.duration;
    return note.vowel * hold(u, -.11, .34, .49, note.closed ? .91 : 1.18);
  };
}
const lips = new WeakMap();
for (const roles of Object.values(scenes)) {
  for (const { lines } of roles) {
    for (const line of lines) lips.set(line, syllables(line.text));
  }
}

const durations = [1.96, 2.7, 4.4, 4.25, 4.1, 3.15, 6.6, 2.1, 4.3];

// Keep personal dialogue separate from the original cast list and demo cues.
export function writePart(rows) {
  if (rows.length !== 3) throw Error('세 줄의 대사가 필요합니다.');
  const lines = rows.map(({text, emotion, motion, zoom}) => {
    text = text.trim();
    if (!text || text.length > 40) throw Error('대사를 1~40자로 입력해 주세요.');
    if (![0, 1, 2].includes(zoom) || !expressions[emotion] || (motion !== -1 && !motions[motion]))
      throw Error('표정과 동작을 다시 선택해 주세요.');
    // Leave time for both the line reading and an uninterrupted step or turn.
    const reading = 1.27 + .215 * text.replace(/\s/g, '').length;
    const duration = Math.ceil(10 * Math.max(3.15, reading, (durations[motion] || 0) + .22)) / 10;
    const line = {text, duration, emotion, motion, zoom, pose:{}};
    lips.set(line, syllables(text));
    return line;
  });
  return {title:'내 대본', lines};
}

function gesture(id, t, duke) {
  switch (id) {
    case 0: {
      const nod = pulse(t, .56, .42) - .34 * pulse(t, .93, .32) + .48 * pulse(t, 1.32, .38);
      return { pitch: .86 * nod, eyeL: -.48 * nod, eyeR: -.48 * nod, lookY: -.43 * nod,
        bow: .13 * nod, hair: -.55 * pulse(t, .76, .35), jewel: .47 * wave(t, .8) };
    }
    case 1: {
      const tilt = hold(t, .08, .72, 1.72, 2.54);
      return { roll: -.78 * tilt, bodyX: -.36 * tilt, yaw: .29 * tilt, lookX: -.29 * tilt,
        browR: -.65 * tilt, eyeL: -.22 * tilt, jewel: .54 * wave(t, 1.45, .18) };
    }
    case 2: {
      const phrase = 1 - pulse(t, 1.68, .34) - pulse(t, 3.31, .21);
      return { mouth: phrase * (.44 + .27 * wave(t, .26) + .16 * wave(t, .41)),
        browL: -.38 * pulse(t, .76, .54), browR: -.44 * pulse(t, 2.38, .54),
        pitch: .18 * wave(t, 1.32), yaw: .23 * wave(t, 3.7), twist: .2 * wave(t, 3.7, .23),
        armR: .31 * phrase, wristR: .4 * wave(t, 1.64), armL: .21 * wave(t, 2.13) };
    }
    case 3: {
      const gust = hold(t, .08, .81, 2.22, 4.22);
      return { wind: gust * (.88 + .12 * wave(t, .84)), cape: .37 * wave(t, 1.9),
        hair: -.45 * wave(t, 1.04), jewel: .58 * wave(t, 1.37, .23), yaw: -.49 * gust,
        eyeL: -.37 * gust, eyeR: -.46 * gust, twist: -.36 * gust, armL: .4 * gust, wristR: .33 * gust };
    }
    case 4: {
      const bow = hold(t, .66, 1.76, 2.22, 3.56);
      const eyes = hold(t, .9, 1.26, 2.42, 2.96);
      return { bow: .91 * bow, pitch: .47 * bow, eyeL: -eyes, eyeR: -eyes, armR: .29 * bow,
        salute: hold(t, .12, .88, 2.98, 4.04), stepR: -.38 * bow, twist: -.19 * bow,
        kneeR: .14 * bow, lookY: -.36 * bow, jewel: .65 * wave(t, 1.62, .35), smile: .35 };
    }
    case 5: {
      const lead = hold(t, .25, .94, 2.13, 2.9);
      const lift = pulse(t, .53, .48) + .82 * pulse(t, 2.51, .47);
      return { stepL: .96 * lead, stepR: -.39 * lead, kneeL: .87 * lift, kneeR: .15 * lead,
        sway: .34 * lift - .28 * lead, bodyY: -.21 * lift + .23 * pulse(t, .98, .28),
        armL: -.41 * lead, armR: .69 * lead, wristR: -.59 * lead, twist: -.72 * lead,
        cape: .52 * wave(t, 2.3, .23), wind: .23 * lift, pitch: .21 * wave(t, 1.34) };
    }
    case 6: {
      const sweep = wave(t, 3.15);
      const weight = wave(t, 3.15, .31);
      const rise = wave(t, 1.575, .13);
      return { sway: .78 * sweep, bodyX: .43 * weight, twist: -.87 * weight, roll: -.43 * sweep,
        yaw: -.41 * sweep, armR: .59 + .31 * weight, armL: .52 - .38 * weight,
        wristL: -.67 * sweep, wristR: .61 * sweep, stepL: .74 * sweep, stepR: -.74 * sweep,
        kneeL: .51 * Math.max(0, weight), kneeR: .51 * Math.max(0, -weight), bodyY: .39 * rise,
        pitch: -.17 + .15 * rise, smile: .42, cape: -.87 * wave(t, 3.15, .54),
        jewel: .72 * wave(t, 1.575, .32), wind: .25 + .17 * rise };
    }
    case 7: {
      const airborne = clamp(1 - ((t - .93) / .48) ** 2);
      const bend = .78 * pulse(t, .32, .3) + .63 * pulse(t, 1.54, .29);
      return { jump: airborne, bodyY: bend, kneeL: bend + .58 * airborne, kneeR: bend + .89 * airborne,
        armL: .97 * airborne, armR: .86 * airborne, wristL: .48 * airborne, wristR: -.51 * airborne,
        pitch: .46 * bend - .42 * airborne, roll: .29 * airborne, hair: -.75 * pulse(t, 1.37, .47),
        wind: .69 * pulse(t, 1.41, .54), cape: .87 * airborne, mouth: .36 * airborne };
    }
    case 8: {
      const pledge = hold(t, .16, 1.09, 3.37, 4.21);
      const rise = hold(t, 1.32, 2.16, 3.19, 4.08);
      return { salute: pledge, stepL: .39 * pledge, twist: .36 * pledge, browAngle: .41 * pledge,
        pitch: .38 * pledge - .72 * rise, lookY: .22 * rise, bow: .31 * (pledge - rise),
        wind: .55 * rise, armR: .28 * rise, jewel: .47 * wave(t, 1.73), smile: duke ? -.26 : .15 };
    }
    default: return {};
  }
}

export function sample({ time = 0, character = 'prince', emotion = 0, strength = 1,
  motion = -1, motionTime = 0, scene = -1, sceneTime = 0, rehearsal = null } = {}) {
  const duke = character === 'duke';
  const role = rehearsal || scenes[character]?.[scene];
  const pose = {};
  const duration = durations[motion];
  const motionDone = Boolean(duration && motionTime >= duration);
  let sceneDone = false, text = '', progress = 0, zoom = null, beat = -1, staging = null;
  if (role) {
    const total = Math.round(role.lines.reduce((sum, line) => sum + line.duration, 0) * 1000) / 1000;
    progress = clamp(sceneTime / total);
    sceneDone = sceneTime >= total;
    let t = Math.max(0, sceneTime);
    beat = 0;
    while (beat < role.lines.length - 1 && t + 1e-9 >= role.lines[beat].duration) {
      t -= role.lines[beat++].duration;
    }
    const line = role.lines[beat];
    if (!sceneDone) {
      ({ emotion, text, zoom } = line);
      const d = line.duration;
      const acting = hold(t, 0, .67, d - .59, d);
      const voice = lips.get(line)((t - .38) / (d - .94));
      const accent = pulse(t, d * .29, .54) + .69 * pulse(t, d * .72, .49);
      // Save the wink for the invitation's final word, then return to a smile.
      if (emotion === 5 && (t < d - 1.55 || t > d - .62)) emotion = 1;
      add(pose, line.pose, acting);
      if (rehearsal) {
        const span = durations[line.motion] || 0;
        const local = Math.max(0, t - Math.min(.8, (d - span) * .34));
        staging = {motion:line.motion, motionTime:local};
        if (local < span) {
          const body = gesture(line.motion, local, duke);
          // Each syllable controls the lips, even in the talking gesture.
          delete body.mouth;
          add(pose, body, hold(local, 0, .23, span - .36, span));
        }
      }
      add(pose, { mouth: voice * (duke ? .67 : .79), pitch: .19 * accent,
        browL: -.18 * accent, browR: -.13 * accent, bodyY: .085 * accent,
        wristR: .34 * wave(t, d), jewel: .26 * wave(t, d / 2, .24),
        hair: .17 * wave(t, 2.13), cape: .18 * wave(t, d, .36) }, acting);
    }
  } else if (duration && !motionDone) {
    add(pose, gesture(motion, motionTime, duke), hold(motionTime, 0, .23, duration - .36, duration));
  }
  add(pose, expression(emotion, time, duke), clamp(strength));
  for (const key in pose) {
    if (key === 'eyeL' || key === 'eyeR') pose[key] = clamp(pose[key], -1, .35);
    else if (key === 'iris') pose[key] = clamp(pose[key], -.35, .35);
    else pose[key] = clamp(pose[key], unsigned.has(key) ? 0 : -1, 1);
  }
  return { pose, emotion, motionDone, sceneDone, text, progress, zoom, beat, staging };
}

const unsigned = new Set(['mouth', 'blush', 'tears', 'bow', 'salute', 'kneeL', 'kneeR', 'jump', 'wind']);
