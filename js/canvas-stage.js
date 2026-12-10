import { MOON_DISTANCE_KM } from './scoring.js';

/**
 * Layered pixel-art canvas renderer (#bg, #fx, #pfx) with dynamic rocket ascent.
 */
export class StageRenderer {
  constructor(bgCanvas, fxCanvas, pfxCanvas) {
    this.bg = bgCanvas;
    this.fx = fxCanvas;
    this.pfx = pfxCanvas;
    this.bgCtx = bgCanvas.getContext('2d');
    this.fxCtx = fxCanvas.getContext('2d');
    this.pfxCtx = pfxCanvas.getContext('2d');

    this.logicalH = 240;
    this.logicalW = 360;

    this.targetAlt = 0;
    this.currentAlt = 0;
    this.boostTimer = 0;
    this.engineActive = false;

    this.stars = [];
    this.clouds = [];
    this.buildings = [];
    this.waterRipples = [];
    this.particles = [];
    this.fireworks = [];
    this.confetti = [];
    this.boatX = 0;
    this.blimpX = -60;
    this.satX = 40;

    this.time = 0;
    this.lastTs = 0;
    this.rafId = null;

    this.resize();
    this.initSceneObjects();
  }

  resize() {
    const w = window.innerWidth || 800;
    const h = window.innerHeight || 600;
    const aspect = Math.max(0.45, Math.min(2.6, w / h));
    this.logicalH = 240;
    this.logicalW = Math.max(140, Math.round(this.logicalH * aspect));

    for (const c of [this.bg, this.fx, this.pfx]) {
      c.width = this.logicalW;
      c.height = this.logicalH;
    }

    for (const ctx of [this.bgCtx, this.fxCtx, this.pfxCtx]) {
      ctx.imageSmoothingEnabled = false;
    }

    this.initBuildings();
    this.initStars();
  }

  initStars() {
    this.stars = [];
    const count = Math.round(this.logicalW * 0.28);
    for (let i = 0; i < count; i++) {
      this.stars.push({
        x: Math.floor(Math.random() * this.logicalW),
        y: Math.floor(Math.random() * (this.logicalH * 0.78)),
        phase: Math.random() * Math.PI * 2,
        speed: 1.5 + Math.random() * 2.5,
        size: Math.random() < 0.18 ? 2 : 1,
        tint: Math.random() < 0.15 ? '#9ce8ff' : Math.random() < 0.1 ? '#ffd8a8' : '#ffffff'
      });
    }
  }

  initBuildings() {
    this.buildings = [];
    let x = 0;
    while (x < this.logicalW + 24) {
      const bw = 9 + Math.floor(Math.random() * 14);
      const bh = 16 + Math.floor(Math.random() * 38);
      const windows = [];
      for (let wy = 4; wy < bh - 4; wy += 4) {
        for (let wx = 2; wx < bw - 3; wx += 3) {
          if (Math.random() < 0.34) {
            windows.push({
              wx,
              wy,
              color: Math.random() < 0.78 ? '#ffd97d' : '#7ae7ff'
            });
          }
        }
      }
      this.buildings.push({ x, w: bw, h: bh, windows });
      x += bw - 1;
    }
  }

  initSceneObjects() {
    this.clouds = [
      { x: 40, y: 46, w: 34, speed: 3.5 },
      { x: 180, y: 34, w: 42, speed: 2.2 },
      { x: 290, y: 58, w: 28, speed: 4.1 }
    ];

    this.waterRipples = [];
    for (let i = 0; i < 18; i++) {
      this.waterRipples.push({
        x: Math.random() * 420,
        y: 186 + Math.floor(Math.random() * 48),
        w: 5 + Math.floor(Math.random() * 10),
        speed: 4 + Math.random() * 6
      });
    }

    this.boatX = this.logicalW * 0.72;
  }

  setAltitude(km, boost = false) {
    this.targetAlt = Math.max(0, km);
    if (boost) {
      this.boostTimer = 1.6;
      this.engineActive = true;
      this.spawnLaunchBurst();
    }
  }

  setEngineActive(active) {
    this.engineActive = Boolean(active);
  }

  resetToGround() {
    this.targetAlt = 0;
    this.currentAlt = 0;
    this.boostTimer = 0;
    this.engineActive = false;
    this.particles = [];
    this.fireworks = [];
    this.confetti = [];
  }

