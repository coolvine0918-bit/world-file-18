export const RIVAL_DIFFICULTIES = {
  easy: { id: 'easy', label: '쉬움', intervalSec: 24 },
  normal: { id: 'normal', label: '보통', intervalSec: 15 },
  hard: { id: 'hard', label: '어려움', intervalSec: 9 },
};

export function getJetAvatarSvg(className = 'jet-avatar') {
  return `
    <svg class="${className}" viewBox="0 0 64 64" xmlns="http://www.w3.org/2000/svg" aria-label="라이벌 제트">
      <defs>
        <linearGradient id="jetBg" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stop-color="#1e293b"/>
          <stop offset="100%" stop-color="#0f172a"/>
        </linearGradient>
        <linearGradient id="jetHood" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stop-color="#f97316"/>
          <stop offset="100%" stop-color="#dc2626"/>
        </linearGradient>
        <linearGradient id="jetVisor" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0%" stop-color="#fde047"/>
          <stop offset="100%" stop-color="#fb923c"/>
        </linearGradient>
      </defs>
      <circle cx="32" cy="32" r="30" fill="url(#jetBg)" stroke="#f97316" stroke-width="3"/>
      <path d="M13 54c2-11 9-16 19-16s17 5 19 16" fill="url(#jetHood)"/>
      <path d="M16 30c0-10 7-17 16-17s16 7 16 17v4c0 6-6 11-16 11s-16-5-16-11v-4z" fill="#1e293b" stroke="#f97316" stroke-width="2"/>
      <path d="M19 26c4-2 9-3 13-3s9 1 13 3l-2 9c-3 2-7 3-11 3s-8-1-11-3l-2-9z" fill="url(#jetVisor)"/>
      <path d="M23 28h7l-2 4h-5zm11 0h7l-2 4h-5z" fill="#0f172a" opacity="0.85"/>
      <path d="M27 11l5-5 5 5" fill="none" stroke="#fde047" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"/>
    </svg>
  `.trim();
}

