export const TIME_LIMIT_SECONDS = 120;

export function getQuizPoints(attemptIndex) {
  if (attemptIndex === 0) return 20;
  if (attemptIndex === 1) return 12;
  if (attemptIndex === 2) return 6;
  return 0;
}

export function getSpeedBonus(elapsedSeconds) {
  if (elapsedSeconds <= 60) return 30;
  if (elapsedSeconds <= 90) return 15;
  return 0;
}

export function getStreakBonus(nextStreak) {
  if (nextStreak >= 3) return 40;
  if (nextStreak === 2) return 20;
  return 0;
}

export function getTitle(clearedCount) {
  if (clearedCount >= 13) return '전설의 인터폴';
  if (clearedCount >= 6) return '베테랑 수사관';
  return '견습 탐정';
}

export function calculateCaseScore({
  quizPointsList,
  allFirstTry,
  finalCorrect,
  timedOut,
  elapsedSeconds,
  currentStreak,
}) {
  const quizTotal = quizPointsList.reduce((sum, p) => sum + p, 0);
  const success = Boolean(finalCorrect && !timedOut);

  if (!success) {
    return {
      success: false,
      quizTotal,
      solveBonus: 0,
      perfectBonus: 0,
      speedBonus: 0,
      streakBonus: 0,
      totalScore: quizTotal,
      nextStreak: 0,
    };
  }

  const nextStreak = currentStreak + 1;
  const solveBonus = 50;
  const perfectBonus = allFirstTry ? 40 : 0;
  const speedBonus = getSpeedBonus(elapsedSeconds);
  const streakBonus = getStreakBonus(nextStreak);
  const totalScore = quizTotal + solveBonus + perfectBonus + speedBonus + streakBonus;

  return {
    success: true,
    quizTotal,
    solveBonus,
    perfectBonus,
    speedBonus,
    streakBonus,
    totalScore,
    nextStreak,
  };
}
