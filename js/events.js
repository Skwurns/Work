/**
 * events.js – Händelsehantering och lagring (F2, F3, F8)
 *
 * Lagrar händelser i localStorage och hanterar återkommande händelser.
 */

'use strict';

const EventStore = (() => {
  const STORAGE_KEY = 'arshjul_events';
  let _events = [];

  /** Generera ett unikt ID */
  function generateId() {
    return `ev_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  }

  /** Ladda händelser från localStorage */
  function load() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      _events = raw ? JSON.parse(raw) : [];
    } catch {
      _events = [];
    }
    return _events;
  }

  /** Spara händelser till localStorage */
  function save() {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(_events));
  }

  /** Returnera alla händelser (kopia) */
  function getAll() {
    return [..._events];
  }

  /**
   * Lägg till en ny händelse (F2)
   * @param {Object} eventData
   * @param {string} eventData.name – Namn (obligatoriskt)
   * @param {string} eventData.date – ISO-datum "YYYY-MM-DD" (obligatoriskt)
   * @param {string} eventData.quarter – 'Q1'|'Q2'|'Q3'|'Q4' (obligatoriskt)
   * @param {boolean} eventData.recurring – Återkommande varje år (F3)
   * @param {string} [eventData.description]
   * @param {string} [eventData.category]
   * @returns {Object} Den skapade händelsen
   */
  function add(eventData) {
    const event = {
      id:          generateId(),
      name:        String(eventData.name).trim(),
      date:        eventData.date,
      quarter:     eventData.quarter,
      recurring:   Boolean(eventData.recurring),
      description: eventData.description || '',
      category:    eventData.category || 'general',
      createdAt:   new Date().toISOString(),
    };
    _events.push(event);
    save();
    return event;
  }

  /**
   * Uppdatera en befintlig händelse
   */
  function update(id, changes) {
    const idx = _events.findIndex(e => e.id === id);
    if (idx === -1) return null;
    _events[idx] = { ..._events[idx], ...changes, id };
    save();
    return _events[idx];
  }

  /**
   * Ta bort en händelse
   */
  function remove(id) {
    const before = _events.length;
    _events = _events.filter(e => e.id !== id);
    if (_events.length < before) {
      save();
      return true;
    }
    return false;
  }

  /**
   * Hämta händelser för ett specifikt år (F8).
   * Återkommande händelser från tidigare år rullas till det valda året (F3).
   * @param {number} year
   * @returns {Array}
   */
  function getForYear(year) {
    const result = [];
    const seen = new Set();

    for (const ev of _events) {
      const evDate = Calendar.parseISODate(ev.date);
      if (!evDate) continue;
      const evYear = evDate.getFullYear();

      if (evYear === year) {
        // Händelse skapad för detta år
        result.push({ ...ev, _resolvedDate: evDate, _rollover: false });
        seen.add(ev.id + '_' + year);
      } else if (ev.recurring && evYear < year) {
        // Återkommande händelse från ett tidigare år – rulla till detta år (F3)
        const key = ev.id + '_' + year;
        if (!seen.has(key)) {
          const rolledDate = rollEventToYear(evDate, year);
          const dateStr = Calendar.toISODateString(rolledDate);
          result.push({
            ...ev,
            date: dateStr,
            _resolvedDate: rolledDate,
            _rollover: true,
            _originalYear: evYear,
          });
          seen.add(key);
        }
      }
    }

    // Sortera på datum
    result.sort((a, b) => a._resolvedDate - b._resolvedDate);
    return result;
  }

  /**
   * Rulla ett datums dag+månad till ett nytt år, hanterar skottår (F12)
   */
  function rollEventToYear(date, targetYear) {
    const m = date.getMonth();
    const d = date.getDate();
    // 29 februari i icke-skottår → 28 februari
    if (m === 1 && d === 29 && !Holidays.isLeapYear(targetYear)) {
      return new Date(targetYear, 1, 28);
    }
    return new Date(targetYear, m, d);
  }

  /**
   * Hämta en enstaka händelse med ID
   */
  function getById(id) {
    return _events.find(e => e.id === id) || null;
  }

  /**
   * Importera demodata om localStorage är tom
   */
  function seedDemoData(year) {
    if (_events.length > 0) return;
    const demos = [
      {
        name: 'Bokslut Q1',
        date: `${year}-03-31`,
        quarter: 'Q1',
        recurring: true,
        description: 'Kvartalsrapport och bokslut för Q1',
        category: 'finance',
      },
      {
        name: 'Medarbetarsamtal',
        date: `${year}-04-15`,
        quarter: 'Q2',
        recurring: true,
        description: 'Individuella medarbetarsamtal med hela teamet',
        category: 'hr',
      },
      {
        name: 'Halvårsstrategi',
        date: `${year}-06-30`,
        quarter: 'Q2',
        recurring: false,
        description: 'Halvårsutvärdering och strategijustering',
        category: 'strategy',
      },
      {
        name: 'Bokslut Q3',
        date: `${year}-09-30`,
        quarter: 'Q3',
        recurring: true,
        description: 'Kvartalsrapport och bokslut för Q3',
        category: 'finance',
      },
      {
        name: 'Budgetarbete',
        date: `${year}-10-01`,
        quarter: 'Q4',
        recurring: true,
        description: 'Budgetprocess inför kommande år',
        category: 'finance',
      },
      {
        name: 'Årsredovisning',
        date: `${year}-12-31`,
        quarter: 'Q4',
        recurring: true,
        description: 'Slutlig årsredovisning',
        category: 'compliance',
      },
    ];
    for (const d of demos) add(d);
  }

  // Initialisera vid laddning
  load();

  return {
    load,
    getAll,
    getForYear,
    getById,
    add,
    update,
    remove,
    seedDemoData,
  };
})();
