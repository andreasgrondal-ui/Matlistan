(function () {
  'use strict';

  const CONFIG = window.STUGA_CONFIG;
  if (!CONFIG) {
    console.error('STUGA_CONFIG saknas.');
    return;
  }

  const STORAGE_KEY = 'stugan_hub_state_v1';
  const SVG_NS = 'http://www.w3.org/2000/svg';

  const PRIORITY_META = {
    high: { label: 'Hög', rank: 0 },
    medium: { label: 'Normal', rank: 1 },
    low: { label: 'Låg', rank: 2 }
  };

  // =========================================================================
  // Applikationens tillstånd (State)
  // =========================================================================
  let state = loadState();

  const ui = {
    activeTab: 'shutdown',       // 'shutdown' | 'todo'
    phaseFilter: 'all',          // 'all' | 'runda1' | 'runda2'
    shutdownSubView: 'map',      // 'map' | 'remaining'
    remainingGroupBy: 'building',// 'building' | 'phase'
    showOptionalInRemaining: false,
    calibrationMode: false,
    calibrationBuildingId: CONFIG.buildings[0].id,
    openHouseId: null,
    houseInnerTab: 'checklist',  // 'checklist' | 'floorplan'
    housePhaseFilter: 'all',
    todoStatusFilter: 'open',    // 'open' | 'done' | 'all'
    todoTagFilter: 'all'
  };

  let toastTimer = null;

  // =========================================================================
  // Lagring (localStorage)
  // =========================================================================
  function createDefaultState() {
    return {
      version: 1,
      shutdown: {
        items: {} // itemId: { checked: bool, na: bool }
      },
      calibration: {}, // buildingId: { cx, cy, w, h, angle }
      todos: (CONFIG.defaultTodos || []).map((t) => ({ ...t }))
    };
  }

  function loadState() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return createDefaultState();
      const parsed = JSON.parse(raw);
      return {
        version: 1,
        shutdown: {
          items: (parsed.shutdown && parsed.shutdown.items) ? parsed.shutdown.items : {}
        },
        calibration: parsed.calibration || {},
        todos: Array.isArray(parsed.todos) ? parsed.todos : []
      };
    } catch (err) {
      console.warn('Kunde inte läsa sparad data, använder standard:', err);
      return createDefaultState();
    }
  }

  function saveState() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch (err) {
      console.error('Kunde inte spara till localStorage:', err);
      showToast('Kunde inte spara lokalt (fullt lagringsutrymme?)');
    }
  }

  // =========================================================================
  // Hjälpfunktioner för hus, status och taggar
  // =========================================================================
  function getBuildingById(id) {
    return CONFIG.buildings.find((b) => b.id === id) || null;
  }

  function getBuildingRect(building) {
    const custom = state.calibration[building.id];
    const base = building.mapRect;
    return {
      cx: custom && typeof custom.cx === 'number' ? custom.cx : base.cx,
      cy: custom && typeof custom.cy === 'number' ? custom.cy : base.cy,
      w: custom && typeof custom.w === 'number' ? custom.w : base.w,
      h: custom && typeof custom.h === 'number' ? custom.h : base.h,
      angle: custom && typeof custom.angle === 'number' ? custom.angle : base.angle
    };
  }

  function getItemState(itemId) {
    const entry = state.shutdown.items[itemId];
    return {
      checked: Boolean(entry && entry.checked),
      na: Boolean(entry && entry.na)
    };
  }

  function setItemState(itemId, next) {
    const clean = {
      checked: Boolean(next.checked),
      na: Boolean(next.na)
    };
    if (!clean.checked && !clean.na) {
      delete state.shutdown.items[itemId];
    } else {
      state.shutdown.items[itemId] = clean;
    }
    saveState();
  }

  function toggleItemChecked(itemId) {
    const current = getItemState(itemId);
    if (current.na) {
      // Om punkten var markerad Ej aktuellt, bocka av den istället
      setItemState(itemId, { checked: true, na: false });
    } else {
      setItemState(itemId, { checked: !current.checked, na: false });
    }
    renderAll();
  }

  function toggleItemNa(itemId) {
    const current = getItemState(itemId);
    const nextNa = !current.na;
    setItemState(itemId, { checked: false, na: nextNa });
    renderAll();
    showToast(nextNa ? 'Markerad som ej aktuell denna gång' : 'Återställd som aktiv punkt');
  }

  function getPhaseLabel(phaseId) {
    const found = CONFIG.phases.find((p) => p.id === phaseId);
    return found ? found.label : phaseId;
  }

  function getPhaseShortLabel(phaseId) {
    const found = CONFIG.phases.find((p) => p.id === phaseId);
    return found ? found.shortLabel : phaseId;
  }

  function getFilteredChecklist(building, phaseFilter) {
    if (!phaseFilter || phaseFilter === 'all') {
      return building.checklist;
    }
    return building.checklist.filter((item) => item.phase === phaseFilter);
  }

  function getBuildingStats(building, phaseFilter) {
    const items = getFilteredChecklist(building, phaseFilter);
    let requiredTotal = 0;
    let requiredDone = 0;
    let optionalTotal = 0;
    let optionalDone = 0;
    let naCount = 0;

    for (const item of items) {
      const st = getItemState(item.id);
      if (st.na) {
        naCount += 1;
        continue;
      }
      if (item.optional) {
        optionalTotal += 1;
        if (st.checked) optionalDone += 1;
      } else {
        requiredTotal += 1;
        if (st.checked) requiredDone += 1;
      }
    }

    const anyActivity = requiredDone > 0 || optionalDone > 0 || naCount > 0;
    let status = 'red';
    let statusText = 'Ej påbörjad';

    if (requiredTotal > 0 && requiredDone === requiredTotal) {
      status = 'green';
      statusText = 'Klar';
    } else if (requiredTotal === 0 && items.length > 0 && anyActivity) {
      status = 'green';
      statusText = 'Klar';
    } else if (anyActivity) {
      status = 'yellow';
      statusText = 'Påbörjad';
    }

    return {
      requiredTotal,
      requiredDone,
      requiredRemaining: Math.max(0, requiredTotal - requiredDone),
      optionalTotal,
      optionalDone,
      naCount,
      status,
      statusText
    };
  }

  function getAllTodoTags() {
    const tags = CONFIG.buildings.map((b) => ({ id: b.id, label: b.name }));
    for (const extra of (CONFIG.extraTodoTags || [])) {
      tags.push(extra);
    }
    return tags;
  }

  function getTagLabel(tagId) {
    const found = getAllTodoTags().find((t) => t.id === tagId);
    return found ? found.label : 'Tomt / Allmänt';
  }

  // =========================================================================
  // Toast & Modaler
  // =========================================================================
  function showToast(message) {
    const el = document.getElementById('toast');
    if (!el) return;
    el.textContent = message;
    el.classList.add('is-visible');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      el.classList.remove('is-visible');
    }, 2400);
  }

  function openModal(modalId) {
    const el = document.getElementById(modalId);
    if (!el) return;
    el.classList.add('is-open');
    document.body.style.overflow = 'hidden';
  }

  function closeModal(modalId) {
    const el = document.getElementById(modalId);
    if (!el) return;
    el.classList.remove('is-open');
    if (modalId === 'houseModal') {
      ui.openHouseId = null;
    }
    const anyOpen = document.querySelector('.modal-backdrop.is-open');
    if (!anyOpen) {
      document.body.style.overflow = '';
    }
  }

  // =========================================================================
  // Rendering: Toppbar, Bottennavigering & Sammanfattning
  // =========================================================================
  function renderChrome() {
    const titleEl = document.getElementById('topbarTitle');
    const subEl = document.getElementById('topbarSubtitle');
    const calBtn = document.getElementById('toggleCalibrationBtn');

    if (ui.activeTab === 'shutdown') {
      titleEl.textContent = 'Stugan';
      subEl.textContent = `Avstängning • ${CONFIG.buildings.length} hus`;
      calBtn.style.display = 'inline-flex';
      calBtn.setAttribute('aria-pressed', String(ui.calibrationMode));
    } else {
      titleEl.textContent = 'To-Do';
      const openCount = state.todos.filter((t) => !t.done).length;
      subEl.textContent = openCount === 0
        ? 'Inga öppna uppgifter'
        : `${openCount} ${openCount === 1 ? 'öppen uppgift' : 'öppna uppgifter'}`;
      calBtn.style.display = 'none';
    }

    // Flikpaneler
    document.getElementById('panelShutdown').classList.toggle('is-active', ui.activeTab === 'shutdown');
    document.getElementById('panelTodo').classList.toggle('is-active', ui.activeTab === 'todo');

    // Bottenflikar
    document.querySelectorAll('.nav-tab[data-tab]').forEach((btn) => {
      const active = btn.dataset.tab === ui.activeTab;
      btn.classList.toggle('is-active', active);
      if (active) btn.setAttribute('aria-current', 'page');
      else btn.removeAttribute('aria-current');
    });

    // Badges på bottennavigering
    let totalRemainingAllPhases = 0;
    for (const b of CONFIG.buildings) {
      totalRemainingAllPhases += getBuildingStats(b, 'all').requiredRemaining;
    }
    const navShutdownBadge = document.getElementById('navShutdownBadge');
    navShutdownBadge.textContent = String(totalRemainingAllPhases);
    navShutdownBadge.style.display = totalRemainingAllPhases > 0 ? 'inline-flex' : 'none';

    const openTodos = state.todos.filter((t) => !t.done).length;
    const navTodoBadge = document.getElementById('navTodoBadge');
    navTodoBadge.textContent = String(openTodos);
    navTodoBadge.style.display = openTodos > 0 ? 'inline-flex' : 'none';
  }

  function renderShutdownControlsAndSummary() {
    // Fasfilter
    document.querySelectorAll('#phaseFilterBar .seg-btn').forEach((btn) => {
      const active = btn.dataset.phase === ui.phaseFilter;
      btn.classList.toggle('is-active', active);
      btn.setAttribute('aria-selected', String(active));
    });

    // Subview switcher
    document.querySelectorAll('#shutdownSubViewBar .seg-btn').forEach((btn) => {
      const active = btn.dataset.subview === ui.shutdownSubView;
      btn.classList.toggle('is-active', active);
      btn.setAttribute('aria-selected', String(active));
    });

    document.getElementById('mapSubView').style.display = ui.shutdownSubView === 'map' ? 'flex' : 'none';
    document.getElementById('remainingSubView').style.display = ui.shutdownSubView === 'remaining' ? 'flex' : 'none';

    // Total progress för aktivt fasfilter
    let totalReq = 0;
    let totalDone = 0;
    let housesDone = 0;

    for (const b of CONFIG.buildings) {
      const stats = getBuildingStats(b, ui.phaseFilter);
      totalReq += stats.requiredTotal;
      totalDone += stats.requiredDone;
      if (stats.status === 'green') housesDone += 1;
    }

    const remaining = Math.max(0, totalReq - totalDone);
    const pct = totalReq > 0 ? Math.round((totalDone / totalReq) * 100) : 100;

    const phaseDesc = ui.phaseFilter === 'all' ? 'Alla faser' : getPhaseLabel(ui.phaseFilter);
    document.getElementById('overallProgressLabel').textContent = `Obligatoriska punkter (${phaseDesc})`;
    document.getElementById('overallProgressCount').textContent = `${totalDone} / ${totalReq}`;
    document.getElementById('overallProgressFill').style.width = `${pct}%`;
    document.getElementById('overallProgressBar').setAttribute('aria-valuenow', String(pct));
    document.getElementById('housesDoneSummary').textContent = `${housesDone} / ${CONFIG.buildings.length} hus klara`;

    const remPill = document.getElementById('remainingCountPill');
    remPill.textContent = String(remaining);
    remPill.classList.toggle('is-done', remaining === 0);
  }

  // =========================================================================
  // Rendering: Interaktiv SVG-tomtkarta & Kalibrering
  // =========================================================================
  function createSvgEl(tag, attrs) {
    const el = document.createElementNS(SVG_NS, tag);
    if (attrs) {
      for (const [k, v] of Object.entries(attrs)) {
        el.setAttribute(k, String(v));
      }
    }
    return el;
  }

  function renderMap() {
    const svg = document.getElementById('propertyMapSvg');
    svg.setAttribute('viewBox', `0 0 ${CONFIG.map.viewBoxWidth} ${CONFIG.map.viewBoxHeight}`);
    svg.classList.toggle('is-calibrating', ui.calibrationMode);
    svg.innerHTML = '';

    for (const building of CONFIG.buildings) {
      const rect = getBuildingRect(building);
      const stats = getBuildingStats(building, ui.phaseFilter);
      const isSelectedCal = ui.calibrationMode && ui.calibrationBuildingId === building.id;

      const g = createSvgEl('g', {
        class: `building-group status-${stats.status}${isSelectedCal ? ' is-selected-cal' : ''}`,
        'data-building-id': building.id,
        role: 'button',
        tabindex: '0',
        'aria-label': `${building.name}: ${stats.statusText} (${stats.requiredDone} av ${stats.requiredTotal})`
      });

      // Roterad takzon + generös träffyta för tummen
      const roofWrap = createSvgEl('g', {
        transform: `translate(${rect.cx}, ${rect.cy}) rotate(${rect.angle})`
      });

      const hitPad = 24;
      roofWrap.appendChild(createSvgEl('rect', {
        class: 'building-hit-area',
        x: -(rect.w / 2 + hitPad),
        y: -(rect.h / 2 + hitPad),
        width: rect.w + hitPad * 2,
        height: rect.h + hitPad * 2,
        rx: 18
      }));

      roofWrap.appendChild(createSvgEl('rect', {
        class: 'building-rect',
        x: -(rect.w / 2),
        y: -(rect.h / 2),
        width: rect.w,
        height: rect.h,
        rx: 10
      }));

      g.appendChild(roofWrap);

      // Upprätt etikett-pill över byggnaden (hålls alltid inom kartans gränser)
      const labelText = building.shortName || building.name;
      const statText = stats.status === 'green'
        ? '✓ Klar'
        : `${stats.requiredDone}/${stats.requiredTotal}`;

      const pillW = Math.max(122, labelText.length * 14 + 28);
      const pillH = 56;

      let badgeX = rect.cx + (building.labelOffset ? building.labelOffset.dx : 0);
      let badgeY = rect.cy + (building.labelOffset ? building.labelOffset.dy : 0);

      // Säkerställ att etiketten aldrig klipps i kanterna av viewBox
      const margin = 12;
      badgeX = Math.max(pillW / 2 + margin, Math.min(CONFIG.map.viewBoxWidth - pillW / 2 - margin, badgeX));
      badgeY = Math.max(pillH / 2 + margin, Math.min(CONFIG.map.viewBoxHeight - pillH / 2 - margin, badgeY));

      const badgeGroup = createSvgEl('g', {
        transform: `translate(${badgeX}, ${badgeY})`
      });

      badgeGroup.appendChild(createSvgEl('rect', {
        class: 'building-badge-bg',
        x: -pillW / 2,
        y: -pillH / 2,
        width: pillW,
        height: pillH,
        rx: 14
      }));

      const nameEl = createSvgEl('text', {
        class: 'building-badge-name',
        x: 0,
        y: -10
      });
      nameEl.textContent = labelText;
      badgeGroup.appendChild(nameEl);

      const statEl = createSvgEl('text', {
        class: 'building-badge-stat',
        x: 0,
        y: 13
      });
      statEl.textContent = statText;
      badgeGroup.appendChild(statEl);

      g.appendChild(badgeGroup);

      // Klick på byggnad i normalt läge öppnar husvyn
      g.addEventListener('click', (e) => {
        if (ui.calibrationMode) {
          // I kalibreringsläge hanterar SVG-elementets klicklyssnare placeringen av valt hus
          return;
        }
        e.stopPropagation();
        openHouseModal(building.id);
      });

      g.addEventListener('keydown', (e) => {
        if ((e.key === 'Enter' || e.key === ' ') && !ui.calibrationMode) {
          e.preventDefault();
          openHouseModal(building.id);
        }
      });

      svg.appendChild(g);
    }

    renderQuickBuildingCards();
    renderCalibrationPanel();
  }

  function renderQuickBuildingCards() {
    const grid = document.getElementById('buildingQuickGrid');
    grid.innerHTML = '';

    CONFIG.buildings.forEach((building, index) => {
      const stats = getBuildingStats(building, ui.phaseFilter);
      const card = document.createElement('button');
      card.type = 'button';
      card.className = `building-quick-card${index === 0 ? ' full-span' : ''}`;
      card.setAttribute('data-open-building', building.id);

      const statLabel = stats.status === 'green'
        ? '✓ Klar'
        : `${stats.requiredDone}/${stats.requiredTotal}`;

      card.innerHTML = `
        <div class="building-quick-left">
          <span class="status-dot ${stats.status}" aria-hidden="true"></span>
          <div style="min-width:0;">
            <div class="building-quick-name">${escapeHtml(building.name)}</div>
            <div class="building-quick-sub">${escapeHtml(building.subtitle)}</div>
          </div>
        </div>
        <span class="building-quick-stat ${stats.status}">${statLabel}</span>
      `;

      card.addEventListener('click', () => {
        if (ui.calibrationMode) {
          ui.calibrationBuildingId = building.id;
          renderMap();
          showToast(`Valde ${building.name} för kalibrering`);
        } else {
          openHouseModal(building.id);
        }
      });

      grid.appendChild(card);
    });
  }

  function renderCalibrationPanel() {
    const panel = document.getElementById('calibrationPanel');
    const shouldShow = ui.calibrationMode && ui.activeTab === 'shutdown' && ui.shutdownSubView === 'map';
    panel.style.display = shouldShow ? 'flex' : 'none';
    if (!shouldShow) return;

    const pillsWrap = document.getElementById('calBuildingPills');
    pillsWrap.innerHTML = '';
    for (const b of CONFIG.buildings) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `cal-pill${b.id === ui.calibrationBuildingId ? ' is-active' : ''}`;
      btn.textContent = b.name;
      btn.addEventListener('click', () => {
        ui.calibrationBuildingId = b.id;
        renderMap();
      });
      pillsWrap.appendChild(btn);
    }

    const activeBuilding = getBuildingById(ui.calibrationBuildingId) || CONFIG.buildings[0];
    const r = getBuildingRect(activeBuilding);

    document.getElementById('calCoordReadout').textContent =
      `${activeBuilding.id}: { cx: ${Math.round(r.cx)}, cy: ${Math.round(r.cy)}, w: ${Math.round(r.w)}, h: ${Math.round(r.h)}, angle: ${Math.round(r.angle)} }`;

    document.getElementById('calWSlider').value = String(Math.round(r.w));
    document.getElementById('calWVal').textContent = String(Math.round(r.w));
    document.getElementById('calHSlider').value = String(Math.round(r.h));
    document.getElementById('calHVal').textContent = String(Math.round(r.h));
    document.getElementById('calAngleSlider').value = String(Math.round(r.angle));
    document.getElementById('calAngleVal').textContent = `${Math.round(r.angle)}°`;

    // Byt plats-dropdown
    const swapSelect = document.getElementById('calSwapSelect');
    const currentVal = swapSelect.value;
    swapSelect.innerHTML = '<option value="">Byt plats med...</option>';
    for (const b of CONFIG.buildings) {
      if (b.id === activeBuilding.id) continue;
      const opt = document.createElement('option');
      opt.value = b.id;
      opt.textContent = b.name;
      if (b.id === currentVal) opt.selected = true;
      swapSelect.appendChild(opt);
    }
  }

  function updateCalibrationRect(buildingId, partial) {
    const building = getBuildingById(buildingId);
    if (!building) return;
    const current = getBuildingRect(building);
    const next = {
      cx: clamp(Math.round(partial.cx !== undefined ? partial.cx : current.cx), 20, CONFIG.map.viewBoxWidth - 20),
      cy: clamp(Math.round(partial.cy !== undefined ? partial.cy : current.cy), 20, CONFIG.map.viewBoxHeight - 20),
      w: clamp(Math.round(partial.w !== undefined ? partial.w : current.w), 40, 280),
      h: clamp(Math.round(partial.h !== undefined ? partial.h : current.h), 40, 220),
      angle: clamp(Math.round(partial.angle !== undefined ? partial.angle : current.angle), -45, 45)
    };
    state.calibration[buildingId] = next;
    saveState();
    renderMap();
  }

  function handleMapCalibrationClick(event) {
    if (!ui.calibrationMode) return;
    const svg = document.getElementById('propertyMapSvg');
    const pt = svg.createSVGPoint();
    pt.x = event.clientX;
    pt.y = event.clientY;
    const ctm = svg.getScreenCTM();
    if (!ctm) return;
    const svgPt = pt.matrixTransform(ctm.inverse());
    updateCalibrationRect(ui.calibrationBuildingId, {
      cx: svgPt.x,
      cy: svgPt.y
    });
  }

  // =========================================================================
  // Rendering: Husvy-modal (Checklista + Planlösning)
  // =========================================================================
  function openHouseModal(buildingId) {
    ui.openHouseId = buildingId;
    ui.houseInnerTab = 'checklist';
    ui.housePhaseFilter = ui.phaseFilter;
    renderHouseModal();
    openModal('houseModal');
  }

  function renderHouseModal() {
    if (!ui.openHouseId) return;
    const building = getBuildingById(ui.openHouseId);
    if (!building) return;

    document.getElementById('houseModalTitle').textContent = building.name;
    document.getElementById('houseModalSubtitle').textContent = building.subtitle;

    const stats = getBuildingStats(building, ui.housePhaseFilter);
    const banner = document.getElementById('houseStatusBanner');
    banner.className = `status-banner ${stats.status}`;
    const phaseNote = ui.housePhaseFilter === 'all' ? 'Alla faser' : getPhaseShortLabel(ui.housePhaseFilter);
    document.getElementById('houseStatusText').textContent = `${stats.statusText} • ${phaseNote}`;
    document.getElementById('houseStatusCount').textContent = `${stats.requiredDone} / ${stats.requiredTotal} obl.`;

    // Inre flikar (Checklista / Planlösning)
    document.querySelectorAll('#houseInnerTabBar .seg-btn').forEach((btn) => {
      const active = btn.dataset.houseTab === ui.houseInnerTab;
      btn.classList.toggle('is-active', active);
      btn.setAttribute('aria-selected', String(active));
    });
    document.getElementById('houseChecklistPanel').style.display = ui.houseInnerTab === 'checklist' ? 'flex' : 'none';
    document.getElementById('houseFloorplanPanel').style.display = ui.houseInnerTab === 'floorplan' ? 'block' : 'none';

    // Fasfilter inne i husmodalen
    document.querySelectorAll('#housePhaseFilterBar .seg-btn').forEach((btn) => {
      const active = btn.dataset.housePhase === ui.housePhaseFilter;
      btn.classList.toggle('is-active', active);
    });

    if (ui.houseInnerTab === 'checklist') {
      renderHouseChecklist(building);
    } else {
      renderHouseFloorplan(building);
    }
  }

  function renderHouseChecklist(building) {
    const container = document.getElementById('houseChecklistContainer');
    container.innerHTML = '';

    const items = getFilteredChecklist(building, ui.housePhaseFilter);
    if (items.length === 0) {
      container.innerHTML = `
        <div class="empty-state">
          <h3>Inga punkter i vald fas</h3>
          <p>Byt fasfilter ovan för att se övriga punkter för ${escapeHtml(building.name)}.</p>
        </div>
      `;
      return;
    }

    // Gruppera per zon (t.ex. Brunnshuset, Kök, Toalett, Utedusch, Under huset) i ursprunglig ordning
    const zoneOrder = [];
    const zoneMap = new Map();
    for (const item of items) {
      const z = item.zone || 'Allmänt';
      if (!zoneMap.has(z)) {
        zoneOrder.push(z);
        zoneMap.set(z, []);
      }
      zoneMap.get(z).push(item);
    }

    for (const zone of zoneOrder) {
      const zoneItems = zoneMap.get(zone);
      const groupEl = document.createElement('section');
      groupEl.className = 'checklist-group';

      const doneInZone = zoneItems.filter((i) => {
        const st = getItemState(i.id);
        return st.checked || st.na;
      }).length;

      groupEl.innerHTML = `
        <div class="checklist-group-header">
          <h3 class="checklist-group-title">${escapeHtml(zone)}</h3>
          <span class="checklist-group-meta">${doneInZone} / ${zoneItems.length}</span>
        </div>
      `;

      const ul = document.createElement('ul');
      ul.className = 'checklist-items';
      for (const item of zoneItems) {
        ul.appendChild(buildChecklistRow(item, { showBuildingBadge: false }));
      }
      groupEl.appendChild(ul);
      container.appendChild(groupEl);
    }
  }

  function renderHouseFloorplan(building) {
    const box = document.getElementById('houseFloorplanContent');
    if (building.floorplanImage) {
      box.innerHTML = `
        <img src="${escapeHtml(building.floorplanImage)}" alt="Planlösning för ${escapeHtml(building.name)}" />
        <p class="floorplan-note">${escapeHtml(building.subtitle)}</p>
      `;
    } else {
      box.innerHTML = `
        <svg width="42" height="42" viewBox="0 0 24 24" fill="none" stroke="#64748B" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
          <rect x="3" y="3" width="18" height="18" rx="2" />
          <path d="M3 10h11v11" />
          <path d="M14 10h7" />
          <path d="M9 10v4" />
        </svg>
        <strong style="font-size:0.98rem;">Planlösning för ${escapeHtml(building.name)}</strong>
        <p class="floorplan-note">${escapeHtml(building.floorplanNote || 'Ingen planlösningsbild inlagd ännu.')}</p>
        <code class="floorplan-code">floorplanImage: 'assets/plan-${escapeHtml(building.id)}.png'</code>
      `;
    }
  }

  function buildChecklistRow(item, options) {
    const st = getItemState(item.id);
    const li = document.createElement('li');
    li.className = `check-row${st.checked ? ' is-done' : ''}${st.na ? ' is-na' : ''}`;

    const checkBtn = document.createElement('button');
    checkBtn.type = 'button';
    checkBtn.className = 'check-box-btn';
    checkBtn.setAttribute('aria-pressed', String(st.checked));
    checkBtn.setAttribute('aria-label', st.checked ? `Avmarkera: ${item.text}` : `Markera klar: ${item.text}`);
    checkBtn.innerHTML = st.na
      ? '<span style="font-size:0.8rem;font-weight:800;">–</span>'
      : '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="20 6 9 17 4 12"/></svg>';
    checkBtn.addEventListener('click', () => toggleItemChecked(item.id));

    const main = document.createElement('div');
    main.className = 'check-main';
    main.addEventListener('click', () => toggleItemChecked(item.id));

    const pills = [];
    if (options && options.showBuildingBadge && options.buildingName) {
      pills.push(`<span class="meta-pill">${escapeHtml(options.buildingName)}</span>`);
    }
    if (options && options.showZoneBadge && item.zone) {
      pills.push(`<span class="meta-pill">${escapeHtml(item.zone)}</span>`);
    }
    pills.push(`<span class="meta-pill phase-${item.phase}">${escapeHtml(getPhaseShortLabel(item.phase))}</span>`);
    if (item.optional) {
      pills.push('<span class="meta-pill is-optional">Valfri</span>');
    }
    if (st.na) {
      pills.push('<span class="meta-pill is-na-badge">Ej aktuellt denna gång</span>');
    }

    main.innerHTML = `
      <div class="check-text">${escapeHtml(item.text)}</div>
      <div class="check-meta-row">${pills.join('')}</div>
    `;

    const naBtn = document.createElement('button');
    naBtn.type = 'button';
    naBtn.className = `na-toggle-btn${st.na ? ' is-active' : ''}`;
    naBtn.textContent = st.na ? 'Aktivera' : 'Ej aktuellt';
    naBtn.title = st.na ? 'Gör punkten aktiv igen' : 'Markera som ej aktuell denna gång';
    naBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      toggleItemNa(item.id);
    });

    li.appendChild(checkBtn);
    li.appendChild(main);
    li.appendChild(naBtn);
    return li;
  }

  // =========================================================================
  // Rendering: "Kvar att göra"-vy
  // =========================================================================
  function renderRemainingView() {
    document.querySelectorAll('[data-rem-group]').forEach((btn) => {
      btn.classList.toggle('is-active', btn.dataset.remGroup === ui.remainingGroupBy);
    });
    const optBtn = document.getElementById('toggleRemainingOptionalBtn');
    optBtn.classList.toggle('is-active', ui.showOptionalInRemaining);
    optBtn.setAttribute('aria-pressed', String(ui.showOptionalInRemaining));

    const container = document.getElementById('remainingListContainer');
    container.innerHTML = '';

    const entries = [];
    for (const building of CONFIG.buildings) {
      const items = getFilteredChecklist(building, ui.phaseFilter);
      for (const item of items) {
        const st = getItemState(item.id);
        if (st.checked || st.na) continue;
        if (item.optional && !ui.showOptionalInRemaining) continue;
        entries.push({ building, item });
      }
    }

    if (entries.length === 0) {
      container.innerHTML = `
        <div class="empty-state">
          <span class="empty-state-icon" aria-hidden="true">
            <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round">
              <polyline points="20 6 9 17 4 12" />
            </svg>
          </span>
          <h3>Allt klart i vald vy!</h3>
          <p>Det finns inga återstående ${ui.showOptionalInRemaining ? '' : 'obligatoriska '}punkter kvar för ${escapeHtml(ui.phaseFilter === 'all' ? 'stugavstängningen' : getPhaseLabel(ui.phaseFilter))}.</p>
        </div>
      `;
      return;
    }

    if (ui.remainingGroupBy === 'building') {
      for (const building of CONFIG.buildings) {
        const bEntries = entries.filter((e) => e.building.id === building.id);
        if (bEntries.length === 0) continue;

        const stats = getBuildingStats(building, ui.phaseFilter);
        const groupEl = document.createElement('section');
        groupEl.className = 'checklist-group';

        const header = document.createElement('div');
        header.className = 'checklist-group-header';
        header.innerHTML = `
          <h3 class="checklist-group-title">
            <span class="status-dot ${stats.status}" aria-hidden="true"></span>
            <span>${escapeHtml(building.name)}</span>
          </h3>
          <button type="button" class="btn btn-sm btn-secondary" style="min-height:30px;padding:0 10px;font-size:0.76rem;">
            Öppna hus (${bEntries.length})
          </button>
        `;
        header.querySelector('button').addEventListener('click', () => openHouseModal(building.id));
        groupEl.appendChild(header);

        const ul = document.createElement('ul');
        ul.className = 'checklist-items';
        for (const { item } of bEntries) {
          ul.appendChild(buildChecklistRow(item, { showZoneBadge: true, showBuildingBadge: false }));
        }
        groupEl.appendChild(ul);
        container.appendChild(groupEl);
      }
    } else {
      const phaseIds = ui.phaseFilter === 'all' ? ['runda1', 'runda2'] : [ui.phaseFilter];
      for (const pId of phaseIds) {
        const pEntries = entries.filter((e) => e.item.phase === pId);
        if (pEntries.length === 0) continue;

        const groupEl = document.createElement('section');
        groupEl.className = 'checklist-group';
        groupEl.innerHTML = `
          <div class="checklist-group-header">
            <h3 class="checklist-group-title">${escapeHtml(getPhaseLabel(pId))}</h3>
            <span class="checklist-group-meta">${pEntries.length} kvar</span>
          </div>
        `;

        const ul = document.createElement('ul');
        ul.className = 'checklist-items';
        for (const { building, item } of pEntries) {
          ul.appendChild(buildChecklistRow(item, {
            showBuildingBadge: true,
            buildingName: building.name,
            showZoneBadge: true
          }));
        }
        groupEl.appendChild(ul);
        container.appendChild(groupEl);
      }
    }
  }

  // =========================================================================
  // Rendering: To-Do-fliken
  // =========================================================================
  function populateTodoTagSelects() {
    const tags = getAllTodoTags();
    ['todoTagSelect', 'editTodoTag'].forEach((selectId) => {
      const sel = document.getElementById(selectId);
      const prev = sel.value;
      sel.innerHTML = '';
      for (const tag of tags) {
        const opt = document.createElement('option');
        opt.value = tag.id;
        opt.textContent = tag.label;
        sel.appendChild(opt);
      }
      if (prev && tags.some((t) => t.id === prev)) {
        sel.value = prev;
      } else if (selectId === 'todoTagSelect') {
        sel.value = 'allmant';
      }
    });
  }

  function renderTodoView() {
    // Statusfilter
    document.querySelectorAll('#todoStatusFilterBar .seg-btn').forEach((btn) => {
      const active = btn.dataset.todoStatus === ui.todoStatusFilter;
      btn.classList.toggle('is-active', active);
      btn.setAttribute('aria-selected', String(active));
    });

    // Taggfilter
    const tagRow = document.getElementById('todoTagFilterRow');
    tagRow.innerHTML = '';
    const allTags = [{ id: 'all', label: 'Alla' }, ...getAllTodoTags()];
    for (const tag of allTags) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `filter-chip${ui.todoTagFilter === tag.id ? ' is-active' : ''}`;
      btn.textContent = tag.label;
      btn.addEventListener('click', () => {
        ui.todoTagFilter = tag.id;
        renderTodoView();
      });
      tagRow.appendChild(btn);
    }

    // Filtrera & sortera uppgifter
    const filtered = state.todos.filter((todo) => {
      if (ui.todoStatusFilter === 'open' && todo.done) return false;
      if (ui.todoStatusFilter === 'done' && !todo.done) return false;
      if (ui.todoTagFilter !== 'all' && todo.tag !== ui.todoTagFilter) return false;
      return true;
    });

    filtered.sort((a, b) => {
      if (a.done !== b.done) return a.done ? 1 : -1;
      const ra = (PRIORITY_META[a.priority] || PRIORITY_META.medium).rank;
      const rb = (PRIORITY_META[b.priority] || PRIORITY_META.medium).rank;
      if (ra !== rb) return ra - rb;
      return (b.createdAt || 0) - (a.createdAt || 0);
    });

    const listEl = document.getElementById('todoList');
    listEl.innerHTML = '';

    if (filtered.length === 0) {
      listEl.innerHTML = `
        <li class="empty-state">
          <h3>Inga uppgifter matchar filtret</h3>
          <p>Lägg till en ny underhållspunkt ovan eller ändra filter för hus och status.</p>
        </li>
      `;
      return;
    }

    for (const todo of filtered) {
      const li = document.createElement('li');
      li.className = `todo-card${todo.done ? ' is-done' : ''}`;

      const checkBtn = document.createElement('button');
      checkBtn.type = 'button';
      checkBtn.className = 'check-box-btn';
      checkBtn.setAttribute('aria-pressed', String(todo.done));
      checkBtn.setAttribute('aria-label', todo.done ? `Återöppna: ${todo.title}` : `Markera klar: ${todo.title}`);
      checkBtn.innerHTML = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="20 6 9 17 4 12"/></svg>';
      if (todo.done) {
        checkBtn.style.background = 'var(--status-green-strong)';
        checkBtn.style.borderColor = 'var(--status-green-strong)';
        checkBtn.style.color = '#0B140E';
      }
      checkBtn.addEventListener('click', () => {
        todo.done = !todo.done;
        saveState();
        renderAll();
      });

      const prio = PRIORITY_META[todo.priority] || PRIORITY_META.medium;
      const body = document.createElement('div');
      body.className = 'todo-body';
      body.innerHTML = `
        <div class="todo-title">${escapeHtml(todo.title)}</div>
        ${todo.notes ? `<p class="todo-notes">${escapeHtml(todo.notes)}</p>` : ''}
        <div class="check-meta-row">
          <span class="meta-pill">${escapeHtml(getTagLabel(todo.tag))}</span>
          <span class="prio-pill ${escapeHtml(todo.priority || 'medium')}">${escapeHtml(prio.label)}</span>
        </div>
      `;

      const actions = document.createElement('div');
      actions.className = 'todo-actions';

      const editBtn = document.createElement('button');
      editBtn.type = 'button';
      editBtn.className = 'small-icon-btn';
      editBtn.title = 'Redigera uppgift';
      editBtn.setAttribute('aria-label', `Redigera ${todo.title}`);
      editBtn.innerHTML = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 20h9"/><path d="M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5z"/></svg>';
      editBtn.addEventListener('click', () => openTodoEditModal(todo));

      const delBtn = document.createElement('button');
      delBtn.type = 'button';
      delBtn.className = 'small-icon-btn danger';
      delBtn.title = 'Ta bort uppgift';
      delBtn.setAttribute('aria-label', `Ta bort ${todo.title}`);
      delBtn.innerHTML = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/><path d="M10 11v6"/><path d="M14 11v6"/></svg>';
      delBtn.addEventListener('click', () => {
        state.todos = state.todos.filter((t) => t.id !== todo.id);
        saveState();
        renderAll();
        showToast('Uppgift borttagen');
      });

      actions.appendChild(editBtn);
      actions.appendChild(delBtn);

      li.appendChild(checkBtn);
      li.appendChild(body);
      li.appendChild(actions);
      listEl.appendChild(li);
    }
  }

  function openTodoEditModal(todo) {
    document.getElementById('editTodoId').value = todo.id;
    document.getElementById('editTodoTitle').value = todo.title;
    document.getElementById('editTodoNotes').value = todo.notes || '';
    document.getElementById('editTodoTag').value = todo.tag || 'allmant';
    document.getElementById('editTodoPriority').value = todo.priority || 'medium';
    openModal('todoEditModal');
  }

  // =========================================================================
  // Backup (Export / Import JSON) & Säsongsåterställning
  // =========================================================================
  function exportBackup() {
    const payload = {
      app: 'Stugan',
      appVersion: CONFIG.appVersion,
      exportedAt: new Date().toISOString(),
      state
    };
    const json = JSON.stringify(payload, null, 2);
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    const dateStamp = new Date().toISOString().slice(0, 10);
    a.href = url;
    a.download = `stugan-backup-${dateStamp}.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    showToast('Backup exporterad som JSON');
  }

  function importBackupFile(file) {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result));
        const incoming = parsed.state || parsed;
        if (!incoming || typeof incoming !== 'object') {
          throw new Error('Ogiltigt format');
        }
        state = {
          version: 1,
          shutdown: {
            items: (incoming.shutdown && incoming.shutdown.items) ? incoming.shutdown.items : {}
          },
          calibration: incoming.calibration || {},
          todos: Array.isArray(incoming.todos) ? incoming.todos : []
        };
        saveState();
        renderAll();
        closeModal('settingsModal');
        showToast('Backup importerad!');
      } catch (err) {
        console.error(err);
        showToast('Kunde inte läsa JSON-filen');
      }
    };
    reader.readAsText(file);
  }

  function resetSeason() {
    state.shutdown.items = {};
    saveState();
    closeModal('resetSeasonModal');
    closeModal('settingsModal');
    renderAll();
    showToast('Avstängningen är nollställd inför nästa säsong');
  }

  // =========================================================================
  // Master render & Händelselyssnare
  // =========================================================================
  function renderAll() {
    renderChrome();
    renderShutdownControlsAndSummary();
    renderMap();
    renderRemainingView();
    renderTodoView();
    if (ui.openHouseId) {
      renderHouseModal();
    }
  }

  function bindEvents() {
    // Bottennavigering
    document.querySelectorAll('.nav-tab[data-tab]').forEach((btn) => {
      btn.addEventListener('click', () => {
        ui.activeTab = btn.dataset.tab;
        if (ui.activeTab !== 'shutdown') {
          ui.calibrationMode = false;
        }
        renderAll();
        window.scrollTo({ top: 0, behavior: 'instant' });
      });
    });

    // Fasfilter (huvudvy)
    document.querySelectorAll('#phaseFilterBar .seg-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        ui.phaseFilter = btn.dataset.phase;
        renderAll();
      });
    });

    // Vyväljare: Tomtkarta | Kvar att göra
    document.querySelectorAll('#shutdownSubViewBar .seg-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        ui.shutdownSubView = btn.dataset.subview;
        if (ui.shutdownSubView !== 'map') {
          ui.calibrationMode = false;
        }
        renderAll();
      });
    });

    // Kvar att göra – gruppering & valfria
    document.querySelectorAll('[data-rem-group]').forEach((btn) => {
      btn.addEventListener('click', () => {
        ui.remainingGroupBy = btn.dataset.remGroup;
        renderRemainingView();
      });
    });

    document.getElementById('toggleRemainingOptionalBtn').addEventListener('click', () => {
      ui.showOptionalInRemaining = !ui.showOptionalInRemaining;
      renderRemainingView();
    });

    // Kalibreringsläge toggle
    document.getElementById('toggleCalibrationBtn').addEventListener('click', () => {
      ui.calibrationMode = !ui.calibrationMode;
      if (ui.calibrationMode) {
        ui.shutdownSubView = 'map';
      }
      renderAll();
    });

    document.getElementById('closeCalibrationBtn').addEventListener('click', () => {
      ui.calibrationMode = false;
      renderAll();
    });

    // Klick på SVG-kartan i kalibreringsläge
    document.getElementById('propertyMapSvg').addEventListener('click', handleMapCalibrationClick);

    // Finjustering (nudge)
    document.querySelectorAll('.cal-nudge-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const [dx, dy] = btn.dataset.nudge.split(',').map(Number);
        const b = getBuildingById(ui.calibrationBuildingId);
        if (!b) return;
        const r = getBuildingRect(b);
        updateCalibrationRect(b.id, { cx: r.cx + dx, cy: r.cy + dy });
      });
    });

    // Sliders (Bredd, Höjd, Vinkel)
    document.getElementById('calWSlider').addEventListener('input', (e) => {
      updateCalibrationRect(ui.calibrationBuildingId, { w: Number(e.target.value) });
    });
    document.getElementById('calHSlider').addEventListener('input', (e) => {
      updateCalibrationRect(ui.calibrationBuildingId, { h: Number(e.target.value) });
    });
    document.getElementById('calAngleSlider').addEventListener('input', (e) => {
      updateCalibrationRect(ui.calibrationBuildingId, { angle: Number(e.target.value) });
    });

    // Byt kartplats mellan två hus
    document.getElementById('calSwapBtn').addEventListener('click', () => {
      const otherId = document.getElementById('calSwapSelect').value;
      if (!otherId) {
        showToast('Välj först vilket hus du vill byta plats med');
        return;
      }
      const b1 = getBuildingById(ui.calibrationBuildingId);
      const b2 = getBuildingById(otherId);
      if (!b1 || !b2) return;
      const r1 = getBuildingRect(b1);
      const r2 = getBuildingRect(b2);
      state.calibration[b1.id] = { ...r2 };
      state.calibration[b2.id] = { ...r1 };
      saveState();
      renderMap();
      showToast(`Bytte plats på ${b1.name} och ${b2.name}`);
    });

    // Kopiera koordinater för config.js
    document.getElementById('copyCalConfigBtn').addEventListener('click', async () => {
      const lines = CONFIG.buildings.map((b) => {
        const r = getBuildingRect(b);
        return `// ${b.name}\nmapRect: { cx: ${Math.round(r.cx)}, cy: ${Math.round(r.cy)}, w: ${Math.round(r.w)}, h: ${Math.round(r.h)}, angle: ${Math.round(r.angle)} }`;
      });
      const text = lines.join('\n\n');
      try {
        await navigator.clipboard.writeText(text);
        showToast('Koordinater kopierade till urklipp!');
      } catch {
        window.prompt('Kopiera koordinaterna nedan:', text);
      }
    });

    // Återställ standardkoordinater
    document.getElementById('resetCalCoordsBtn').addEventListener('click', () => {
      state.calibration = {};
      saveState();
      renderMap();
      showToast('Kartpositioner återställda till standard');
    });

    // Husmodalens inre flikar & fasfilter
    document.querySelectorAll('#houseInnerTabBar .seg-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        ui.houseInnerTab = btn.dataset.houseTab;
        renderHouseModal();
      });
    });

    document.querySelectorAll('#housePhaseFilterBar .seg-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        ui.housePhaseFilter = btn.dataset.housePhase;
        renderHouseModal();
      });
    });

    // To-Do: Lägg till
    document.getElementById('addTodoForm').addEventListener('submit', (e) => {
      e.preventDefault();
      const titleInput = document.getElementById('todoTitleInput');
      const notesInput = document.getElementById('todoNotesInput');
      const tagSelect = document.getElementById('todoTagSelect');
      const prioSelect = document.getElementById('todoPrioritySelect');

      const title = titleInput.value.trim();
      if (!title) return;

      state.todos.unshift({
        id: `todo-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        title,
        notes: notesInput.value.trim(),
        tag: tagSelect.value || 'allmant',
        priority: prioSelect.value || 'medium',
        done: false,
        createdAt: Date.now()
      });
      saveState();
      titleInput.value = '';
      notesInput.value = '';
      if (ui.todoStatusFilter === 'done') {
        ui.todoStatusFilter = 'open';
      }
      renderAll();
      showToast('Uppgift tillagd');
    });

    // To-Do: Statusfilter
    document.querySelectorAll('#todoStatusFilterBar .seg-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        ui.todoStatusFilter = btn.dataset.todoStatus;
        renderTodoView();
      });
    });

    // To-Do: Spara redigering
    document.getElementById('todoEditForm').addEventListener('submit', (e) => {
      e.preventDefault();
      const id = document.getElementById('editTodoId').value;
      const todo = state.todos.find((t) => t.id === id);
      if (!todo) return;
      const nextTitle = document.getElementById('editTodoTitle').value.trim();
      if (!nextTitle) return;

      todo.title = nextTitle;
      todo.notes = document.getElementById('editTodoNotes').value.trim();
      todo.tag = document.getElementById('editTodoTag').value;
      todo.priority = document.getElementById('editTodoPriority').value;

      saveState();
      closeModal('todoEditModal');
      renderAll();
      showToast('Uppgift uppdaterad');
    });

    // Inställningar & Backup
    document.getElementById('openSettingsBtn').addEventListener('click', () => {
      document.getElementById('settingsVersionText').textContent =
        `Stugan v${CONFIG.appVersion} • Lägg till på hemskärmen i Safari/Chrome för egen stugikon.`;
      openModal('settingsModal');
    });

    document.getElementById('exportBackupBtn').addEventListener('click', exportBackup);

    const fileInput = document.getElementById('importBackupFile');
    document.getElementById('importBackupBtn').addEventListener('click', () => fileInput.click());
    fileInput.addEventListener('change', (e) => {
      const file = e.target.files && e.target.files[0];
      importBackupFile(file);
      fileInput.value = '';
    });

    // Säsongsåterställning
    document.getElementById('openResetSeasonBtn').addEventListener('click', () => openModal('resetSeasonModal'));
    document.getElementById('settingsResetSeasonBtn').addEventListener('click', () => openModal('resetSeasonModal'));
    document.getElementById('confirmResetSeasonBtn').addEventListener('click', resetSeason);

    // Stäng modaler (knapp, bakgrundsklick & Escape)
    document.querySelectorAll('[data-close-modal]').forEach((btn) => {
      btn.addEventListener('click', () => closeModal(btn.dataset.closeModal));
    });

    document.querySelectorAll('.modal-backdrop').forEach((backdrop) => {
      backdrop.addEventListener('click', (e) => {
        if (e.target === backdrop) {
          closeModal(backdrop.id);
        }
      });
    });

    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        const openModals = Array.from(document.querySelectorAll('.modal-backdrop.is-open'));
        if (openModals.length > 0) {
          closeModal(openModals[openModals.length - 1].id);
        }
      }
    });
  }

  function clamp(val, min, max) {
    return Math.max(min, Math.min(max, val));
  }

  function escapeHtml(str) {
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  // =========================================================================
  // Initiering
  // =========================================================================
  populateTodoTagSelects();
  bindEvents();
  renderAll();
})();
