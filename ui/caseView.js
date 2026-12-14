import { gameState, VIEWS } from '../engine/gameState.js';
import { TIME_LIMIT_SECONDS } from '../engine/scoring.js';
import { TacticalMapEngine } from '../engine/mapEngine.js';
import { sound } from '../engine/sound.js';

let mapEngine = null;
let activeCaseInstanceId = null;
let padOpen = false;
let lastModalKey = null;
let lastPadKey = null;

function destroyMapEngine() {
  if (mapEngine) {
    mapEngine.destroy();
    mapEngine = null;
  }
  activeCaseInstanceId = null;
  padOpen = false;
  lastModalKey = null;
  lastPadKey = null;
}

export function renderCaseView(root, modalRoot, state) {
  const ac = state.activeCase;
  if (!ac || state.view !== VIEWS.CASE) {
    destroyMapEngine();
    return;
  }

  const { data, timeLeft, quizStates, eliminatedSuspects, openQuizIndex } = ac;
  const caseMeta = state.caseTypes[data.caseType] || {};
  const completedCount = quizStates.filter((q) => q.status !== 'pending').length;
  const allDone = completedCount === 5;

  // 이미 같은 사건의 탐험 캔버스가 마운트되어 있으면 캔버스를 파괴하지 않고 HUD만 갱신
  const existingShell = root.querySelector('.tactical-shell');
  if (existingShell && mapEngine && activeCaseInstanceId === data.id) {
    mapEngine.syncState({ quizStates, eliminatedSuspects, timeLeft });
    mapEngine.setPaused(openQuizIndex !== null && openQuizIndex !== undefined);
    updateHudValues(root, state, completedCount, allDone);
    renderPadContent(root, state, allDone);
    renderZoomInModal(root, modalRoot, state);
    return;
  }

  destroyMapEngine();
  activeCaseInstanceId = data.id;

  root.innerHTML = `
    <div class="tactical-shell" data-case-id="${data.id}">
      <canvas id="tactical-map-canvas" class="tactical-canvas"></canvas>

      <!-- 상단 배그(PUBG) 나침반 + HUD -->
      <header class="tactical-top-hud">
        <div class="hud-cluster left">
          <button id="btn-exit-case" class="btn btn-secondary btn-sm">← 탈출</button>
          <div class="mission-pill">
            <span class="mission-country">${data.country} · ${caseMeta.icon || ''} ${caseMeta.label || ''}</span>
            <strong class="mission-goal">${data.prompt}</strong>
          </div>
        </div>

        <div class="pubg-compass" aria-label="전술 나침반">
          <div class="compass-pointer">▼</div>
          <div id="compass-strip" class="compass-strip"></div>
        </div>

        <div class="hud-cluster right">
          <div id="hud-timer-pill" class="hud-pill timer-pill">
            <span>⏱</span>
            <strong id="hud-timer-val">${timeLeft}초</strong>
          </div>
          <div class="hud-pill">
            <span>단서</span>
            <strong id="hud-clue-val">${completedCount}/5</strong>
          </div>
          <div class="hud-pill">
            <span>🔥</span>
            <strong>${state.save.currentStreak}</strong>
          </div>
          <button id="btn-toggle-pad" class="btn btn-accent btn-sm">📋 단서·용의자 패드 (Tab)</button>
          <button id="btn-mute" class="btn btn-icon btn-sm">${sound.muted ? '🔇' : '🔊'}</button>
        </div>
      </header>

      <!-- 좌측 하단: GTA 미니맵 + 가상 조이스틱 -->
      <div class="tactical-bottom-left">
        <div class="minimap-frame">
          <canvas id="minimap-canvas"></canvas>
          <span class="minimap-label">GPS RADAR · ${data.country}</span>
        </div>

        <div id="virtual-joystick" class="joystick-base" title="드래그해 이동 (WASD / 지도 터치도 가능)">
          <div id="joystick-knob" class="joystick-knob"></div>
          <span class="joystick-hint">이동</span>
        </div>
      </div>

      <!-- 우측 하단: 조작 안내 + 근접 상호작용 버튼 -->
      <div class="tactical-bottom-right">
        <div id="recent-clue-ticker" class="clue-ticker">
          지도 클릭 · WASD · 조이스틱으로 이동해 파란 거점을 조사하세요!
        </div>
        <button id="btn-proximity-action" class="btn btn-proximity is-hidden" disabled>
          근접 거점 없음
        </button>
      </div>

      <!-- 우측 슬라이드 드로어: 단서·용의자 패드 -->
      <aside id="tactical-pad" class="tactical-pad ${padOpen ? 'is-open' : ''}">
        <div class="pad-header">
          <h3>📋 수사 패드 (단서 &amp; 용의자)</h3>
          <button id="btn-close-pad" class="btn btn-secondary btn-sm">✕</button>
        </div>
        <div id="tactical-pad-body" class="pad-body"></div>
      </aside>
    </div>
  `;

  const mainCanvas = root.querySelector('#tactical-map-canvas');
  const miniCanvas = root.querySelector('#minimap-canvas');

  mapEngine = new TacticalMapEngine({
    canvas: mainCanvas,
    minimapCanvas: miniCanvas,
    countryData: data,
    quizStates,
    eliminatedSuspects,
    onProximityChange: ({ poiIndex, suspectIndex }) => {
      updateProximityButton(root, gameState.state, poiIndex, suspectIndex);
    },
    onCompassUpdate: ({ headingDeg, poiBearings }) => {
      updateCompassUI(root, headingDeg, poiBearings);
    },
    onInteract: ({ poiIndex, suspectIndex }) => {
      triggerProximityAction(poiIndex, suspectIndex);
    },
  });

  bindHudEvents(root);
  bindJoystick(root);
  updateHudValues(root, state, completedCount, allDone);
  renderPadContent(root, state, allDone);
  renderZoomInModal(root, modalRoot, state);
}