function shuffle(arr) {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

export class RivalEngine {
  constructor({
    cityIds,
    cityNames = {},
    difficulty = 'normal',
    isCityClearedByPlayer,
    onTick,
    onUpdate,
    onAction,
    onCityClaimed,
  }) {
    this.cityOrder = shuffle(cityIds);
    this.cityNames = cityNames;
    this.difficulty = RIVAL_DIFFICULTIES[difficulty] ? difficulty : 'normal';
    this.isCityClearedByPlayer = isCityClearedByPlayer || (() => false);
    this.onTick = onTick;
    this.onUpdate = onUpdate;
    this.onAction = onAction;
    this.onCityClaimed = onCityClaimed;

    this.cityIndex = 0;
    this.rivalCityProgress = {};
    this.cityIds = cityIds;
    cityIds.forEach((id) => {
      this.rivalCityProgress[id] = 0;
    });
    this.rivalClaimedCities = new Set();
    this.rivalTotalTreasures = 0;
    this.rivalScore = 0;
    this.elapsedInStep = 0;
    this.graceSecondsLeft = 0;
    this.stunSecondsLeft = 0;
    this.timerId = null;

    const firstCity = this.getCurrentCityName();
    this.statusText = firstCity
      ? `[${firstCity}] 빗장 해제 도전 중! 나보다 빠를 수 있을까?`
      : '제트가 다음 도전을 준비하고 있습니다.';
  }

  getCurrentCityId() {
    if (this.cityIndex >= this.cityOrder.length) return null;
    return this.cityOrder[this.cityIndex];
  }

  getCurrentCityName() {
    const id = this.getCurrentCityId();
    if (!id) return null;
    return this.cityNames[id] || id;
  }

  getIntervalSec() {
    return RIVAL_DIFFICULTIES[this.difficulty].intervalSec;
  }

  start() {
    this.stop();
    this.timerId = setInterval(() => this.secondTick(), 1000);
  }

  stop() {
    if (this.timerId !== null) {
      clearInterval(this.timerId);
      this.timerId = null;
    }
  }

  triggerReadingGrace(seconds = 3) {
    if (!this.getCurrentCityId()) return;
    this.graceSecondsLeft = Math.max(this.graceSecondsLeft, seconds);
    this.onTick?.(this.getSnapshot());
  }

  clearReadingGrace() {
    if (this.graceSecondsLeft === 0) return;
    this.graceSecondsLeft = 0;
    this.onTick?.(this.getSnapshot());
  }

  delayRival(seconds = 4, reasonText = '') {
    if (!this.getCurrentCityId()) return;
    const reduceFromElapsed = Math.min(this.elapsedInStep, seconds);
    this.elapsedInStep -= reduceFromElapsed;
    const leftover = seconds - reduceFromElapsed;
    if (leftover > 0) {
      this.stunSecondsLeft += leftover;
    }
    if (reasonText) {
      this.statusText = reasonText;
    }
    this.onTick?.(this.getSnapshot());
  }

  boostRival(seconds = 3, reasonText = '') {
    const currentId = this.getCurrentCityId();
    if (!currentId) return;
    this.graceSecondsLeft = 0;
    this.stunSecondsLeft = 0;
    this.elapsedInStep += seconds;
    if (reasonText) {
      this.statusText = reasonText;
    }
    const interval = this.getIntervalSec();
    if (this.elapsedInStep >= interval) {
      this.elapsedInStep = 0;
      this.advanceTreasure();
      return;
    }
    this.onTick?.(this.getSnapshot());
  }

  prioritizeCity(cityId) {
    if (!cityId) return;
    const currentId = this.getCurrentCityId();
    if (!currentId || currentId === cityId) return;
    const idx = this.cityOrder.indexOf(cityId, this.cityIndex + 1);
    if (idx > this.cityIndex + 1) {
      this.cityOrder.splice(idx, 1);
      this.cityOrder.splice(this.cityIndex + 1, 0, cityId);
    }
  }

  reactToPlayerClear(cityId) {
    const cityName = this.cityNames[cityId] || cityId;
    if (!this.rivalClaimedCities.has(cityId)) {
      this.statusText = `크윽! [${cityName}] 깃발을 뺏겼다… 다음 도시는 절대 안 진다!`;
      this.onTick?.(this.getSnapshot());
    }
  }

  setDifficulty(level) {
    if (!RIVAL_DIFFICULTIES[level]) return;
    this.difficulty = level;
    const interval = this.getIntervalSec();
    if (this.elapsedInStep >= interval) {
      this.elapsedInStep = interval - 1;
    }
    this.onUpdate?.(this.getSnapshot());
  }

  secondTick() {
    const currentId = this.getCurrentCityId();
    if (!currentId) {
      this.stop();
      return;
    }

    if (this.graceSecondsLeft > 0) {
      this.graceSecondsLeft -= 1;
      this.onTick?.(this.getSnapshot());
      return;
    }

    if (this.stunSecondsLeft > 0) {
      this.stunSecondsLeft -= 1;
      this.onTick?.(this.getSnapshot());
      return;
    }

    this.elapsedInStep += 1;
    const interval = this.getIntervalSec();

    if (this.elapsedInStep >= interval) {
      this.elapsedInStep = 0;
      this.advanceTreasure();
      return;
    }

    this.onTick?.(this.getSnapshot());
  }

  advanceTreasure() {
    const currentId = this.getCurrentCityId();
    if (!currentId) {
      this.stop();
      return;
    }
    const cityName = this.cityNames[currentId] || currentId;

    const currCount = this.rivalCityProgress[currentId] || 0;
    if (currCount < 3) {
      this.rivalCityProgress[currentId] = currCount + 1;
      this.rivalTotalTreasures += 1;
      this.rivalScore += 250;
    }

    const newCount = this.rivalCityProgress[currentId];
    if (newCount >= 3) {
      if (!this.isCityClearedByPlayer(currentId) && !this.rivalClaimedCities.has(currentId)) {
        this.rivalClaimedCities.add(currentId);
        this.rivalScore += 300;
        this.statusText = `[${cityName}] 보물 3/3 내가 먼저 접수 완료! (+300점)`;
        this.onCityClaimed?.(currentId);
      } else {
        this.statusText = `[${cityName}] 탐험 완료! 다음 도시로 간다!`;
      }

      this.cityIndex += 1;
      if (this.cityIndex >= this.cityOrder.length) {
        this.statusText = '🏁 모든 도시 완주 완료! 점수로 승부하자!';
        this.stop();
      } else {
        const nextName = this.getCurrentCityName();
        this.onAction?.(`⚡ 제트: "[${nextName}] 빗장 해제 도전 중! 나보다 빠를 수 있을까?"`);
      }
    } else {
      this.statusText = `하하! [${cityName}] 보물 ${newCount}/3 먼저 챙겼다! (+250점)`;
      this.onAction?.(`⚡ 제트: "하하! [${cityName}] 보물 ${newCount}/3 먼저 챙겼다! (+250점)"`);
    }

    this.onUpdate?.(this.getSnapshot());
  }

  getSnapshot() {
    const interval = this.getIntervalSec();
    const currentId = this.getCurrentCityId();
    const remaining = currentId ? Math.max(0, interval - this.elapsedInStep) : 0;
    const stepProgress = currentId ? Math.min(1, this.elapsedInStep / interval) : 1;

    return {
      difficulty: this.difficulty,
      rivalTotalTreasures: this.rivalTotalTreasures,
      rivalScore: this.rivalScore,
      rivalCurrentCityId: currentId,
      rivalCurrentCityName: this.getCurrentCityName(),
      rivalCityProgress: { ...this.rivalCityProgress },
      rivalClaimedCities: new Set(this.rivalClaimedCities),
      secondsUntilNextTreasure: remaining,
      stepProgress,
      statusText: this.statusText,
      graceSecondsLeft: this.graceSecondsLeft,
      stunSecondsLeft: this.stunSecondsLeft,
      isReadingGrace: this.graceSecondsLeft > 0,
      isStunned: this.stunSecondsLeft > 0,
      isFinished: currentId === null,
    };
  }
}