  /**
   * Maps altitude (0 .. 384,400 km) to smooth visual camera height (0 .. 1000).
   */
  getCameraY() {
    if (this.currentAlt <= 0.1) return 0;
    const norm = Math.log10(1 + this.currentAlt) / Math.log10(1 + MOON_DISTANCE_KM);
    return Math.min(1.08, Math.max(0, norm)) * 900;
  }

  spawnLaunchBurst() {
    const cx = Math.floor(this.logicalW / 2);
    const rocketBaseY = this.getRocketY() + 18;
    for (let i = 0; i < 24; i++) {
      const angle = Math.PI * (0.15 + Math.random() * 0.7);
      const speed = 16 + Math.random() * 34;
      this.particles.push({
        x: cx + (Math.random() - 0.5) * 8,
        y: rocketBaseY,
        vx: Math.cos(angle) * speed * (Math.random() < 0.5 ? -1 : 1),
        vy: Math.sin(angle) * speed * 0.55 + 6,
        life: 0.6 + Math.random() * 0.7,
        maxLife: 1.3,
        size: Math.random() < 0.5 ? 3 : 2,
        color: Math.random() < 0.4 ? '#fff6d6' : Math.random() < 0.7 ? '#b7c4e8' : '#7382b8'
      });
    }
  }

  spawnFirework(color = '#4ee2ff', count = 26) {
    const x = this.logicalW * (0.25 + Math.random() * 0.5);
    const y = this.logicalH * (0.2 + Math.random() * 0.3);
    for (let i = 0; i < count; i++) {
      const ang = (Math.PI * 2 * i) / count + Math.random() * 0.2;
      const spd = 20 + Math.random() * 44;
      this.fireworks.push({
        x,
        y,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd,
        life: 0.75 + Math.random() * 0.5,
        maxLife: 1.25,
        color
      });
    }
  }

  spawnConfetti(count = 48) {
    const palette = ['#4ee2ff', '#c77dff', '#ffd166', '#57e389', '#ff6b7a', '#fff6d6'];
    for (let i = 0; i < count; i++) {
      this.confetti.push({
        x: Math.random() * this.logicalW,
        y: -Math.random() * 40,
        vx: (Math.random() - 0.5) * 32,
        vy: 35 + Math.random() * 45,
        life: 2.4 + Math.random() * 1.4,
        color: palette[i % palette.length],
        size: Math.random() < 0.5 ? 2 : 3
      });
    }
  }

  getRocketY() {
    const camY = this.getCameraY();
    // On pad: base sits nicely near horizon y=155; during flight rises to center-lower frame
    const padY = 136;
    const flightY = 122;
    const t = Math.min(1, camY / 45);
    return Math.round(padY * (1 - t) + flightY * t);
  }

  start() {
    if (this.rafId) return;
    const loop = (ts) => {
      if (!this.lastTs) this.lastTs = ts;
      const dt = Math.min(0.05, (ts - this.lastTs) / 1000);
      this.lastTs = ts;
      this.update(dt);
      this.render();
      this.rafId = requestAnimationFrame(loop);
    };
    this.rafId = requestAnimationFrame(loop);
  }

