// Sky Courier — the HUD. Everything the pilot reads lives in the DOM so it
// stays crisp at any size: airspeed, altitude, heading tape, throttle, fuel,
// damage, score and mission. The artificial horizon is a small canvas drawn
// from pitch and roll. Overlays (title, pause, end of sortie) are plain HTML.
export function createHud(doc) {
  const el = (id) => doc.getElementById(id);
  const speedEl = el('hud-speed');
  const altEl = el('hud-alt');
  const vsiEl = el('hud-vsi');
  const compassEl = el('hud-compass');
  const scoreEl = el('hud-score');
  const missionEl = el('hud-mission');
  const timerEl = el('hud-timer');
  const ringsEl = el('hud-rings');
  const throttleFill = el('hud-throttle-fill');
  const fuelFill = el('hud-fuel-fill');
  const damageFill = el('hud-damage-fill');
  const fuelText = el('hud-fuel-text');
  const toastEl = el('hud-toast');
  const bannerEl = el('hud-banner');
  const horizon = el('hud-horizon');
  const hctx = horizon.getContext('2d');
  const titleEl = el('overlay-title');
  const pausedEl = el('overlay-paused');
  const overEl = el('overlay-over');
  const overTitle = el('over-title');
  const overLines = el('over-lines');
  const statusEl = el('status');

  let toastTimer = 0;

  function compassText(headingDeg) {
    // A tape of the eight points around the current heading.
    const points = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
    const parts = [];
    for (let offset = -90; offset <= 90; offset += 45) {
      const deg = (Math.round(headingDeg) + offset + 360) % 360;
      const label = deg % 45 === 0 && deg % 90 !== 0 ? points[Math.round(deg / 45) % 8] : String(deg).padStart(3, '0');
      parts.push(offset === 0 ? `[${label}]` : label);
    }
    return parts.join('  ');
  }

  function drawHorizon(pitch, roll) {
    const w = horizon.width;
    const h = horizon.height;
    const cx = w / 2;
    const cy = h / 2;
    hctx.save();
    hctx.clearRect(0, 0, w, h);
    // Sky and ground, rotated by the bank and shifted by the pitch.
    hctx.translate(cx, cy);
    hctx.rotate(-roll);
    const pitchPx = pitch * 90;
    hctx.fillStyle = '#3f7fd0';
    hctx.fillRect(-w, -h + pitchPx, w * 2, h);
    hctx.fillStyle = '#7a5c38';
    hctx.fillRect(-w, pitchPx, w * 2, h);
    hctx.fillStyle = '#ffffff';
    hctx.fillRect(-w, pitchPx - 1, w * 2, 2);
    hctx.restore();
    // Fixed wings: the aircraft symbol never moves, the world does.
    hctx.fillStyle = '#ffffff';
    hctx.fillRect(cx - 34, cy - 2, 24, 4);
    hctx.fillRect(cx + 10, cy - 2, 24, 4);
    hctx.beginPath();
    hctx.arc(cx, cy, 4, 0, Math.PI * 2);
    hctx.fill();
    // Clip to a round dial.
    hctx.globalCompositeOperation = 'destination-in';
    hctx.beginPath();
    hctx.arc(cx, cy, Math.min(w, h) / 2 - 1, 0, Math.PI * 2);
    hctx.fill();
    hctx.globalCompositeOperation = 'source-over';
  }

  // `s` is the live game state: { flight, mission, score, timeLeft, screen }.
  function update(s) {
    const f = s.flight;
    const knots = Math.round(f.speed * 1.94384);
    const feet = Math.round(f.y * 3.28084);
    const vsi = Math.round(f.verticalSpeed * 196.85); // ft/min
    speedEl.textContent = `${knots}`;
    altEl.textContent = `${feet}`;
    vsiEl.textContent = `${vsi >= 0 ? '+' : ''}${vsi}`;
    const headingDeg = ((-f.yaw * 180) / Math.PI % 360 + 360) % 360;
    compassEl.textContent = compassText(headingDeg);
    scoreEl.textContent = String(s.score);
    missionEl.textContent = s.mission ? s.mission.name : '';
    if (s.timeLeft === Infinity || s.timeLeft === undefined) {
      timerEl.textContent = '';
    } else {
      const t = Math.max(0, Math.ceil(s.timeLeft));
      timerEl.textContent = `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`;
      timerEl.classList.toggle('urgent', t <= 30);
    }
    ringsEl.textContent = s.ringsText ?? '';
    throttleFill.style.width = `${Math.round(f.throttle * 100)}%`;
    fuelFill.style.width = `${Math.round(f.fuel)}%`;
    fuelText.textContent = `FUEL ${Math.round(f.fuel)}%`;
    fuelFill.classList.toggle('low', f.fuel < 25);
    damageFill.style.width = `${Math.round(f.damage)}%`;
    drawHorizon(f.pitch, f.roll);
    if (toastTimer > 0) {
      toastTimer -= 1;
      if (toastTimer === 0) toastEl.textContent = '';
    }
  }

  function toast(message, frames = 150) {
    toastEl.textContent = message;
    toastTimer = frames;
  }

  function banner(message) {
    bannerEl.textContent = message;
  }

  function showTitle(best) {
    titleEl.classList.remove('hidden');
    pausedEl.classList.add('hidden');
    overEl.classList.add('hidden');
    el('title-best').textContent = best > 0 ? `Best score: ${best}` : '';
  }

  function showPaused() {
    pausedEl.classList.remove('hidden');
  }

  function hidePaused() {
    pausedEl.classList.add('hidden');
  }

  function showOver(title, lines) {
    overTitle.textContent = title;
    overLines.innerHTML = '';
    for (const line of lines) {
      const p = doc.createElement('p');
      p.textContent = line;
      overLines.appendChild(p);
    }
    overEl.classList.remove('hidden');
    titleEl.classList.add('hidden');
  }

  function hideOverlays() {
    titleEl.classList.add('hidden');
    pausedEl.classList.add('hidden');
    overEl.classList.add('hidden');
  }

  function announce(message) {
    statusEl.textContent = message;
  }

  return { update, toast, banner, showTitle, showPaused, hidePaused, showOver, hideOverlays, announce };
}
