import {movement,nuance,timing} from './acting.js';
// All poses are offsets from the resting rig. Time is in seconds.
export const expressions = ['기본', '미소', '설렘', '질투', '슬픔', '윙크', '놀람', '졸림', '자신감', '눈웃음', '냉소', '애원'];
export const motions = ['끄덕임', '갸웃', '말하기', '바람', '인사', '한 걸음', '왈츠', '점프', '맹세', '춤 신청', '손인사', '한숨'];

export const scenes = {
  prince: [
    {
      title: '첫 춤의 초대',
      lines: [
        { text: '제 첫 춤을 받아 주시겠습니까?', duration: 4.1, zoom: 0, emotion: 1,
          pose: { bow: .48, invite: 1, stepL: .65, twist: .32, armR: .44, lookY: -.32 } },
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
          pose: { stepL: .71, invite: .99, armR: .47, twist: -.36, pitch: .21, smile: -.46, wind: .38 } },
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
          pose: { bow: .45, armR: .53, invite: 1, stepL: .83, roll: .28, smile: -.25, twist: -.32 } }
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

// Korean articulation. Consonant closures overlap their neighbouring vowels,
// and a rounded vowel prepares its lips before the jaw opens.
const aperture=[.94,.75,.97,.81,.85,.7,.87,.74,.46,.77,.68,.48,.5,.41,.7,.57,.47,.45,.34,.39,.37];
const round=[0,0,.04,0,.12,0,.17,0,.87,.76,.55,.67,.91,.99,.77,.57,.65,.94,.06,.12,0];
const spread=[.21,.65,.26,.63,0,.56,.13,.44,0,.14,.18,.12,0,0,.1,.18,.21,.06,.58,.57,.93];
export function syllables(text) {
  let length=0;
  const notes=Array.from(text,char=>{
    const n=char.charCodeAt(0)-0xac00;
    const valid=n>=0&&n<11172;
    const neutral=/[a-zA-Z0-9]/.test(char);
    const v=valid?Math.floor(n/28)%21:neutral?4:-1;
    const initial=valid?Math.floor(n/588):-1;
    const stop=[6,7,8,17].includes(initial);
    const coda=valid?n%28:0;
    const sealed=[10,14,16,17,18,26].includes(coda);
    const duration=valid||neutral?(coda?1.14:1):char===' '?.38:char==='…'?3.52:1.6;
    const start=length;length+=duration;
    return {start,duration,v,stop,sealed,coda};
  });
  return t=>{
    const unit=t*length;
    const p={mouth:0,pucker:0,wide:0,press:0};
    if(t<-.1||t>1.08)return p;
    for(const {start,duration,v,stop,sealed,coda} of notes){
      if(v===-1)continue;
      const u=(unit-start)/duration;
      if(u<-.32||u>1.26)continue;
      const nucleus=hold(u,stop?.09:-.105,stop?.42:.33,.55,sealed?.83:coda?.99:1.17);
      const anticipate=hold(u,-.29,.21,.62,1.14);
      p.mouth=Math.max(p.mouth,aperture[v]*nucleus);
      p.pucker=Math.max(p.pucker,round[v]*anticipate);
      p.wide=Math.max(p.wide,spread[v]*anticipate);
      if(stop)p.press=Math.max(p.press,hold(u,-.21,-.01,.116,.29));
      if(sealed)p.press=Math.max(p.press,hold(u,.62,.84,.998,1.18));
    }
    return p;
  };
}
const chat=syllables('그대가 오면, 오늘 밤은 조금 더 길어질까요?');
const lips = new WeakMap();
for (const roles of Object.values(scenes)) {
  for (const { lines } of roles) {
    for (const line of lines) lips.set(line, syllables(line.text));
  }
}

export const durations = [1.96, 2.7, 4.4, 4.25, 4.1, 3.15, 6.6, 2.1, 4.3, 4.78, 4.46, 4.53];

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
      const words=chat(t/4.33);
      return { ...words, mouth: phrase * words.mouth*.8, elbowR:.22*phrase,shoulderL:.19*wave(t,1.32),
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
    case 4: case 5: case 6: case 7: case 8: case 9: case 10: case 11:
      return movement(id,t,duke);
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
      if(!lips.has(line))lips.set(line,syllables(line.text));
      const voice = lips.get(line)((t - .38) / (d - .94));
      const accent = pulse(t, d * .29, .54) + .69 * pulse(t, d * .72, .49);
      // Save the wink for the invitation's final word, then return to a smile.
      if (emotion === 5 && (t < d - 1.55 || t > d - .62)) emotion = 1;
      const standing={...line.pose};
      for(const key of ['stepL','stepR','salute','invite'])delete standing[key];
      add(pose,standing,acting);
      add(pose,timing(t,d,line.pose,beat,duke));
      if (rehearsal) {
        const span = durations[line.motion] || 0;
        const local = Math.max(0, t - Math.min(.8, (d - span) * .34));
        staging = {motion:line.motion, motionTime:local};
        if (local < span) {
          const body = gesture(line.motion, local, duke);
          // Each syllable controls the lips, even in the talking gesture.
          for(const key of ['mouth','wide','pucker','press'])delete body[key];
          add(pose, body, hold(local, 0, .23, span - .36, span));
        }
      }
      add(pose, { ...voice,mouth: voice.mouth * (duke ? .67 : .79), pitch: .19 * accent,
        browL: -.18 * accent, browR: -.13 * accent, bodyY: .085 * accent,
        wristR: .34 * wave(t, d), jewel: .26 * wave(t, d / 2, .24),
        hair: .17 * wave(t, 2.13), cape: .18 * wave(t, d, .36) }, acting);
    }
  } else if (duration && !motionDone) {
    add(pose, gesture(motion, motionTime, duke), hold(motionTime, 0, .23, duration - .36, duration));
  }
  const face=expression(emotion,time,duke);
  const detail=nuance(emotion,time,duke);
  if(text||motion===2){
    const talking=clamp((pose.mouth||0)*3+(pose.press||0)+(pose.pucker||0));
    for(const v of [face,detail])for(const k of ['mouth','pucker','press','wide'])if(k in v)v[k]*=1-talking;
  }
  add(pose,face,clamp(strength));add(pose,detail,clamp(strength));
  for (const key in pose) {
    if (key === 'eyeL' || key === 'eyeR') pose[key] = clamp(pose[key], -1, .35);
    else if (key === 'iris') pose[key] = clamp(pose[key], -.35, .35);
    else pose[key] = clamp(pose[key], unsigned.has(key) ? 0 : -1, 1);
  }
  return { pose, emotion, motionDone, sceneDone, text, progress, zoom, beat, staging };
}

const unsigned = new Set(['mouth', 'blush', 'tears', 'bow', 'salute', 'kneeL', 'kneeR', 'jump', 'wind', 'heelL', 'heelR', 'invite', 'pucker','press','wide','squintL','squintR']);
