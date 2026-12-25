// A pair of moving, inclined orbits. Draw the back and front halves separately
// so the nucleus and the filaments keep their depth as the viewing angle changes.
(() => {
  const canvas = document.getElementById('atom-orbit');
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const submit = document.querySelector('#sign-in [type="submit"]');
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const {sin, cos, PI} = Math;
  let seed = 1959;
  const random = () => (seed = seed * 16807 % 2147483647) / 2147483647;
  const turns = [1, -1].map(direction => ({
    direction,
    strands: Array.from({length: 47}, (_, i) => ({
      phase: i * 2.4, radius: 9 + 35 * random(), width: .45 + random() * 1.55
    })),
    dust: Array.from({length: 3800}, (_, i) => {
      const angle = random() * PI;
      const beta = random() * 2 * PI;
      const range = 22 + 46 * random() + 127 * random() ** 8;
      return {
        ca: cos(angle), sa: sin(angle), da: cos(beta) * range, db: sin(beta) * range,
        weight: range > 85 ? .25 : .63,
        size: i % 29 === 0 ? random() * 4 + 3 : random() * 2.6 + .7
      };
    })
  }));
  let mx = 0, my = 0, x = 0, y = 0, last = 0, raf = 0;
  let compact = false;

  function nucleus(now) {
    const r = 74 + 2 * sin(now * .92);
    ctx.save();
    ctx.translate(7 * x, 7 * y);
    const glow = ctx.createRadialGradient(0, 0, r * .7, 0, 0, r * 2.05);
    glow.addColorStop(0, '#488bff66');
    glow.addColorStop(1, '#529bff00');
    ctx.fillStyle = glow;
    ctx.fillRect(-160, -160, 320, 320);
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, PI * 2);
    const glass = ctx.createRadialGradient(-r * .32, -r * .61, 2, 0, 0, r);
    glass.addColorStop(0, '#f0fbff');
    glass.addColorStop(.16, '#9edbff');
    glass.addColorStop(.38, '#4596ff');
    glass.addColorStop(.72, '#2153ed');
    glass.addColorStop(.92, '#1135be');
    glass.addColorStop(1, '#609fff');
    ctx.fillStyle = glass;
    ctx.fill();
    const light = ctx.createRadialGradient(r * .29, r, 0, r * .29, r, r);
    light.addColorStop(0, '#98faff');
    light.addColorStop(.5, '#3bb3ff45');
    light.addColorStop(1, '#458bff00');
    ctx.fillStyle = light;
    ctx.fill();
    ctx.restore();
  }

  function arc({direction: d, strands, dust}, depth, t) {
    ctx.save();
    ctx.rotate(d * .785 + .049 * sin(t * .31 + d) + x * .067);
    const radius = 442;
    const slope = .37 + .045 * sin(.34 * t + d) - d * y * .08;
    const tilt = Math.sqrt(1 - slope * slope);
    const offset = d * depth;
    const front = depth > 0;
    const hue = ctx.createLinearGradient(-470, 0, 470, 0);
    hue.addColorStop(0, '#253bea');
    hue.addColorStop(.29, front ? '#007bff' : '#509fff');
    hue.addColorStop(.53, front ? '#215dff' : '#4c68fa');
    hue.addColorStop(.83, '#4087ff');
    hue.addColorStop(1, '#112bc3');

    // Precompute the same camera projection for each filament.
    const samples = compact ? 65 : 136;
    const path = [];
    for (let i = 0; i <= samples; i++) {
      const a = (i / samples + (offset < 0 ? 1 : 0)) * PI;
      const turn = 3 * a - .52 * t + d;
      const twist = 1 + .19 * sin(2 * a + t * .43);
      const z = tilt * sin(a) * d;
      path.push({ca: cos(a), sa: sin(a), ct: cos(turn) * twist,
        st: sin(turn) * twist, perspective: 1 + z * .062});
    }
    ctx.strokeStyle = hue;
    for (const strand of strands) {
      const u = strand.radius * cos(strand.phase);
      const v = strand.radius * sin(strand.phase);
      ctx.beginPath();
      ctx.lineWidth = compact ? strand.width * 1.72 : strand.width;
      ctx.globalAlpha = (front ? .48 : .26) * (1.16 - .008 * strand.radius);
      for (const pt of path) {
        const circle = radius + u * pt.ct - v * pt.st;
        const lift = u * pt.st + v * pt.ct;
        ctx.lineTo(circle * pt.ca * pt.perspective,
          (circle * pt.sa * slope + lift * tilt) * pt.perspective);
      }
      ctx.stroke();
    }
    // The outer dust moves much more slowly than the travelling glints.
    const ca = cos(t * .13 * d), sa = sin(t * .13 * d);
    ctx.fillStyle = front ? '#154fff' : '#5394ff';
    const total = compact ? 900 : dust.length;
    for (let i = 0; i < total; i++) {
      const p = dust[i];
      const r = radius + p.da * ca - p.db * sa;
      const h = p.da * sa + p.db * ca;
      const k = 1 + p.sa * depth * tilt * .062;
      const size = p.size * (compact ? 1.45 : 1);
      ctx.globalAlpha = p.weight * (front ? 1 : .61);
      ctx.fillRect(offset * p.ca * r * k, (offset * p.sa * r * slope + h * tilt) * k, size, size);
    }
    ctx.globalAlpha = 1;
    for (let i = 0; i < 3; i++) {
      const a = t * (.26 + .03 * d) + i * PI * 2/3 + d * .8;
      if (offset * sin(a) < 0) continue;
      const r = radius * (1 + sin(a) * tilt * d * .062);
      const px = r * cos(a), py = r * sin(a) * slope;
      const color = ctx.createRadialGradient(px, py, 0, px, py, 49);
      color.addColorStop(0, '#fff');
      color.addColorStop(.12, '#fff');
      color.addColorStop(.38, '#7de7ff99');
      color.addColorStop(1, '#7de7ff00');
      ctx.fillStyle = color;
      ctx.fillRect(px - 50, py - 50, 100, 100);
    }
    ctx.restore();
  }

  function draw(now) {
    const side = canvas.width;
    const time = reduced.matches ? 0 : now / 1000;
    x += ((reduced.matches ? 0 : mx) - x) * .076;
    y += ((reduced.matches ? 0 : my) - y) * .076;
    ctx.setTransform(side / 1000, 0, 0, side / 1000, side / 2, side / 2);
    ctx.clearRect(-500, -500, 1000, 1000);
    ctx.translate(x * 9, y * 7 + 7 * sin(time * .55));
    for (const ring of turns) arc(ring, -1, time);
    nucleus(time);
    for (const ring of turns) arc(ring, 1, time);
  }
  let paused = 0;
  function loop(now) {
    if (now - last >= 1000 / 32) {
      // Float the last frame with CSS during sign-in. Keep the orbit clock
      // still too, so a rejected attempt resumes without skipping ahead.
      if (submit?.disabled) paused += now - last;
      else draw(now - paused);
      last = now;
    }
    raf = requestAnimationFrame(loop);
  }
  function reset() {
    cancelAnimationFrame(raf);
    if (document.hidden) return;
    const size = canvas.clientWidth;
    compact = size < 250;
    canvas.width = canvas.height = Math.round(size * Math.min(devicePixelRatio * 1.3, 2.4));
    last = performance.now();
    draw(last - paused);
    if (!reduced.matches) raf = requestAnimationFrame(loop);
  }
  window.addEventListener('pointermove', event => {
    if (event.pointerType !== 'mouse' || reduced.matches) return;
    mx = event.clientX / innerWidth * 2 - 1;
    my = event.clientY / innerHeight * 2 - 1;
  }, {passive:true});
  document.addEventListener('pointerleave', () => {mx = my = 0;});
  document.addEventListener('visibilitychange', reset);
  reduced.addEventListener('change', reset);
  new ResizeObserver(reset).observe(canvas);
  reset();
})();
