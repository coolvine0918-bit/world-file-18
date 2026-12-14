import { gameState } from '../engine/gameState.js';
import { getTitle } from '../engine/scoring.js';
import { sound } from '../engine/sound.js';

export function renderCaseResultView(root, state) {
  const res = state.lastResult;
  if (!res) {
    gameState.goToContinents();
    return;
  }

  const { countryData, timedOut, chosenIndex, elapsedSeconds, cluesUnlockedCount, breakdown } = res;
  const caseMeta = state.caseTypes[countryData.caseType] || {};
  const continent = state.continents.find((c) => c.id === countryData.continent);
  const countryIds = continent?.countries || [];
  const currentIdx = countryIds.indexOf(countryData.id);
  const nextCountryId = currentIdx >= 0 && currentIdx + 1 < countryIds.length ? countryIds[currentIdx + 1] : null;

  const chosenText =
    chosenIndex !== null && chosenIndex !== undefined ? countryData.options[chosenIndex] : '지목 없음';
  const correctText = countryData.options[countryData.answerIndex];

  root.innerHTML = `
    <main class="result-main">
      <section class="result-card glass-card ${breakdown.success ? 'is-victory' : 'is-defeat'}">
        <div class="result-top">
          <div>
            <span class="mission-banner-tag ${breakdown.success ? 'is-pass' : 'is-fail'}">
              ${breakdown.success ? 'MISSION PASSED' : 'CASE FAILED'}
            </span>
            <span class="case-type-tag">${caseMeta.icon || ''} ${countryData.country} · ${caseMeta.label || ''}</span>
            <h2 class="result-heading">
              ${
                breakdown.success
                  ? '사건 해결! 완벽한 현장 검거였습니다'
                  : timedOut
                    ? '시간 초과! 포위망 밖으로 도주했습니다'
                    : '추리 실패! 엉뚱한 거점에 돌입했습니다'
              }
            </h2>
          </div>
          <div class="stamp-badge ${breakdown.success ? 'stamp-animate' : 'stamp-fail'}">
            ${breakdown.success ? '해결 완료' : timedOut ? '시간 초과' : '수사 실패'}
          </div>
        </div>

        <div class="result-narrative">
          <p class="epilogue-line">
            ${
              breakdown.success
                ? countryData.epilogue
                : `선택: <strong>${chosenText}</strong> / 실제 정답: <strong>${correctText}</strong>`
            }
          </p>
          <div class="learning-box">
            <span class="learning-label">오늘의 사회 핵심</span>
            <p>${countryData.learningPoint}</p>
          </div>
        </div>

        <div class="score-breakdown">
          <div class="score-row">
            <span>퀴즈 기본 점수 (단서 ${cluesUnlockedCount}/5 확보)</span>
            <strong>+${breakdown.quizTotal}점</strong>
          </div>
          <div class="score-row">
            <span>사건 해결 보너스</span>
            <strong>+${breakdown.solveBonus}점</strong>
          </div>
          <div class="score-row">
            <span>무결점 수사 보너스 (5문항 1차 정답)</span>
            <strong>+${breakdown.perfectBonus}점</strong>
          </div>
          <div class="score-row">
            <span>스피드 깃발 (${elapsedSeconds}초 소요)</span>
            <strong>+${breakdown.speedBonus}점</strong>
          </div>
          <div class="score-row">
            <span>연속 불꽃 콤보 (현재 ${state.save.currentStreak}연속)</span>
            <strong>+${breakdown.streakBonus}점</strong>
          </div>
          <div class="score-row total-row">
            <span>이번 사건 총점</span>
            <strong>${breakdown.totalScore}점</strong>
          </div>
        </div>

        <div class="result-actions">
          <button id="btn-retry-case" class="btn btn-secondary">다시 도전</button>
          ${nextCountryId ? `<button id="btn-next-country" class="btn btn-primary">다음 국가 수사 →</button>` : ''}
          <button id="btn-to-countries" class="btn btn-secondary">${continent?.name || '대륙'} 목록</button>
          <button id="btn-to-summary" class="btn btn-accent">종합 기록 카드</button>
        </div>
      </section>
    </main>
  `;

  root.querySelector('#btn-retry-case').addEventListener('click', () => {
    sound.playClick();
    gameState.startCase(countryData);
  });

  if (nextCountryId) {
    root.querySelector('#btn-next-country').addEventListener('click', async () => {
      sound.playClick();
      const { loadCountry } = await import('../engine/dataLoader.js');
      const nextData = await loadCountry(nextCountryId);
      gameState.startCase(nextData);
    });
  }

  root.querySelector('#btn-to-countries').addEventListener('click', () => {
    sound.playClick();
    gameState.goToCountrySelect(countryData.continent);
  });

  root.querySelector('#btn-to-summary').addEventListener('click', () => {
    sound.playClick();
    gameState.goToSummary();
  });
}

export function renderSummaryView(root, state) {
  const { save, sessionScore, continents } = state;
  const clearedCount = save.clearedCountries.length;
  const title = getTitle(clearedCount);

  root.innerHTML = `
    <header class="top-bar glass-card">
      <div class="brand-group">
        <button id="btn-back-home" class="btn btn-secondary">← 대륙 선택</button>
        <h1 class="brand-title">수사 종합 기록 카드</h1>
      </div>
      <div class="hud-actions">
        <button id="btn-reset-save" class="btn btn-danger-ghost btn-sm">교사용 기록 초기화</button>
      </div>
    </header>

    <main class="summary-main">
      <section class="summary-card glass-card">
        <div class="summary-hero">
          <div class="summary-title-badge">${title}</div>
          <h2>월드 파일 18 수사 보고서</h2>
          <p>수업 마무리 시 이 화면을 캡처해 제출하세요.</p>
        </div>

        <div class="summary-stats-grid">
          <div class="summary-stat">
            <span>이번 세션 총점</span>
            <strong>${sessionScore}점</strong>
          </div>
          <div class="summary-stat">
            <span>누적 최고 기록</span>
            <strong>${save.totalBestScore}점</strong>
          </div>
          <div class="summary-stat">
            <span>최대 연속 불꽃</span>
            <strong>🔥 ${save.maxStreak}연속</strong>
          </div>
          <div class="summary-stat">
            <span>달성 도장 수</span>
            <strong>${clearedCount} / 18</strong>
          </div>
        </div>

        <div class="stamp-board">
          <h3>대륙별 해결 도장 현황</h3>
          <div class="stamp-continent-list">
            ${continents
              .map((c) => {
                const count = c.countries.filter((id) => save.clearedCountries.includes(id)).length;
                return `
                  <div class="stamp-continent-row ${c.available ? '' : 'is-locked'}">
                    <span>${c.emoji} ${c.name}</span>
                    <strong>${c.available ? `${count} / 3 해결` : '2단계 예정'}</strong>
                  </div>
                `;
              })
              .join('')}
          </div>
        </div>
      </section>
    </main>
  `;

  root.querySelector('#btn-back-home').addEventListener('click', () => {
    sound.playClick();
    gameState.goToContinents();
  });

  root.querySelector('#btn-reset-save').addEventListener('click', () => {
    if (window.confirm('이 태블릿에 저장된 모든 도장과 최고 기록을 초기화할까요?')) {
      gameState.resetAllRecords();
    }
  });
}
