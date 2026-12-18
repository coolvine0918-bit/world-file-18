import { gameState } from '../engine/gameState.js';

export function renderCelebrationPopup(modalRoot, state) {
  const popup = state.pendingPopup;
  if (!popup) return;

  if (popup.type === 'COUNTRY_CLEAR') {
    const d = popup.data;
    const rankClass = d.rank === 'S+' ? 's-plus' : d.rank.toLowerCase();

    modalRoot.innerHTML = `
      <div class="modal-backdrop celebration-backdrop">
        <div class="modal-card glass-card celebration-modal">
          <div class="celebration-confetti">🎉 🌏 🎉</div>
          <span class="domain-badge"><img src="${d.country.flagImage}" alt="${d.country.country} 국기" class="inline-flag-img sm" /> ${d.country.country} 4개 도시 정복 완료!</span>
          <h2 class="celebration-title">${d.country.country} 탐험 마스터!</h2>

          <div class="final-grade-medal grade-${rankClass}">
            <span class="medal-caption">국가 등급</span>
            <strong class="medal-letter">${d.rank}</strong>
            <span class="medal-score">총 ${d.totalScore.toLocaleString()}점</span>
          </div>

          <div class="rival-verdict-banner ${d.wonRival ? 'won' : 'lost'}">
            ${
              d.wonRival
                ? `🏆 라이벌 부영 격파! (나 ${d.totalScore.toLocaleString()}점 vs 부영 ${d.rivalScore.toLocaleString()}점)`
                : `⚡ 부영 ${d.rivalScore.toLocaleString()}점! 다음 나라에서 설욕하자!`
            }
          </div>

          <div class="celebration-cities-row">
            ${d.citySummaries
              .map(
                (cs) => `
              <div class="celeb-city-pill">
                <span>${cs.name}</span>
                <strong>${cs.rank}${cs.goldenFlag ? '🚩' : ''} · ${cs.score}점</strong>
              </div>
            `
              )
              .join('')}
          </div>

          <div class="modal-footer celebration-actions">
            <button id="btn-celeb-to-continent" class="btn btn-primary btn-lg">대륙 지도로 이동 →</button>
            <button id="btn-celeb-close" class="btn btn-secondary">나라 지도 보기</button>
          </div>
        </div>
      </div>
    `;

    modalRoot.querySelector('#btn-celeb-to-continent').addEventListener('click', () => {
      const continentId = d.country.continent || 'asia';
      gameState.dismissPopup();
      gameState.goToCountrySelect(continentId);
    });
    modalRoot.querySelector('#btn-celeb-close').addEventListener('click', () => {
      gameState.dismissPopup();
    });
    return;
  }

  if (popup.type === 'CONTINENT_CLEAR') {
    const d = popup.data;
    const rankClass = d.rank === 'S+' ? 's-plus' : d.rank.toLowerCase();

    modalRoot.innerHTML = `
      <div class="modal-backdrop celebration-backdrop">
        <div class="modal-card glass-card celebration-modal">
          <div class="celebration-confetti">🏆 ${d.continent.emoji} 🏆</div>
          <span class="domain-badge">${d.continent.name} 3개국 · 12개 도시 정복 완료!</span>
          <h2 class="celebration-title">${d.continent.name} 대륙 정복!</h2>

          <div class="final-grade-medal grade-${rankClass}">
            <span class="medal-caption">대륙 등급</span>
            <strong class="medal-letter">${d.rank}</strong>
            <span class="medal-score">총 ${d.totalScore.toLocaleString()}점</span>
          </div>

          <div class="asia-stats-grid">
            <div class="asia-stat-box">
              <span>정복 국가</span>
              <strong>3 / 3</strong>
            </div>
            <div class="asia-stat-box">
              <span>최초 정복 깃발</span>
              <strong>🚩 ${d.goldenFlagCount} / 12</strong>
            </div>
          </div>

          <div class="modal-footer celebration-actions">
            <button id="btn-celeb-to-world" class="btn btn-primary btn-lg">세계 지도로 이동 →</button>
            <button id="btn-celeb-close" class="btn btn-secondary">계속 보기</button>
          </div>
        </div>
      </div>
    `;

    modalRoot.querySelector('#btn-celeb-to-world').addEventListener('click', () => {
      gameState.dismissPopup();
      gameState.goToContinents();
    });
    modalRoot.querySelector('#btn-celeb-close').addEventListener('click', () => {
      gameState.dismissPopup();
    });
    return;
  }

  if (popup.type === 'WORLD_ALL_CLEAR' || popup.type === 'ASIA_ALL_CLEAR') {
    const d = popup.data;
    const rankClass = d.rank === 'S+' ? 's-plus' : d.rank.toLowerCase();

    modalRoot.innerHTML = `
      <div class="modal-backdrop celebration-backdrop">
        <div class="modal-card glass-card celebration-modal asia-grand-modal">
          <div class="celebration-confetti">🏆 ✨ 🌏 ✨ 🏆</div>
          <span class="domain-badge">전세계 6대륙 올클리어 인증서</span>
          <h2 class="celebration-title">세계 보물 전체 정복 달성!</h2>
          <p class="celebration-subtitle">칭호: <strong>${d.title}</strong></p>

          <div class="final-grade-medal grand grade-${rankClass}">
            <span class="medal-caption">최종 등급</span>
            <strong class="medal-letter">${d.rank}</strong>
            <span class="medal-score">총 ${d.totalScore.toLocaleString()}점</span>
          </div>

          <div class="asia-stats-grid">
            <div class="asia-stat-box">
              <span>정복 도시</span>
              <strong>${d.clearedCities} / 72</strong>
            </div>
            <div class="asia-stat-box">
              <span>수집 보물</span>
              <strong>${d.foundTreasures} / 216</strong>
            </div>
            <div class="asia-stat-box">
              <span>최초 정복 깃발</span>
              <strong>🚩 ${d.goldenFlags} / 72</strong>
            </div>
            <div class="asia-stat-box">
              <span>최고 콤보</span>
              <strong>${d.maxCombo}연속</strong>
            </div>
          </div>

          <div class="modal-footer celebration-actions">
            <button id="btn-celeb-passport" class="btn btn-primary btn-lg">보물 여권 보기</button>
            <button id="btn-celeb-close" class="btn btn-secondary">닫기</button>
          </div>
        </div>
      </div>
    `;

    modalRoot.querySelector('#btn-celeb-passport').addEventListener('click', () => {
      gameState.dismissPopup();
      gameState.goToPassport();
    });
    modalRoot.querySelector('#btn-celeb-close').addEventListener('click', () => {
      gameState.dismissPopup();
    });
  }
}
