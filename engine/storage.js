const STORAGE_KEY = 'world_file_18_save_v1';

const DEFAULT_SAVE = {
  totalBestScore: 0,
  sessionBestScore: 0,
  currentStreak: 0,
  maxStreak: 0,
  clearedCountries: [],
  countryBestScores: {},
};

function computeTotalBest(countryBestScores) {
  return Object.values(countryBestScores).reduce((sum, val) => sum + (Number(val) || 0), 0);
}

export function loadSaveData() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return { ...DEFAULT_SAVE, clearedCountries: [], countryBestScores: {} };
    const parsed = JSON.parse(raw);
    const countryBestScores =
      parsed && typeof parsed.countryBestScores === 'object' && parsed.countryBestScores !== null
        ? { ...parsed.countryBestScores }
        : {};
    const clearedCountries = Array.isArray(parsed?.clearedCountries)
      ? [...new Set(parsed.clearedCountries)]
      : [];

    return {
      totalBestScore: computeTotalBest(countryBestScores),
      sessionBestScore: Number(parsed?.sessionBestScore) || 0,
      currentStreak: Number(parsed?.currentStreak) || 0,
      maxStreak: Number(parsed?.maxStreak) || 0,
      clearedCountries,
      countryBestScores,
    };
  } catch {
    return { ...DEFAULT_SAVE, clearedCountries: [], countryBestScores: {} };
  }
}

export function writeSaveData(data) {
  const normalized = {
    ...data,
    totalBestScore: computeTotalBest(data.countryBestScores || {}),
  };
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(normalized));
  } catch (err) {
    console.warn('localStorage 저장 실패:', err);
  }
  return normalized;
}

export function recordCaseOutcome({ countryId, score, success, sessionScore }) {
  const save = loadSaveData();

  if (success) {
    save.currentStreak += 1;
    if (save.currentStreak > save.maxStreak) {
      save.maxStreak = save.currentStreak;
    }
    if (!save.clearedCountries.includes(countryId)) {
      save.clearedCountries.push(countryId);
    }
    const prevBest = Number(save.countryBestScores[countryId]) || 0;
    if (score > prevBest) {
      save.countryBestScores[countryId] = score;
    }
  } else {
    // 실패 또는 시간 초과 시 연속 불꽃만 0으로 초기화하고 기존 도장/최고점은 유지
    save.currentStreak = 0;
  }

  if (sessionScore > save.sessionBestScore) {
    save.sessionBestScore = sessionScore;
  }

  return writeSaveData(save);
}

export function resetSaveData() {
  try {
    localStorage.removeItem(STORAGE_KEY);
  } catch (err) {
    console.warn('localStorage 초기화 실패:', err);
  }
  return loadSaveData();
}
