import { loadCountry } from '../engine/dataLoader.js';
import { gameState } from '../engine/gameState.js';
import { getExplorerTitle } from '../engine/scoring.js';
import { sound } from '../engine/sound.js';

let selectedContinentFilter = 'all';

export async function renderPassportView(root, state) {
  const continents = state.continents || [];
  const allCountryIds = continents.flatMap((c) => c.countries);

  let countries = [];
  try {
    countries = await Promise.all(allCountryIds.map((id) => loadCountry(id)));
  } catch (err) {
    root.innerHTML = `<div class="glass-card error-card"><p>여권 데이터를 불러올 수 없습니다: ${err.message}</p></div>`;
    return;
  }

  const foundCount = state.save.foundTreasures.length;
  const clearedCities = state.save.clearedCities.length;
  const title = getExplorerTitle(foundCount);
  const lastLoc = state.save.lastLocation;
  const savedAtText = state.save.lastSavedAt
    ? (() => {
        const d = new Date(state.save.lastSavedAt);
        const mm = String(d.getMonth() + 1).padStart(2, '0');
        const dd = String(d.getDate()).padStart(2, '0');
        const hh = String(d.getHours()).padStart(2, '0');
        const mi = String(d.getMinutes()).padStart(2, '0');
        return `💾 태블릿 자동 저장됨 (${mm}/${dd} ${hh}:${mi})`;
      })()
    : '';

  const filteredCountries =
    selectedContinentFilter === 'all'
      ? countries
      : countries.filter((c) => c.continent === selectedContinentFilter);

  root.innerHTML = `
    <div class="passport-stage">
      <header class="top-bar glass-card">
        <div class="brand-group">
          <button id="btn-passport-back" class="btn btn-secondary btn-sm">← 세계 지도로</button>
          <h1 class="brand-title">🛂 세계 보물 여권</h1>
        </div>
        <div class="hud-actions">
          ${savedAtText ? `<div class="stat-pill"><span class="stat-val">${savedAtText}</span></div>` : ''}
          ${lastLoc ? `<button id="btn-passport-resume" class="btn btn-accent btn-sm">▶ 이어하기</button>` : ''}
          <div class="stat-pill"><span class="stat-label">칭호</span><strong class="stat-val">${title}</strong></div>
          <div class="stat-pill"><span class="stat-label">수집 보물</span><strong class="stat-val">${foundCount} / 216</strong></div>
          <div class="stat-pill"><span class="stat-label">최고 콤보</span><strong class="stat-val">${state.save.maxCombo}연속</strong></div>
          ${clearedCities >= 72 ? `<button id="btn-show-final-grade" class="btn btn-accent btn-sm">🏆 최종 등급 보기</button>` : ''}
          <button id="btn-reset-records" class="btn btn-danger btn-sm">기록 초기화</button>
        </div>
      </header>

      <div class="filter-pills passport-continent-tabs">
        <button class="filter-pill ${selectedContinentFilter === 'all' ? 'active' : ''}" data-filter="all">전체 (18개국)</button>
        ${continents
          .map(
            (cont) => `
          <button class="filter-pill ${selectedContinentFilter === cont.id ? 'active' : ''}" data-filter="${cont.id}">
            ${cont.emoji} ${cont.name}
          </button>
        `
          )
          .join('')}
      </div>

      <section class="passport-countries-grid">
        ${filteredCountries
          .map((c) => {
            const isCountryCleared = state.save.clearedCountries.includes(c.id);
            const cCleared = c.cities.filter((ct) =>
              state.save.clearedCities.includes(`${c.id}:${ct.id}`)
            ).length;
            const cTreasures = c.cities.reduce(
              (acc, ct) =>
                acc + ct.treasures.filter((tr) => state.save.foundTreasures.includes(tr.id)).length,
              0
            );
            return `
              <div class="passport-country-card glass-card ${isCountryCleared ? 'is-cleared' : ''}">
                <div class="pc-head">
                  <img src="${c.flagImage}" alt="${c.country} 국기" class="inline-flag-img" />
                  <div>
                    <h3>${c.country}</h3>
                    <small>도시 ${cCleared}/4 · 보물 ${cTreasures}/12</small>
                  </div>
                  <span class="pc-stamp">${isCountryCleared ? '★ 정복' : '탐험 중'}</span>
                </div>
                <div class="pc-cities">
                  ${c.cities
                    .map((ct) => {
                      const key = `${c.id}:${ct.id}`;
                      const rank = state.save.cityBestRanks[key];
                      const flag = state.save.goldenFlagCities.includes(key);
                      return `
                        <div class="pc-city-chip ${rank ? 'done' : ''}">
                          <span>${ct.name}</span>
                          <strong>${rank ? `${rank}${flag ? '🚩' : ''}` : '🔒'}</strong>
                        </div>
                      `;
                    })
                    .join('')}
                </div>
              </div>
            `;
          })
          .join('')}
      </section>

      <section class="passport-collection glass-card">
        <div class="collection-header">
          <h2>💎 수집한 보물 도감 (${foundCount} / 216)</h2>
        </div>

        <div class="treasure-dex-grid">
          ${filteredCountries
            .flatMap((c) =>
              c.cities.flatMap((ct) =>
                ct.treasures.map((tr) => {
                  const found = state.save.foundTreasures.includes(tr.id);
                  return `
                    <div class="dex-card ${found ? 'is-found' : 'is-locked'}">
                      <div class="dex-thumb-wrap">
                        ${
                          found
                            ? `<img src="${tr.photoImage}" alt="${tr.name}" />`
                            : `<div class="dex-locked-placeholder">?</div>`
                        }
                        <span class="dex-city-tag">${c.country} · ${ct.name}</span>
                      </div>
                      <div class="dex-body">
                        <strong>${found ? tr.name : '미발견 보물'}</strong>
                        <small>${tr.type}</small>
                        <p>${found ? tr.quiz.explanation : '도시 거리뷰에서 보물을 찾아 퀴즈를 풀어보세요!'}</p>
                      </div>
                    </div>
                  `;
                })
              )
            )
            .join('')}
        </div>
      </section>
    </div>
  `;

  root.querySelector('#btn-passport-back').addEventListener('click', () => {
    sound.playClick();
    gameState.goToContinents();
  });

  root.querySelector('#btn-passport-resume')?.addEventListener('click', () => {
    sound.playClick();
    gameState.resumeLastSession();
  });

  root.querySelector('#btn-show-final-grade')?.addEventListener('click', () => {
    gameState.openWorldFinalGradePopup();
  });

  root.querySelector('#btn-reset-records').addEventListener('click', () => {
    if (confirm('수집한 보물과 도시 정복 기록을 모두 초기화할까요?')) {
      gameState.resetAllRecords();
    }
  });

  root.querySelectorAll('.filter-pill').forEach((btn) => {
    btn.addEventListener('click', () => {
      sound.playClick();
      selectedContinentFilter = btn.dataset.filter;
      renderPassportView(root, gameState.state);
    });
  });
}
