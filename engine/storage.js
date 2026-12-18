const STORAGE_KEY = 'world_treasure_tour_v2';

function createEmptySave() {
  return {
    unlockedCities: [],
    clearedCities: [],
    goldenFlagCities: [],
    foundTreasures: [],
    cityBestScores: {},
    cityBestRanks: {},
    cityBestTimes: {},
    clearedCountries: [],
    maxCombo: 0,
    currentCombo: 0,
    totalBestScore: 0,
    rivalDifficulty: 'hard',
    studentName: '',
    sheetWebhookUrl: '',
    lastLocation: null,
    lastSavedAt: null,
    cityEntryRewards: {},
    treasurePoints: {},
    cityElapsedSeconds: {},
  };
}

function computeTotalBest(cityBestScores) {
  return Object.values(cityBestScores || {}).reduce((sum, v) => sum + (Number(v) || 0), 0);
}

export function loadSaveData() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return createEmptySave();
    const parsed = JSON.parse(raw);
    const cityBestScores =
      parsed?.cityBestScores && typeof parsed.cityBestScores === 'object'
        ? { ...parsed.cityBestScores }
        : {};
    return {
      unlockedCities: Array.isArray(parsed?.unlockedCities) ? [...new Set(parsed.unlockedCities)] : [],
      clearedCities: Array.isArray(parsed?.clearedCities) ? [...new Set(parsed.clearedCities)] : [],
      goldenFlagCities: Array.isArray(parsed?.goldenFlagCities) ? [...new Set(parsed.goldenFlagCities)] : [],
      foundTreasures: Array.isArray(parsed?.foundTreasures) ? [...new Set(parsed.foundTreasures)] : [],
      cityBestScores,
      cityBestRanks:
        parsed?.cityBestRanks && typeof parsed.cityBestRanks === 'object'
          ? { ...parsed.cityBestRanks }
          : {},
      cityBestTimes:
        parsed?.cityBestTimes && typeof parsed.cityBestTimes === 'object'
          ? { ...parsed.cityBestTimes }
          : {},
      clearedCountries: Array.isArray(parsed?.clearedCountries) ? [...new Set(parsed.clearedCountries)] : [],
      maxCombo: Number(parsed?.maxCombo) || 0,
      currentCombo: Number(parsed?.currentCombo) || 0,
      totalBestScore: computeTotalBest(cityBestScores),
      rivalDifficulty: 'hard',
      studentName: typeof parsed?.studentName === 'string' ? parsed.studentName.trim() : '',
      sheetWebhookUrl: typeof parsed?.sheetWebhookUrl === 'string' ? parsed.sheetWebhookUrl.trim() : '',
      lastLocation:
        parsed?.lastLocation && typeof parsed.lastLocation === 'object'
          ? { ...parsed.lastLocation }
          : null,
      lastSavedAt: typeof parsed?.lastSavedAt === 'string' ? parsed.lastSavedAt : null,
      cityEntryRewards:
        parsed?.cityEntryRewards && typeof parsed.cityEntryRewards === 'object'
          ? { ...parsed.cityEntryRewards }
          : {},
      treasurePoints:
        parsed?.treasurePoints && typeof parsed.treasurePoints === 'object'
          ? { ...parsed.treasurePoints }
          : {},
      cityElapsedSeconds:
        parsed?.cityElapsedSeconds && typeof parsed.cityElapsedSeconds === 'object'
          ? { ...parsed.cityElapsedSeconds }
          : {},
    };
  } catch {
    return createEmptySave();
  }
}

export function writeSaveData(data) {
  const normalized = {
    ...data,
    totalBestScore: computeTotalBest(data.cityBestScores),
    lastSavedAt: new Date().toISOString(),
  };
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(normalized));
  } catch (err) {
    console.warn('localStorage 저장 실패:', err);
  }
  return normalized;
}

const RANK_ORDER = { S: 4, A: 3, B: 2, C: 1 };

export function recordCityUnlocked(cityKey, entryReward = null) {
  const save = loadSaveData();
  if (!save.unlockedCities.includes(cityKey)) {
    save.unlockedCities.push(cityKey);
  }
  if (entryReward) {
    save.cityEntryRewards[cityKey] = entryReward;
  }
  return writeSaveData(save);
}

export function recordTreasureFound(treasureId, points = 200, currentCombo = 0) {
  const save = loadSaveData();
  if (!save.foundTreasures.includes(treasureId)) {
    save.foundTreasures.push(treasureId);
  }
  save.treasurePoints[treasureId] = Number(points) || 200;
  save.currentCombo = Number(currentCombo) || 0;
  if (currentCombo > save.maxCombo) {
    save.maxCombo = currentCombo;
  }
  return writeSaveData(save);
}

export function saveLastLocation(loc) {
  const save = loadSaveData();
  save.lastLocation = loc ? { ...loc } : null;
  return writeSaveData(save);
}

export function saveCityProgress(cityKey, elapsedSeconds) {
  const save = loadSaveData();
  save.cityElapsedSeconds[cityKey] = Math.max(0, Math.floor(Number(elapsedSeconds) || 0));
  return writeSaveData(save);
}

export function saveRivalDifficulty() {
  const save = loadSaveData();
  save.rivalDifficulty = 'hard';
  return writeSaveData(save);
}

export function saveStudentName(name) {
  const save = loadSaveData();
  save.studentName = String(name || '').trim();
  return writeSaveData(save);
}

export function saveSheetWebhookUrl(url) {
  const save = loadSaveData();
  save.sheetWebhookUrl = String(url || '').trim();
  return writeSaveData(save);
}

export function recordCityClear({
  countryId,
  cityKey,
  allCityKeysInCountry,
  score,
  rank,
  elapsedSeconds,
  wonRivalFlag,
}) {
  const save = loadSaveData();
  if (!save.unlockedCities.includes(cityKey)) save.unlockedCities.push(cityKey);
  if (!save.clearedCities.includes(cityKey)) save.clearedCities.push(cityKey);
  if (wonRivalFlag && !save.goldenFlagCities.includes(cityKey)) {
    save.goldenFlagCities.push(cityKey);
  }

  const prevScore = Number(save.cityBestScores[cityKey]) || 0;
  if (score > prevScore) save.cityBestScores[cityKey] = score;

  const prevRank = save.cityBestRanks[cityKey];
  if (!prevRank || (RANK_ORDER[rank] || 0) > (RANK_ORDER[prevRank] || 0)) {
    save.cityBestRanks[cityKey] = rank;
  }

  const prevTime = save.cityBestTimes[cityKey];
  if (typeof prevTime !== 'number' || elapsedSeconds < prevTime) {
    save.cityBestTimes[cityKey] = elapsedSeconds;
  }

  const allCleared = allCityKeysInCountry.every((k) => save.clearedCities.includes(k));
  if (allCleared && !save.clearedCountries.includes(countryId)) {
    save.clearedCountries.push(countryId);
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
