/**
 * app.js – Huvudkontroller för årshjulet
 *
 * Koordinerar alla moduler: EventStore, Calendar, Holidays,
 * Notifications, WheelRenderer och UI.
 */

'use strict';

const App = (() => {
  let currentYear = new Date().getFullYear();
  let currentView = 'wheel'; // 'wheel' | 'list'
  let holidayMap  = null;
  let yearEvents  = [];      // Händelser med alarm för aktuellt år
  let tooltipTimeout = null;

  // ─────────────────────────────────────────────
  // Initialisering
  // ─────────────────────────────────────────────
  function init() {
    // Sätt demodata om tomt
    EventStore.seedDemoData(currentYear);

    // Bygg kalender för aktuellt år
    refreshYear();

    // Bind UI-händelser
    bindUI();

    // Starta tooltip-lyssnare på SVG-hjulet
    bindWheelTooltips();
  }

  // ─────────────────────────────────────────────
  // Kalenderuppdatering (F8)
  // ─────────────────────────────────────────────
  function refreshYear() {
    holidayMap = Holidays.getHolidayMap(currentYear);

    // Hämta händelser för detta år (inkl. återkommande)
    const rawEvents = EventStore.getForYear(currentYear);

    // Berika med larmstatus
    yearEvents = Notifications.getAlarmsForYear(rawEvents, holidayMap);

    // Uppdatera år-visning
    document.getElementById('current-year-display').textContent = currentYear;

    // Rendera vald vy
    if (currentView === 'wheel') {
      renderWheel();
    } else {
      renderList();
    }

    // Alarm-banner
    const alerts = Notifications.getActiveAlerts(rawEvents, holidayMap);
    Notifications.renderAlarmBanner(alerts);
  }

  // ─────────────────────────────────────────────
  // Hjulrendring
  // ─────────────────────────────────────────────
  function renderWheel() {
    WheelRenderer.render(currentYear, yearEvents, holidayMap, (event) => {
      openModal(event);
    });
  }

  // ─────────────────────────────────────────────
  // Listrendring (F1, F7)
  // ─────────────────────────────────────────────
  function renderList() {
    const quarters = ['Q1', 'Q2', 'Q3', 'Q4'];
    for (const q of quarters) {
      const container = document.getElementById(`${q.toLowerCase()}-events`);
      if (!container) continue;
      container.innerHTML = '';

      // Filtrera händelser för detta kvartal
      const qEvents = yearEvents.filter(({ event }) => event.quarter === q);

      if (qEvents.length === 0) {
        container.innerHTML = '<div class="empty-quarter">Inga händelser</div>';
        continue;
      }

      for (const { event, alarm } of qEvents) {
        container.appendChild(buildEventCard(event, alarm));
      }

      // Helgdagar för kvartalet
      const holidaySection = buildHolidayList(q);
      if (holidaySection) container.appendChild(holidaySection);
    }
  }

  /** Bygg ett händelsekort */
  function buildEventCard(event, alarm) {
    const card = document.createElement('div');
    card.className = `event-card category-${event.category} alarm-${alarm.level}`;
    card.dataset.eventId = event.id;

    const dateStr  = Calendar.formatDateSv(event._resolvedDate);
    const weekNum  = Calendar.isoWeekNumber(event._resolvedDate);
    const catLabel = getCategoryLabel(event.category);

    // Alarm-badge
    let alarmBadge = '';
    if (alarm.isOverdue) {
      alarmBadge = '<span class="badge badge-overdue">Förfallen</span>';
    } else if (alarm.isAlarm30Active) {
      alarmBadge = `<span class="badge badge-30">30d larm – ${alarm.daysLeft}d kvar</span>`;
    } else if (alarm.isAlarm60Active) {
      alarmBadge = `<span class="badge badge-60">60d larm – ${alarm.daysLeft}d kvar</span>`;
    }

    // Röd-dag-varning (F6)
    let redDayNote = '';
    if (alarm.deadlineRedDay) {
      const sugg = Calendar.formatDateShort(alarm.deadlineSuggested.date);
      redDayNote = `<div class="red-day-note">⚠ Deadline på röd dag – föreslagen arbetsdag: <strong>${esc(sugg)}</strong></div>`;
    }

    card.innerHTML = `
      <div class="event-card-header">
        <span class="event-name">${esc(event.name)}</span>
        ${event.recurring ? '<span class="recurring-icon" title="Återkommande">↻</span>' : ''}
        ${alarmBadge}
      </div>
      <div class="event-meta">
        <span class="event-date">${esc(dateStr)}</span>
        <span class="event-week">v.${weekNum}</span>
        <span class="event-category">${esc(catLabel)}</span>
        ${alarm.isAlarm60Active ? `<span class="workdays">${alarm.workdaysLeft} arbetsdagar kvar</span>` : ''}
      </div>
      ${event.description ? `<div class="event-desc">${esc(event.description)}</div>` : ''}
      ${redDayNote}
    `;

    card.addEventListener('click', () => openModal(event));
    return card;
  }

  /** Bygg helgdagslista för ett kvartal (F9) */
  function buildHolidayList(q) {
    const months = Calendar.QUARTERS[q].months;
    const holidays = Holidays.getHolidays(currentYear).filter(h => {
      if (!h.date) return false;
      return months.includes(h.date.getMonth());
    });
    if (holidays.length === 0) return null;

    const section = document.createElement('div');
    section.className = 'holiday-section';
    section.innerHTML = '<div class="holiday-section-title">Helgdagar</div>';

    for (const h of holidays) {
      const item = document.createElement('div');
      item.className = `holiday-item ${h.isHalfDay ? 'half-day' : 'full-day'}`;
      const dateStr = Calendar.formatDateShort(h.date);
      const wn = Calendar.isoWeekNumber(h.date);
      item.innerHTML = `<span class="hol-dot"></span><span class="hol-name">${esc(h.name)}</span><span class="hol-date">${esc(dateStr)} v.${wn}</span>`;
      section.appendChild(item);
    }
    return section;
  }

  // ─────────────────────────────────────────────
  // Modal – Lägg till / redigera händelse (F2)
  // ─────────────────────────────────────────────
  function openModal(event = null) {
    const modal     = document.getElementById('event-modal');
    const title     = document.getElementById('modal-title');
    const form      = document.getElementById('event-form');
    const deleteBtn = document.getElementById('delete-event-btn');
    const preview   = document.getElementById('alarm-preview');

    form.reset();
    preview.innerHTML = '';

    if (event) {
      title.textContent = 'Redigera händelse';
      document.getElementById('event-id').value          = event.id;
      document.getElementById('event-name').value        = event.name;
      document.getElementById('event-date').value        = event.date;
      document.getElementById('event-quarter').value     = event.quarter;
      document.getElementById('event-description').value = event.description || '';
      document.getElementById('event-category').value   = event.category || 'general';
      document.getElementById('event-recurring').checked = event.recurring;
      deleteBtn.style.display = 'inline-flex';
      updateAlarmPreview(event.date);
    } else {
      title.textContent = 'Ny händelse';
      document.getElementById('event-id').value = '';
      // Förval kvartal baserat på idag
      const todayQ = Calendar.quarterOf(new Date());
      document.getElementById('event-quarter').value = todayQ;
      deleteBtn.style.display = 'none';
    }

    modal.classList.remove('hidden');
    document.getElementById('event-name').focus();
  }

  function closeModal() {
    document.getElementById('event-modal').classList.add('hidden');
  }

  /** Visa larmförhandsgranskning i modalen */
  function updateAlarmPreview(dateStr) {
    const preview = document.getElementById('alarm-preview');
    if (!dateStr) { preview.innerHTML = ''; return; }

    const date = Calendar.parseISODate(dateStr);
    if (!date) { preview.innerHTML = ''; return; }

    const daysLeft = Calendar.daysUntil(date);
    const wn = Calendar.isoWeekNumber(date);
    const alarm60 = new Date(date); alarm60.setDate(alarm60.getDate() - 60);
    const alarm30 = new Date(date); alarm30.setDate(alarm30.getDate() - 30);

    const deadlineRed = Holidays.isRedDay(date, holidayMap);
    const a60Red      = Holidays.isRedDay(alarm60, holidayMap);
    const a30Red      = Holidays.isRedDay(alarm30, holidayMap);

    let html = `<div class="preview-title">Larmöversikt</div>`;
    html += `<div class="preview-row"><span>Deadline:</span> <strong>${Calendar.formatDateSv(date)}</strong> (v.${wn})`;
    if (deadlineRed) {
      const sugg = Holidays.nearestPrevWorkday(date, holidayMap);
      html += ` <span class="red-warn">⚠ Röd dag – föreslagen: ${Calendar.formatDateShort(sugg.date)}</span>`;
    }
    html += '</div>';

    html += `<div class="preview-row alarm-60"><span>60-dagarslarm:</span> ${Calendar.formatDateSv(alarm60)}`;
    if (a60Red) {
      const sugg = Holidays.nearestPrevWorkday(alarm60, holidayMap);
      html += ` <span class="red-warn">⚠ Röd dag – föreslagen: ${Calendar.formatDateShort(sugg.date)}</span>`;
    }
    html += '</div>';

    html += `<div class="preview-row alarm-30"><span>30-dagarslarm:</span> ${Calendar.formatDateSv(alarm30)}`;
    if (a30Red) {
      const sugg = Holidays.nearestPrevWorkday(alarm30, holidayMap);
      html += ` <span class="red-warn">⚠ Röd dag – föreslagen: ${Calendar.formatDateShort(sugg.date)}</span>`;
    }
    html += '</div>';

    if (daysLeft >= 0) {
      const wd = Holidays.workdaysBetween(new Date(), date, holidayMap);
      html += `<div class="preview-row"><span>Dagar kvar:</span> ${daysLeft} kalenderdagar / ${wd} arbetsdagar</div>`;
    } else {
      html += `<div class="preview-row overdue-note">Datumet har passerat (${Math.abs(daysLeft)} dagar sedan)</div>`;
    }

    preview.innerHTML = html;
  }

  // ─────────────────────────────────────────────
  // Formulärhantering
  // ─────────────────────────────────────────────
  function handleFormSubmit(e) {
    e.preventDefault();
    const id          = document.getElementById('event-id').value;
    const name        = document.getElementById('event-name').value.trim();
    const date        = document.getElementById('event-date').value;
    const quarter     = document.getElementById('event-quarter').value;
    const description = document.getElementById('event-description').value.trim();
    const category    = document.getElementById('event-category').value;
    const recurring   = document.getElementById('event-recurring').checked;

    if (!name || !date || !quarter) {
      alert('Namn, datum och kvartal är obligatoriska fält.');
      return;
    }

    if (id) {
      EventStore.update(id, { name, date, quarter, description, category, recurring });
    } else {
      EventStore.add({ name, date, quarter, description, category, recurring });
    }

    closeModal();
    refreshYear();
  }

  function handleDeleteEvent() {
    const id = document.getElementById('event-id').value;
    if (!id) return;
    if (confirm('Ta bort denna händelse?')) {
      EventStore.remove(id);
      closeModal();
      refreshYear();
    }
  }

  // ─────────────────────────────────────────────
  // Tooltip
  // ─────────────────────────────────────────────
  function bindWheelTooltips() {
    const svg     = document.getElementById('annual-wheel');
    const tooltip = document.getElementById('tooltip');
    if (!svg || !tooltip) return;

    svg.addEventListener('mousemove', (e) => {
      const dot = e.target.closest('.event-dot');
      if (!dot) {
        clearTimeout(tooltipTimeout);
        tooltip.classList.add('hidden');
        return;
      }

      // Hitta eventet via position
      const svgRect = svg.getBoundingClientRect();
      tooltip.style.left = (e.clientX - svgRect.left + 12) + 'px';
      tooltip.style.top  = (e.clientY - svgRect.top  + 12) + 'px';
    });

    svg.addEventListener('mouseleave', () => {
      clearTimeout(tooltipTimeout);
      tooltip.classList.add('hidden');
    });
  }

  // ─────────────────────────────────────────────
  // UI-bindningar
  // ─────────────────────────────────────────────
  function bindUI() {
    // År-navigation
    document.getElementById('prev-year').addEventListener('click', () => {
      currentYear--;
      refreshYear();
    });
    document.getElementById('next-year').addEventListener('click', () => {
      currentYear++;
      refreshYear();
    });

    // Vybyte
    document.getElementById('view-wheel').addEventListener('click', () => switchView('wheel'));
    document.getElementById('view-list').addEventListener('click',  () => switchView('list'));

    // Lägg till händelse
    document.getElementById('add-event-btn').addEventListener('click', () => openModal());

    // Modal stäng
    document.getElementById('modal-close').addEventListener('click', closeModal);
    document.getElementById('cancel-btn').addEventListener('click',  closeModal);
    document.getElementById('event-modal').addEventListener('click', (e) => {
      if (e.target === e.currentTarget) closeModal();
    });

    // Formulär
    document.getElementById('event-form').addEventListener('submit', handleFormSubmit);
    document.getElementById('delete-event-btn').addEventListener('click', handleDeleteEvent);

    // Datum-ändringsförhandsgranskning
    document.getElementById('event-date').addEventListener('change', (e) => {
      updateAlarmPreview(e.target.value);
      // Auto-fyll kvartal om tomt
      const qSel = document.getElementById('event-quarter');
      if (!qSel.value && e.target.value) {
        const d = Calendar.parseISODate(e.target.value);
        if (d) qSel.value = Calendar.quarterOf(d);
      }
    });

    // Tangentbord: ESC stänger modal
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') closeModal();
    });
  }

  function switchView(view) {
    currentView = view;
    document.getElementById('wheel-view').classList.toggle('active', view === 'wheel');
    document.getElementById('list-view').classList.toggle('active', view === 'list');
    document.getElementById('view-wheel').classList.toggle('active', view === 'wheel');
    document.getElementById('view-list').classList.toggle('active', view === 'list');

    if (view === 'wheel') {
      renderWheel();
    } else {
      renderList();
    }
  }

  // ─────────────────────────────────────────────
  // Hjälpfunktioner
  // ─────────────────────────────────────────────
  function getCategoryLabel(cat) {
    const labels = {
      general:    'Allmänt',
      finance:    'Ekonomi',
      hr:         'HR / Personal',
      strategy:   'Strategi',
      compliance: 'Compliance',
      meeting:    'Möte',
    };
    return labels[cat] || 'Allmänt';
  }

  function esc(str) {
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  // Exponera för testning
  return { init, refreshYear, currentYear: () => currentYear };
})();

// Starta applikationen
document.addEventListener('DOMContentLoaded', () => App.init());
