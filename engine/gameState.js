import { TIME_LIMIT_SECONDS, calculateCaseScore, getQuizPoints } from './scoring.js';
import { loadSaveData, recordCaseOutcome, resetSaveData } from './storage.js';
import { sound } from './sound.js';

export const VIEWS = {
  CONTINENT: 'CONTINENT_SELECT',
  COUNTRY: 'COUNTRY_SELECT',
  CASE: 'INVESTIGATION',
  RESULT: 'CASE_RESULT',
  SUMMARY: 'SUMMARY',
};

class GameStateManager {
  constructor() {
    this.listeners = new Set();
    this.timerId = null;
    this.state = {
      view: VIEWS.CONTINENT,
      continents: [],
      caseTypes: {},
      save: loadSaveData(),
      sessionScore: 0,
      selectedContinentId: null,
      activeCase: null,
      lastResult: null,
    };
  }

  subscribe(fn) {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  notify() {
    for (const fn of this.listeners) {
      fn(this.state);
    }
  }

  setStaticData(continents, caseTypes) {
    this.state.continents = continents;
    this.state.caseTypes = caseTypes;
  }

  clearTimer() {
    if (this.timerId !== null) {
      clearInterval(this.timerId);
      this.timerId = null;
    }
  }

  navigateHash(hash) {
    if (window.location.hash !== hash) {
      window.location.hash = hash;
    }
  }

  goToContinents() {
    this.clearTimer();
    this.state.view = VIEWS.CONTINENT;
    this.state.activeCase = null;
    this.navigateHash('#continent');
    this.notify();
  }

  goToCountrySelect(continentId) {
    this.clearTimer();
    this.state.selectedContinentId = continentId;
    this.state.view = VIEWS.COUNTRY;
    this.state.activeCase = null;
    this.navigateHash(`#country/${continentId}`);
    this.notify();
  }

  goToSummary() {
    this.clearTimer();
    this.state.save = loadSaveData();
    this.state.view = VIEWS.SUMMARY;
    this.navigateHash('#summary');
    this.notify();
  }

  startCase(countryData) {
    this.clearTimer();
    this.state.selectedContinentId = countryData.continent;
    this.state.view = VIEWS.CASE;
    this.state.activeCase = {
      data: countryData,
      timeLeft: TIME_LIMIT_SECONDS,
      elapsedSeconds: 0,
      selectedSuspectIndex: null,
      eliminatedSuspects: [false, false, false, false],
      openQuizIndex: null,
      quizStates: countryData.quizzes.map(() => ({
        status: 'pending', // 'pending' | 'solved' | 'failed'
        attemptsUsed: 0,
        wrongChoices: [],
        points: 0,
        clueUnlocked: false,
      })),
    };
    this.navigateHash(`#case/${countryData.id}`);
    this.notify();

    this.timerId = setInterval(() => {
      const ac = this.state.activeCase;
      if (!ac || this.state.view !== VIEWS.CASE) {
        this.clearTimer();
        return;
      }
      ac.timeLeft = Math.max(0, ac.timeLeft - 1);
      ac.elapsedSeconds = TIME_LIMIT_SECONDS - ac.timeLeft;

      if (ac.timeLeft > 0 && ac.timeLeft <= 15) {
        sound.playTick();
      }

      if (ac.timeLeft === 0) {
        this.finishCase({ timedOut: true, chosenIndex: null });
        return;
      }
      this.notify();
    }, 1000);
  }

  openQuiz(quizIndex) {
    const ac = this.state.activeCase;
    if (!ac) return;
    if (ac.quizStates[quizIndex].status !== 'pending') return;
    ac.openQuizIndex = quizIndex;
    sound.playClick();
    this.notify();
  }

  closeQuiz() {
    const ac = this.state.activeCase;
    if (!ac) return;
    ac.openQuizIndex = null;
    this.notify();
  }

  answerQuiz(quizIndex, choiceIndex) {
    const ac = this.state.activeCase;
    if (!ac) return null;
    const qs = ac.quizStates[quizIndex];
    const quiz = ac.data.quizzes[quizIndex];
    if (qs.status !== 'pending' || qs.wrongChoices.includes(choiceIndex)) {
      return null;
    }

    const isCorrect = choiceIndex === quiz.answer;
    if (isCorrect) {
      const points = getQuizPoints(qs.attemptsUsed);
      qs.attemptsUsed += 1;
      qs.status = 'solved';
      qs.points = points;
      qs.clueUnlocked = true;
      sound.playClue();
      this.notify();
      return { outcome: 'solved', points, hint: quiz.hint };
    }

    qs.attemptsUsed += 1;
    qs.wrongChoices.push(choiceIndex);
    if (qs.attemptsUsed >= 3) {
      qs.status = 'failed';
      qs.points = 0;
      qs.clueUnlocked = false;
      sound.playWrong();
      this.notify();
      return { outcome: 'failed', correctChoice: quiz.choices[quiz.answer] };
    }

    sound.playWrong();
    this.notify();
    return { outcome: 'retry', remainingAttempts: 3 - qs.attemptsUsed };
  }

  toggleEliminateSuspect(index) {
    const ac = this.state.activeCase;
    if (!ac) return;
    ac.eliminatedSuspects[index] = !ac.eliminatedSuspects[index];
    if (ac.eliminatedSuspects[index] && ac.selectedSuspectIndex === index) {
      ac.selectedSuspectIndex = null;
    }
    sound.playEliminate();
    this.notify();
  }

  selectSuspect(index) {
    const ac = this.state.activeCase;
    if (!ac) return;
    const allDone = ac.quizStates.every((q) => q.status !== 'pending');
    if (!allDone) return;
    if (ac.eliminatedSuspects[index]) {
      ac.eliminatedSuspects[index] = false;
    }
    ac.selectedSuspectIndex = index;
    sound.playClick();
    this.notify();
  }

  finishCase({ timedOut = false, chosenIndex = null } = {}) {
    const ac = this.state.activeCase;
    if (!ac) return;
    this.clearTimer();

    const finalIndex = chosenIndex !== null ? chosenIndex : ac.selectedSuspectIndex;
    const finalCorrect = !timedOut && finalIndex === ac.data.answerIndex;
    const quizPointsList = ac.quizStates.map((q) => q.points);
    const allFirstTry = ac.quizStates.every((q) => q.status === 'solved' && q.attemptsUsed === 1);

    const breakdown = calculateCaseScore({
      quizPointsList,
      allFirstTry,
      finalCorrect,
      timedOut,
      elapsedSeconds: ac.elapsedSeconds,
      currentStreak: this.state.save.currentStreak,
    });

    this.state.sessionScore += breakdown.totalScore;
    this.state.save = recordCaseOutcome({
      countryId: ac.data.id,
      score: breakdown.totalScore,
      success: breakdown.success,
      sessionScore: this.state.sessionScore,
    });

    if (breakdown.success) {
      sound.playStamp();
    } else {
      sound.playFail();
    }

    this.state.lastResult = {
      countryData: ac.data,
      timedOut,
      chosenIndex: finalIndex,
      elapsedSeconds: ac.elapsedSeconds,
      cluesUnlockedCount: ac.quizStates.filter((q) => q.clueUnlocked).length,
      breakdown,
    };
    this.state.view = VIEWS.RESULT;
    this.state.activeCase = null;
    this.notify();
  }

  resetAllRecords() {
    this.state.save = resetSaveData();
    this.state.sessionScore = 0;
    sound.playClick();
    this.notify();
  }
}

export const gameState = new GameStateManager();
