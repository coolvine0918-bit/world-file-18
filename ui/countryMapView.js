import { gameState } from '../engine/gameState.js';
import { getJetAvatarSvg, RIVAL_DIFFICULTIES } from '../engine/rivalEngine.js';
import { sound } from '../engine/sound.js';

export function renderCountryMapView(root, modalRoot, state) {
  const ac = state.activeCountry;
  if (!ac) return;
  const country = ac.data;
  const rival = state.rivalSnapshot || {
    difficulty: state.rivalDifficulty,
    rivalTotalTreasures: 0,
    rivalScore: 0,
    rivalCurrentCityId: null,
    rivalCurrentCityName: '',
    rivalCityProgress: {},
    rivalClaimedCities: new Set(),
    secondsUntilNextTreasure: 8,
    stepProgress: 0,
    statusText: '🤖 제트가 탐색을 준비하고 있습니다...',
    isFinished: false,
  };

  // 플레이어 현재 나라 내 총 보물 수 및 점수 계산
  const playerTreasuresInCountry = country.cities.reduce((sum, city) => {
    const sess = ac.citySessions[city.id];
    const count = city.treasures.filter((tr) => sess?.treasureStates?.[tr.id]?.status === 'solved').length;
    return sum + count;
  }, 0);

  const playerCountryScore = country.cities.reduce((sum, city) => {
    const sess = ac.citySessions[city.id];
    if (sess?.clearResult) return sum + sess.clearResult.totalScore;
    const trPts = city.treasures.reduce((s, tr) => s + (sess?.treasureStates?.[tr.id]?.points || 0), 0);
    const keyPts = sess?.unlocked ? sess.entryReward?.points || 0 : 0;
    return sum + trPts + keyPts;
  }, 0);

  const continentName =
    state.continents?.find((c) => c.id === country.continent)?.name || '대륙';

  root.innerHTML = `
    <div class="country-map-stage">
      <header class="country-top-hud glass-card">
        <div class="hud-left">
          <button id="btn-back-continent" class="btn btn-secondary btn-sm">← ${continentName}</button>
          <div class="country-title-wrap">
            <img src="${country.flagImage}" alt="${country.country} 국기" class="inline-flag-img" />
            <h1 class="brand-title">${country.country}</h1>
          </div>
        </div>

        <div class="rival-race-box">
          <div class="rival-hud-hero">
            <div class="rival-avatar-wrap">
              ${getJetAvatarSvg('jet-avatar jet-avatar-lg')}
              <span class="jet-live-dot">실시간</span>
            </div>
            <div class="rival-hud-main">
              <div class="rival-top-line">
                <span class="rival-avatar-badge">라이벌 제트</span>
                <span class="rival-countdown-pill" id="rival-countdown-text">
                  ${rival.isFinished ? '완주!' : `${rival.secondsUntilNextTreasure}초 후 보물 획득`}
                </span>
              </div>
              <div class="rival-speech-bubble">${rival.statusText || ''}</div>
            </div>
          </div>
          <div class="rival-countdown-track">
            <div class="rival-countdown-fill" id="rival-live-gauge" style="width: ${Math.round((rival.stepProgress || 0) * 100)}%"></div>
          </div>
          <div class="rival-race-header">
            <span class="race-tag me">🧭 나: <strong>${playerTreasuresInCountry}</strong>/12 (${playerCountryScore}점)</span>
            <span class="race-vs">대결</span>
            <span class="race-tag jet">⚡ 제트: <strong>${rival.rivalTotalTreasures}</strong>/12 (${rival.rivalScore || 0}점)</span>
          </div>
          <div class="rival-progress-bars">
            <div class="race-bar-track">
              <div class="race-bar-fill me" style="width: ${(playerTreasuresInCountry / 12) * 100}%"></div>
            </div>
            <div class="race-bar-track">
              <div class="race-bar-fill jet" style="width: ${(rival.rivalTotalTreasures / 12) * 100}%"></div>
            </div>
          </div>
          <div class="rival-diff-row">
            <span class="diff-label">라이벌 속도:</span>
            ${Object.values(RIVAL_DIFFICULTIES)
              .map(
                (d) => `
                <button class="diff-chip ${rival.difficulty === d.id ? 'active' : ''}" data-diff="${d.id}">
                  ${d.label} (${d.intervalSec}초)
                </button>
              `
              )
              .join('')}
          </div>
        </div>

        <div class="hud-right">
          <button id="btn-country-passport" class="btn btn-secondary btn-sm">여권</button>
          <button id="btn-country-mute" class="btn btn-icon btn-sm" title="소리 켜기/끄기">${sound.muted ? '🔇' : '🔊'}</button>
        </div>
      </header>

      <div class="country-map-board glass-card">
        <div class="country-map-canvas-wrap">
          <img src="${country.mapImage}" alt="${country.country} 지도" class="country-zoomed-map-img" />
          <div class="country-map-tint"></div>
          <div class="country-city-pins">
            ${country.cities
              .map((city) => {
                const sess = ac.citySessions[city.id];
                const cityKey = `${country.id}:${city.id}`;
                const bestRank = state.save.cityBestRanks[cityKey];
                const hasGoldenFlag = state.save.goldenFlagCities.includes(cityKey);
                const foundInCity = city.treasures.filter(
                  (tr) => sess.treasureStates[tr.id]?.status === 'solved'
                ).length;

                const isRivalHere = rival.rivalCurrentCityId === city.id;
                const isRivalClaimed = rival.rivalClaimedCities.has(city.id);

                let statusClass = 'is-locked';
                let coreIcon = '🔒';
                let pinText = `🔒 ${city.name}`;

                if (sess.cleared) {
                  statusClass = 'is-cleared';
                  coreIcon = bestRank ? `${bestRank}` : '★';
                  pinText = `★ ${city.name} (${bestRank || '완료'})${hasGoldenFlag ? ' 🚩' : ''}`;
                } else if (sess.unlocked) {
                  statusClass = 'is-unlocked';
                  coreIcon = '🔓';
                  pinText = `🔓 ${city.name} (${foundInCity}/3)`;
                }

                return `
                  <button
                    class="city-pin ${statusClass}"
                    style="left: ${city.mapPos.x * 100}%; top: ${city.mapPos.y * 100}%;"
                    data-city-id="${city.id}"
                  >
                    ${
                      isRivalHere
                        ? `<div class="rival-map-avatar-marker">
                             ${getJetAvatarSvg('jet-avatar jet-avatar-pin')}
                             <span class="rival-pin-tag is-active-pulse">⚡ 제트 탐색중 (${rival.rivalCityProgress[city.id] || 0}/3)</span>
                           </div>`
                        : ''
                    }
                    ${!isRivalHere && isRivalClaimed ? `<span class="rival-pin-tag claimed">⚡ 제트 선점</span>` : ''}
                    <span class="city-pin-pulse"></span>
                    <span class="city-pin-core">${coreIcon}</span>
                    <span class="city-pin-label">
                      <strong>${pinText}</strong>
                    </span>
                  </button>
                `;
              })
              .join('')}
          </div>
        </div>
      </div>
    </div>
  `;

  root.querySelector('#btn-back-continent').addEventListener('click', () => {
    sound.playZoomOut();
    gameState.goToCountrySelect(country.continent);
  });

  root.querySelector('#btn-country-passport').addEventListener('click', () => {
    sound.playClick();
    gameState.goToPassport();
  });

  root.querySelector('#btn-country-mute').addEventListener('click', (e) => {
    sound.toggleMute();
    e.currentTarget.textContent = sound.muted ? '🔇' : '🔊';
  });

  root.querySelectorAll('.diff-chip').forEach((btn) => {
    btn.addEventListener('click', () => {
      gameState.setRivalDifficulty(btn.dataset.diff);
    });
  });

  root.querySelectorAll('.city-pin').forEach((el) => {
    el.addEventListener('click', () => {
      const cityId = el.dataset.cityId;
      gameState.openEntryQuiz(cityId);
    });
  });

  // 도시 입장 퀴즈 모달 렌더링
  renderEntryQuizModal(modalRoot, ac, rival);
}

