import { loadCountry, preloadImages } from '../engine/dataLoader.js';
import { gameState } from '../engine/gameState.js';
import { sound } from '../engine/sound.js';
import { showToast } from '../engine/app.js';

export async function renderCountryView(root, state) {
  const continent = state.continents.find((c) => c.id === state.selectedContinentId);
  if (!continent) {
    gameState.goToContinents();
    return;
  }

  root.innerHTML = `
    <header class="top-bar glass-card">
      <div class="brand-group">
        <button id="btn-back-continent" class="btn btn-secondary">← 대륙 선택</button>
        <h1 class="brand-title">${continent.emoji} ${continent.name} 사건 파일</h1>
      </div>
      <div class="hud-actions">
        <div class="stat-pill">
          <span class="stat-label">연속 불꽃</span>
          <strong class="stat-val">🔥 ${state.save.currentStreak}</strong>
        </div>
        <button id="btn-mute" class="btn btn-icon" title="효과음 켜기/끄기">${sound.muted ? '🔇' : '🔊'}</button>
      </div>
    </header>
    <main class="country-main">
      <div class="loading-inline glass-card">사건 파일을 불러오는 중...</div>
    </main>
  `;

  root.querySelector('#btn-back-continent').addEventListener('click', () => {
    sound.playClick();
    gameState.goToContinents();
  });

  root.querySelector('#btn-mute').addEventListener('click', () => {
    sound.toggleMute();
    renderCountryView(root, gameState.state);
  });

  try {
    const countries = await Promise.all(continent.countries.map((id) => loadCountry(id)));
    // 진입 예정 국가 3장의 배경 이미지와 위성 지도를 미리 불러옵니다.
    preloadImages(countries.flatMap((c) => [c.heroImage, c.mapImage]));

    const mainEl = root.querySelector('.country-main');
    if (!mainEl) return;

    mainEl.innerHTML = `
      <div class="section-intro glass-card">
        <h2>수사할 국가를 선택하세요 (제한 시간 120초)</h2>
        <p>실사 위성 지도를 직접 탐험해 5개 거점 단서를 모으고, 4개 용의 거점 중 진짜를 찾아 돌입하세요.</p>
      </div>
      <section class="country-grid">
        ${countries
          .map((country) => {
            const caseMeta = state.caseTypes[country.caseType] || {};
            const isCleared = state.save.clearedCountries.includes(country.id);
            const bestScore = state.save.countryBestScores[country.id] || 0;
            return `
              <article class="country-card glass-card ${caseMeta.themeClass || ''}">
                <div class="country-prop-wrap">
                  <img src="${caseMeta.propImage || ''}" alt="${caseMeta.label || ''}" class="country-prop-img" />
                  <span class="case-type-badge">${caseMeta.icon || ''} ${caseMeta.label || ''}</span>
                  ${isCleared ? '<span class="cleared-stamp-mini">해결 도장 ✓</span>' : ''}
                </div>
                <div class="country-card-body">
                  <h3>${country.country}</h3>
                  <p class="country-prompt">${country.prompt}</p>
                  <div class="country-meta-row">
                    <span>최고 기록: <strong>${bestScore}점</strong></span>
                    <span>5영역 · 4후보</span>
                  </div>
                  <button class="btn btn-primary btn-enter-case" data-country-id="${country.id}">
                    ${isCleared ? '재도전하기' : '수사 시작 →'}
                  </button>
                </div>
              </article>
            `;
          })
          .join('')}
      </section>
    `;

    mainEl.querySelectorAll('.btn-enter-case').forEach((btn) => {
      btn.addEventListener('click', () => {
        const target = countries.find((c) => c.id === btn.dataset.countryId);
        if (!target) return;
        sound.playClick();
        gameState.startCase(target);
      });
    });
  } catch (err) {
    showToast(`국가 데이터 로드 오류: ${err.message}`);
  }
}
