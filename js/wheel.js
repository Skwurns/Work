/**
 * wheel.js – SVG-rendering av årshjulet (F1, F4, F5, F7, F9, F11)
 *
 * Ritrar ett cirkulärt årshjul med:
 *  – Yttre ring: veckonummer (ISO 8601) med helgmarkeringar
 *  – Mellersta ring: månader med kvartalsfärger
 *  – Inre ring: kvartalsetiketter (Q1–Q4)
 *  – Händelsepilar/markeringar utanför hjulet
 */

'use strict';

const WheelRenderer = (() => {
  const CX = 450; // mittpunkt x
  const CY = 450; // mittpunkt y

  // Radier för hjulets ringar
  const R = {
    outerEdge:   420, // yttersta kanten
    weekOuter:   420,
    weekInner:   360,
    monthOuter:  360,
    monthInner:  270,
    quarterOuter: 270,
    quarterInner: 160,
    center:        0,
    // Händelsemarkeringar placeras utanför hjulet
    eventDot:    438,
    alarm60Ring: 430,
    alarm30Ring: 425,
  };

  // Kvartalsfärger
  const Q_COLORS = {
    Q1: { bg: '#E8F4FD', border: '#2196F3', text: '#1565C0' },
    Q2: { bg: '#E8F5E9', border: '#4CAF50', text: '#1B5E20' },
    Q3: { bg: '#FFF8E1', border: '#FF9800', text: '#E65100' },
    Q4: { bg: '#FCE4EC', border: '#E91E63', text: '#880E4F' },
  };

  const Q_MONTHS = {
    Q1: [0, 1, 2],
    Q2: [3, 4, 5],
    Q3: [6, 7, 8],
    Q4: [9, 10, 11],
  };

  /** Konvertera gradtal till rad/koordinater på cirkeln */
  function polar(angle, r) {
    const rad = ((angle - 90) * Math.PI) / 180; // 0° = klockan 12
    return {
      x: CX + r * Math.cos(rad),
      y: CY + r * Math.sin(rad),
    };
  }

  /** SVG arc-path mellan två vinklar */
  function arcPath(a1, a2, rOuter, rInner) {
    const p1 = polar(a1, rOuter);
    const p2 = polar(a2, rOuter);
    const p3 = polar(a2, rInner);
    const p4 = polar(a1, rInner);
    const large = a2 - a1 > 180 ? 1 : 0;
    return [
      `M ${p1.x} ${p1.y}`,
      `A ${rOuter} ${rOuter} 0 ${large} 1 ${p2.x} ${p2.y}`,
      `L ${p3.x} ${p3.y}`,
      `A ${rInner} ${rInner} 0 ${large} 0 ${p4.x} ${p4.y}`,
      'Z',
    ].join(' ');
  }

  /** Parsa SVG-namnrymd */
  function svgEl(tag, attrs = {}) {
    const el = document.createElementNS('http://www.w3.org/2000/svg', tag);
    for (const [k, v] of Object.entries(attrs)) {
      el.setAttribute(k, v);
    }
    return el;
  }

  /**
   * Rita hela årshjulet.
   * @param {number} year
   * @param {Array} eventsWithAlarms – [{event, alarm}]
   * @param {Map} holidayMap
   * @param {Function} onEventClick – callback(event)
   */
  function render(year, eventsWithAlarms, holidayMap, onEventClick) {
    const svg = document.getElementById('annual-wheel');
    if (!svg) return;
    svg.innerHTML = '';

    const defs = svgEl('defs');
    svg.appendChild(defs);

    // Bakgrund
    const bg = svgEl('circle', { cx: CX, cy: CY, r: R.outerEdge, fill: '#FAFAFA', stroke: '#E0E0E0', 'stroke-width': '1' });
    svg.appendChild(bg);

    // Lagra alla grupper
    const gQuarters = svgEl('g', { id: 'g-quarters' });
    const gMonths   = svgEl('g', { id: 'g-months' });
    const gWeeks    = svgEl('g', { id: 'g-weeks' });
    const gHolidays = svgEl('g', { id: 'g-holidays' });
    const gEvents   = svgEl('g', { id: 'g-events' });
    const gLabels   = svgEl('g', { id: 'g-labels' });

    svg.appendChild(gQuarters);
    svg.appendChild(gMonths);
    svg.appendChild(gWeeks);
    svg.appendChild(gHolidays);
    svg.appendChild(gEvents);
    svg.appendChild(gLabels);

    // Beräkna dagvinklar för hela året
    const isLeap = Holidays.isLeapYear(year);
    const daysInYear = isLeap ? 366 : 365;

    function dayAngle(date) {
      return Calendar.dateToAngle(date);
    }

    // Rita kvartal (F1)
    drawQuarters(gQuarters, gLabels, year, daysInYear);

    // Rita månader
    drawMonths(gMonths, gLabels, year);

    // Rita veckor (F11)
    drawWeeks(gWeeks, gLabels, year, holidayMap);

    // Rita helgdagar (F9)
    drawHolidays(gHolidays, gLabels, year, holidayMap);

    // Rita händelser (F4, F5, F6)
    drawEvents(gEvents, gLabels, year, eventsWithAlarms, holidayMap, onEventClick);

    // Mittentext
    const yearText = svgEl('text', {
      x: CX, y: CY - 12,
      'text-anchor': 'middle',
      'dominant-baseline': 'middle',
      'font-size': '28',
      'font-weight': 'bold',
      fill: '#333',
      'font-family': 'system-ui, sans-serif',
    });
    yearText.textContent = year;
    svg.appendChild(yearText);

    const leapText = svgEl('text', {
      x: CX, y: CY + 18,
      'text-anchor': 'middle',
      'dominant-baseline': 'middle',
      'font-size': '12',
      fill: '#888',
      'font-family': 'system-ui, sans-serif',
    });
    leapText.textContent = isLeap ? 'Skottår' : '';
    svg.appendChild(leapText);

    // "Idag"-markering
    const today = new Date();
    if (today.getFullYear() === year) {
      drawTodayMarker(svg, today);
    }
  }

  /** Rita kvartal (F1) */
  function drawQuarters(g, gLabels, year) {
    const quarters = ['Q1', 'Q2', 'Q3', 'Q4'];
    quarters.forEach(q => {
      const start = Calendar.quarterStart(year, q);
      const end   = Calendar.quarterEnd(year, q);
      // Sluttid = sista ögonblicket av sista dagen
      const endNext = new Date(end.getFullYear(), end.getMonth(), end.getDate() + 1);

      const a1 = Calendar.dateToAngle(start);
      const a2 = Calendar.dateToAngle(endNext);

      const col = Q_COLORS[q];
      const path = svgEl('path', {
        d: arcPath(a1, a2, R.quarterOuter, R.quarterInner),
        fill: col.bg,
        stroke: col.border,
        'stroke-width': '2',
        class: `quarter-segment q-${q.toLowerCase()}`,
      });
      g.appendChild(path);

      // Kvartalsetikett
      const midAngle = (a1 + a2) / 2;
      const midR = (R.quarterOuter + R.quarterInner) / 2;
      const pos = polar(midAngle, midR);

      const label = svgEl('text', {
        x: pos.x, y: pos.y,
        'text-anchor': 'middle',
        'dominant-baseline': 'middle',
        'font-size': '20',
        'font-weight': 'bold',
        fill: col.text,
        'font-family': 'system-ui, sans-serif',
        class: 'quarter-label',
      });
      label.textContent = q;
      gLabels.appendChild(label);
    });
  }

  /** Rita månader */
  function drawMonths(g, gLabels, year) {
    for (let m = 0; m < 12; m++) {
      const startDate  = new Date(year, m, 1);
      const endDate    = new Date(year, m + 1, 0);
      const endDateNext = new Date(year, m + 1, 1);

      const a1 = Calendar.dateToAngle(startDate);
      const a2 = Calendar.dateToAngle(endDateNext);

      const q = Calendar.quarterOfMonth(m);
      const col = Q_COLORS[q];

      // Månadssektor
      const path = svgEl('path', {
        d: arcPath(a1, a2, R.monthOuter, R.monthInner),
        fill: col.bg,
        stroke: col.border,
        'stroke-width': '1',
        'fill-opacity': '0.6',
        class: `month-segment month-${m}`,
      });
      g.appendChild(path);

      // Månadsnamn längs bågcirkeln
      const midAngle = (a1 + a2) / 2;
      const midR = (R.monthOuter + R.monthInner) / 2;
      const pos = polar(midAngle, midR);

      const label = svgEl('text', {
        x: pos.x, y: pos.y,
        'text-anchor': 'middle',
        'dominant-baseline': 'middle',
        'font-size': '11',
        'font-weight': '600',
        fill: col.text,
        'font-family': 'system-ui, sans-serif',
        class: 'month-label',
      });
      label.textContent = Calendar.MONTHS_SHORT_SV[m].toUpperCase();
      gLabels.appendChild(label);
    }
  }

  /** Rita veckor med ISO-nummer (F11) */
  function drawWeeks(g, gLabels, year, holidayMap) {
    const weeks = Calendar.getWeeksOfYear(year);

    for (let i = 0; i < weeks.length; i++) {
      const { weekNum, monday } = weeks[i];
      if (monday.getFullYear() > year) continue;

      const sunday = new Date(monday);
      sunday.setDate(monday.getDate() + 7);

      // Klipp till årets gränser
      const fromDate = monday.getFullYear() < year ? new Date(year, 0, 1) : monday;
      const toDate   = sunday.getFullYear() > year ? new Date(year + 1, 0, 1) : sunday;

      const a1 = Calendar.dateToAngle(fromDate);
      const a2 = Calendar.dateToAngle(toDate);

      // Bakgrund – alternativa veckor för läsbarhet
      const fill = i % 2 === 0 ? 'rgba(255,255,255,0.5)' : 'rgba(220,220,220,0.3)';
      const weekPath = svgEl('path', {
        d: arcPath(a1, a2, R.weekOuter, R.weekInner),
        fill,
        stroke: '#DDD',
        'stroke-width': '0.5',
        class: 'week-segment',
      });
      g.appendChild(weekPath);

      // Veckonummer – visa bara om sektorn är tillräckligt bred
      const midAngle = (a1 + a2) / 2;
      const arcWidth = a2 - a1;
      if (arcWidth > 4) {
        const pos = polar(midAngle, (R.weekOuter + R.weekInner) / 2);
        const wLabel = svgEl('text', {
          x: pos.x, y: pos.y,
          'text-anchor': 'middle',
          'dominant-baseline': 'middle',
          'font-size': arcWidth > 7 ? '9' : '7',
          fill: '#555',
          'font-family': 'system-ui, sans-serif',
          class: 'week-label',
        });
        wLabel.textContent = weekNum;
        gLabels.appendChild(wLabel);
      }
    }
  }

  /** Rita helgdagar (F9) */
  function drawHolidays(g, gLabels, year, holidayMap) {
    const holidays = Holidays.getHolidays(year);
    for (const h of holidays) {
      if (!h.date) continue;
      const angle = Calendar.dateToAngle(h.date);
      const inner = polar(angle, R.weekInner);
      const outer = polar(angle, R.weekOuter);

      // Röd linje för helgdag
      const line = svgEl('line', {
        x1: inner.x, y1: inner.y,
        x2: outer.x, y2: outer.y,
        stroke: h.isHalfDay ? '#FF9800' : '#F44336',
        'stroke-width': h.isHalfDay ? '1.5' : '2.5',
        'stroke-dasharray': h.isHalfDay ? '3,2' : 'none',
        class: 'holiday-line',
        'data-name': h.name,
      });
      g.appendChild(line);

      // Liten cirkel vid kanten
      const dotPos = polar(angle, R.outerEdge + 5);
      const dot = svgEl('circle', {
        cx: dotPos.x, cy: dotPos.y,
        r: 3,
        fill: h.isHalfDay ? '#FF9800' : '#F44336',
        class: 'holiday-dot',
        'data-name': h.name,
      });
      g.appendChild(dot);
    }
  }

  /** Rita händelser med larmmarkeringar (F4, F5, F6) */
  function drawEvents(g, gLabels, year, eventsWithAlarms, holidayMap, onEventClick) {
    // Alarm60-ring (yttre)
    const alarm60Ring = svgEl('circle', {
      cx: CX, cy: CY,
      r: R.alarm60Ring,
      fill: 'none',
      stroke: 'rgba(255,152,0,0.15)',
      'stroke-width': '8',
    });
    g.appendChild(alarm60Ring);

    // Alarm30-ring (inre)
    const alarm30Ring = svgEl('circle', {
      cx: CX, cy: CY,
      r: R.alarm30Ring,
      fill: 'none',
      stroke: 'rgba(244,67,54,0.15)',
      'stroke-width': '4',
    });
    g.appendChild(alarm30Ring);

    for (const { event, alarm } of eventsWithAlarms) {
      drawEvent(g, gLabels, event, alarm, holidayMap, onEventClick);
    }
  }

  function drawEvent(g, gLabels, event, alarm, holidayMap, onEventClick) {
    const date = event._resolvedDate;
    const angle = Calendar.dateToAngle(date);

    // Larmpilar (60 dagar) (F4)
    if (alarm.isAlarm60Active && !alarm.isAlarm30Active) {
      drawAlarmArc(g, alarm.alarm60Date, date, '#FF9800', 0.4, 'alarm-arc-60');
    }

    // Larmpilar (30 dagar) (F5)
    if (alarm.isAlarm30Active) {
      drawAlarmArc(g, alarm.alarm30Date, date, '#F44336', 0.6, 'alarm-arc-30');
    }

    // Händelsepunkt
    const dotR = alarm.isAlarm30Active ? 8 : alarm.isAlarm60Active ? 7 : 6;
    const dotColor = alarm.isOverdue   ? '#9C27B0'
                   : alarm.isAlarm30Active ? '#F44336'
                   : alarm.isAlarm60Active ? '#FF9800'
                   : getEventCategoryColor(event.category);

    const dotPos = polar(angle, R.monthOuter + 18);
    const dotEl = svgEl('circle', {
      cx: dotPos.x, cy: dotPos.y,
      r: dotR,
      fill: dotColor,
      stroke: '#FFF',
      'stroke-width': '2',
      class: `event-dot ${alarm.level}`,
      style: 'cursor:pointer',
    });

    // Röd-dag varning (F6) – extra ring
    if (alarm.deadlineRedDay) {
      const warningRing = svgEl('circle', {
        cx: dotPos.x, cy: dotPos.y,
        r: dotR + 4,
        fill: 'none',
        stroke: '#F44336',
        'stroke-width': '2',
        'stroke-dasharray': '3,2',
        class: 'redday-ring',
      });
      g.appendChild(warningRing);
    }

    // Återkommande-ikon
    if (event.recurring) {
      const recPos = polar(angle, R.monthOuter + 18);
      const recText = svgEl('text', {
        x: recPos.x, y: recPos.y - dotR - 3,
        'text-anchor': 'middle',
        'font-size': '8',
        fill: dotColor,
        'font-family': 'system-ui, sans-serif',
      });
      recText.textContent = '↻';
      g.appendChild(recText);
    }

    // Eventhanterare
    dotEl.addEventListener('click', (e) => {
      e.stopPropagation();
      if (onEventClick) onEventClick(event);
    });

    g.appendChild(dotEl);

    // Kort etikett (bara om tillräckligt plats)
    const labelAngle = angle;
    const labelR = R.monthOuter + 30;
    const lPos = polar(labelAngle, labelR);
    const labelEl = svgEl('text', {
      x: lPos.x, y: lPos.y,
      'text-anchor': labelAngle > 90 && labelAngle < 270 ? 'end' : 'start',
      'dominant-baseline': 'middle',
      'font-size': '9',
      fill: '#444',
      'font-family': 'system-ui, sans-serif',
      class: 'event-label',
      style: 'cursor:pointer; pointer-events:none',
    });
    const shortName = event.name.length > 15 ? event.name.slice(0, 13) + '…' : event.name;
    labelEl.textContent = shortName;
    gLabels.appendChild(labelEl);
  }

  /** Rita larm-båge från larmdatum till deadline */
  function drawAlarmArc(g, fromDate, toDate, color, opacity, cls) {
    const a1 = Calendar.dateToAngle(fromDate);
    const a2 = Calendar.dateToAngle(toDate);
    const r = R.monthOuter + 12;

    const p1 = polar(a1, r);
    const p2 = polar(a2, r);
    const large = a2 - a1 > 180 ? 1 : 0;

    const arc = svgEl('path', {
      d: `M ${p1.x} ${p1.y} A ${r} ${r} 0 ${large} 1 ${p2.x} ${p2.y}`,
      fill: 'none',
      stroke: color,
      'stroke-width': '3',
      'stroke-opacity': opacity,
      'stroke-linecap': 'round',
      class: cls,
    });
    g.appendChild(arc);
  }

  /** Rita "idag"-markering */
  function drawTodayMarker(svg, today) {
    const angle = Calendar.dateToAngle(today);
    const inner = polar(angle, 155);
    const outer = polar(angle, R.outerEdge + 8);

    const line = svgEl('line', {
      x1: inner.x, y1: inner.y,
      x2: outer.x, y2: outer.y,
      stroke: '#3F51B5',
      'stroke-width': '2.5',
      'stroke-dasharray': '4,3',
      class: 'today-line',
    });
    svg.appendChild(line);

    // Liten triangel-pil
    const arrowPos = polar(angle, R.outerEdge + 12);
    const dot = svgEl('circle', {
      cx: arrowPos.x, cy: arrowPos.y,
      r: 5,
      fill: '#3F51B5',
      class: 'today-dot',
    });
    svg.appendChild(dot);

    const todayLabel = svgEl('text', {
      x: arrowPos.x, y: arrowPos.y,
      'text-anchor': 'middle',
      'dominant-baseline': 'middle',
      'font-size': '7',
      fill: '#FFF',
      'font-family': 'system-ui, sans-serif',
      'font-weight': 'bold',
    });
    todayLabel.textContent = '▸';
    svg.appendChild(todayLabel);
  }

  /** Kategori → färg */
  function getEventCategoryColor(category) {
    const colors = {
      general:    '#607D8B',
      finance:    '#2196F3',
      hr:         '#9C27B0',
      strategy:   '#009688',
      compliance: '#795548',
      meeting:    '#00BCD4',
    };
    return colors[category] || colors.general;
  }

  return {
    render,
    getEventCategoryColor,
  };
})();
