/**
 * Rádió69 dátumalapú indítóképernyő-beállításai.
 * A Date helyi időzónáját használjuk, az évszámot szándékosan nem vizsgáljuk,
 * így a szilveszteri és újévi megjelenés minden évben automatikusan ismétlődik.
 */
export type NewYearSplashDay = 'new-years-eve' | 'new-years-day' | null;

export function getNewYearSplashDay(date: Date = new Date()): NewYearSplashDay {
  const month = date.getMonth();
  const day = date.getDate();

  if (month === 11 && day === 31) return 'new-years-eve';
  if (month === 0 && day === 1) return 'new-years-day';
  return null;
}

/** Karácsonyi logó december 1–30. December 31-én már az újévi/általános logó látszik. */
export function isChristmasLogoPeriod(date: Date = new Date()): boolean {
  return date.getMonth() === 11 && date.getDate() >= 1 && date.getDate() <= 30;
}
