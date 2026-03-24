/**
 * calendar.js – Kalender- och datumhjälpfunktioner (F8, F11, F12, F13)
 *
 * ISO 8601 veckonummer, kvartalstillhörighet, datumformatering m.m.
 */

'use strict';

const Calendar = (() => {
  const MONTHS_SV = [
    'Januari', 'Februari', 'Mars', 'April', 'Maj', 'Juni',
    'Juli', 'Augusti', 'September', 'Oktober', 'November', 'December',
  ];

  const MONTHS_SHORT_SV = [
    'Jan', 'Feb', 'Mar', 'Apr', 'Maj', 'Jun',
    'Jul', 'Aug', 'Sep', 'Okt', 'Nov', 'Dec',
  ];

  const WEEKDAYS_SV = ['Sön', 'Mån', 'Tis', 'Ons', 'Tor', 'Fre', 'Lör'];

  // Kvartalsdefinitioner – månad 0-indexerad
  const QUARTERS = {
    Q1: { months: [0, 1, 2], label: 'Q1', name: 'Kvartal 1', range: 'Jan–Mar' },
    Q2: { months: [3, 4, 5], label: 'Q2', name: 'Kvartal 2', range: 'Apr–Jun' },
    Q3: { months: [6, 7, 8], label: 'Q3', name: 'Kvartal 3', range: 'Jul–Sep' },
    Q4: { months: [9, 10, 11], label: 'Q4', name: 'Kvartal 4', range: 'Okt–Dec' },
  };

  /**
   * ISO 8601 veckonummer (F11)
   * @param {Date} date
   * @returns {number}
   */
  function isoWeekNumber(date) {
    const d = new Date(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()));
    // ISO weekday: måndag = 1, söndag = 7
    const dayNum = d.getUTCDay() || 7;
    d.setUTCDate(d.getUTCDate() + 4 - dayNum);
    const yearStart = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
    return Math.ceil((((d - yearStart) / 86400000) + 1) / 7);
  }

  /**
   * ISO-veckoår (år som veckan tillhör)
   */
  function isoWeekYear(date) {
    const d = new Date(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()));
    const dayNum = d.getUTCDay() || 7;
    d.setUTCDate(d.getUTCDate() + 4 - dayNum);
    return d.getUTCFullYear();
  }

  /**
   * Antal veckor i ett år (52 eller 53) enligt ISO 8601
   */
  function isoWeeksInYear(year) {
    // År har 53 veckor om 1 januari eller 31 december är en torsdag
    const jan1 = new Date(year, 0, 1).getDay();
    const dec31 = new Date(year, 11, 31).getDay();
    return (jan1 === 4 || dec31 === 4) ? 53 : 52;
  }

  /**
   * Vilket kvartal tillhör ett datum?
   * @param {Date} date
   * @returns {'Q1'|'Q2'|'Q3'|'Q4'}
   */
  function quarterOf(date) {
    const month = date.getMonth();
    if (month <= 2) return 'Q1';
    if (month <= 5) return 'Q2';
    if (month <= 8) return 'Q3';
    return 'Q4';
  }

  /**
   * Vilket kvartal tillhör en månad (0-indexerad)?
   */
  function quarterOfMonth(month) {
    if (month <= 2) return 'Q1';
    if (month <= 5) return 'Q2';
    if (month <= 8) return 'Q3';
    return 'Q4';
  }

  /**
   * Returnerar vinkeln (i grader) för ett datum i årshjulet.
   * 0° = 1 januari, 360° = 31 december.
   * Tar hänsyn till skottår (F12).
   */
  function dateToAngle(date) {
    const year = date.getFullYear();
    const startOfYear = new Date(year, 0, 1);
    const endOfYear = new Date(year + 1, 0, 1);
    const total = endOfYear - startOfYear;
    const elapsed = date - startOfYear;
    return (elapsed / total) * 360;
  }

  /**
   * Omvandla vinkel till datum (approximativt)
   */
  function angleToDayOfYear(angle, year) {
    const startOfYear = new Date(year, 0, 1);
    const endOfYear = new Date(year + 1, 0, 1);
    const total = endOfYear - startOfYear;
    const ms = (angle / 360) * total;
    return new Date(startOfYear.getTime() + ms);
  }

  /**
   * Formatera datum som "D månadsnamn ÅÅÅÅ" (svenska)
   */
  function formatDateSv(date) {
    if (!date) return '';
    return `${date.getDate()} ${MONTHS_SV[date.getMonth()].toLowerCase()} ${date.getFullYear()}`;
  }

  /**
   * Formatera datum kort: "D mmm" (t.ex. "1 jan")
   */
  function formatDateShort(date) {
    if (!date) return '';
    return `${date.getDate()} ${MONTHS_SHORT_SV[date.getMonth()].toLowerCase()}`;
  }

  /**
   * Formatera datum till ISO-sträng "YYYY-MM-DD"
   */
  function toISODateString(date) {
    const y = date.getFullYear();
    const m = String(date.getMonth() + 1).padStart(2, '0');
    const d = String(date.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }

  /**
   * Parsa ISO-datumsträng "YYYY-MM-DD" till Date (lokal tid)
   */
  function parseISODate(str) {
    if (!str) return null;
    const [y, m, d] = str.split('-').map(Number);
    return new Date(y, m - 1, d);
  }

  /**
   * Antal dagar kvar till ett datum från idag
   */
  function daysUntil(date) {
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const target = new Date(date);
    target.setHours(0, 0, 0, 0);
    return Math.round((target - today) / 86400000);
  }

  /**
   * Generera alla datum i ett år, grupperade per månad
   * @returns {Array<{month: number, name: string, days: Date[]}>}
   */
  function getYearCalendar(year) {
    const months = [];
    for (let m = 0; m < 12; m++) {
      const daysInMonth = new Date(year, m + 1, 0).getDate();
      const days = [];
      for (let d = 1; d <= daysInMonth; d++) {
        days.push(new Date(year, m, d));
      }
      months.push({ month: m, name: MONTHS_SV[m], shortName: MONTHS_SHORT_SV[m], days });
    }
    return months;
  }

  /**
   * Alla veckostarter (måndag) för ett givet år
   * @returns {Array<{weekNum: number, monday: Date}>}
   */
  function getWeeksOfYear(year) {
    const weeks = [];
    const seen = new Set();
    // Iterera dag för dag
    let d = new Date(year, 0, 1);
    const end = new Date(year + 1, 0, 1);
    while (d < end) {
      const wn = isoWeekNumber(d);
      const wy = isoWeekYear(d);
      const key = `${wy}-${wn}`;
      if (!seen.has(key)) {
        seen.add(key);
        // Hitta måndagen denna vecka
        const dow = d.getDay() || 7; // 1=mån, 7=sön
        const monday = new Date(d);
        monday.setDate(d.getDate() - (dow - 1));
        weeks.push({ weekNum: wn, isoYear: wy, monday: new Date(monday) });
      }
      d.setDate(d.getDate() + 1);
    }
    // Sortera på veckonummer (hantera att v52/53 från föregående år kan finnas)
    weeks.sort((a, b) => a.monday - b.monday);
    return weeks;
  }

  /**
   * Returnera startdatum för ett kvartal
   */
  function quarterStart(year, q) {
    const starts = { Q1: [0, 1], Q2: [3, 1], Q3: [6, 1], Q4: [9, 1] };
    const [month, day] = starts[q];
    return new Date(year, month, day);
  }

  /**
   * Returnera slutdatum för ett kvartal
   */
  function quarterEnd(year, q) {
    const ends = { Q1: [2, 31], Q2: [5, 30], Q3: [8, 30], Q4: [11, 31] };
    const [month, day] = ends[q];
    return new Date(year, month, day);
  }

  /**
   * Uppdatera en händelses datum till nästa år (för återkommande händelser, F3)
   * Hanterar skottår korrekt (F12)
   */
  function rollToNextYear(date) {
    const nextYear = date.getFullYear() + 1;
    const m = date.getMonth();
    const d = date.getDate();
    // Om det är 29 feb och nästa år inte är skottår, flytta till 28 feb
    if (m === 1 && d === 29 && !Holidays.isLeapYear(nextYear)) {
      return new Date(nextYear, 1, 28);
    }
    return new Date(nextYear, m, d);
  }

  return {
    MONTHS_SV,
    MONTHS_SHORT_SV,
    WEEKDAYS_SV,
    QUARTERS,
    isoWeekNumber,
    isoWeekYear,
    isoWeeksInYear,
    quarterOf,
    quarterOfMonth,
    dateToAngle,
    angleToDayOfYear,
    formatDateSv,
    formatDateShort,
    toISODateString,
    parseISODate,
    daysUntil,
    getYearCalendar,
    getWeeksOfYear,
    quarterStart,
    quarterEnd,
    rollToNextYear,
  };
})();