function renderEntryQuizModal(modalRoot, ac, rival) {
  const cityId = ac.openEntryCityId;
  if (!cityId) {
    modalRoot.innerHTML = '';
    return;
  }

  const city = ac.data.cities.find((c) => c.id === cityId);
  const sess = ac.citySessions[cityId];
  if (!city || !sess) {
    modalRoot.innerHTML = '';
    return;
  }

  const eq = city.entryQuiz;
  const qs = sess.entryQuizState;
  const wrongCount = qs.wrongChoices.length;
  const remMs = Math.max(0, (qs.cooldownUntil || 0) - Date.now());
  const isCooldown = qs.status === 'pending' && remMs > 0;
  const cooldownSec = Math.ceil(remMs / 1000);
  const cooldownPct = Math.round((remMs / 3000) * 100);

  modalRoot.innerHTML = `
    <div class="modal-backdrop">
      <div class="modal-card glass-card entry-quiz-modal">
        <div class="modal-header">
          <div class="modal-badges">
            <span class="domain-badge">${ac.data.country} · ${eq.category}</span>
            <span class="target-badge">${city.name} 입장 관문</span>
          </div>
          <div class="hearts-pill ${wrongCount > 0 ? 'has-wrong' : ''}" title="오답 시 3초 잠금 페널티">
            ${wrongCount === 0 ? '⏳ 오답 시 3초 잠금' : `⚠️ 오답 ${wrongCount}회`}
          </div>
        </div>

        <h2 class="quiz-question">${eq.question}</h2>

        <div class="quiz-choices ${isCooldown ? 'is-cooldown-locked' : ''}">
          ${eq.choices
            .map((choice, idx) => {
              const isWrong = qs.wrongChoices.includes(idx);
              const isAnswer = qs.status !== 'pending' && idx === eq.answer;
              return `
                <button
                  class="choice-btn ${isWrong ? 'is-wrong' : ''} ${isAnswer ? 'is-correct' : ''} ${isCooldown && !isWrong ? 'is-cooldown' : ''}"
                  data-choice="${idx}"
                  ${qs.status !== 'pending' || isWrong || isCooldown ? 'disabled' : ''}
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
                ⏳ <strong>오답 페널티!</strong> <span id="quiz-cooldown-sec">${cooldownSec}</span>초 후 다시 선택할 수 있습니다. (제트 +3초 가속!)
              </div>
              <div class="cooldown-track">
                <div id="quiz-cooldown-fill" class="cooldown-fill" style="width: ${cooldownPct}%"></div>
              </div>
            </div>
          `
            : ''
        }

        <div id="modal-rival-bar" class="modal-rival-bar ${rival.isReadingGrace ? 'is-grace' : ''} ${rival.isStunned ? 'is-stunned' : ''}">
          <div class="modal-rival-row">
            ${getJetAvatarSvg('jet-avatar jet-avatar-sm')}
            <span id="modal-rival-status">
              ${
                rival.isFinished
                  ? `🏁 제트 완주 (${rival.rivalTotalTreasures}/12)`
                  : rival.isReadingGrace
                    ? `👀 읽기 보호 ${rival.graceSecondsLeft}초 · 제트 대기 중 (${rival.rivalTotalTreasures}/12)`
                    : rival.isStunned
                      ? `💫 제트 ${rival.stunSecondsLeft}초 주춤! (${rival.rivalTotalTreasures}/12)`
                      : `⚡ 제트 [${rival.rivalCurrentCityName || ''}] 추격 중 (${rival.rivalTotalTreasures}/12 · ${rival.secondsUntilNextTreasure}초)`
              }
            </span>
          </div>
          <div class="modal-rival-track">
            <div class="modal-rival-fill" id="modal-rival-gauge" style="width: ${Math.round((rival.stepProgress || 0) * 100)}%"></div>
          </div>
        </div>

        ${
          qs.status === 'pending' && qs.attemptsUsed > 0 && !isCooldown
            ? `<div class="quiz-feedback is-hint">잠금이 해제되었습니다! 신중하게 다시 선택해보세요.${qs.rivalEffect ? ` (${qs.rivalEffect})` : ''}</div>`
            : ''
        }

        ${
          qs.status === 'solved'
            ? `
            <div class="unlock-banner">
              <div class="unlock-icon-anim">🔓</div>
              <div>
                <strong>${city.name} 빗장 해제 성공!</strong>
                <p>${sess.entryReward?.icon || '🔑'} ${sess.entryReward?.label || ''} (+${sess.entryReward?.points || 0}점)${qs.rivalEffect ? ` · ${qs.rivalEffect}` : ''}</p>
              </div>
            </div>
            <div class="quiz-feedback is-success">📘 ${eq.explanation}</div>
            <div class="modal-footer">
              <button id="btn-enter-street" class="btn btn-primary btn-lg">${city.name} 거리뷰로 입장 →</button>
            </div>
          `
            : ''
        }

        ${
          qs.status === 'pending'
            ? `
            <div class="modal-footer">
              <button id="btn-close-entry" class="btn btn-secondary">닫기</button>
            </div>
          `
            : ''
        }
      </div>
    </div>
  `;

  modalRoot.querySelectorAll('.choice-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      const idx = Number(btn.dataset.choice);
      gameState.answerEntryQuiz(cityId, idx);
    });
  });

  modalRoot.querySelector('#btn-enter-street')?.addEventListener('click', () => {
    gameState.enterCityStreet(cityId);
  });

  modalRoot.querySelector('#btn-close-entry')?.addEventListener('click', () => {
    gameState.closeEntryQuiz();
  });
}