function triggerProximityAction(poiIndex, suspectIndex) {
  if (poiIndex !== null && poiIndex !== undefined) {
    gameState.openQuiz(poiIndex);
    return;
  }
  if (suspectIndex !== null && suspectIndex !== undefined) {
    sound.playClick();
    gameState.finishCase({ timedOut: false, chosenIndex: suspectIndex });
  }
}

function updateProximityButton(root, state, poiIndex, suspectIndex) {
  const btn = root.querySelector('#btn-proximity-action');
  const ac = state.activeCase;
  if (!btn || !ac) return;

  btn.dataset.poiIndex = poiIndex !== null ? String(poiIndex) : '';
  btn.dataset.suspectIndex = suspectIndex !== null ? String(suspectIndex) : '';

  if (poiIndex !== null) {
    const q = ac.data.quizzes[poiIndex];
    btn.className = 'btn btn-proximity is-poi';
    btn.disabled = false;
    btn.innerHTML = `🔍 <strong>${q.poiName}</strong> 현장 조사 (E)`;
    return;
  }

  if (suspectIndex !== null) {
    const name = ac.data.options[suspectIndex];
    btn.className = 'btn btn-proximity is-suspect';
    btn.disabled = false;
    btn.innerHTML = `🚨 <strong>${name}</strong> 거점 돌입 / 검거! (E)`;
    return;
  }

  btn.className = 'btn btn-proximity is-hidden';
  btn.disabled = true;
}

function updateCompassUI(root, headingDeg, poiBearings) {
  const strip = root.querySelector('#compass-strip');
  if (!strip) return;
  const labels = [
    { deg: 0, text: 'N' },
    { deg: 45, text: 'NE' },
    { deg: 90, text: 'E' },
    { deg: 135, text: 'SE' },
    { deg: 180, text: 'S' },
    { deg: 225, text: 'SW' },
    { deg: 270, text: 'W' },
    { deg: 315, text: 'NW' },
  ];

  let html = '';
  labels.forEach((l) => {
    const diff = ((l.deg - headingDeg + 540) % 360) - 180;
    if (Math.abs(diff) <= 85) {
      const leftPct = 50 + (diff / 170) * 100;
      html += `<span class="compass-mark ${l.text === 'N' ? 'is-north' : ''}" style="left:${leftPct}%">${l.text}</span>`;
    }
  });

  poiBearings.forEach((p) => {
    if (p.status !== 'pending') return;
    const diff = ((p.deg - headingDeg + 540) % 360) - 180;
    if (Math.abs(diff) <= 85) {
      const leftPct = 50 + (diff / 170) * 100;
      html += `<span class="compass-ping" style="left:${leftPct}%">◆${p.idx + 1}</span>`;
    }
  });

  strip.innerHTML = html;
}

