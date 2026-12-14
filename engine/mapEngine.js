import { TIME_LIMIT_SECONDS } from './scoring.js';

export const WORLD_W = 2400;
export const WORLD_H = 1600;
const PLAYER_SPEED = 360;
const POI_INTERACT_RADIUS = 105;
const SUSPECT_INTERACT_RADIUS = 115;

export class TacticalMapEngine {
  constructor({
    canvas,
    minimapCanvas,
    countryData,
    quizStates,
    eliminatedSuspects,
    onProximityChange,
    onCompassUpdate,
    onInteract,
  }) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.minimapCanvas = minimapCanvas;
    this.mctx = minimapCanvas ? minimapCanvas.getContext('2d') : null;

    this.data = countryData;
    this.quizStates = quizStates;
    this.eliminatedSuspects = eliminatedSuspects;
    this.timeLeft = TIME_LIMIT_SECONDS;

    this.onProximityChange = onProximityChange;
    this.onCompassUpdate = onCompassUpdate;
    this.onInteract = onInteract;

    this.player = {
      x: (countryData.spawnPos?.x ?? 0.5) * WORLD_W,
      y: (countryData.spawnPos?.y ?? 0.5) * WORLD_H,
      angle: -Math.PI / 2,
      moving: false,
    };

    this.cam = { x: this.player.x, y: this.player.y };
    this.waypoint = null;
    this.keys = new Set();
    this.joystick = { x: 0, y: 0 };

    this.nearbyPoi = null;
    this.nearbySuspect = null;
    this.paused = false;
    this.destroyed = false;
    this.rafId = null;
    this.lastTs = performance.now();
    this.elapsedAnim = 0;

    this.mapImg = new Image();
    this.mapLoaded = false;
    this.mapImg.onload = () => {
      this.mapLoaded = true;
    };
    this.mapImg.src = countryData.mapImage;

