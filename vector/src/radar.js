// Das Radar auf dem Canvas. Neu gezeichnet wird nur, solange sich etwas bewegt. Der umlaufende
// Strahl ist ein eigenes, per CSS gedrehtes Element, damit Glühen nicht in jedem Bild gerechnet wird.
const CYAN = '#3ee6ff';
const AMBER = '#ffb23e';
const RAD = Math.PI / 180;

export function createRadar(canvas, beam) {
  const ctx = canvas.getContext('2d');
  const base = document.createElement('canvas');
  const calm = matchMedia('(prefers-reduced-motion: reduce)');
  let size = 0;
  let dpr = 1;
  let scene = null; // { target, rotation, guess, label }
  let sceneStart = 0;
  let revealStart = 0;
  let pingStart = -1e9;
  let frame = 0;

  function resize() {
    const box = canvas.parentElement.getBoundingClientRect();
    const next = Math.floor(Math.min(box.width, box.height));
    const ratio = Math.min(3, window.devicePixelRatio || 1);
    if (next <= 0 || (next === size && ratio === dpr)) return;
    size = next;
    dpr = ratio;
    canvas.style.width = canvas.style.height = `${size}px`;
    beam.style.width = beam.style.height = `${size - 14}px`;
    canvas.width = canvas.height = base.width = base.height = Math.round(size * dpr);
    paintBase();
    request();
  }

  const radius = () => size / 2 - 6;

  function circle(g, r) { g.beginPath(); g.arc(size / 2, size / 2, r, 0, Math.PI * 2); }

  function paintBase() {
    const g = base.getContext('2d');
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.clearRect(0, 0, size, size);
    const c = size / 2;
    const R = radius();

    const fill = g.createRadialGradient(c, c * 0.8, 0, c, c, R);
    fill.addColorStop(0, '#171b24');
    fill.addColorStop(0.7, '#0d0f15');
    fill.addColorStop(1, '#08090d');
    g.fillStyle = fill;
    circle(g, R);
    g.fill();

    g.lineWidth = 1;
    for (let i = 1; i <= 6; i++) {
      g.strokeStyle = i % 2 ? 'rgba(170,200,240,.08)' : 'rgba(170,200,240,.15)';
      circle(g, (R * i) / 6.25);
      g.stroke();
    }
    g.strokeStyle = 'rgba(170,200,240,.11)';
    g.beginPath();
    g.moveTo(c - R, c); g.lineTo(c + R, c);
    g.moveTo(c, c - R); g.lineTo(c, c + R);
    g.stroke();
    g.setLineDash([2, 6]);
    g.strokeStyle = 'rgba(170,200,240,.07)';
    g.beginPath();
    for (const a of [45, 135]) {
      const x = Math.cos(a * RAD) * R;
      const y = Math.sin(a * RAD) * R;
      g.moveTo(c - x, c - y); g.lineTo(c + x, c + y);
    }
    g.stroke();
    g.setLineDash([]);

    // Glasrand
    const rim = g.createLinearGradient(0, 0, size, size);
    rim.addColorStop(0, 'rgba(230,240,255,.45)');
    rim.addColorStop(0.45, 'rgba(230,240,255,.07)');
    rim.addColorStop(1, 'rgba(62,230,255,.3)');
    g.strokeStyle = rim;
    g.lineWidth = 1.5;
    circle(g, R);
    g.stroke();
  }

  function point(deg, r) {
    return [size / 2 + Math.cos(deg * RAD) * r, size / 2 - Math.sin(deg * RAD) * r];
  }

  // Gegen den Uhrzeigersinn von Schenkel A aus, wie in der Mathematik
  function wedge(from, sweep, r) {
    ctx.beginPath();
    ctx.moveTo(size / 2, size / 2);
    ctx.arc(size / 2, size / 2, r, -from * RAD, -(from + sweep) * RAD, true);
    ctx.closePath();
  }

  function leg(deg, r, color, dashed) {
    const [x, y] = point(deg, r);
    ctx.save();
    ctx.lineCap = 'round';
    ctx.strokeStyle = color;
    ctx.shadowColor = color;
    ctx.shadowBlur = 16 * dpr;
    ctx.lineWidth = dashed ? 2.5 : 3;
    if (dashed) ctx.setLineDash([9, 7]);
    ctx.beginPath();
    ctx.moveTo(size / 2, size / 2);
    ctx.lineTo(x, y);
    ctx.stroke();
    if (!dashed) {
      ctx.shadowBlur = 0;
      ctx.lineWidth = 1;
      ctx.strokeStyle = 'rgba(240,254,255,.95)';
      ctx.stroke();
    }
    ctx.fillStyle = color;
    ctx.shadowColor = color;
    ctx.shadowBlur = 12 * dpr;
    ctx.beginPath();
    ctx.arc(x, y, dashed ? 4 : 5, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  function text(str, x, y, color, px, weight = 600) {
    ctx.save();
    ctx.font = `${weight} ${px}px "IBM Plex Mono", ui-monospace, monospace`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineWidth = 4;
    ctx.strokeStyle = 'rgba(8,9,13,.9)';
    ctx.strokeText(str, x, y);
    ctx.fillStyle = color;
    ctx.fillText(str, x, y);
    ctx.restore();
  }

  const ease = (t) => 1 - Math.pow(1 - Math.min(1, Math.max(0, t)), 3);

  function draw(now) {
    frame = 0;
    if (!size) return;
    const still = calm.matches;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(base, 0, 0);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const c = size / 2;
    const R = radius();

    const ping = (now - pingStart) / 700;
    if (!still && ping >= 0 && ping < 1) {
      ctx.strokeStyle = `rgba(62,230,255,${0.7 * (1 - ping)})`;
      ctx.lineWidth = 2;
      circle(ctx, R * ease(ping));
      ctx.stroke();
    }

    if (scene) {
      const { target, rotation, guess } = scene;
      const grow = still ? 1 : ease((now - sceneStart) / 700);
      const sweep = target * grow;
      const r = R * 0.86;

      const fill = ctx.createRadialGradient(c, c, 0, c, c, r);
      fill.addColorStop(0, 'rgba(62,230,255,.32)');
      fill.addColorStop(1, 'rgba(62,230,255,.08)');
      ctx.fillStyle = fill;
      wedge(rotation, sweep, r);
      ctx.fill();

      // Bogen mit Pfeilspitze: zeigt, welcher der beiden Winkel gemeint ist
      const ar = R * 0.2;
      ctx.strokeStyle = 'rgba(190,246,255,.85)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(c, c, ar, -rotation * RAD, -(rotation + sweep) * RAD, true);
      ctx.stroke();
      if (sweep > 14) {
        const end = rotation + sweep;
        const tip = point(end - 1, ar);
        const a = point(end - 1 - 420 / ar, ar + 4);
        const b = point(end - 1 - 420 / ar, ar - 4);
        ctx.fillStyle = 'rgba(190,246,255,.95)';
        ctx.beginPath();
        ctx.moveTo(...tip); ctx.lineTo(...a); ctx.lineTo(...b);
        ctx.fill();
      }

      leg(rotation, r, CYAN);
      leg(rotation + sweep, r, CYAN);
      const [ax, ay] = point(rotation, R * 0.94);
      text('A', ax, ay, CYAN, Math.max(10, R * 0.07));

      if (guess !== null) {
        const t = still ? 1 : ease((now - revealStart) / 900);
        const own = guess * t;
        ctx.fillStyle = 'rgba(255,178,62,.1)';
        wedge(rotation, own, R * 0.72);
        ctx.fill();
        ctx.save();
        ctx.strokeStyle = AMBER;
        ctx.lineWidth = 2;
        ctx.setLineDash([7, 6]);
        ctx.beginPath();
        ctx.arc(c, c, R * 0.72, -rotation * RAD, -(rotation + own) * RAD, true);
        ctx.stroke();
        ctx.restore();
        leg(rotation, R * 0.72, AMBER, true);
        leg(rotation + own, r, AMBER, true);

        const [lx, ly] = point(rotation + target / 2, R * 0.48);
        text(`${target}°`, lx, ly, '#e9fdff', Math.max(16, R * 0.15), 700);
        text(`DU ${guess}°`, c, c + R * 0.9 * (Math.sin((rotation + guess) * RAD) < 0 ? -1 : 1), AMBER, Math.max(11, R * 0.075));
      }
    }

    ctx.fillStyle = '#eafdff';
    ctx.shadowColor = CYAN;
    ctx.shadowBlur = 14 * dpr;
    circle(ctx, 4);
    ctx.fill();
    ctx.shadowBlur = 0;

    const animating = now - sceneStart < 700 || now - revealStart < 900 || now - pingStart < 700;
    if (!still && animating) request();
  }

  function request() { if (!frame) frame = requestAnimationFrame(draw); }

  new ResizeObserver(resize).observe(canvas.parentElement);
  addEventListener('resize', resize); // Zoom ändert nur das Pixelverhältnis
  calm.addEventListener?.('change', request);
  document.fonts?.ready.then(request);
  resize();

  return {
    // guess: null solange die Runde läuft
    show({ target, rotation, guess = null, animate = true }) {
      const now = performance.now();
      const same = scene && scene.target === target && scene.rotation === rotation;
      if (!same) sceneStart = animate ? now : -1e9;
      if (guess !== null && (!same || scene.guess !== guess)) revealStart = animate ? now : -1e9;
      scene = { target, rotation, guess };
      canvas.setAttribute('aria-label', guess === null
        ? 'Radar mit einem Winkel zwischen zwei Laser-Schenkeln'
        : `Radar: Der Winkel war ${target} Grad, deine beste Schätzung ${guess} Grad`);
      request();
    },
    ping() { pingStart = performance.now(); request(); },
  };
}
