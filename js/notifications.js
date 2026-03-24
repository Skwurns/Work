/**
 * notifications.js – Larmsystem (F4, F5, F6, F13)
 *
 * Genererar larm 60 och 30 dagar innan deadlines.
 * Flaggar om deadline/larmdag infaller på röd dag.
 */

'use strict';

const Notifications = (() => {
  /**
   * Beräkna larmstatus för en händelse.
   *
   * @param {Object} event – Händelse med _resolvedDate
   * @param {Map} holidayMap – Karta med helgdagar för aktuellt år
   * @returns {Object} Larmstatus
   */
  function getAlarmStatus(event, holidayMap) {
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    const deadline = new Date(event._resolvedDate);
    deadline.setHours(0, 0, 0, 0);

    const daysLeft = Math.round((deadline - today) / 86400000);

    // Beräkna 60- och 30-dagarslarmdatum
    const alarm60Date = new Date(deadline);
    alarm60Date.setDate(alarm60Date.getDate() - 60);

    const alarm30Date = new Date(deadline);
    alarm30Date.setDate(alarm30Date.getDate() - 30);

    // Kontrollera om larmdag eller deadline infaller på röd dag (F6)
    const deadlineRedDay = Holidays.isRedDay(deadline, holidayMap);
    const alarm60RedDay  = Holidays.isRedDay(alarm60Date, holidayMap);
    const alarm30RedDay  = Holidays.isRedDay(alarm30Date, holidayMap);

    // Föreslagen arbetsdag om röd dag (F6)
    const deadlineSuggested = deadlineRedDay
      ? Holidays.nearestPrevWorkday(deadline, holidayMap)
      : { date: deadline, adjusted: false };

    const alarm60Suggested = alarm60RedDay
      ? Holidays.nearestPrevWorkday(alarm60Date, holidayMap)
      : { date: alarm60Date, adjusted: false };

    const alarm30Suggested = alarm30RedDay
      ? Holidays.nearestPrevWorkday(alarm30Date, holidayMap)
      : { date: alarm30Date, adjusted: false };

    // Aktiva larm baserat på dagar kvar
    const isAlarm60Active = daysLeft >= 0 && daysLeft <= 60;
    const isAlarm30Active = daysLeft >= 0 && daysLeft <= 30;
    const isOverdue      = daysLeft < 0;

    // Arbetsdagar kvar (F13)
    const workdaysLeft = daysLeft >= 0
      ? Holidays.workdaysBetween(today, deadline, holidayMap)
      : 0;

    return {
      daysLeft,
      workdaysLeft,
      isOverdue,
      isAlarm60Active,
      isAlarm30Active,
      alarm60Date,
      alarm30Date,
      alarm60RedDay,
      alarm30RedDay,
      deadlineRedDay,
      deadlineSuggested,
      alarm60Suggested,
      alarm30Suggested,
      // Samlad larm-nivå: 'overdue' > 'alarm30' > 'alarm60' > 'normal'
      level: isOverdue ? 'overdue'
           : isAlarm30Active ? 'alarm30'
           : isAlarm60Active ? 'alarm60'
           : 'normal',
    };
  }

  /**
   * Beräkna larmstatus för alla händelser i ett år.
   * @returns {Array<{event, alarm}>}
   */
  function getAlarmsForYear(events, holidayMap) {
    return events.map(ev => ({
      event: ev,
      alarm: getAlarmStatus(ev, holidayMap),
    }));
  }

  /**
   * Samla de händelser som kräver omedelbar uppmärksamhet
   * (dvs. aktiva 30- eller 60-dagars larm)
   */
  function getActiveAlerts(events, holidayMap) {
    const alerts = [];
    for (const ev of events) {
      const alarm = getAlarmStatus(ev, holidayMap);
      if (alarm.level !== 'normal') {
        alerts.push({ event: ev, alarm });
      }
    }
    // Sortera: förfallna och närmast deadline först
    alerts.sort((a, b) => a.alarm.daysLeft - b.alarm.daysLeft);
    return alerts;
  }

  /**
   * Skapa HTML för larmbanderollen
   */
  function renderAlarmBanner(alerts) {
    const banner = document.getElementById('alarm-banner');
    if (!banner) return;

    if (alerts.length === 0) {
      banner.classList.add('hidden');
      banner.innerHTML = '';
      return;
    }

    banner.classList.remove('hidden');
    const items = alerts.map(({ event, alarm }) => {
      const cls = alarm.level;
      let msg = '';
      if (alarm.isOverdue) {
        msg = `<strong>${escHtml(event.name)}</strong> – förföll för ${Math.abs(alarm.daysLeft)} dag${Math.abs(alarm.daysLeft) === 1 ? '' : 'ar'} sedan`;
      } else if (alarm.isAlarm30Active) {
        msg = `<strong>${escHtml(event.name)}</strong> – ${alarm.daysLeft} dag${alarm.daysLeft === 1 ? '' : 'ar'} kvar (30-dagarslarm)`;
      } else {
        msg = `<strong>${escHtml(event.name)}</strong> – ${alarm.daysLeft} dag${alarm.daysLeft === 1 ? '' : 'ar'} kvar (60-dagarslarm)`;
      }

      // Röd-dag-varning (F6)
      let redDayWarning = '';
      if (alarm.deadlineRedDay) {
        const sugg = Calendar.formatDateShort(alarm.deadlineSuggested.date);
        redDayWarning = ` <span class="red-day-warning">⚠ Deadline på röd dag – föreslagen arbetsdag: ${escHtml(sugg)}</span>`;
      }

      return `<div class="alarm-item ${cls}">${msg}${redDayWarning}</div>`;
    }).join('');

    banner.innerHTML = `<div class="alarm-banner-inner">${items}</div>`;
  }

  /**
   * Generera HTML-tooltip för en händelse
   */
  function renderEventTooltip(event, alarm, holidayMap) {
    const dateStr = Calendar.formatDateSv(event._resolvedDate);
    const wn = Calendar.isoWeekNumber(event._resolvedDate);

    let html = `<div class="tooltip-name">${escHtml(event.name)}</div>`;
    html += `<div class="tooltip-date">${escHtml(dateStr)} (v.${wn})</div>`;

    if (event.description) {
      html += `<div class="tooltip-desc">${escHtml(event.description)}</div>`;
    }

    if (event.recurring) {
      html += `<div class="tooltip-tag recurring">Återkommande</div>`;
    }

    if (alarm.isOverdue) {
      html += `<div class="tooltip-alarm overdue">Förfallen (${Math.abs(alarm.daysLeft)} dagar sedan)</div>`;
    } else if (alarm.isAlarm30Active) {
      html += `<div class="tooltip-alarm alarm30">30-dagarslarm: ${alarm.daysLeft} dagar kvar</div>`;
      html += `<div class="tooltip-workdays">${alarm.workdaysLeft} arbetsdagar kvar</div>`;
    } else if (alarm.isAlarm60Active) {
      html += `<div class="tooltip-alarm alarm60">60-dagarslarm: ${alarm.daysLeft} dagar kvar</div>`;
      html += `<div class="tooltip-workdays">${alarm.workdaysLeft} arbetsdagar kvar</div>`;
    }

    if (alarm.deadlineRedDay) {
      const sugg = Calendar.formatDateShort(alarm.deadlineSuggested.date);
      html += `<div class="tooltip-redday">⚠ Deadline på röd dag – föreslagen: ${escHtml(sugg)}</div>`;
    }

    return html;
  }

  function escHtml(str) {
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  return {
    getAlarmStatus,
    getAlarmsForYear,
    getActiveAlerts,
    renderAlarmBanner,
    renderEventTooltip,
  };
})();