function updateHudValues(root, state, completedCount, allDone) {
  const ac = state.activeCase;
  if (!ac) return;
  const timerVal = root.querySelector('#hud-timer-val');
  const timerPill = root.querySelector('#hud-timer-pill');
  const clueVal = root.querySelector('#hud-clue-val');
  const ticker = root.querySelector('#recent-clue-ticker');

  if (timerVal) timerVal.textContent = `${ac.timeLeft}초`;
  if (timerPill) {
    timerPill.className = `hud-pill timer-pill ${
      ac.timeLeft <= 15 ? 'is-critical' : ac.timeLeft <= 30 ? 'is-warning' : ''
    }`;
  }
  if (clueVal) clueVal.textContent = `${completedCount}/5`;

  if (ticker) {
    if (allDone) {
      ticker.innerHTML = '🎯 <strong>5개 단서 완료!</strong> 진짜 용의 거점(★)으로 이동해 돌입하세요!';
      ticker.classList.add('is-ready');
    } else {
      const unlocked = ac.data.quizzes
        .map((q, i) => (ac.quizStates[i].status === 'solved' ? `${q.domain}: “${q.hint}”` : null))
        .filter(Boolean);
      if (unlocked.length > 0) {
        ticker.innerHTML = `최근 단서: <strong>${unlocked[unlocked.length - 1]}</strong>`;
      }
    }
  }
}

function renderPadContent(root, state, allDone) {
  const body = root.querySelector('#tactical-pad-body');
  const ac = state.activeCase;
  if (!body || !ac) return;

  const padKey = JSON.stringify({
    q: ac.quizStates.map((s) => `${s.status}_${s.points}`),
    e: ac.eliminatedSuspects,
    allDone,
  });
  if (lastPadKey === padKey && body.innerHTML !== '') return;
  lastPadKey = padKey;

  body.innerHTML = `
    <div class="pad-section">
      <h4>1. 현장 거점 &amp; 확보 단서</h4>
      <div class="pad-list">
        ${ac.data.quizzes
          .map((q, idx) => {
            const qs = ac.quizStates[idx];
            return `
              <div class="pad-item status-${qs.status}">
                <div class="pad-item-info">
                  <span class="pad-domain">${idx + 1}. ${q.domain} · ${q.poiName}</span>
                  <strong>${
                    qs.status === 'solved'
                      ? `“${q.hint}” (+${qs.points}점)`
                      : qs.status === 'failed'
                        ? `미확보 (정답: ${q.choices[q.answer]})`
                        : '미조사 거점'
                  }</strong>
                </div>
                ${
                  qs.status === 'pending'
                    ? `<button class="btn btn-secondary btn-sm" data-gps-poi="${idx}">📍 안내</button>`
                    : ''
                }
              </div>
            `;
          })
          .join('')}
      </div>
    </div>

    <div class="pad-section">
      <h4>2. 용의 거점 4곳 (소거 &amp; 경로 안내)</h4>
      <div class="pad-list">
        ${ac.data.options
          .map((opt, idx) => {
            const isElim = ac.eliminatedSuspects[idx];
            return `
              <div class="pad-item ${isElim ? 'is-eliminated' : ''}">
                <div class="pad-item-info">
                  <span class="pad-domain">용의 거점 ${idx + 1}</span>
                  <strong class="suspect-label-text">${opt}</strong>
                </div>
                <div class="pad-item-btns">
                  <button class="btn btn-secondary btn-sm" data-gps-suspect="${idx}">📍 안내</button>
                  <button class="btn btn-sm ${isElim ? 'btn-primary' : 'btn-danger-ghost'}" data-pad-elim="${idx}">
                    ${isElim ? '↩ 복원' : '✕ 제외'}
                  </button>
                </div>
              </div>
            `;
          })
          .join('')}
      </div>
      ${allDone ? '<p class="pad-tip">모든 단서 완료! 지도의 ★ 거점으로 직접 이동해 돌입하세요.</p>' : ''}
    </div>
  `;

  body.querySelectorAll('[data-gps-poi]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const idx = Number(btn.dataset.gpsPoi);
      const pos = ac.data.quizzes[idx]?.mapPos;
      if (pos && mapEngine) {
        sound.playClick();
        mapEngine.setWaypointToNormalized(pos.x, pos.y);
      }
    });
  });

  body.querySelectorAll('[data-gps-suspect]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const idx = Number(btn.dataset.gpsSuspect);
      const pos = ac.data.suspectPositions[idx];
      if (pos && mapEngine) {
        sound.playClick();
        mapEngine.setWaypointToNormalized(pos.x, pos.y);
      }
    });
  });

  body.querySelectorAll('[data-pad-elim]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const idx = Number(btn.dataset.padElim);
      gameState.toggleEliminateSuspect(idx);
    });
  });
}

