import { gameState } from '../engine/gameState.js';
import { getTitle } from '../engine/scoring.js';
import { sound } from '../engine/sound.js';
import { showToast } from '../engine/app.js';

export function renderContinentView(root, state) {
  const { continents, save } = state;
  const clearedCount = save.clearedCountries.length;
  const title = getTitle(clearedCount);

  root.innerHTML = `
    <header class="top-bar glass-card">
      <div class="brand-group">
        <span class="brand-badge">INTERPOL ARCHIVE</span>
        <h1 class="brand-title">월드 파일 18: 5단서 추리 투어</h1>
      </div>
      <div class="hud-actions">
        <div class="stat-pill">
          <span class="stat-label">달성 도장</span>
          <strong class="stat-val">${clearedCount} / 18</strong>
        </div>
        <div class="stat-pill">
          <span class="stat-label">누적 최고</span>
          <strong class="stat-val">${save.totalBestScore}점</strong>
        </div>
        <div class="stat-pill title-pill">
          <span class="stat-label">칭호</span>
          <strong class="stat-val">${title}</strong>
        </div>
        <button id="btn-summary" class="btn btn-secondary">기록 카드 보기</button>
        <button id="btn-mute" class="btn btn-icon" title="효과음 켜기/끄기">${sound.muted ? '🔇' : '🔊'}</button>
      </div>
    </header>

    <main class="continent-main">
      <div class="section-intro glass-card">
        <h2>수사할 대륙을 선택하세요</h2>
        <p>각 나라에서 5개 영역의 단서를 모아 진짜 범인·유물·은신처를 추리하세요. (1단계: 아시아 3개국 오픈)</p>
      </div>

      <section class="continent-grid">
        ${continents
          .map((c) => {
            const solvedInContinent = c.countries.filter((id) => save.clearedCountries.includes(id)).length;
            const lockedClass = c.available ? '' : 'is-locked';
            return `
              <button class="continent-card glass-card ${lockedClass}" data-continent="${c.id}">
                <div class="continent-top">
                  <span class="continent-emoji">${c.emoji}</span>
                  <span class="continent-stamp-badge ${solvedInContinent === 3 ? 'all-clear' : ''}">
                    도장 ${solvedInContinent} / 3
                  </span>
                </div>
                <h3 class="continent-name">${c.name}</h3>
                <p class="continent-sub">${c.subtitle}</p>
                <span class="continent-cta">${c.available ? '사건 파일 열기 →' : '🔒 2단계 확장 예정'}</span>
              </button>
            `;
          })
          .join('')}
      </section>
    </main>
  `;

  root.querySelector('#btn-summary').addEventListener('click', () => {
    sound.playClick();
    gameState.goToSummary();
  });

  root.querySelector('#btn-mute').addEventListener('click', () => {
    sound.toggleMute();
    renderContinentView(root, gameState.state);
  });

  root.querySelectorAll('.continent-card').forEach((btn) => {
    btn.addEventListener('click', () => {
      const cid = btn.dataset.continent;
      const target = continents.find((c) => c.id === cid);
      if (!target) return;
      if (!target.available) {
        sound.playWrong();
        showToast(`${target.name} 대륙은 2단계 확장 업데이트에서 열립니다!`);
        return;
      }
      sound.playClick();
      gameState.goToCountrySelect(cid);
    });
  });
}
