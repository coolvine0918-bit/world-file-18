export function getEntryKeyReward(attemptsUsed) {
  if (attemptsUsed <= 1) {
    return { keyType: 'gold', label: '골드 키', icon: '🥇', points: 300 };
  }
  if (attemptsUsed === 2) {
    return { keyType: 'silver', label: '실버 키', icon: '🥈', points: 150 };
  }
  if (attemptsUsed === 3) {
    return { keyType: 'bronze', label: '브론즈 키', icon: '🥉', points: 50 };
  }
  return { keyType: 'bronze', label: '통과 키', icon: '🔑', points: 0 };
}

export function getComboMultiplier(combo) {
  if (combo >= 4) return 2.0;
  if (combo === 3) return 1.5;
  if (combo === 2) return 1.2;
  return 1.0;
}

export function calculateTreasurePoints({ combo, attemptsUsed }) {
  let base = 0;
  if (attemptsUsed <= 1) base = 200;
  else if (attemptsUsed === 2) base = 100;
  else if (attemptsUsed === 3) base = 40;
  else base = 0;

  const mult = getComboMultiplier(combo);
  return Math.round(base * mult);
}

export function calculateCityClearBreakdown({
  entryKeyPoints = 0,
  treasurePointsTotal = 0,
  elapsedSeconds = 0,
  wonRivalFlag = false,
  totalWrongCount = 0,
  firstTryRate = 100,
}) {
  const speedBonus = elapsedSeconds <= 60 ? Math.max(0, Math.round((60 - elapsedSeconds) * 4)) : 0;
  const rivalFlagBonus = wonRivalFlag ? 300 : 0;
  const totalScore = entryKeyPoints + treasurePointsTotal + speedBonus + rivalFlagBonus;

  let rank = 'C';
  if (totalScore >= 1250 && totalWrongCount <= 1 && wonRivalFlag) {
    rank = 'S';
  } else if (totalScore >= 900 && totalWrongCount <= 3) {
    rank = 'A';
  } else if (totalScore >= 550) {
    rank = 'B';
  }

  return {
    entryKeyPoints,
    treasurePointsTotal,
    speedBonus,
    rivalFlagBonus,
    totalScore,
    totalWrongCount,
    firstTryRate,
    rank,
  };
}

export function getExplorerTitle(foundTreasureCount) {
  if (foundTreasureCount >= 216) return '세계 보물 마스터';
  if (foundTreasureCount >= 140) return '수석 세계 탐험가';
  if (foundTreasureCount >= 72) return '대륙 추적자';
  if (foundTreasureCount >= 24) return '견습 탐험가';
  return '새내기 여행자';
}

export function formatDuration(seconds) {
  const s = Math.max(0, Math.floor(seconds));
  const m = Math.floor(s / 60);
  const rem = s % 60;
  return `${String(m).padStart(2, '0')}:${String(rem).padStart(2, '0')}`;
}

export function calculateCountryGrade({ cityScores = [], goldenFlagCount = 0 }) {
  const totalScore = cityScores.reduce((sum, v) => sum + (Number(v) || 0), 0);
  let rank = 'C';
  if (totalScore >= 5000 || (totalScore >= 4600 && goldenFlagCount >= 3)) {
    rank = 'S+';
  } else if (totalScore >= 4200) {
    rank = 'S';
  } else if (totalScore >= 3200) {
    rank = 'A';
  } else if (totalScore >= 2200) {
    rank = 'B';
  }

  return {
    totalScore,
    rank,
    goldenFlagCount,
  };
}

export function calculateContinentGrade({ countryScores = [], goldenFlagCount = 0 }) {
  const totalScore = countryScores.reduce((sum, v) => sum + (Number(v) || 0), 0);
  let rank = 'C';
  if (totalScore >= 14500) rank = 'S+';
  else if (totalScore >= 12000) rank = 'S';
  else if (totalScore >= 9000) rank = 'A';
  else if (totalScore >= 6000) rank = 'B';

  return {
    totalScore,
    rank,
    goldenFlagCount,
  };
}

export function calculateWorldFinalGrade(save) {
  const totalScore = Number(save?.totalBestScore) || 0;
  const goldenFlags = Array.isArray(save?.goldenFlagCities) ? save.goldenFlagCities.length : 0;
  const foundTreasures = Array.isArray(save?.foundTreasures) ? save.foundTreasures.length : 0;
  const clearedCities = Array.isArray(save?.clearedCities) ? save.clearedCities.length : 0;
  const maxCombo = Number(save?.maxCombo) || 0;

  let rank = 'C';
  if (totalScore >= 86000) rank = 'S+';
  else if (totalScore >= 72000) rank = 'S';
  else if (totalScore >= 54000) rank = 'A';
  else if (totalScore >= 36000) rank = 'B';

  return {
    totalScore,
    rank,
    goldenFlags,
    foundTreasures,
    clearedCities,
    maxCombo,
    title: getExplorerTitle(foundTreasures),
  };
}

export function calculateAsiaFinalGrade(save) {
  return calculateWorldFinalGrade(save);
}