function bindHudEvents(root) {
  root.querySelector('#btn-exit-case').addEventListener('click', () => {
    const continentId = gameState.state.activeCase?.data?.continent;
    sound.playClick();
    destroyMapEngine();
    gameState.goToCountrySelect(continentId);
  });

  root.querySelector('#btn-mute').addEventListener('click', (e) => {
    sound.toggleMute();
    e.currentTarget.textContent = sound.muted ? '🔇' : '🔊';
  });

  const padEl = root.querySelector('#tactical-pad');
  const togglePad = () => {
    padOpen = !padOpen;
    padEl?.classList.toggle('is-open', padOpen);
    sound.playClick();
  };

  root.querySelector('#btn-toggle-pad').addEventListener('click', togglePad);
  root.querySelector('#btn-close-pad').addEventListener('click', togglePad);

  root.querySelector('#btn-proximity-action').addEventListener('click', (e) => {
    const btn = e.currentTarget;
    const poiStr = btn.dataset.poiIndex;
    const susStr = btn.dataset.suspectIndex;
    triggerProximityAction(
      poiStr !== '' && poiStr !== undefined ? Number(poiStr) : null,
      susStr !== '' && susStr !== undefined ? Number(susStr) : null
    );
  });

  const onTabKey = (e) => {
    if (e.key === 'Tab' && gameState.state.view === VIEWS.CASE) {
      e.preventDefault();
      togglePad();
    }
  };
  window.addEventListener('keydown', onTabKey);
}

function bindJoystick(root) {
  const base = root.querySelector('#virtual-joystick');
  const knob = root.querySelector('#joystick-knob');
  if (!base || !knob) return;

  let activePointerId = null;
  const maxDist = 36;

  const updateFromEvent = (e) => {
    const rect = base.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    const dx = e.clientX - cx;
    const dy = e.clientY - cy;
    const dist = Math.hypot(dx, dy);
    const clamped = Math.min(maxDist, dist);
    const angle = Math.atan2(dy, dx);
    const kx = Math.cos(angle) * clamped;
    const ky = Math.sin(angle) * clamped;
    knob.style.transform = `translate(${kx}px, ${ky}px)`;
    mapEngine?.setJoystickVector(kx / maxDist, ky / maxDist);
  };

  const resetStick = () => {
    activePointerId = null;
    knob.style.transform = 'translate(0px, 0px)';
    mapEngine?.setJoystickVector(0, 0);
  };

  base.addEventListener('pointerdown', (e) => {
    e.stopPropagation();
    activePointerId = e.pointerId;
    base.setPointerCapture(e.pointerId);
    updateFromEvent(e);
  });

  base.addEventListener('pointermove', (e) => {
    if (activePointerId !== e.pointerId) return;
    updateFromEvent(e);
  });

  base.addEventListener('pointerup', resetStick);
  base.addEventListener('pointercancel', resetStick);
}

