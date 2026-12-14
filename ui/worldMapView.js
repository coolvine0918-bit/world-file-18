import { loadCountry, preloadImages } from '../engine/dataLoader.js';
import { gameState, VIEWS } from '../engine/gameState.js';
import { getTitle } from '../engine/scoring.js';
import { sound } from '../engine/sound.js';
import { showToast } from '../engine/app.js';

let loadedCountriesCache = [];

function getClampedTransform(zoom) {
  if (!zoom) return { transform: 'translate(0%, 0%) scale(1)', invScale: 1 };
  const s = zoom.scale || 2.6;
  const rawTx = 50 - zoom.x * s;
  const rawTy = 50 - zoom.y * s;
  const minT = 100 - 100 * s;
  const tx = Math.max(minT, Math.min(0, rawTx));
  const ty = Math.max(minT, Math.min(0, rawTy));
  return {
    transform: `translate(${tx}%, ${ty}%) scale(${s})`,
    invScale: 1 / s,
  };
}

export async function renderWorldMapView(root, state) {
  const isZoomed = state.view === VIEWS.COUNTRY;
  const selectedContinent = isZoomed
    ? state.continents.find((c) => c.id === state.selectedContinentId)
    : null;

  const clearedCount = state.save.clearedCountries.length;
  const title = getTitle(clearedCount);
  const { transform, invScale } = getClampedTransform(selectedContinent?.zoom);

  const existingStage = root.querySelector('.world-stage');
  if (!existingStage) {
    root.innerHTML = `
      <div class="world-stage">
        <div class="world-map-viewport">
          <div id="world-map-transform" class="world-map-transform" style="transform: ${transform}; --inv-scale: ${invScale};">
            <img src="./assets/bg/world_satellite.webp" alt="전세계 위성 지도" class="world-satellite-img" />
            <div class="world-grid-overlay"></div>
            <div id="world-pins-layer" class="world-pins-layer"></div>
          </div>
        </div>

        <header class="world-top-hud glass-card">
          <div class="brand-group" id="world-hud-left"></div>
          <div class="hud-actions">
            <div class="stat-pill">
              <span class="stat-label">달성 도장</span>
              <strong class="stat-val" id="world-stamp-count">${clearedCount} / 18</strong>
            </div>
            <div class="stat-pill">
              <span class="stat-label">누적 최고</span>
              <strong class="stat-val" id="world-best-score">${state.save.totalBestScore}점</strong>
            </div>
            <div class="stat-pill title-pill">
              <span class="stat-label">칭호</span>
              <strong class="stat-val" id="world-title-text">${title}</strong>
            </div>
            <button id="btn-summary" class="btn btn-secondary">기록 카드</button>
            <button id="btn-mute" class="btn btn-icon" title="효과음">${sound.muted ? '🔇' : '🔊'}</button>
          </div>
        </header>

        <div id="world-bottom-dock" class="world-bottom-dock"></div>
      </div>
    `;

    root.querySelector('#btn-summary').addEventListener('click', () => {
      sound.playClick();
      gameState.goToSummary();
    });

    root.querySelector('#btn-mute').addEventListener('click', (e) => {
      sound.toggleMute();
      e.currentTarget.textContent = sound.muted ? '🔇' : '🔊';
    });
  } else {
    const tfEl = root.querySelector('#world-map-transform');
    if (tfEl) {
      tfEl.style.transform = transform;
      tfEl.style.setProperty('--inv-scale', String(invScale));
    }
    const stampEl = root.querySelector('#world-stamp-count');
    const bestEl = root.querySelector('#world-best-score');
    const titleEl = root.querySelector('#world-title-text');
    if (stampEl) stampEl.textContent = `${clearedCount} / 18`;
    if (bestEl) bestEl.textContent = `${state.save.totalBestScore}점`;
    if (titleEl) titleEl.textContent = title;
  }

  const hudLeft = root.querySelector('#world-hud-left');
  const pinsLayer = root.querySelector('#world-pins-layer');
  const bottomDock = root.querySelector('#world-bottom-dock');

  if (!isZoomed || !selectedContinent) {
    hudLeft.innerHTML = `
      <span class="brand-badge">INTERPOL SATELLITE</span>
      <h1 class="brand-title">월드 파일 18: 5단서 추리 투어</h1>
    `;

    pinsLayer.innerHTML = state.continents
      .map((c) => {
        const solved = c.countries.filter((id) => state.save.clearedCountries.includes(id)).length;
        return `
          <button
            class="world-pin continent-pin ${c.available ? 'is-available' : 'is-locked'}"
            style="left: ${c.worldPos.x}%; top: ${c.worldPos.y}%;"
            data-continent="${c.id}"
          >
            <span class="pin-pulse"></span>
            <span class="pin-core">${c.emoji}</span>
            <span class="pin-label-box">
              <strong>${c.name}</strong>
              <small>${c.available ? `도장 ${solved}/3 · 줌인` : '🔒 2단계 예정'}</small>
            </span>
          </button>
        `;
      })
      .join('');

    bottomDock.innerHTML = `
      <div class="world-guide-banner glass-card">
        <span>🌍 지도 위 <strong>아시아</strong> 대륙 핀을 클릭해 위성 지도로 줌인하세요! (1단계: 대한민국·중국·일본 오픈)</span>
      </div>
    `;

    pinsLayer.querySelectorAll('.continent-pin').forEach((btn) => {
      btn.addEventListener('click', () => {
        const cid = btn.dataset.continent;
        const target = state.continents.find((c) => c.id === cid);
        if (!target) return;
        if (!target.available) {
          sound.playWrong();
          showToast(`${target.name} 대륙은 2단계 확장 업데이트에서 열립니다!`);
          return;
        }
        sound.playZoomIn();
        gameState.goToCountrySelect(cid);
      });
    });
    return;
  }

  // 줌인 상태 (대륙 -> 3개국 핀 + 하단 사건 브리핑 독)
  hudLeft.innerHTML = `
    <button id="btn-zoom-out" class="btn btn-secondary">← 세계 지도로 줌아웃</button>
    <h1 class="brand-title">${selectedContinent.emoji} ${selectedContinent.name} 지역 위성 관제</h1>
  `;
  hudLeft.querySelector('#btn-zoom-out').addEventListener('click', () => {
    sound.playZoomOut();
    gameState.goToContinents();
  });

  try {
    const countries = await Promise.all(selectedContinent.countries.map((id) => loadCountry(id)));
    loadedCountriesCache = countries;
    preloadImages(
      countries.flatMap((c) => [
        c.heroImage,
        c.mapImage,
        ...c.quizzes.map((q) => q.poiImage).filter(Boolean),
      ])
    );

    if (gameState.state.view !== VIEWS.COUNTRY) return;

    pinsLayer.innerHTML = countries
      .map((country) => {
        const caseMeta = state.caseTypes[country.caseType] || {};
        const isCleared = state.save.clearedCountries.includes(country.id);
        return `
          <button
            class="world-pin country-pin ${isCleared ? 'is-cleared' : ''}"
            style="left: ${country.worldPos.x}%; top: ${country.worldPos.y}%;"
            data-country-id="${country.id}"
          >
            <span class="pin-pulse"></span>
            <span class="pin-core">${caseMeta.icon || '📍'}</span>
            <span class="pin-label-box">
              <strong>${country.country}</strong>
              <small>${isCleared ? '✓ 해결 완료' : caseMeta.label || '사건 발생'}</small>
            </span>
          </button>
        `;
      })
      .join('');

    bottomDock.innerHTML = `
      <div class="country-dock-grid">
        ${countries
          .map((country) => {
            const caseMeta = state.caseTypes[country.caseType] || {};
            const isCleared = state.save.clearedCountries.includes(country.id);
            const bestScore = state.save.countryBestScores[country.id] || 0;
            return `
              <div class="country-dock-card glass-card">
                <img src="${caseMeta.propImage || ''}" alt="${country.country}" class="dock-thumb" />
                <div class="dock-info">
                  <div class="dock-top-row">
                    <strong>${country.country}</strong>
                    <span class="dock-badge ${isCleared ? 'cleared' : ''}">
                      ${isCleared ? `✓ ${bestScore}점` : caseMeta.label || ''}
                    </span>
                  </div>
                  <p class="dock-prompt">${country.prompt}</p>
                </div>
                <button class="btn btn-primary btn-sm dock-go-btn" data-country-id="${country.id}">
                  ${isCleared ? '재도전' : '출동 →'}
                </button>
              </div>
            `;
          })
          .join('')}
      </div>
    `;

    const enterCountry = (countryId) => {
      const target = loadedCountriesCache.find((c) => c.id === countryId);
      if (!target) return;
      sound.playClick();
      gameState.startCase(target);
    };

    pinsLayer.querySelectorAll('.country-pin').forEach((btn) => {
      btn.addEventListener('click', () => enterCountry(btn.dataset.countryId));
    });
    bottomDock.querySelectorAll('.dock-go-btn').forEach((btn) => {
      btn.addEventListener('click', () => enterCountry(btn.dataset.countryId));
    });
  } catch (err) {
    showToast(`국가 데이터 로드 오류: ${err.message}`);
  }
}
