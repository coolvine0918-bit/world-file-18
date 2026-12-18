import {
  calculateCityClearBreakdown,
  calculateContinentGrade,
  calculateCountryGrade,
  calculateTreasurePoints,
  calculateWorldFinalGrade,
  getEntryKeyReward,
} from './scoring.js';
import { preloadImages, loadCountry } from './dataLoader.js';
import { RivalEngine } from './rivalEngine.js';
import {
  loadSaveData,
  recordCityClear,
  recordCityUnlocked,
  recordTreasureFound,
  resetSaveData,
  saveCityProgress,
  saveLastLocation,
  saveRivalDifficulty,
  saveStudentName,
} from './storage.js';
import { logGradeToSheet } from './sheetLogger.js';
import { sound } from './sound.js';

export const VIEWS = {
  CONTINENT: 'CONTINENT_SELECT',
  COUNTRY_SELECT: 'COUNTRY_SELECT',
  COUNTRY_MAP: 'COUNTRY_MAP',
  CITY_STREET: 'CITY_STREET',
  PASSPORT: 'PASSPORT',
};

const QUIZ_COOLDOWN_MS = 3000;

function shuffleQuizChoices(quiz) {
  if (!quiz || !Array.isArray(quiz.choices)) return;
  const tagged = quiz.choices.map((text, idx) => ({
    text,
    isCorrect: idx === quiz.answer,
  }));
  for (let i = tagged.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [tagged[i], tagged[j]] = [tagged[j], tagged[i]];
  }
  quiz.choices = tagged.map((item) => item.text);
  quiz.answer = tagged.findIndex((item) => item.isCorrect);
}

function cloneAndShuffleCountry(rawCountryData) {
  const cloned = JSON.parse(JSON.stringify(rawCountryData));
  cloned.cities.forEach((city) => {
    shuffleQuizChoices(city.entryQuiz);
    city.treasures.forEach((tr) => {
      shuffleQuizChoices(tr.quiz);
    });
  });
  return cloned;
}

export function makeCityKey(countryId, cityId) {
  return `${countryId}:${cityId}`;
}

function updateRivalLiveDom(snapshot) {
  if (!snapshot) return;
  const secText = snapshot.isFinished
    ? '완주!'
    : snapshot.isReadingGrace
      ? `👀 읽기 보호 ${snapshot.graceSecondsLeft}초`
      : snapshot.isStunned
        ? `💫 부영 주춤 (${snapshot.stunSecondsLeft}초)`
        : `${snapshot.secondsUntilNextTreasure}초 후 보물 획득`;
  const pct = `${Math.round((snapshot.stepProgress || 0) * 100)}%`;

  const cdEl = document.getElementById('rival-countdown-text');
  if (cdEl) cdEl.textContent = secText;

  const gaugeEl = document.getElementById('rival-live-gauge');
  if (gaugeEl) gaugeEl.style.width = pct;

  const streetCdEl = document.getElementById('street-rival-countdown');
  if (streetCdEl) {
    streetCdEl.textContent = snapshot.isFinished
      ? '🏁 완주'
      : snapshot.isReadingGrace
        ? `👀 읽기 ${snapshot.graceSecondsLeft}초`
        : snapshot.isStunned
          ? `💫 주춤 ${snapshot.stunSecondsLeft}초`
          : `${snapshot.rivalCurrentCityName || ''} · ${snapshot.secondsUntilNextTreasure}초`;
  }

  const streetGaugeEl = document.getElementById('street-rival-gauge');
  if (streetGaugeEl) streetGaugeEl.style.width = pct;

  const modalBarEl = document.getElementById('modal-rival-bar');
  if (modalBarEl) {
    modalBarEl.classList.toggle('is-grace', Boolean(snapshot.isReadingGrace));
    modalBarEl.classList.toggle('is-stunned', Boolean(snapshot.isStunned));
  }

  const modalStatusEl = document.getElementById('modal-rival-status');
  if (modalStatusEl) {
    modalStatusEl.textContent = snapshot.isFinished
      ? `🏁 부영 완주 (${snapshot.rivalTotalTreasures}/12)`
      : snapshot.isReadingGrace
        ? `👀 읽기 보호 ${snapshot.graceSecondsLeft}초 · 부영 대기 중 (${snapshot.rivalTotalTreasures}/12)`
        : snapshot.isStunned
          ? `💫 부영 ${snapshot.stunSecondsLeft}초 주춤! (${snapshot.rivalTotalTreasures}/12)`
          : `⚡ 부영 [${snapshot.rivalCurrentCityName}] 추격 중 (${snapshot.rivalTotalTreasures}/12 · ${snapshot.secondsUntilNextTreasure}초)`;
  }

  const modalGaugeEl = document.getElementById('modal-rival-gauge');
  if (modalGaugeEl) modalGaugeEl.style.width = pct;
}