function renderZoomInModal(root, modalRoot, state) {
  const ac = state.activeCase;
  if (!ac) {
    lastModalKey = null;
    modalRoot.innerHTML = '';
    return;
  }

  const { openQuizIndex, data, quizStates } = ac;
  if (openQuizIndex === null || openQuizIndex === undefined) {
    lastModalKey = null;
    modalRoot.innerHTML = '';
    return;
  }

  const quiz = data.quizzes[openQuizIndex];
  const qs = quizStates[openQuizIndex];
  const modalKey = `${data.id}_${openQuizIndex}_${qs.attemptsUsed}_${qs.status}`;
  if (lastModalKey === modalKey && modalRoot.innerHTML !== '') return;
  lastModalKey = modalKey;

  const remaining = Math.max(0, 3 - qs.attemptsUsed);
  const hearts = '●'.repeat(remaining) + '○'.repeat(3 - remaining);
  const poiImg = quiz.poiImage || data.heroImage;
  const poiCaption = quiz.poiCaption || `${data.country}의 ${quiz.poiName} 현장 모습`;

  modalRoot.innerHTML = `
    <div class="modal-backdrop">
      <div class="quiz-modal zoom-in-modal glass-card" role="dialog" aria-modal="true">
        <div id="scene-banner" class="scene-banner" style="background-image: url('${poiImg}')">
          <div class="scene-banner-top">
            <span class="scene-live-tag">📍 현장 실사 · ${quiz.poiName}</span>
            <button id="btn-expand-photo" class="btn btn-secondary btn-sm">🔍 사진 크게 보기</button>
          </div>
          <div class="scene-banner-overlay">
            <div>
              <span class="quiz-domain-pill">${quiz.domain} 영역</span>
              <p class="scene-caption">${poiCaption}</p>
            </div>
            <div class="quiz-attempts">남은 기회 <span class="attempt-dots">${hearts}</span> (${remaining}/3)</div>
          </div>
        </div>

        <div class="quiz-modal-body">
          <h3 class="quiz-question">${quiz.question}</h3>
          <div class="quiz-feedback">
            ${
              qs.wrongChoices.length > 0 && qs.status === 'pending'
                ? '<span class="fb-retry">아쉽습니다! 오답 보기를 제외하고 다시 골라보세요.</span>'
                : ''
            }
          </div>

          <div class="quiz-choices">
            ${quiz.choices
              .map((choice, cIdx) => {
                const isWrong = qs.wrongChoices.includes(cIdx);
                return `
                  <button
                    class="choice-btn ${isWrong ? 'is-wrong' : ''}"
                    data-choice-index="${cIdx}"
                    ${isWrong || qs.status !== 'pending' ? 'disabled' : ''}
                  >
                    <span class="choice-num">${cIdx + 1}</span>
                    <span class="choice-text">${choice}</span>
                  </button>
                `;
              })
              .join('')}
          </div>

          <div class="quiz-modal-footer">
            <button id="btn-close-quiz" class="btn btn-secondary">현장에서 물러나기</button>
          </div>
        </div>
      </div>
    </div>
  `;

  modalRoot.querySelector('#btn-close-quiz').addEventListener('click', () => {
    sound.playClick();
    gameState.closeQuiz();
  });

  const expandBtn = modalRoot.querySelector('#btn-expand-photo');
  const bannerEl = modalRoot.querySelector('#scene-banner');
  expandBtn?.addEventListener('click', () => {
    const expanded = bannerEl.classList.toggle('is-expanded');
    expandBtn.textContent = expanded ? '✕ 사진 접기' : '🔍 사진 크게 보기';
    sound.playClick();
  });

  modalRoot.querySelectorAll('[data-choice-index]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const choiceIdx = Number(btn.dataset.choiceIndex);
      const result = gameState.answerQuiz(openQuizIndex, choiceIdx);
      if (!result) return;

      if (result.outcome === 'solved') {
        showResolvedFeedback(modalRoot, {
          success: true,
          title: `현장 단서 확보! (+${result.points}점)`,
          detail: `확보된 단서: “${result.hint}”`,
        });
      } else if (result.outcome === 'failed') {
        showResolvedFeedback(modalRoot, {
          success: false,
          title: '3회 도전 실패 (0점 · 단서 미확보)',
          detail: `이 문항의 정답은 「${result.correctChoice}」였습니다.`,
        });
      }
    });
  });
}

function showResolvedFeedback(modalRoot, { success, title, detail }) {
  const bodyEl = modalRoot.querySelector('.quiz-modal-body');
  if (!bodyEl) return;
  bodyEl.innerHTML = `
    <div class="quiz-resolved ${success ? 'is-success' : 'is-fail'}">
      <div class="resolved-icon">${success ? '🔎' : '📌'}</div>
      <h3>${title}</h3>
      <p class="resolved-detail">${detail}</p>
      <button id="btn-confirm-clue" class="btn btn-primary btn-lg">지도로 복귀해 탐험 계속</button>
    </div>
  `;
  bodyEl.querySelector('#btn-confirm-clue').addEventListener('click', () => {
    sound.playClick();
    gameState.closeQuiz();
  });
}
