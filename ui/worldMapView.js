import { loadCountry, preloadImages } from '../engine/dataLoader.js';
import { gameState, VIEWS } from '../engine/gameState.js';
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
  const isZoomed = state.view === VIEWS.COUNTRY_SELECT;
  const selectedContinent = isZoomed
    ? state.continents.find((c) => c.id === state.selectedContinentId)
    : null;

  const foundTreasures = state.save.foundTreasures.length;
  const { transform, invScale } = getClampedTransform(selectedContinent?.zoom);
  const lastLoc = state.save.lastLocation;
  const resumeLabel = lastLoc
    ? `▶ 이어하기 (${lastLoc.countryName}${lastLoc.cityName ? ' · ' + lastLoc.cityName : ''})`
    : '';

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
            <button id="btn-student-name" class="btn btn-secondary btn-sm" title="학생 이름 변경">👤 ${state.save.studentName || '이름 입력'}</button>
            <button id="btn-resume-session" class="btn btn-accent btn-sm" style="display: ${lastLoc ? 'inline-flex' : 'none'};">${resumeLabel}</button>
            <div class="stat-pill">
              <span class="stat-label">보물</span>
              <strong class="stat-val" id="world-treasure-count">${foundTreasures} / 216</strong>
            </div>
            <button id="btn-passport" class="btn btn-secondary">보물 여권</button>
            <button id="btn-mute" class="btn btn-icon" title="효과음">${sound.muted ? '🔇' : '🔊'}</button>
          </div>
        </header>

        <div id="world-bottom-dock" class="world-bottom-dock"></div>
      </div>
    `;

    root.querySelector('#btn-student-name').addEventListener('click', () => {
      gameState.openNameModal();
    });

    root.querySelector('#btn-resume-session').addEventListener('click', () => {
      sound.playClick();
      gameState.resumeLastSession();
    });

    root.querySelector('#btn-passport').addEventListener('click', () => {
      sound.playClick();
      gameState.goToPassport();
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
    const trEl = root.querySelector('#world-treasure-count');
    if (trEl) trEl.textContent = `${foundTreasures} / 216`;
    const nameBtn = root.querySelector('#btn-student-name');
    if (nameBtn) {
      nameBtn.textContent = `👤 ${state.save.studentName || '이름 입력'}`;
    }
    const resumeBtn = root.querySelector('#btn-resume-session');
    if (resumeBtn) {
      resumeBtn.style.display = lastLoc ? 'inline-flex' : 'none';
      resumeBtn.textContent = resumeLabel;
    }
    const muteBtn = root.querySelector('#btn-mute');
    if (muteBtn) {
      muteBtn.textContent = sound.muted ? '🔇' : '🔊';
    }
  }

  const hudLeft = root.querySelector('#world-hud-left');
  const pinsLayer = root.querySelector('#world-pins-layer');
  const bottomDock = root.querySelector('#world-bottom-dock');

  if (!isZoomed || !selectedContinent) {
    hudLeft.innerHTML = `
      <span class="brand-badge">세계 보물 탐험</span>
      <h1 class="brand-title">세계 도시 보물 탐험</h1>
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
              <small>${c.available ? `국가 도장 ${solved}/3 · 줌인` : '🔒 2단계 예정'}</small>
            </span>
          </button>
        `;
      })
      .join('');

    bottomDock.innerHTML = '';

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

  // 아시아 대륙 줌인 상태 -> 3개국 선택
  hudLeft.innerHTML = `
    <button id="btn-zoom-out" class="btn btn-secondary">← 세계 지도로 줌아웃</button>
    <h1 class="brand-title">${selectedContinent.emoji} ${selectedContinent.name} 지역 탐험 본부</h1>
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
        ...c.cities.map((ct) => ct.streetViewImage),
      ])
    );

    if (gameState.state.view !== VIEWS.COUNTRY_SELECT) return;

    pinsLayer.innerHTML = countries
      .map((country) => {
        const isCleared = state.save.clearedCountries.includes(country.id);
        const cityClearedCount = country.cities.filter((ct) =>
          state.save.clearedCities.includes(`${country.id}:${ct.id}`)
        ).length;
        return `
          <button
            class="world-pin country-pin ${isCleared ? 'is-cleared' : ''}"
            style="left: ${country.worldPos.x}%; top: ${country.worldPos.y}%;"
            data-country-id="${country.id}"
          >
            <span class="pin-pulse"></span>
            <span class="pin-core pin-flag-core"><img src="${country.flagImage}" alt="${country.country} 국기" class="pin-flag-img" /></span>
            <span class="pin-label-box">
              <strong>${country.country}</strong>
              <small>${isCleared ? '★ 국가 정복 완료' : `도시 ${cityClearedCount}/4 · 줌인`}</small>
            </span>
          </button>
        `;
      })
      .join('');

    bottomDock.innerHTML = `
      <div class="country-dock-grid">
        ${countries
          .map((country) => {
            const isCleared = state.save.clearedCountries.includes(country.id);
            const cityClearedCount = country.cities.filter((ct) =>
              state.save.clearedCities.includes(`${country.id}:${ct.id}`)
            ).length;
            const trFoundCount = country.cities.reduce(
              (acc, ct) =>
                acc +
                ct.treasures.filter((tr) => state.save.foundTreasures.includes(tr.id)).length,
              0
            );
            return `
              <div class="country-dock-card glass-card">
                <img src="${country.flagImage}" alt="${country.country} 국기" class="dock-flag-img" />
                <div class="dock-info">
                  <div class="dock-top-row">
                    <strong>${country.country}</strong>
                    <span class="dock-badge ${isCleared ? 'cleared' : ''}">
                      ${isCleared ? '★ 완료' : `도시 ${cityClearedCount}/4`}
                    </span>
                  </div>
                </div>
                <button class="btn btn-primary btn-sm dock-go-btn" data-country-id="${country.id}">
                  입장 →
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
      sound.playZoomIn();
      gameState.enterCountryMap(target);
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
