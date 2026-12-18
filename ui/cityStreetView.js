import { gameState } from '../engine/gameState.js';
import { getJetAvatarSvg } from '../engine/rivalEngine.js';
import { formatDuration, getComboMultiplier } from '../engine/scoring.js';
import { sound } from '../engine/sound.js';

let panState = {
  cityKey: null,
  ratio: 0.5, // 0(좌측 끝) ~ 1(우측 끝)
};

let cleanupListeners = null;

function applyPanTransform(trackEl, viewportEl, ratio) {
  if (!trackEl || !viewportEl) return;
  const maxOffset = Math.max(0, trackEl.offsetWidth - viewportEl.offsetWidth);
  const offset = maxOffset * ratio;
  trackEl.style.transform = `translate3d(${-offset}px, 0, 0)`;
}

export function renderCityStreetView(root, modalRoot, state) {
  if (cleanupListeners) {
    cleanupListeners();
    cleanupListeners = null;
  }

  const ac = state.activeCountry;
  const cityId = state.activeCityId;
  if (!ac || !cityId) return;

  const country = ac.data;
  const city = country.cities.find((c) => c.id === cityId);
  const sess = ac.citySessions[cityId];
  if (!city || !sess) return;

  const fullCityKey = `${country.id}:${city.id}`;
  if (panState.cityKey !== fullCityKey) {
    panState = { cityKey: fullCityKey, ratio: 0.5 };
  }

  const comboMult = getComboMultiplier(state.combo);
  const rival = state.rivalSnapshot;

  root.innerHTML = `
    <div class="street-stage">
      <header class="street-top-hud glass-card">
        <div class="hud-left">
          <button id="btn-back-country" class="btn btn-secondary btn-sm">← ${country.country} 지도</button>
          <h1 class="brand-title">${city.name}</h1>
        </div>

        <div class="street-treasure-slots">
          ${city.treasures
            .map((tr) => {
              const solved = sess.treasureStates[tr.id]?.status === 'solved';
              return `
                <div class="treasure-slot ${solved ? 'is-found' : ''}" title="${solved ? tr.name : '미발견 보물'}">
                  ${
                    solved
                      ? `<img src="${tr.photoImage}" alt="${tr.name}" class="slot-thumb" />`
                      : `<span class="slot-mystery">${tr.type === '특산물' ? '🍽️' : '🏛️'}</span>`
                  }
                  <span class="slot-name">${solved ? tr.name : '???'}</span>
                </div>
              `;
            })
            .join('')}
        </div>

        <div class="hud-right">
          <div class="stat-pill compact">
            <span class="stat-label">시간</span>
            <strong class="stat-val" id="street-elapsed-timer">${formatDuration(sess.elapsedSeconds)}</strong>
          </div>
          <div class="stat-pill compact combo-pill">
            <span class="stat-label">콤보</span>
            <strong class="stat-val">×${comboMult.toFixed(1)}</strong>
          </div>
          <button id="btn-street-mute" class="btn btn-icon btn-sm" title="소리 켜기/끄기">${sound.muted ? '🔇' : '🔊'}</button>
        </div>
      </header>

      ${
        rival
          ? `<div class="rival-live-strip glass-card">
               ${getJetAvatarSvg('jet-avatar jet-avatar-md')}
               <div class="rival-strip-body">
                 <div class="rival-strip-top">
                   <span class="rival-avatar-badge">라이벌 부영 실시간 중계</span>
                   <span class="rival-countdown-pill" id="street-rival-countdown">
                     ${rival.isFinished ? '🏁 완주' : `${rival.rivalCurrentCityName || ''} · ${rival.secondsUntilNextTreasure}초`}
                   </span>
                 </div>
                 <div class="rival-strip-msg">${rival.statusText || ''}</div>
               </div>
               <div class="rival-countdown-track strip-track">
                 <div class="rival-countdown-fill" id="street-rival-gauge" style="width: ${Math.round((rival.stepProgress || 0) * 100)}%"></div>
               </div>
             </div>`
          : ''
      }

      <div class="street-viewport glass-card" id="street-viewport">
        <div class="street-pan-track" id="street-pan-track">
          <img src="${city.streetViewImage}" alt="${city.name} 실제 거리뷰" class="street-panorama-img" draggable="false" />
          <div class="street-ambient-vignette"></div>

          ${city.treasures
            .map((tr) => {
              const solved = sess.treasureStates[tr.id]?.status === 'solved';
              const icon = tr.type === '특산물' ? '🍽️' : '🏛️';
              return `
                <button
                  class="treasure-hotspot ${solved ? 'is-found' : ''}"
                  style="left: ${tr.streetPos.x * 100}%; top: ${tr.streetPos.y * 100}%;"
                  data-treasure-id="${tr.id}"
                >
                  <span class="hotspot-ring"></span>
                  <span class="hotspot-core">${solved ? '✓' : icon}</span>
                  <span class="hotspot-tag">${solved ? `✓ ${tr.name}` : `${icon} 발견!`}</span>
                </button>
              `;
            })
            .join('')}
        </div>
      </div>
    </div>
  `;

  const viewportEl = root.querySelector('#street-viewport');
  const trackEl = root.querySelector('#street-pan-track');
  const imgEl = trackEl.querySelector('.street-panorama-img');

  const updatePan = (newRatio) => {
    panState.ratio = Math.max(0, Math.min(1, newRatio));
    applyPanTransform(trackEl, viewportEl, panState.ratio);
  };

  if (imgEl.complete) {
    applyPanTransform(trackEl, viewportEl, panState.ratio);
  } else {
    imgEl.addEventListener('load', () => applyPanTransform(trackEl, viewportEl, panState.ratio), { once: true });
  }

  let isDragging = false;
  let dragStartX = 0;
  let dragStartRatio = 0;
  let dragMoved = false;

  const onPointerDown = (e) => {
    if (e.target.closest('.treasure-hotspot')) return;
    isDragging = true;
    dragMoved = false;
    dragStartX = e.clientX;
    dragStartRatio = panState.ratio;
    viewportEl.classList.add('is-dragging');
  };

  const onPointerMove = (e) => {
    if (!isDragging) return;
    const dx = e.clientX - dragStartX;
    if (Math.abs(dx) > 4) dragMoved = true;
    const maxOffset = Math.max(1, trackEl.offsetWidth - viewportEl.offsetWidth);
    updatePan(dragStartRatio - dx / maxOffset);
  };

  const onPointerUp = () => {
    if (!isDragging) return;
    isDragging = false;
    viewportEl.classList.remove('is-dragging');
  };

  const onKeyDown = (e) => {
    if (ac.openTreasureId || sess.clearResult) return;
    const k = e.key.toLowerCase();
    if (k === 'arrowleft' || k === 'a') {
      updatePan(panState.ratio - 0.12);
    } else if (k === 'arrowright' || k === 'd') {
      updatePan(panState.ratio + 0.12);
    }
  };

  const onResize = () => applyPanTransform(trackEl, viewportEl, panState.ratio);

  viewportEl.addEventListener('pointerdown', onPointerDown);
  window.addEventListener('pointermove', onPointerMove);
  window.addEventListener('pointerup', onPointerUp);
  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('resize', onResize);

  cleanupListeners = () => {
    viewportEl.removeEventListener('pointerdown', onPointerDown);
    window.removeEventListener('pointermove', onPointerMove);
    window.removeEventListener('pointerup', onPointerUp);
    window.removeEventListener('keydown', onKeyDown);
    window.removeEventListener('resize', onResize);
  };

  root.querySelector('#btn-back-country').addEventListener('click', () => {
    gameState.backToCountryMap();
  });

  root.querySelector('#btn-street-mute').addEventListener('click', (e) => {
    sound.toggleMute();
    e.currentTarget.textContent = sound.muted ? '🔇' : '🔊';
  });

  root.querySelectorAll('.treasure-hotspot').forEach((btn) => {
    btn.addEventListener('click', (e) => {
      if (dragMoved) return;
      e.stopPropagation();
      const trId = btn.dataset.treasureId;
      gameState.openTreasureQuiz(trId);
    });
  });

  // 모달 렌더링: 보물 실사뷰 줌인 퀴즈 또는 도시 클리어 결과
  if (sess.clearResult) {
    renderCityClearModal(modalRoot, country, city, sess);
  } else if (ac.openTreasureId) {
    renderTreasureZoomModal(modalRoot, city, sess, ac.openTreasureId, state.combo, rival);
  } else {
    modalRoot.innerHTML = '';
  }
}

