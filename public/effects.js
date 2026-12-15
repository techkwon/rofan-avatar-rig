const tau = Math.PI * 2;
const clamp = n => Math.max(0, Math.min(1, n));
const wrap = n => n - Math.floor(n);

// Paint the tiny, detailed textures once. One unit spans the radius of a sprite.
function texture(paint) {
  const sheet = document.createElement('canvas');
  sheet.width = sheet.height = 96;
  const c = sheet.getContext('2d');
  c.setTransform(48, 0, 0, 48, 48, 48);
  paint(c);
  return sheet;
}

function light(color, star = false) {
  return texture(c => {
    const glow = c.createRadialGradient(0, 0, 0, 0, 0, 1);
    glow.addColorStop(0, '#ffffff');
    glow.addColorStop(.1, color);
    glow.addColorStop(.26, color + '67');
    glow.addColorStop(.58, color + '17');
    glow.addColorStop(1, color + '00');
    c.fillStyle = glow;
    c.fillRect(-1, -1, 2, 2);
    if (!star) return;
    c.fillStyle = '#fffef7';
    c.beginPath();
    c.moveTo(0, -.97);
    for (let i = 0; i < 4; i++) {
      c.bezierCurveTo(.045, -.1, .08, -.06, .97, 0);
      c.rotate(tau / 4);
    }
    c.fill();
  });
}

function rose(c) {
  const blush = c.createLinearGradient(-.4, -.55, .35, .55);
  blush.addColorStop(0, '#ffded7');
  blush.addColorStop(.32, '#ffa5b1');
  blush.addColorStop(.78, '#d75275');
  blush.addColorStop(1, '#9b274e');
  c.fillStyle = blush;
  c.beginPath();
  c.moveTo(-.88, -.12);
  c.bezierCurveTo(-.58, -.68, .17, -.83, .81, -.34);
  c.quadraticCurveTo(1, .04, .65, .14);
  c.bezierCurveTo(.54, .79, -.38, .82, -.88, -.12);
  c.fill();
  c.fillStyle = '#fff2ec6b';
  c.beginPath();
  c.moveTo(-.88, -.12);
  c.bezierCurveTo(-.24, .12, .43, -.45, .83, -.28);
  c.quadraticCurveTo(.4, -.61, -.88, -.12);
  c.fill();
}

function crystal(c) {
  c.strokeStyle = '#dcf6ff';
  c.lineCap = 'round';
  c.lineWidth = .076;
  c.beginPath();
  for (let i = 0; i < 6; i++) {
    c.moveTo(0, 0); c.lineTo(0, -.93);
    for (const s of [-1, 1]) {
      c.moveTo(0, -.48); c.lineTo(s * .25, -.71);
      c.moveTo(0, -.32); c.lineTo(s * .16, -.22);
    }
    c.rotate(tau / 6);
  }
  c.stroke();
}