    this.bindEvents();
    this.resize();
    this.loop = this.loop.bind(this);
    this.rafId = requestAnimationFrame(this.loop);
  }

  bindEvents() {
    this._onResize = () => this.resize();
    this._onKeyDown = (e) => {
      if (this.paused) return;
      const k = e.key.toLowerCase();
      if (['w', 'a', 's', 'd', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright'].includes(k)) {
        this.keys.add(k);
      } else if (k === 'e' || k === ' ') {
        if (this.nearbyPoi !== null || this.nearbySuspect !== null) {
          e.preventDefault();
          this.onInteract?.({ poiIndex: this.nearbyPoi, suspectIndex: this.nearbySuspect });
        }
      }
    };
    this._onKeyUp = (e) => {
      this.keys.delete(e.key.toLowerCase());
    };
    this._onPointerDown = (e) => {
      if (this.paused) return;
      if (e.button !== undefined && e.button !== 0) return;
      const rect = this.canvas.getBoundingClientRect();
      const sx = e.clientX - rect.left;
      const sy = e.clientY - rect.top;
      const wx = Math.max(40, Math.min(WORLD_W - 40, this.cam.x - rect.width / 2 + sx));
      const wy = Math.max(40, Math.min(WORLD_H - 40, this.cam.y - rect.height / 2 + sy));
      this.waypoint = { x: wx, y: wy };
    };

    window.addEventListener('resize', this._onResize);
    window.addEventListener('keydown', this._onKeyDown);
    window.addEventListener('keyup', this._onKeyUp);
    this.canvas.addEventListener('pointerdown', this._onPointerDown);
  }

  resize() {
    if (!this.canvas) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = window.innerWidth;
    const h = window.innerHeight;
    this.viewW = w;
    this.viewH = h;
    this.canvas.width = Math.floor(w * dpr);
    this.canvas.height = Math.floor(h * dpr);
    this.canvas.style.width = `${w}px`;
    this.canvas.style.height = `${h}px`;
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    if (this.minimapCanvas) {
      const mw = 190;
      const mh = 126;
      this.minimapCanvas.width = mw * dpr;
      this.minimapCanvas.height = mh * dpr;
      this.minimapCanvas.style.width = `${mw}px`;
      this.minimapCanvas.style.height = `${mh}px`;
      this.mctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      this.miniW = mw;
      this.miniH = mh;
    }
  }

  setPaused(paused) {
    this.paused = paused;
    if (paused) {
      this.keys.clear();
      this.joystick = { x: 0, y: 0 };
    }
  }

  setJoystickVector(dx, dy) {
    this.joystick = { x: dx, y: dy };
  }

  setWaypointToNormalized(nx, ny) {
    this.waypoint = {
      x: Math.max(40, Math.min(WORLD_W - 40, nx * WORLD_W)),
      y: Math.max(40, Math.min(WORLD_H - 40, ny * WORLD_H)),
    };
  }

  syncState({ quizStates, eliminatedSuspects, timeLeft }) {
    if (quizStates) this.quizStates = quizStates;
    if (eliminatedSuspects) this.eliminatedSuspects = eliminatedSuspects;
    if (typeof timeLeft === 'number') this.timeLeft = timeLeft;
  }

  loop(ts) {
    if (this.destroyed) return;
    const dt = Math.min(0.05, (ts - this.lastTs) / 1000);
    this.lastTs = ts;
    this.elapsedAnim += dt;

    if (!this.paused) {
      this.update(dt);
    }
    this.render();
    this.renderMinimap();
    this.rafId = requestAnimationFrame(this.loop);
  }

  update(dt) {
    let vx = 0;
    let vy = 0;

    if (this.keys.has('w') || this.keys.has('arrowup')) vy -= 1;
    if (this.keys.has('s') || this.keys.has('arrowdown')) vy += 1;
    if (this.keys.has('a') || this.keys.has('arrowleft')) vx -= 1;
    if (this.keys.has('d') || this.keys.has('arrowright')) vx += 1;

    if (Math.hypot(this.joystick.x, this.joystick.y) > 0.12) {
      vx = this.joystick.x;
      vy = this.joystick.y;
    }

    const manualLen = Math.hypot(vx, vy);
    if (manualLen > 0.05) {
      this.waypoint = null;
      const nx = manualLen > 1 ? vx / manualLen : vx;
      const ny = manualLen > 1 ? vy / manualLen : vy;
      this.player.x = Math.max(36, Math.min(WORLD_W - 36, this.player.x + nx * PLAYER_SPEED * dt));
      this.player.y = Math.max(36, Math.min(WORLD_H - 36, this.player.y + ny * PLAYER_SPEED * dt));
      this.player.angle = Math.atan2(ny, nx);
      this.player.moving = true;
    } else if (this.waypoint) {
      const dx = this.waypoint.x - this.player.x;
      const dy = this.waypoint.y - this.player.y;
      const dist = Math.hypot(dx, dy);
      if (dist <= 14) {
        this.waypoint = null;
        this.player.moving = false;
      } else {
        const nx = dx / dist;
        const ny = dy / dist;
        this.player.x = Math.max(36, Math.min(WORLD_W - 36, this.player.x + nx * PLAYER_SPEED * dt));
        this.player.y = Math.max(36, Math.min(WORLD_H - 36, this.player.y + ny * PLAYER_SPEED * dt));
        this.player.angle = Math.atan2(ny, nx);
        this.player.moving = true;
      }
    } else {
      this.player.moving = false;
    }

    // 카메라 부드러운 팔로우
    const halfW = this.viewW / 2;
    const halfH = this.viewH / 2;
    const targetCamX = Math.max(halfW, Math.min(WORLD_W - halfW, this.player.x));
    const targetCamY = Math.max(halfH, Math.min(WORLD_H - halfH, this.player.y));
    const lerp = Math.min(1, dt * 10);
    this.cam.x += (targetCamX - this.cam.x) * lerp;
    this.cam.y += (targetCamY - this.cam.y) * lerp;

    // 근접 POI / 용의 거점 감지
    let bestPoi = null;
    let bestPoiDist = Infinity;
    this.data.quizzes.forEach((q, idx) => {
      if (this.quizStates[idx]?.status !== 'pending') return;
      const px = q.mapPos.x * WORLD_W;
      const py = q.mapPos.y * WORLD_H;
      const d = Math.hypot(px - this.player.x, py - this.player.y);
      if (d <= POI_INTERACT_RADIUS && d < bestPoiDist) {
        bestPoiDist = d;
        bestPoi = idx;
      }
    });

    const allDone = this.quizStates.every((q) => q.status !== 'pending');
    let bestSuspect = null;
    let bestSuspectDist = Infinity;
    if (allDone) {
      this.data.suspectPositions.forEach((pos, idx) => {
        const sx = pos.x * WORLD_W;
        const sy = pos.y * WORLD_H;
        const d = Math.hypot(sx - this.player.x, sy - this.player.y);
        if (d <= SUSPECT_INTERACT_RADIUS && d < bestSuspectDist) {
          bestSuspectDist = d;
          bestSuspect = idx;
        }
      });
    }

    if (bestPoi !== this.nearbyPoi || bestSuspect !== this.nearbySuspect) {
      this.nearbyPoi = bestPoi;
      this.nearbySuspect = bestSuspect;
      this.onProximityChange?.({ poiIndex: bestPoi, suspectIndex: bestSuspect });
    }

    // PUBG 나침반 데이터 계산 (북쪽 위=0도, 시계방향)
    if (this.onCompassUpdate) {
      const headingDeg = ((this.player.angle * 180) / Math.PI + 90 + 360) % 360;
      const poiBearings = this.data.quizzes.map((q, idx) => {
        const dx = q.mapPos.x * WORLD_W - this.player.x;
        const dy = q.mapPos.y * WORLD_H - this.player.y;
        const deg = ((Math.atan2(dy, dx) * 180) / Math.PI + 90 + 360) % 360;
        return {
          idx,
          deg,
          status: this.quizStates[idx]?.status || 'pending',
          dist: Math.round(Math.hypot(dx, dy) / 10),
        };
      });
      this.onCompassUpdate({ headingDeg, poiBearings });
    }
  }

  render() {
    const ctx = this.ctx;
    const w = this.viewW;
    const h = this.viewH;
    ctx.clearRect(0, 0, w, h);

    ctx.save();
    ctx.translate(w / 2 - this.cam.x, h / 2 - this.cam.y);

    // 1. 실사 위성 지도 배경
    if (this.mapLoaded) {
      ctx.drawImage(this.mapImg, 0, 0, WORLD_W, WORLD_H);
    } else {
      ctx.fillStyle = '#141b26';
      ctx.fillRect(0, 0, WORLD_W, WORLD_H);
    }

    // 전술 가독성 틴트 레이어
    ctx.fillStyle = 'rgba(8, 13, 22, 0.28)';
    ctx.fillRect(0, 0, WORLD_W, WORLD_H);

    // 2. 전술 그리드
    ctx.strokeStyle = 'rgba(148, 197, 255, 0.11)';
    ctx.lineWidth = 1;
    for (let x = 0; x <= WORLD_W; x += 200) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, WORLD_H);
      ctx.stroke();
    }
    for (let y = 0; y <= WORLD_H; y += 200) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(WORLD_W, y);
      ctx.stroke();
    }

    // 3. PUBG 스타일 축소 포위망 링 (시각적 긴장감)
    const timeRatio = Math.max(0, Math.min(1, this.timeLeft / TIME_LIMIT_SECONDS));
    const zoneRadius = 450 + timeRatio * 1050;
    ctx.save();
    ctx.beginPath();
    ctx.arc(WORLD_W / 2, WORLD_H / 2, zoneRadius, 0, Math.PI * 2);
    ctx.strokeStyle = this.timeLeft <= 20 ? 'rgba(239, 68, 68, 0.75)' : 'rgba(56, 189, 248, 0.55)';
    ctx.lineWidth = 4;
    ctx.setLineDash([14, 10]);
    ctx.stroke();
    ctx.restore();

    // 4. 웨이포인트 이동 경로
    if (this.waypoint) {
      ctx.save();
      ctx.beginPath();
      ctx.moveTo(this.player.x, this.player.y);
      ctx.lineTo(this.waypoint.x, this.waypoint.y);
      ctx.strokeStyle = 'rgba(250, 204, 21, 0.85)';
      ctx.lineWidth = 3;
      ctx.setLineDash([10, 8]);
      ctx.stroke();

      const pulse = 10 + Math.sin(this.elapsedAnim * 6) * 4;
      ctx.beginPath();
      ctx.arc(this.waypoint.x, this.waypoint.y, pulse, 0, Math.PI * 2);
      ctx.strokeStyle = '#facc15';
      ctx.lineWidth = 2.5;
      ctx.setLineDash([]);
      ctx.stroke();
      ctx.restore();
    }

    // 5. 5개 단서 거점 (POI)
    this.data.quizzes.forEach((q, idx) => {
      const qs = this.quizStates[idx];
      const px = q.mapPos.x * WORLD_W;
      const py = q.mapPos.y * WORLD_H;
      const isNear = this.nearbyPoi === idx;

      let color = '#38bdf8';
      if (qs.status === 'solved') color = '#22c55e';
      if (qs.status === 'failed') color = '#94a3b8';

      // 반경 링
      ctx.save();
      if (qs.status === 'pending') {
        const ringR = 32 + Math.sin(this.elapsedAnim * 4 + idx) * 6;
        ctx.beginPath();
        ctx.arc(px, py, ringR, 0, Math.PI * 2);
        ctx.strokeStyle = isNear ? '#facc15' : 'rgba(56, 189, 248, 0.65)';
        ctx.lineWidth = isNear ? 3.5 : 2;
        ctx.stroke();
      }

      // 핀 원
      ctx.beginPath();
      ctx.arc(px, py, 20, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(12, 18, 30, 0.9)';
      ctx.fill();
      ctx.lineWidth = 3;
      ctx.strokeStyle = color;
      ctx.stroke();

      ctx.fillStyle = color;
      ctx.font = 'bold 14px Pretendard, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(qs.status === 'solved' ? '✓' : qs.status === 'failed' ? '✕' : `${idx + 1}`, px, py);

      // 라벨 배지
      const label = `${q.domain} · ${q.poiName}`;
      ctx.font = '700 13px Pretendard, sans-serif';
      const tw = ctx.measureText(label).width + 18;
      ctx.fillStyle = 'rgba(10, 15, 25, 0.86)';
      this.roundRect(ctx, px - tw / 2, py + 26, tw, 24, 12);
      ctx.fill();
      ctx.strokeStyle = color;
      ctx.lineWidth = 1.2;
      ctx.stroke();

      ctx.fillStyle = '#f8fafc';
      ctx.fillText(label, px, py + 38);
      ctx.restore();
    });

    // 6. 4개 용의 거점
    const allDone = this.quizStates.every((q) => q.status !== 'pending');
    this.data.suspectPositions.forEach((pos, idx) => {
      const sx = pos.x * WORLD_W;
      const sy = pos.y * WORLD_H;
      const isElim = this.eliminatedSuspects[idx];
      const isNear = this.nearbySuspect === idx;
      const optName = this.data.options[idx];

      ctx.save();
      const baseColor = isElim ? '#64748b' : allDone ? '#f59e0b' : '#ef4444';

      if (allDone && !isElim) {
        const pulseR = 38 + Math.sin(this.elapsedAnim * 5 + idx) * 7;
        ctx.beginPath();
        ctx.arc(sx, sy, pulseR, 0, Math.PI * 2);
        ctx.strokeStyle = isNear ? '#fde047' : 'rgba(245, 158, 11, 0.65)';
        ctx.lineWidth = isNear ? 4 : 2.5;
        ctx.stroke();
      }

      // 다이아몬드 거점 마커
      ctx.translate(sx, sy);
      ctx.rotate(Math.PI / 4);
      ctx.fillStyle = isElim ? 'rgba(30, 41, 59, 0.85)' : 'rgba(127, 29, 29, 0.9)';
      ctx.fillRect(-16, -16, 32, 32);
      ctx.strokeStyle = baseColor;
      ctx.lineWidth = 3;
      ctx.strokeRect(-16, -16, 32, 32);
      ctx.rotate(-Math.PI / 4);

      ctx.fillStyle = '#fff';
      ctx.font = 'bold 13px Pretendard, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(isElim ? '✕' : '★', 0, 1);

      const tag = `${isElim ? '[제외] ' : ''}${optName}`;
      ctx.font = '800 13px Pretendard, sans-serif';
      const tw = ctx.measureText(tag).width + 20;
      ctx.fillStyle = 'rgba(15, 23, 42, 0.9)';
      this.roundRect(ctx, -tw / 2, 26, tw, 24, 12);
      ctx.fill();
      ctx.strokeStyle = baseColor;
      ctx.lineWidth = 1.4;
      ctx.stroke();
      ctx.fillStyle = isElim ? '#94a3b8' : '#fef08a';
      ctx.fillText(tag, 0, 38);
      ctx.restore();
    });

    // 7. 요원 캐릭터 (시야 부채꼴 + 발광 링 + 방향 화살표)
    ctx.save();
    ctx.translate(this.player.x, this.player.y);
    ctx.rotate(this.player.angle);

    // 전술 시야 부채꼴
    const grad = ctx.createRadialGradient(0, 0, 10, 0, 0, 120);
    grad.addColorStop(0, 'rgba(250, 204, 21, 0.32)');
    grad.addColorStop(1, 'rgba(250, 204, 21, 0)');
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.arc(0, 0, 120, -0.45, 0.45);
    ctx.closePath();
    ctx.fillStyle = grad;
    ctx.fill();

    // 캐릭터 외곽 링
    ctx.beginPath();
    ctx.arc(0, 0, 18, 0, Math.PI * 2);
    ctx.fillStyle = '#0f172a';
    ctx.fill();
    ctx.lineWidth = 3.5;
    ctx.strokeStyle = '#facc15';
    ctx.stroke();

    // 방향 화살표
    ctx.beginPath();
    ctx.moveTo(13, 0);
    ctx.lineTo(-7, -8);
    ctx.lineTo(-3, 0);
    ctx.lineTo(-7, 8);
    ctx.closePath();
    ctx.fillStyle = '#facc15';
    ctx.fill();
    ctx.restore();

    ctx.restore();
  }

  renderMinimap() {
    if (!this.mctx) return;
    const m = this.mctx;
    const mw = this.miniW;
    const mh = this.miniH;
    m.clearRect(0, 0, mw, mh);

    if (this.mapLoaded) {
      m.drawImage(this.mapImg, 0, 0, mw, mh);
    } else {
      m.fillStyle = '#0f172a';
      m.fillRect(0, 0, mw, mh);
    }
    m.fillStyle = 'rgba(8, 13, 22, 0.38)';
    m.fillRect(0, 0, mw, mh);

    const sx = mw / WORLD_W;
    const sy = mh / WORLD_H;

    // 5개 단서 핀
    this.data.quizzes.forEach((q, idx) => {
      const qs = this.quizStates[idx];
      m.beginPath();
      m.arc(q.mapPos.x * mw, q.mapPos.y * mh, 4, 0, Math.PI * 2);
      m.fillStyle = qs.status === 'solved' ? '#22c55e' : qs.status === 'failed' ? '#94a3b8' : '#38bdf8';
      m.fill();
    });

    // 4개 용의 거점
    this.data.suspectPositions.forEach((pos, idx) => {
      const isElim = this.eliminatedSuspects[idx];
      m.fillStyle = isElim ? '#64748b' : '#ef4444';
      m.fillRect(pos.x * mw - 3.5, pos.y * mh - 3.5, 7, 7);
    });

    // 웨이포인트
    if (this.waypoint) {
      m.beginPath();
      m.arc(this.waypoint.x * sx, this.waypoint.y * sy, 3.5, 0, Math.PI * 2);
      m.fillStyle = '#facc15';
      m.fill();
    }

    // 플레이어
    m.save();
    m.translate(this.player.x * sx, this.player.y * sy);
    m.rotate(this.player.angle);
    m.beginPath();
    m.moveTo(7, 0);
    m.lineTo(-4, -4.5);
    m.lineTo(-4, 4.5);
    m.closePath();
    m.fillStyle = '#fde047';
    m.fill();
    m.restore();
  }

  roundRect(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  destroy() {
    this.destroyed = true;
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    window.removeEventListener('resize', this._onResize);
    window.removeEventListener('keydown', this._onKeyDown);
    window.removeEventListener('keyup', this._onKeyUp);
    this.canvas?.removeEventListener('pointerdown', this._onPointerDown);
  }
}
