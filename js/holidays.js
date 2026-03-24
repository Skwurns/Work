/**
 * holidays.js – Svenska helgdagar (F9, F10, F12)
 *
 * Beräknar alla svenska helgdagar för ett givet år.
 * Rörliga helgdagar baseras på påskalgorimen (Meeus/Jones/Butcher).
 */

'use strict';

const Holidays = (() => {
  /**
   * Beräknar påskdagen (Påskdagen) för ett givet år.
   * Algoritm: Meeus/Jones/Butcher
   * @param {number} year
   * @returns {Date}
   */
  function easterSunday(year) {
    const a = year % 19;
    const b = Math.floor(year / 100);
    const c = year % 100;
    const d = Math.floor(b / 4);
    const e = b % 4;
    const f = Math.floor((b + 8) / 25);
    const g = Math.floor((b - f + 1) / 3);
    const h = (19 * a + b - d - g + 15) % 30;
    const i = Math.floor(c / 4);
    const k = c % 4;
    const l = (32 + 2 * e + 2 * i - h - k) % 7;
    const m = Math.floor((a + 11 * h + 22 * l) / 451);
    const month = Math.floor((h + l - 7 * m + 114) / 31); // 1-based
    const day = ((h + l - 7 * m + 114) % 31) + 1;
    return new Date(year, month - 1, day);
  }

  /**
   * Returnerar Midsommarafton (fredag närmast 24 juni).
   * Midsommarafton = fredag före eller på 24 juni, minst 19 juni.
   * Enligt svensk lag: fredag som infaller 19–25 juni.
   */
  function midsommarafton(year) {
    // Midsommarafton = fredag i perioden 19–25 juni
    for (let day = 19; day <= 25; day++) {
      const d = new Date(year, 5, day); // Juni = månad 5
      if (d.getDay() === 5) return d; // 5 = fredag
    }
    return null;
  }

  /**
   * Midsommardagen = lördag i perioden 20–26 juni
   */
  function midsommardagen(year) {
    for (let day = 20; day <= 26; day++) {
      const d = new Date(year, 5, day);
      if (d.getDay() === 6) return d; // 6 = lördag
    }
    return null;
  }

  /**
   * Alla helgons dag = lördag i perioden 31 okt – 6 nov
   */
  function allaHelgonsDag(year) {
    for (let day = 31; ; day++) {
      const d = new Date(year, 9, day); // Oktober = 9
      if (d.getDay() === 6) return d;
      if (d.getMonth() > 10) break; // säkerhet
    }
    // Fallback: sök i november
    for (let day = 1; day <= 6; day++) {
      const d = new Date(year, 10, day); // November = 10
      if (d.getDay() === 6) return d;
    }
    return null;
  }

  /**
   * addDays – hjälpfunktion
   */
  function addDays(date, n) {
    const d = new Date(date);
    d.setDate(d.getDate() + n);
    return d;
  }

  /**
   * Returnerar alla svenska helgdagar för ett givet år.
   * @param {number} year
   * @returns {Array<{date: Date, name: string, type: 'fixed'|'movable', isHalfDay: boolean}>}
   */
  function getHolidays(year) {
    const easter = easterSunday(year);
    const midsommarAfton = midsommarafton(year);
    const midsommarDagen = midsommardagen(year);
    const allaHelgon = allaHelgonsDag(year);

    const holidays = [
      // Fasta helgdagar
      { date: new Date(year, 0, 1),  name: 'Nyårsdagen',        type: 'fixed',   isHalfDay: false },
      { date: new Date(year, 0, 6),  name: 'Trettondedag jul',  type: 'fixed',   isHalfDay: false },
      { date: new Date(year, 4, 1),  name: 'Första maj',        type: 'fixed',   isHalfDay: false },
      { date: new Date(year, 5, 6),  name: 'Nationaldagen',     type: 'fixed',   isHalfDay: false },
      { date: new Date(year, 11, 24), name: 'Julafton',         type: 'fixed',   isHalfDay: true  },
      { date: new Date(year, 11, 25), name: 'Juldagen',         type: 'fixed',   isHalfDay: false },
      { date: new Date(year, 11, 26), name: 'Annandag jul',     type: 'fixed',   isHalfDay: false },
      { date: new Date(year, 11, 31), name: 'Nyårsafton',       type: 'fixed',   isHalfDay: true  },

      // Rörliga helgdagar baserade på påsk
      { date: addDays(easter, -2),  name: 'Långfredagen',       type: 'movable', isHalfDay: false },
      { date: addDays(easter, -1),  name: 'Påskafton',          type: 'movable', isHalfDay: true  },
      { date: easter,               name: 'Påskdagen',          type: 'movable', isHalfDay: false },
      { date: addDays(easter, 1),   name: 'Annandag påsk',      type: 'movable', isHalfDay: false },
      { date: addDays(easter, 39),  name: 'Kristi himmelsfärd', type: 'movable', isHalfDay: false },
      { date: addDays(easter, 49),  name: 'Pingstdagen',        type: 'movable', isHalfDay: false },

      // Midsommar
      { date: midsommarAfton,       name: 'Midsommarafton',     type: 'movable', isHalfDay: true  },
      { date: midsommarDagen,       name: 'Midsommardagen',     type: 'movable', isHalfDay: false },

      // Alla helgons dag
      { date: allaHelgon,           name: 'Alla helgons dag',   type: 'movable', isHalfDay: false },
    ];

    // Hantera skottår (F12): 29 februari finns bara i skottår
    if (isLeapYear(year)) {
      holidays.push({
        date: new Date(year, 1, 29),
        name: 'Skottdagen',
        type: 'fixed',
        isHalfDay: false,
        isLeapDay: true,
      });
    }

    // Sortera på datum
    holidays.sort((a, b) => a.date - b.date);
    return holidays;
  }

  /**
   * Skottår-kontroll (F12)
   */
  function isLeapYear(year) {
    return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
  }

  /**
   * Returnerar en Map<string, HolidayObject> med nyckel "YYYY-MM-DD"
   */
  function getHolidayMap(year) {
    const map = new Map();
    for (const h of getHolidays(year)) {
      if (h.date) {
        map.set(toDateKey(h.date), h);
      }
    }
    return map;
  }

  /**
   * Konvertera datum till strängnyckeln "YYYY-MM-DD"
   */
  function toDateKey(date) {
    const y = date.getFullYear();
    const m = String(date.getMonth() + 1).padStart(2, '0');
    const d = String(date.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }

  /**
   * Kontrollera om ett datum är en röd dag (helgdag, lördag eller söndag)
   */
  function isRedDay(date, holidayMap) {
    const dow = date.getDay();
    if (dow === 0 || dow === 6) return true; // söndag eller lördag
    return holidayMap.has(toDateKey(date));
  }

  /**
   * Kontrollera om ett datum är en arbetsdag
   */
  function isWorkday(date, holidayMap) {
    return !isRedDay(date, holidayMap);
  }

  /**
   * Hitta närmast föregående arbetsdag om datumet är en röd dag
   * @returns {{ date: Date, adjusted: boolean }}
   */
  function nearestPrevWorkday(date, holidayMap) {
    let d = new Date(date);
    if (isWorkday(d, holidayMap)) return { date: d, adjusted: false };
    while (!isWorkday(d, holidayMap)) {
      d.setDate(d.getDate() - 1);
    }
    return { date: d, adjusted: true };
  }

  /**
   * Räkna antal arbetsdagar mellan två datum (exklusive slutdatum)
   */
  function workdaysBetween(from, to, holidayMap) {
    let count = 0;
    let d = new Date(from);
    while (d < to) {
      if (isWorkday(d, holidayMap)) count++;
      d.setDate(d.getDate() + 1);
    }
    return count;
  }

  return {
    getHolidays,
    getHolidayMap,
    isLeapYear,
    isRedDay,
    isWorkday,
    nearestPrevWorkday,
    workdaysBetween,
    toDateKey,
    easterSunday,
  };
})();