export function createEffects(canvas) {
  const ctx = canvas.getContext('2d');
  const gold = light('#ffd582'), ice = light('#aee6ff');
  const stars = [light('#ffe6ae', true), light('#a5d7ff', true), light('#ff8a9f', true)];
  const petal = texture(rose), flake = texture(crystal);
  const sparks = [];
  const motes = Array.from({ length: 126 }, (_, i) => ({
    x: Math.random(), y: Math.random(), phase: Math.random() * tau,
    depth: .25 + Math.random() * .75, falling: i % 4 === 0,
  }));

  function burst(x, y, kind = 'touch') {
    const count = { touch: 14, switch: 46, scene: 36, motion: 22 }[kind] ?? 14;
    for (let i = 0; i < count; i++) {
      const angle = tau * (i + Math.random()) / count;
      const range = count * (2 + 6 * Math.random());
      sparks.push({
        x, y, age: 0, life: .48 + Math.random() * .78, angle,
        dx: range * Math.cos(angle), dy: range * Math.sin(angle),
        radius: 4 + Math.random() * 9, star: i % 3 === 0,
      });
    }
    if (sparks.length > 128) sparks.splice(0, sparks.length - 128);
  }

  function stamp(sprite, x, y, r, alpha, rotation = 0, aspect = 1) {
    if (alpha < .01 || r < .3) return;
    ctx.save();
    ctx.globalAlpha = clamp(alpha);
    ctx.translate(x, y);
    if (rotation) ctx.rotate(rotation);
    ctx.drawImage(sprite, -r * aspect, -r, 2 * r * aspect, 2 * r);
    ctx.restore();
  }

  function draw({ time, dt, width, height, character, wind = 0, intensity = 1,
                  scene = -1, emotion = 0, progress = 0, face, gems = [] }) {
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    if (!width || !height || intensity <= 0) { sparks.length = 0; return; }
    ctx.setTransform(canvas.width / width, 0, 0, canvas.height / height, 0, 0);
    const duke = character === 'duke';
    const scale = Math.max(.65, Math.min(1.4, Math.sqrt(width * height) / 800));
    const speed = Math.min(dt, .1) * scale;
    const stage = scene < 0 ? 0 : Math.sin(Math.PI * clamp(progress));
    const mood = [0, .1, .26, .06, -.14, .25, .18, -.18, .12][emotion] ?? 0;
    const energy = intensity * (.78 + .64 * stage + .84 * wind + mood);
    const density = Math.min(126, (48 + 38 * energy) * scale);
    const visibility = (x, y) => face?.r > 0
      ? clamp((Math.hypot(x - face.x, y - face.y) / face.r - .94) * 2.7) : 1;

    // Distant rising motes and close falling petals move at different depths.
    // Integrating wind preserves their positions through a sudden gust.
    for (let i = 0; i < motes.length; i++) {
      const p = motes[i];
      const t = time * (.44 + p.depth) + p.phase;
      const z = p.depth;
      const fall = p.falling;
      p.x = wrap(p.x + speed * (Math.cos(t) * (fall ? 21 : 6) + wind * 152 * z) / (width + 48));
      p.y = wrap(p.y + speed * (fall ? 18 + z * 37 : -5 - z * 12) / (height + 48));
      if (i > density) continue;
      const x = p.x * (width + 48) - 24, y = p.y * (height + 48) - 24;
      const alpha = visibility(x, y) * clamp((density - i) / 18) * energy;
      const twinkle = .58 + .42 * Math.sin(t * 2);
      if (fall) {
        const r = scale * (2 + 9 * z * z) * (duke ? 1.08 : 1);
        const turn = duke ? t * .42 : t + .6 * Math.sin(t);
        stamp(duke ? flake : petal, x, y, r, alpha * (.28 + .52 * z), turn,
          duke ? 1 : .12 + .88 * Math.abs(Math.cos(t * 1.36)));
      } else {
        const star = i % 11 === 0;
        const sprite = star ? stars[duke ? 1 : 0] : duke && i % 3 ? ice : gold;
        stamp(sprite, x, y, (star ? 12 : 7) * z * scale, alpha * twinkle, star ? .14 : 0);
      }
    }

    // Each gemstone has its own phase. Sample the current rig position even
    // during a flash so the highlight stays attached through turns and zooms.
    for (let i = 0; i < gems.length; i++) {
      const { x, y, r } = gems[i];
      const cycle = wrap(time * (.28 + .025 * (i % 5)) + i * .618);
      if (cycle > .16) continue;
      const phase = cycle / .16;
      const pulse = Math.sin(phase * Math.PI) ** 2;
      const size = Math.min(32, Math.max(7, r * 1.8));
      stamp(stars[duke ? 2 : 1], x + r * (phase - .5), y - r * .23,
        size * (.35 + .85 * pulse), intensity * pulse, phase * .42 - .21, .82);
    }

    for (let i = sparks.length - 1; i >= 0; i--) {
      const p = sparks[i];
      p.age += dt;
      const t = p.age / p.life;
      if (t >= 1) { sparks.splice(i, 1); continue; }
      const travel = scale * (1 - (1 - t) ** 3);
      const x = p.x + p.dx * travel, y = p.y + p.dy * travel + (65 * t - 36) * t;
      const alpha = intensity * Math.sin(Math.PI * Math.sqrt(t)) * visibility(x, y);
      const sprite = p.star ? stars[duke ? 1 : 0] : duke ? ice : gold;
      stamp(sprite, x, y, p.radius * (1 - t * .6) * scale, alpha, p.angle + t * .6);
    }
  }
  return { draw, burst };
}