function renderTreasureZoomModal(modalRoot, city, sess, treasureId, currentCombo, rival) {
  const treasure = city.treasures.find((t) => t.id === treasureId);
  const ts = sess.treasureStates[treasureId];
  if (!treasure || !ts) {
    modalRoot.innerHTML = '';
    return;
  }

  const isSolved = ts.status === 'solved';
  const mult = getComboMultiplier(currentCombo);
  const remMs = Math.max(0, (ts.cooldownUntil || 0) - Date.now());
  const isCooldown = !isSolved && remMs > 0;
  const cooldownSec = Math.ceil(remMs / 1000);
  const cooldownPct = Math.round((remMs / 3000) * 100);

  modalRoot.innerHTML = `
    <div class="modal-backdrop">
      <div class="modal-card glass-card treasure-zoom-modal">
        <div class="treasure-photo-pane">
          <div class="treasure-photo-frame zoom-in-photo">
            <img src="${treasure.photoImage}" alt="${treasure.name}" class="treasure-closeup-img" />
            <span class="photo-type-chip">${treasure.type}</span>
          </div>
          <div class="treasure-photo-caption">
            <h3>${treasure.name}</h3>
            <p>${treasure.caption}</p>
          </div>
        </div>

        <div class="treasure-quiz-pane">
          <div class="modal-header">
            <span class="domain-badge">${city.name} 보물 퀴즈</span>
            <span class="combo-mini-badge">현재 콤보 ×${mult.toFixed(1)}</span>
          </div>

          <h2 class="quiz-question">${treasure.quiz.question}</h2>

          <div class="quiz-choices ${isCooldown ? 'is-cooldown-locked' : ''}">
            ${treasure.quiz.choices
              .map((choice, idx) => {
                const isWrong = ts.wrongChoices.includes(idx);
                const isAnswer = isSolved && idx === treasure.quiz.answer;
                return `
                  <button
                    class="choice-btn ${isWrong ? 'is-wrong' : ''} ${isAnswer ? 'is-correct' : ''} ${isCooldown && !isWrong ? 'is-cooldown' : ''}"
                    data-choice="${idx}"
                    ${isSolved || isWrong || isCooldown ? 'disabled' : ''}
                  >
                    <span class="choice-num">${idx + 1}</span>
                    <span class="choice-text">${choice}</span>
                  </button>
                `;
              })
              .join('')}
          </div>

          ${
            isCooldown
              ? `
              <div id="quiz-cooldown-banner" class="quiz-cooldown-banner">
                <div class="cooldown-text">
                  ⏳ <strong>오답 페널티!</strong> <span id="quiz-cooldown-sec">${cooldownSec}</span>초 후 다시 선택할 수 있습니다. (콤보 초기화 · 부영 +3초 가속!)
                </div>
                <div class="cooldown-track">
                  <div id="quiz-cooldown-fill" class="cooldown-fill" style="width: ${cooldownPct}%"></div>
                </div>
              </div>
            `
              : ''
          }

          ${
            rival
              ? `<div id="modal-rival-bar" class="modal-rival-bar ${rival.isReadingGrace ? 'is-grace' : ''} ${rival.isStunned ? 'is-stunned' : ''}">
                   <div class="modal-rival-row">
                     ${getJetAvatarSvg('jet-avatar jet-avatar-sm')}
                     <span id="modal-rival-status">
                       ${
                         rival.isFinished
                           ? `🏁 부영 완주 (${rival.rivalTotalTreasures}/12)`
                           : rival.isReadingGrace
                             ? `👀 읽기 보호 ${rival.graceSecondsLeft}초 · 부영 대기 중 (${rival.rivalTotalTreasures}/12)`
                             : rival.isStunned
                               ? `💫 부영 ${rival.stunSecondsLeft}초 주춤! (${rival.rivalTotalTreasures}/12)`
                               : `⚡ 부영 [${rival.rivalCurrentCityName || ''}] 추격 중 (${rival.rivalTotalTreasures}/12 · ${rival.secondsUntilNextTreasure}초)`
                       }
                     </span>
                   </div>
                   <div class="modal-rival-track">
                     <div class="modal-rival-fill" id="modal-rival-gauge" style="width: ${Math.round((rival.stepProgress || 0) * 100)}%"></div>
                   </div>
                 </div>`
              : ''
          }

          ${
            !isSolved && ts.attemptsUsed > 0 && !isCooldown
              ? `<div class="quiz-feedback is-hint">잠금이 해제되었습니다! 다른 보기를 신중히 선택하세요. (오답 시 콤보 초기화${ts.rivalEffect ? ` · ${ts.rivalEffect}` : ''})</div>`
              : ''
          }

          ${
            isSolved
              ? `
              <div class="quiz-feedback is-success">
                <strong>🎉 보물 획득! (+${ts.points}점)${ts.firstClaimBonus ? ` · 🏆 부영보다 먼저 선점 +${ts.firstClaimBonus}점` : ''}${ts.rivalEffect ? ` · ${ts.rivalEffect}` : ''}</strong><br/>
                ${treasure.quiz.explanation}
              </div>
              <div class="modal-footer">
                <button id="btn-collect-close" class="btn btn-primary btn-lg">보물 배낭에 담기 ✓</button>
              </div>
            `
              : `
              <div class="modal-footer">
                <button id="btn-cancel-treasure" class="btn btn-secondary">거리뷰로 돌아가기</button>
              </div>
            `
          }
        </div>
      </div>
    </div>
  `;

  modalRoot.querySelectorAll('.choice-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      const idx = Number(btn.dataset.choice);
      gameState.answerTreasureQuiz(treasureId, idx);
    });
  });

  modalRoot.querySelector('#btn-collect-close')?.addEventListener('click', () => {
    gameState.closeTreasureQuiz();
  });

  modalRoot.querySelector('#btn-cancel-treasure')?.addEventListener('click', () => {
    gameState.closeTreasureQuiz();
  });
}