  update(dt) {
    this.time += dt;

    // Smooth altitude interpolation
    const diff = this.targetAlt - this.currentAlt;
    if (Math.abs(diff) > 0.5) {
      this.currentAlt += diff * Math.min(1, dt * 3.8);
    } else {
      this.currentAlt = this.targetAlt;
    }

    if (this.boostTimer > 0) {
      this.boostTimer = Math.max(0, this.boostTimer - dt);
    }

    // Move clouds
    for (const c of this.clouds) {
      c.x += c.speed * dt;
      if (c.x > this.logicalW + 40) c.x = -c.w - 20;
    }

    // Move boat on river
    this.boatX += 7.5 * dt;
    if (this.boatX > this.logicalW + 20) this.boatX = -24;

    // Move water ripples
    for (const r of this.waterRipples) {
      r.x -= r.speed * dt;
      if (r.x + r.w < 0) r.x = this.logicalW + Math.random() * 20;
    }

    // Stratosphere blimp & orbital satellite
    this.blimpX += 9 * dt;
    if (this.blimpX > this.logicalW + 80) this.blimpX = -80;

    this.satX -= 11 * dt;
    if (this.satX < -40) this.satX = this.logicalW + 40;

    // Continuous engine exhaust when active or boosting
    if (this.engineActive || this.boostTimer > 0) {
      const cx = Math.floor(this.logicalW / 2);
      const ry = this.getRocketY() + 19;
      const emitCount = this.boostTimer > 0 ? 3 : 1;
      for (let i = 0; i < emitCount; i++) {
        this.particles.push({
          x: cx + (Math.random() - 0.5) * 4,
          y: ry + Math.random() * 2,
          vx: (Math.random() - 0.5) * 16,
          vy: 26 + Math.random() * 28,
          life: 0.35 + Math.random() * 0.35,
          maxLife: 0.7,
          size: Math.random() < 0.4 ? 2 : 1,
          color: Math.random() < 0.45 ? '#ffd166' : Math.random() < 0.75 ? '#ff7b54' : '#cbd5f5'
        });
      }
    }

    // Update particles
    this.particles = this.particles.filter((p) => {
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.life -= dt;
      return p.life > 0;
    });

    this.fireworks = this.fireworks.filter((f) => {
      f.x += f.vx * dt;
      f.y += f.vy * dt;
      f.vy += 28 * dt;
      f.life -= dt;
      return f.life > 0;
    });

    this.confetti = this.confetti.filter((c) => {
      c.x += c.vx * dt;
      c.y += c.vy * dt;
      c.life -= dt;
      return c.life > 0 && c.y < this.logicalH + 10;
    });
  }

  render() {
    this.renderBackground();
    this.renderForegroundFX();
    this.renderParticles();
  }

  renderBackground() {
    const ctx = this.bgCtx;
    const w = this.logicalW;
    const h = this.logicalH;
    const camY = this.getCameraY();
    const spaceMix = Math.min(1, camY / 320);

    // Sky gradient bands (pixel-art stepped bands)
    const topColor = spaceMix > 0.65 ? '#070616' : '#120E2E';
    const midColor = spaceMix > 0.65 ? '#0d1030' : '#191f52';
    const botColor = spaceMix > 0.65 ? '#121942' : '#242d6b';

    const grad = ctx.createLinearGradient(0, 0, 0, h);
    grad.addColorStop(0, topColor);
    grad.addColorStop(0.6, midColor);
    grad.addColorStop(1, botColor);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);

    // Twinkling pixel stars (more intense in upper space)
    for (const s of this.stars) {
      const sy = (s.y + camY * 0.22) % (h * 0.92);
      const twinkle = Math.sin(this.time * s.speed + s.phase);
      if (twinkle < -0.55 && spaceMix < 0.4) continue;
      ctx.globalAlpha = 0.45 + 0.55 * (0.5 + 0.5 * twinkle);
      ctx.fillStyle = s.tint;
      ctx.fillRect(Math.floor(s.x), Math.floor(sy), s.size, s.size);
    }
    ctx.globalAlpha = 1;

    // Lunar orb appearing as player approaches high space
    if (camY > 420) {
      const moonProgress = Math.min(1, (camY - 420) / 450);
      const mx = Math.floor(w * 0.78);
      const my = Math.floor(26 + (1 - moonProgress) * 44);
      const r = Math.floor(10 + moonProgress * 12);
      this.drawPixelMoon(ctx, mx, my, r);
    }

    // Earth curvature glow at orbital altitudes
    if (camY > 260) {
      const earthY = Math.floor(h - 14 + (camY - 260) * 0.08);
      if (earthY < h + 40) {
        ctx.fillStyle = '#1b4f9c';
        ctx.beginPath();
        ctx.arc(w / 2, earthY + 260, 275, Math.PI, 0);
        ctx.fill();
        ctx.fillStyle = '#4ee2ff';
        ctx.globalAlpha = 0.28;
        ctx.fillRect(0, Math.min(h - 2, earthY - 12), w, 2);
        ctx.globalAlpha = 1;
      }
    }

    // Orbital pixel satellite (decorative non-clickable prop)
    if (camY > 280) {
      this.drawSatellite(ctx, Math.floor(this.satX), 42);
    }

    // Pixel clouds (scroll down as rocket climbs)
    const cloudOffset = camY * 1.1;
    if (cloudOffset < h + 60) {
      for (const c of this.clouds) {
        this.drawPixelCloud(ctx, Math.floor(c.x), Math.floor(c.y + cloudOffset), c.w);
      }
    }