class GameStateManager {
  constructor() {
    this.listeners = new Set();
    this.cityTimerId = null;
    this.cooldownTimerId = null;
    this.rivalEngine = null;
    this.quizOpenedAt = 0;
    this.toastCallback = null;
    this.justCompletedCountryId = null;
    this.justCompletedContinentId = null;
    this.justCompletedWorld = false;
    const initialSave = loadSaveData();
    this.state = {
      view: VIEWS.CONTINENT,
      continents: [],
      save: initialSave,
      selectedContinentId: null,
      activeCountry: null,
      activeCityId: null,
      rivalDifficulty: 'hard',
      rivalSnapshot: null,
      combo: initialSave.currentCombo || 0,
      maxSessionCombo: initialSave.maxCombo || 0,
      pendingPopup: null,
      showNameModal: !initialSave.studentName,
    };

    const persistOnLeave = () => {
      const ac = this.state.activeCountry;
      const cid = this.state.activeCityId;
      if (ac && cid && this.state.view === VIEWS.CITY_STREET) {
        const sess = ac.citySessions[cid];
        if (sess && !sess.clearResult) {
          this.state.save = saveCityProgress(makeCityKey(ac.data.id, cid), sess.elapsedSeconds);
        }
      }
    };
    window.addEventListener('pagehide', persistOnLeave);
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'hidden') persistOnLeave();
    });
  }

  setToastCallback(fn) {
    this.toastCallback = fn;
  }

  subscribe(fn) {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  isQuizModalOpen() {
    const ac = this.state.activeCountry;
    return Boolean(ac && (ac.openEntryCityId || ac.openTreasureId));
  }

  notify() {
    for (const fn of this.listeners) {
      fn(this.state);
    }
  }

  setStaticData(continents) {
    this.state.continents = continents;
  }

  clearCityTimer() {
    if (this.cityTimerId !== null) {
      clearInterval(this.cityTimerId);
      this.cityTimerId = null;
    }
  }

  clearCooldownTimer() {
    if (this.cooldownTimerId !== null) {
      clearInterval(this.cooldownTimerId);
      this.cooldownTimerId = null;
    }
  }

  startQuizCooldown(quizState, ms = QUIZ_COOLDOWN_MS) {
    this.clearCooldownTimer();
    if (!quizState) return;
    if (!quizState.cooldownUntil || quizState.cooldownUntil <= Date.now()) {
      quizState.cooldownUntil = Date.now() + ms;
    }
    const updateDom = () => {
      const remMs = Math.max(0, (quizState.cooldownUntil || 0) - Date.now());
      const remSec = Math.ceil(remMs / 1000);
      const secEl = document.getElementById('quiz-cooldown-sec');
      if (secEl) secEl.textContent = String(remSec);
      const barEl = document.getElementById('quiz-cooldown-fill');
      if (barEl) barEl.style.width = `${Math.round((remMs / QUIZ_COOLDOWN_MS) * 100)}%`;
      if (remMs <= 0) {
        this.clearCooldownTimer();
        quizState.cooldownUntil = 0;
        this.notify();
      }
    };
    this.cooldownTimerId = setInterval(updateDom, 150);
  }

  stopRival() {
    if (this.rivalEngine) {
      this.rivalEngine.stop();
      this.rivalEngine = null;
    }
    this.state.rivalSnapshot = null;
  }

  navigateHash(hash) {
    if (window.location.hash !== hash) {
      window.location.hash = hash;
    }
  }

  goToContinents() {
    this.clearCityTimer();
    this.clearCooldownTimer();
    this.stopRival();
    this.state.view = VIEWS.CONTINENT;
    this.state.activeCountry = null;
    this.state.activeCityId = null;
    this.navigateHash('#continent');
    this.notify();
  }

  goToCountrySelect(continentId) {
    this.clearCityTimer();
    this.clearCooldownTimer();
    this.stopRival();
    this.state.selectedContinentId = continentId;
    this.state.view = VIEWS.COUNTRY_SELECT;
    this.state.activeCountry = null;
    this.state.activeCityId = null;
    this.navigateHash(`#continent/${continentId}`);
    this.notify();
  }

  goToPassport() {
    this.clearCityTimer();
    this.clearCooldownTimer();
    this.stopRival();
    this.state.save = loadSaveData();
    this.state.view = VIEWS.PASSPORT;
    this.navigateHash('#passport');
    this.notify();
  }

  enterCountryMap(rawCountryData) {
    this.clearCityTimer();
    this.clearCooldownTimer();
    this.stopRival();
    const countryData = cloneAndShuffleCountry(rawCountryData);
    preloadImages([
      countryData.mapImage,
      ...countryData.cities.map((c) => c.streetViewImage),
      ...countryData.cities.flatMap((c) => c.treasures.map((t) => t.photoImage)),
    ]);
    const save = loadSaveData();
    this.state.save = save;
    this.state.selectedContinentId = countryData.continent;
    this.state.view = VIEWS.COUNTRY_MAP;
    this.state.activeCityId = null;

    const citySessions = {};
    countryData.cities.forEach((city) => {
      const key = makeCityKey(countryData.id, city.id);
      const isUnlocked = save.unlockedCities.includes(key);
      const isCleared = save.clearedCities.includes(key);
      const savedReward = save.cityEntryRewards?.[key];
      const savedElapsed = !isCleared ? Number(save.cityElapsedSeconds?.[key]) || 0 : 0;
      citySessions[city.id] = {
        cityId: city.id,
        unlocked: isUnlocked,
        cleared: isCleared,
        entryReward:
          savedReward ||
          (isUnlocked ? { keyType: 'silver', label: '해금 완료', icon: '🔓', points: 200 } : null),
        entryQuizState: {
          status: isUnlocked ? 'solved' : 'pending', // 'pending' | 'solved'
          attemptsUsed: 0,
          wrongChoices: [],
          cooldownUntil: 0,
        },
        treasureStates: Object.fromEntries(
          city.treasures.map((tr) => {
            const alreadyFound = save.foundTreasures.includes(tr.id);
            const savedPts = Number(save.treasurePoints?.[tr.id]);
            return [
              tr.id,
              {
                status: alreadyFound ? 'solved' : 'pending',
                wrongChoices: [],
                attemptsUsed: 0,
                cooldownUntil: 0,
                points: alreadyFound ? (savedPts > 0 ? savedPts : 200) : 0,
              },
            ];
          })
        ),
        elapsedSeconds: savedElapsed,
        clearResult: null,
      };
    });

    this.state.save = saveLastLocation({
      continentId: countryData.continent,
      countryId: countryData.id,
      countryName: countryData.country,
      cityId: null,
      cityName: null,
      view: VIEWS.COUNTRY_MAP,
    });

    this.state.activeCountry = {
      data: countryData,
      openEntryCityId: null,
      openTreasureId: null,
      citySessions,
    };

    const cityNames = Object.fromEntries(countryData.cities.map((c) => [c.id, c.name]));

    this.rivalEngine = new RivalEngine({
      cityIds: countryData.cities.map((c) => c.id),
      cityNames,
      difficulty: 'hard',
      isCityClearedByPlayer: (cityId) => {
        const sess = this.state.activeCountry?.citySessions?.[cityId];
        return Boolean(sess?.cleared);
      },
      onTick: (snapshot) => {
        this.state.rivalSnapshot = snapshot;
        updateRivalLiveDom(snapshot);
      },
      onUpdate: (snapshot) => {
        this.state.rivalSnapshot = snapshot;
        if (this.isQuizModalOpen()) {
          updateRivalLiveDom(snapshot);
        } else {
          this.notify();
        }
      },
      onAction: (message) => {
        if (!this.isQuizModalOpen()) {
          this.toastCallback?.(message);
        }
      },
      onCityClaimed: (cityId) => {
        if (this.isQuizModalOpen()) return;
        const city = countryData.cities.find((c) => c.id === cityId);
        sound.playRivalAlert();
        this.toastCallback?.(`⚡ 라이벌 부영이가 [${city?.name || cityId}] 보물을 먼저 선점했습니다!`);
      },
    });
    this.state.rivalSnapshot = this.rivalEngine.getSnapshot();
    this.rivalEngine.start();

    this.navigateHash(`#country/${countryData.id}`);
    this.notify();
  }

  setStudentName(name) {
    const trimmed = String(name || '').trim();
    if (!trimmed) return false;
    this.state.save = saveStudentName(trimmed);
    this.state.showNameModal = false;
    sound.playClick();
    this.notify();
    return true;
  }

  openNameModal() {
    this.state.showNameModal = true;
    sound.playClick();
    this.notify();
  }

  closeNameModal() {
    if (!this.state.save.studentName) return;
    this.state.showNameModal = false;
    sound.playClick();
    this.notify();
  }

  setRivalDifficulty() {
    this.state.rivalDifficulty = 'hard';
    this.state.save = saveRivalDifficulty('hard');
    if (this.rivalEngine) {
      this.rivalEngine.setDifficulty('hard');
      this.state.rivalSnapshot = this.rivalEngine.getSnapshot();
    }
    this.notify();
  }

  async resumeLastSession() {
    const save = loadSaveData();
    const loc = save.lastLocation;
    if (!loc || !loc.countryId) return;
    try {
      const countryData = await loadCountry(loc.countryId);
      this.enterCountryMap(countryData);
      if (loc.view === VIEWS.CITY_STREET && loc.cityId) {
        const sess = this.state.activeCountry?.citySessions?.[loc.cityId];
        if (sess && sess.unlocked) {
          this.enterCityStreet(loc.cityId);
        }
      }
    } catch (err) {
      this.toastCallback?.(`이어하기 불러오기 오류: ${err.message}`);
    }
  }

  openEntryQuiz(cityId) {
    const ac = this.state.activeCountry;
    if (!ac) return;
    const sess = ac.citySessions[cityId];
    if (!sess) return;
    if (sess.unlocked) {
      this.enterCityStreet(cityId);
      return;
    }
    ac.openEntryCityId = cityId;
    this.quizOpenedAt = Date.now();
    const graceSec = this.state.rivalDifficulty === 'hard' ? 0 : 1;
    if (graceSec > 0) {
      this.rivalEngine?.triggerReadingGrace(graceSec);
    }
    this.state.rivalSnapshot = this.rivalEngine?.getSnapshot() || null;
    if (sess.entryQuizState.cooldownUntil > Date.now()) {
      this.startQuizCooldown(sess.entryQuizState);
    }
    sound.playClick();
    this.notify();
  }

  closeEntryQuiz() {
    const ac = this.state.activeCountry;
    if (!ac) return;
    this.clearCooldownTimer();
    ac.openEntryCityId = null;
    this.rivalEngine?.clearReadingGrace();
    this.state.rivalSnapshot = this.rivalEngine?.getSnapshot() || null;
    this.notify();
  }

  answerEntryQuiz(cityId, choiceIndex) {
    const ac = this.state.activeCountry;
    if (!ac) return null;
    const city = ac.data.cities.find((c) => c.id === cityId);
    const sess = ac.citySessions[cityId];
    if (!city || !sess) return null;

    const eq = sess.entryQuizState;
    if (eq.status !== 'pending' || eq.wrongChoices.includes(choiceIndex)) return null;
    if (eq.cooldownUntil && Date.now() < eq.cooldownUntil) return null;

    const isCorrect = choiceIndex === city.entryQuiz.answer;
    if (isCorrect) {
      eq.attemptsUsed += 1;
      eq.status = 'solved';
      eq.cooldownUntil = 0;
      this.clearCooldownTimer();
      const solveSec = (Date.now() - (this.quizOpenedAt || Date.now())) / 1000;
      if (eq.attemptsUsed === 1 && solveSec <= 5) {
        this.rivalEngine?.delayRival(2, '⚡ 빠르네! 부영이가 2초 주춤했다!');
        eq.rivalEffect = '⚡ 스피드 돌파! 부영 2초 지연';
      } else {
        eq.rivalEffect = '';
      }
      this.rivalEngine?.clearReadingGrace();
      this.state.rivalSnapshot = this.rivalEngine?.getSnapshot() || null;
      const reward = getEntryKeyReward(eq.attemptsUsed);
      sess.unlocked = true;
      sess.entryReward = reward;
      this.state.save = recordCityUnlocked(makeCityKey(ac.data.id, cityId), reward);
      sound.playUnlock();
      this.notify();
      return { outcome: 'solved', reward };
    }

    eq.attemptsUsed += 1;
    eq.wrongChoices.push(choiceIndex);
    this.rivalEngine?.boostRival(3, '💨 오답 빈틈! 부영이가 +3초 가속했다!');
    eq.rivalEffect = '💨 오답 빈틈! 부영 +3초 가속';
    this.state.rivalSnapshot = this.rivalEngine?.getSnapshot() || null;
    this.startQuizCooldown(eq, QUIZ_COOLDOWN_MS);

    sound.playWrong();
    this.notify();
    return { outcome: 'cooldown', cooldownMs: QUIZ_COOLDOWN_MS };
  }

  enterCityStreet(cityId) {
    const ac = this.state.activeCountry;
    if (!ac) return;
    const sess = ac.citySessions[cityId];
    if (!sess || !sess.unlocked) return;

    this.clearCooldownTimer();
    ac.openEntryCityId = null;
    ac.openTreasureId = null;
    this.state.activeCityId = cityId;
    this.state.view = VIEWS.CITY_STREET;
    this.rivalEngine?.clearReadingGrace();
    this.rivalEngine?.prioritizeCity(cityId);
    this.state.rivalSnapshot = this.rivalEngine?.getSnapshot() || null;

    // 이미 클리어된 도시 재탐험 시 보물 상태와 보기 순서를 리셋해서 다시 즐길 수 있게 지원
    const city = ac.data.cities.find((c) => c.id === cityId);
    if (sess.cleared) {
      sess.elapsedSeconds = 0;
      sess.clearResult = null;
      city.treasures.forEach((tr) => {
        shuffleQuizChoices(tr.quiz);
        sess.treasureStates[tr.id] = {
          status: 'pending',
          wrongChoices: [],
          attemptsUsed: 0,
          cooldownUntil: 0,
          points: 0,
        };
      });
    }

    this.state.save = saveLastLocation({
      continentId: ac.data.continent,
      countryId: ac.data.id,
      countryName: ac.data.country,
      cityId: city.id,
      cityName: city.name,
      view: VIEWS.CITY_STREET,
    });

    this.clearCityTimer();
    this.cityTimerId = setInterval(() => {
      const currentAc = this.state.activeCountry;
      const currentSess = currentAc?.citySessions?.[this.state.activeCityId];
      if (!currentSess || this.state.view !== VIEWS.CITY_STREET || currentSess.clearResult) {
        return;
      }
      currentSess.elapsedSeconds += 1;
      if (currentSess.elapsedSeconds % 5 === 0) {
        this.state.save = saveCityProgress(
          makeCityKey(currentAc.data.id, this.state.activeCityId),
          currentSess.elapsedSeconds
        );
      }
      const timerEl = document.getElementById('street-elapsed-timer');
      if (timerEl) {
        const m = Math.floor(currentSess.elapsedSeconds / 60);
        const s = currentSess.elapsedSeconds % 60;
        timerEl.textContent = `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
      }
    }, 1000);

    sound.playZoomIn();
    this.notify();
  }

  backToCountryMap() {
    this.clearCityTimer();
    this.clearCooldownTimer();
    if (!this.state.activeCountry) {
      this.goToContinents();
      return;
    }
    const prevCityId = this.state.activeCityId;
    if (prevCityId) {
      const prevSess = this.state.activeCountry.citySessions[prevCityId];
      if (prevSess && !prevSess.clearResult) {
        saveCityProgress(makeCityKey(this.state.activeCountry.data.id, prevCityId), prevSess.elapsedSeconds);
      }
    }
    this.state.activeCountry.openTreasureId = null;
    this.state.activeCityId = null;
    this.state.view = VIEWS.COUNTRY_MAP;
    this.state.save = saveLastLocation({
      continentId: this.state.activeCountry.data.continent,
      countryId: this.state.activeCountry.data.id,
      countryName: this.state.activeCountry.data.country,
      cityId: null,
      cityName: null,
      view: VIEWS.COUNTRY_MAP,
    });

    if (this.justCompletedWorld) {
      this.justCompletedWorld = false;
      this.justCompletedContinentId = null;
      this.justCompletedCountryId = null;
      const continentName =
        this.state.continents.find((c) => c.id === country.continent)?.name || country.continent;
      logGradeToSheet({
        studentName: this.state.save.studentName,
        category: '국가종합',
        continent: continentName,
        country: country.country,
        city: '전체(4도시)',
        rank: grade.rank,
        score: grade.totalScore,
        wonRival: grade.totalScore >= rivalScore ? '승리' : '패배',
      });
      this.state.pendingPopup = {
        type: 'WORLD_ALL_CLEAR',
        data: calculateWorldFinalGrade(this.state.save),
      };
      sound.playStamp();
    } else if (this.justCompletedContinentId) {
      const continent = this.state.continents.find((c) => c.id === this.justCompletedContinentId);
      this.justCompletedContinentId = null;
      this.justCompletedCountryId = null;
      if (continent) {
        const countryScores = [];
        let goldenFlagCount = 0;
        continent.countries.forEach((cid) => {
          Object.entries(this.state.save.cityBestScores || {}).forEach(([key, val]) => {
            if (key.startsWith(`${cid}:`)) countryScores.push(Number(val) || 0);
          });
          (this.state.save.goldenFlagCities || []).forEach((key) => {
            if (key.startsWith(`${cid}:`)) goldenFlagCount += 1;
          });
        });
        const grade = calculateContinentGrade({ countryScores, goldenFlagCount });
        const continentName =
        this.state.continents.find((c) => c.id === country.continent)?.name || country.continent;
      logGradeToSheet({
        studentName: this.state.save.studentName,
        category: '국가종합',
        continent: continentName,
        country: country.country,
        city: '전체(4도시)',
        rank: grade.rank,
        score: grade.totalScore,
        wonRival: grade.totalScore >= rivalScore ? '승리' : '패배',
      });
      this.state.pendingPopup = {
          type: 'CONTINENT_CLEAR',
          data: { continent, ...grade },
        };
        sound.playStamp();
      }
    } else if (this.justCompletedCountryId === this.state.activeCountry.data.id) {
      const country = this.state.activeCountry.data;
      this.justCompletedCountryId = null;
      const citySummaries = country.cities.map((c) => {
        const key = makeCityKey(country.id, c.id);
        return {
          name: c.name,
          score: Number(this.state.save.cityBestScores[key]) || 0,
          rank: this.state.save.cityBestRanks[key] || 'C',
          goldenFlag: this.state.save.goldenFlagCities.includes(key),
        };
      });
      const grade = calculateCountryGrade({
        cityScores: citySummaries.map((s) => s.score),
        goldenFlagCount: citySummaries.filter((s) => s.goldenFlag).length,
      });
      const rivalSnap = this.state.rivalSnapshot;
      const rivalScore = rivalSnap?.rivalScore || 0;
      const rivalTreasures = rivalSnap?.rivalTotalTreasures || 0;
      const continentName =
        this.state.continents.find((c) => c.id === country.continent)?.name || country.continent;
      logGradeToSheet({
        studentName: this.state.save.studentName,
        category: '국가종합',
        continent: continentName,
        country: country.country,
        city: '전체(4도시)',
        rank: grade.rank,
        score: grade.totalScore,
        wonRival: grade.totalScore >= rivalScore ? '승리' : '패배',
      });
      this.state.pendingPopup = {
        type: 'COUNTRY_CLEAR',
        data: {
          country,
          ...grade,
          rivalScore,
          rivalTreasures,
          wonRival: grade.totalScore >= rivalScore,
          citySummaries,
        },
      };
      sound.playStamp();
    } else {
      sound.playZoomOut();
    }

    this.notify();
  }

  openTreasureQuiz(treasureId) {
    const ac = this.state.activeCountry;
    const cityId = this.state.activeCityId;
    if (!ac || !cityId) return;
    const sess = ac.citySessions[cityId];
    if (!sess) return;
    ac.openTreasureId = treasureId;
    const ts = sess.treasureStates?.[treasureId];
    if (ts && ts.status !== 'solved') {
      this.quizOpenedAt = Date.now();
      const graceSec = this.state.rivalDifficulty === 'hard' ? 0 : 1;
      if (graceSec > 0) {
        this.rivalEngine?.triggerReadingGrace(graceSec);
      }
      this.state.rivalSnapshot = this.rivalEngine?.getSnapshot() || null;
      if (ts.cooldownUntil > Date.now()) {
        this.startQuizCooldown(ts);
      }
    }
    sound.playClick();
    this.notify();
  }

  closeTreasureQuiz() {
    const ac = this.state.activeCountry;
    if (!ac) return;
    this.clearCooldownTimer();
    const cityId = this.state.activeCityId;
    const sess = ac.citySessions[cityId];
    ac.openTreasureId = null;
    this.rivalEngine?.clearReadingGrace();
    this.state.rivalSnapshot = this.rivalEngine?.getSnapshot() || null;
    if (sess && !sess.clearResult) {
      this.checkAndCompleteCity(cityId);
    }
    this.notify();
  }

  answerTreasureQuiz(treasureId, choiceIndex) {
    const ac = this.state.activeCountry;
    const cityId = this.state.activeCityId;
    if (!ac || !cityId) return null;
    const city = ac.data.cities.find((c) => c.id === cityId);
    const treasure = city?.treasures.find((t) => t.id === treasureId);
    const sess = ac.citySessions[cityId];
    const ts = sess?.treasureStates?.[treasureId];
    if (!treasure || !ts || ts.status === 'solved' || ts.wrongChoices.includes(choiceIndex)) {
      return null;
    }
    if (ts.cooldownUntil && Date.now() < ts.cooldownUntil) {
      return null;
    }

    const isCorrect = choiceIndex === treasure.quiz.answer;
    if (isCorrect) {
      ts.attemptsUsed += 1;
      ts.status = 'solved';
      ts.cooldownUntil = 0;
      this.clearCooldownTimer();
      this.state.combo += 1;
      if (this.state.combo > this.state.maxSessionCombo) {
        this.state.maxSessionCombo = this.state.combo;
      }
      const solveSec = (Date.now() - (this.quizOpenedAt || Date.now())) / 1000;
      if (ts.attemptsUsed === 1 && solveSec <= 5) {
        this.rivalEngine?.delayRival(2, '⚡ 스피드 돌파! 부영이가 2초 주춤했다!');
        ts.rivalEffect = '⚡ 스피드 돌파! 부영 2초 지연';
      } else {
        ts.rivalEffect = '';
      }
      this.rivalEngine?.clearReadingGrace();
      const playerSolvedCount = Object.values(sess.treasureStates).filter((s) => s.status === 'solved').length;
      const rivalCityCount = this.rivalEngine?.rivalCityProgress?.[cityId] || 0;
      const firstClaimBonus = ts.attemptsUsed === 1 && playerSolvedCount > rivalCityCount ? 150 : 0;
      this.state.rivalSnapshot = this.rivalEngine?.getSnapshot() || null;

      const basePts = calculateTreasurePoints({
        combo: this.state.combo,
        attemptsUsed: ts.attemptsUsed,
      });
      const pts = basePts + firstClaimBonus;
      ts.firstClaimBonus = firstClaimBonus;
      ts.points = pts;
      this.state.save = recordTreasureFound(treasure.id, pts, this.state.combo);
      sound.playTreasure();
      this.notify();
      return { outcome: 'solved', points: pts, combo: this.state.combo };
    }

    ts.attemptsUsed += 1;
    ts.wrongChoices.push(choiceIndex);
    this.state.combo = 0;
    this.rivalEngine?.boostRival(3, '💨 오답 빈틈! 부영이가 +3초 가속했다!');
    ts.rivalEffect = '💨 오답 빈틈! 부영 +3초 가속';
    this.state.rivalSnapshot = this.rivalEngine?.getSnapshot() || null;
    this.startQuizCooldown(ts, QUIZ_COOLDOWN_MS);
    sound.playWrong();
    this.notify();
    return { outcome: 'cooldown', cooldownMs: QUIZ_COOLDOWN_MS };
  }

  checkAndCompleteCity(cityId) {
    const ac = this.state.activeCountry;
    if (!ac) return;
    const city = ac.data.cities.find((c) => c.id === cityId);
    const sess = ac.citySessions[cityId];
    if (!city || !sess || sess.clearResult) return;

    const allSolved = city.treasures.every((t) => sess.treasureStates[t.id]?.status === 'solved');
    if (!allSolved) return;

    this.clearCityTimer();
    this.rivalEngine?.reactToPlayerClear(cityId);
    const rivalClaimed = this.state.rivalSnapshot?.rivalClaimedCities?.has(cityId) || false;
    const wonRivalFlag = !rivalClaimed;
    const treasurePointsTotal = city.treasures.reduce(
      (sum, t) => sum + (sess.treasureStates[t.id]?.points || 0),
      0
    );

    const entryWrongCount = sess.entryQuizState?.wrongChoices?.length || 0;
    const treasureWrongCount = city.treasures.reduce(
      (sum, t) => sum + (sess.treasureStates[t.id]?.wrongChoices?.length || 0),
      0
    );
    const totalWrongCount = entryWrongCount + treasureWrongCount;

    const entryFirstTry = sess.entryQuizState?.attemptsUsed === 1 ? 1 : 0;
    const treasureFirstTry = city.treasures.filter(
      (t) => sess.treasureStates[t.id]?.attemptsUsed === 1
    ).length;
    const firstTryRate = Math.round(((entryFirstTry + treasureFirstTry) / (1 + city.treasures.length)) * 100);

    const breakdown = calculateCityClearBreakdown({
      entryKeyPoints: sess.entryReward?.points || 200,
      treasurePointsTotal,
      elapsedSeconds: sess.elapsedSeconds,
      wonRivalFlag,
      totalWrongCount,
      firstTryRate,
    });

    sess.cleared = true;
    sess.clearResult = {
      ...breakdown,
      elapsedSeconds: sess.elapsedSeconds,
      wonRivalFlag,
      entryReward: sess.entryReward,
    };

    const continent = this.state.continents.find((c) => c.id === ac.data.continent);
    const prevCountryCleared = this.state.save.clearedCountries.includes(ac.data.id);
    const prevContinentCleared = continent
      ? continent.countries.every((cid) => this.state.save.clearedCountries.includes(cid))
      : false;
    const prevWorldCleared = this.state.save.clearedCities.length >= 72;

    this.state.save = recordCityClear({
      countryId: ac.data.id,
      cityKey: makeCityKey(ac.data.id, cityId),
      allCityKeysInCountry: ac.data.cities.map((c) => makeCityKey(ac.data.id, c.id)),
      score: breakdown.totalScore,
      rank: breakdown.rank,
      elapsedSeconds: sess.elapsedSeconds,
      wonRivalFlag,
    });

    const nowCountryCleared = this.state.save.clearedCountries.includes(ac.data.id);
    const nowContinentCleared = continent
      ? continent.countries.every((cid) => this.state.save.clearedCountries.includes(cid))
      : false;
    const nowWorldCleared = this.state.save.clearedCities.length >= 72;

    if (!prevWorldCleared && nowWorldCleared) {
      this.justCompletedWorld = true;
    } else if (!prevContinentCleared && nowContinentCleared && continent) {
      this.justCompletedContinentId = continent.id;
    } else if (!prevCountryCleared && nowCountryCleared) {
      this.justCompletedCountryId = ac.data.id;
    }

    logGradeToSheet({
      studentName: this.state.save.studentName,
      category: '도시',
      continent: continent?.name || ac.data.continent,
      country: ac.data.country,
      city: city.name,
      rank: breakdown.rank,
      score: breakdown.totalScore,
      firstTryRate: breakdown.firstTryRate,
      wrongCount: breakdown.totalWrongCount,
      elapsedSeconds: sess.elapsedSeconds,
      wonRival: wonRivalFlag ? '승리' : '패배',
    });

    sound.playStamp();
    this.notify();
  }

  openWorldFinalGradePopup() {
    this.state.save = loadSaveData();
    this.state.pendingPopup = {
      type: 'WORLD_ALL_CLEAR',
      data: calculateWorldFinalGrade(this.state.save),
    };
    sound.playStamp();
    this.notify();
  }

  openAsiaFinalGradePopup() {
    this.openWorldFinalGradePopup();
  }

  dismissPopup() {
    this.state.pendingPopup = null;
    sound.playClick();
    this.notify();
  }

  resetAllRecords() {
    this.state.save = resetSaveData();
    this.state.combo = 0;
    this.state.maxSessionCombo = 0;
    sound.playClick();
    this.notify();
  }
}

export const gameState = new GameStateManager();