function renderCityClearModal(modalRoot, country, city, sess) {
  const res = sess.clearResult;
  if (!res) return;

  modalRoot.innerHTML = `
    <div class="modal-backdrop">
      <div class="modal-card glass-card city-clear-modal">
        <div class="clear-top-row">
          <div>
            <span class="domain-badge">${country.country} · ${city.name}</span>
            <h2 class="clear-title">🏆 도시 보물 3개 모두 획득!</h2>
            <p class="clear-sub">소요 시간 ${formatDuration(res.elapsedSeconds)} · 첫 시도 정답률 ${res.firstTryRate ?? 100}% · 오답 ${res.totalWrongCount ?? 0}회</p>
          </div>
          <div class="rank-stamp rank-${res.rank}">
            <span>등급</span>
            <strong>${res.rank}</strong>
          </div>
        </div>

        <div class="rival-verdict-banner ${res.wonRivalFlag ? 'won' : 'lost'}">
          ${
            res.wonRivalFlag
              ? '🏆 라이벌 부영 격파! 최초 정복 황금 깃발 획득 (+300점)'
              : '⚡ 아쉽게 부영이가 먼저 선점했어요! 다음 도시에서 역전하자!'
          }
        </div>

        <div class="clear-treasure-row">
          ${city.treasures
            .map(
              (tr) => `
            <div class="clear-tr-card">
              <img src="${tr.photoImage}" alt="${tr.name}" />
              <span>${tr.name}</span>
            </div>
          `
            )
            .join('')}
        </div>

        <div class="score-breakdown-box">
          <div class="score-row">
            <span>🔑 입장 빗장 해제 (${res.entryReward?.label || '키'})</span>
            <strong>+${res.entryKeyPoints}점</strong>
          </div>
          <div class="score-row">
            <span>💎 보물 퀴즈 & 콤보 점수</span>
            <strong>+${res.treasurePointsTotal}점</strong>
          </div>
          <div class="score-row">
            <span>⏱️ 스피드 탐색 보너스</span>
            <strong>+${res.speedBonus}점</strong>
          </div>
          <div class="score-row ${res.wonRivalFlag ? 'highlight' : ''}">
            <span>🚩 최초 정복 황금 깃발</span>
            <strong>+${res.rivalFlagBonus}점</strong>
          </div>
          <div class="score-row total">
            <span>총 획득 점수</span>
            <strong>${res.totalScore}점</strong>
          </div>
        </div>

        <div class="modal-footer">
          <button id="btn-clear-to-country" class="btn btn-primary btn-lg">${country.country} 지도로 돌아가기 →</button>
        </div>
      </div>
    </div>
  `;

  modalRoot.querySelector('#btn-clear-to-country').addEventListener('click', () => {
    gameState.backToCountryMap();
  });
}