    // Stratosphere blimp billboard (decorative prop)
    if (camY > 75 && camY < 320) {
      const by = Math.floor(96 + (camY - 150) * 0.45);
      this.drawPixelBlimp(ctx, Math.floor(this.blimpX), by);
    }

    // Ground: City skyline, river water, boat, and launch pad
    const groundShift = Math.floor(camY * 1.8);
    if (groundShift < 130) {
      const horizonY = 176 + groundShift;

      // Distant city silhouette + lit windows
      for (const b of this.buildings) {
        const bx = b.x;
        const by = horizonY - b.h;
        ctx.fillStyle = '#101538';
        ctx.fillRect(bx, by, b.w, b.h);
        ctx.fillStyle = '#1b2254';
        ctx.fillRect(bx, by, b.w, 1);

        for (const win of b.windows) {
          ctx.fillStyle = win.color;
          ctx.fillRect(bx + win.wx, by + win.wy, 1, 2);
        }
      }

      // River water
      ctx.fillStyle = '#0c1233';
      ctx.fillRect(0, horizonY, w, h - horizonY + 10);
      ctx.fillStyle = '#1c2a5e';
      ctx.fillRect(0, horizonY, w, 2);

      // Shimmer lines
      ctx.fillStyle = '#33478a';
      for (const r of this.waterRipples) {
        const ry = r.y + groundShift;
        if (ry >= horizonY + 3 && ry < h) {
          ctx.fillRect(Math.floor(r.x), Math.floor(ry), r.w, 1);
        }
      }

      // Tiny white pixel boat gliding on water
      const boatY = horizonY + 18;
      if (boatY < h - 4) {
        const bx = Math.floor(this.boatX);
        ctx.fillStyle = '#e8eefc';
        ctx.fillRect(bx, boatY, 7, 2);
        ctx.fillRect(bx + 1, boatY + 2, 5, 1);
        ctx.fillStyle = '#4ee2ff';
        ctx.fillRect(bx + 3, boatY - 2, 2, 2);
      }

      // Launch pad island & gantry tower
      const cx = Math.floor(w / 2);
      ctx.fillStyle = '#252d5c';
      ctx.fillRect(cx - 16, horizonY - 2, 32, 4);
      ctx.fillStyle = '#384382';
      ctx.fillRect(cx - 12, horizonY - 4, 24, 2);

      // Green pixel gantry tower
      const gx = cx + 7;
      const gy = horizonY - 38;
      ctx.fillStyle = '#2e9e66';
      ctx.fillRect(gx, gy, 2, 34);
      ctx.fillRect(gx + 5, gy, 2, 34);
      for (let ty = gy + 3; ty < horizonY - 4; ty += 5) {
        ctx.fillRect(gx + 2, ty, 3, 1);
      }
      ctx.fillStyle = '#57e389';
      ctx.fillRect(cx + 3, gy + 7, 5, 2);
      ctx.fillRect(cx + 3, gy + 17, 5, 2);
    }
  }

  renderForegroundFX() {
    const ctx = this.fxCtx;
    ctx.clearRect(0, 0, this.logicalW, this.logicalH);

    // Speed lines during boost
    if (this.boostTimer > 0) {
      ctx.fillStyle = 'rgba(78, 226, 255, 0.25)';
      for (let i = 0; i < 8; i++) {
        const lx = Math.floor(((i * 47 + this.time * 90) % this.logicalW));
        const ly = Math.floor(((i * 73 + this.time * 260) % this.logicalH));
        ctx.fillRect(lx, ly, 1, 12);
      }
    }

    // Draw pixel rocket with Taegeukgi mark
    const cx = Math.floor(this.logicalW / 2);
    const wobble = this.boostTimer > 0 ? Math.round(Math.sin(this.time * 45)) : 0;
    const ry = this.getRocketY();
    this.drawPixelRocket(ctx, cx + wobble, ry);
  }

  renderParticles() {
    const ctx = this.pfxCtx;
    ctx.clearRect(0, 0, this.logicalW, this.logicalH);

    for (const p of this.particles) {
      ctx.globalAlpha = Math.max(0, p.life / p.maxLife);
      ctx.fillStyle = p.color;
      ctx.fillRect(Math.floor(p.x), Math.floor(p.y), p.size, p.size);
    }

    for (const f of this.fireworks) {
      ctx.globalAlpha = Math.max(0, f.life / f.maxLife);
      ctx.fillStyle = f.color;
      ctx.fillRect(Math.floor(f.x), Math.floor(f.y), 2, 2);
    }

    for (const c of this.confetti) {
      ctx.globalAlpha = Math.min(1, c.life);
      ctx.fillStyle = c.color;
      ctx.fillRect(Math.floor(c.x), Math.floor(c.y), c.size, c.size);
    }

    ctx.globalAlpha = 1;
  }

  drawPixelCloud(ctx, x, y, w) {
    ctx.fillStyle = 'rgba(130, 148, 214, 0.24)';
    ctx.fillRect(x, y + 3, w, 5);
    ctx.fillRect(x + 4, y, w - 8, 4);
    ctx.fillStyle = 'rgba(182, 198, 255, 0.22)';
    ctx.fillRect(x + 6, y + 1, w - 14, 3);
  }

  drawPixelRocket(ctx, cx, topY) {
    // Nose cone
    ctx.fillStyle = '#e7edf8';
    ctx.fillRect(cx - 1, topY, 2, 2);
    ctx.fillRect(cx - 2, topY + 2, 4, 2);
    ctx.fillStyle = '#ff6b7a';
    ctx.fillRect(cx - 1, topY + 1, 2, 1);

    // Upper body
    ctx.fillStyle = '#f8fbff';
    ctx.fillRect(cx - 3, topY + 4, 6, 13);
    ctx.fillStyle = '#cdd8f0';
    ctx.fillRect(cx + 2, topY + 4, 1, 13);

    // Dark band + Taegeukgi pixel motif
    ctx.fillStyle = '#1b2042';
    ctx.fillRect(cx - 3, topY + 6, 6, 2);
    // White flag patch
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(cx - 2, topY + 10, 4, 3);
    ctx.fillStyle = '#e63946';
    ctx.fillRect(cx - 1, topY + 10, 2, 1);
    ctx.fillStyle = '#2563eb';
    ctx.fillRect(cx - 1, topY + 11, 2, 1);

    // Side fins
    ctx.fillStyle = '#4ee2ff';
    ctx.fillRect(cx - 5, topY + 14, 2, 4);
    ctx.fillRect(cx + 3, topY + 14, 2, 4);

    // Engine nozzle
    ctx.fillStyle = '#535e8a';
    ctx.fillRect(cx - 2, topY + 17, 4, 2);

    // Active thruster flame
    if (this.engineActive || this.boostTimer > 0) {
      const flicker = Math.floor(this.time * 24) % 2;
      ctx.fillStyle = '#ffd166';
      ctx.fillRect(cx - 2, topY + 19, 4, 3 + flicker);
      ctx.fillStyle = '#ff6b54';
      ctx.fillRect(cx - 1, topY + 21, 2, 3 + flicker);
    }
  }

  drawPixelMoon(ctx, mx, my, r) {
    ctx.fillStyle = '#fff3c4';
    for (let dy = -r; dy <= r; dy++) {
      for (let dx = -r; dx <= r; dx++) {
        if (dx * dx + dy * dy <= r * r) {
          ctx.fillRect(mx + dx, my + dy, 1, 1);
        }
      }
    }
    // Pixel craters
    ctx.fillStyle = '#e5d494';
    ctx.fillRect(mx - Math.floor(r * 0.4), my - Math.floor(r * 0.2), 3, 2);
    ctx.fillRect(mx + Math.floor(r * 0.15), my + Math.floor(r * 0.25), 2, 2);
  }

  drawPixelBlimp(ctx, bx, by) {
    ctx.fillStyle = '#293469';
    ctx.fillRect(bx, by, 26, 9);
    ctx.fillRect(bx + 3, by - 2, 20, 13);
    ctx.fillStyle = '#4ee2ff';
    ctx.fillRect(bx + 5, by + 2, 16, 4);
    ctx.fillStyle = '#141938';
    ctx.fillRect(bx + 8, by + 11, 10, 3);
  }

  drawSatellite(ctx, sx, sy) {
    ctx.fillStyle = '#4ee2ff';
    ctx.fillRect(sx - 8, sy, 5, 4);
    ctx.fillRect(sx + 5, sy, 5, 4);
    ctx.fillStyle = '#e8eefc';
    ctx.fillRect(sx - 2, sy - 1, 6, 6);
    ctx.fillStyle = '#ffd166';
    ctx.fillRect(sx, sy + 1, 2, 2);
  }
}
