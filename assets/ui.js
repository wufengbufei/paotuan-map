/**
 * VTTUI — Shared Workbench Controller
 * Handles top navigation, zoom/pan viewport, VTT grid/DM overlay toggles,
 * seed lifecycle ("Generate New" always rolls fresh seed!), and DM notes drawer.
 */
(function (global) {
  'use strict';

  const SUITE_PAGES = [
    { id: 'world', label: '世界地图', path: '../../index.html' },
    { id: 'dungeon', label: '地牢', path: '../dungeon/index.html' },
    { id: 'cave', label: '洞穴与林间', path: '../cave/index.html' },
    { id: 'dwelling', label: '住所', path: '../dwelling/index.html' },
    { id: 'city', label: '城市', path: '../city/index.html' },
    { id: 'village', label: '村庄', path: '../village/index.html' },
    { id: 'coast', label: '海岸', path: '../coast/index.html' },
    { id: 'overview', label: '总览', path: '../../overview.html' }
  ];

  function initWorkbench(config) {
    const {
      activeId,
      canvas,
      onGenerate,
      onExportPNG,
      onExportTXT
    } = config;

    // 1. Render shared top navigation tabs
    const navEl = document.getElementById('suiteNav');
    if (navEl) {
      navEl.innerHTML = SUITE_PAGES.map(
        (p) => `<a class="nav-tab ${p.id === activeId ? 'active' : ''}" href="${p.path}">${p.label}</a>`
      ).join('');
    }

    // 2. Shared VTT display state
    const state = {
      gridMode: 'subtle', // 'none' | 'subtle' | 'dark'
      showLabels: true,
      dmOpen: false,
      zoom: 1,
      panX: 0,
      panY: 0
    };

    // 3. Seed controls — primary CTA ALWAYS rolls a fresh seed!
    const seedInput = document.getElementById('seedInput');
    const btnNew = document.getElementById('btnGenerateNew');
    const btnApplySeed = document.getElementById('btnApplySeed');

    function ensureSeed() {
      if (seedInput && !seedInput.value.trim()) {
        seedInput.value = global.VTTEngine.randomSeedString();
      }
      return seedInput ? seedInput.value.trim() : global.VTTEngine.randomSeedString();
    }

    function triggerRender(rollNewSeed) {
      if (rollNewSeed && seedInput) {
        seedInput.value = global.VTTEngine.randomSeedString();
      }
      const seed = ensureSeed();
      onGenerate({
        seed,
        gridMode: state.gridMode,
        showLabels: state.showLabels
      });
    }

    if (btnNew) {
      btnNew.addEventListener('click', () => triggerRender(true));
    }
    if (btnApplySeed) {
      btnApplySeed.addEventListener('click', () => triggerRender(false));
    }
    if (seedInput) {
      seedInput.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') triggerRender(false);
      });
    }

    // 4. Bind range sliders & selects for instant live re-render (same seed)
    document.querySelectorAll('[data-param]').forEach((el) => {
      const valSpan = document.querySelector(`[data-val-for="${el.id}"]`);
      const syncLabel = () => {
        if (valSpan) {
          if (el.tagName === 'SELECT') {
            const txt = el.options[el.selectedIndex]?.text || el.value;
            valSpan.textContent = txt.split('（')[0];
          } else {
            const unit = el.dataset.unit || '';
            valSpan.textContent = el.value + unit;
          }
        }
      };
      syncLabel();
      el.addEventListener('input', () => {
        syncLabel();
        triggerRender(false);
      });
      el.addEventListener('change', () => {
        syncLabel();
        triggerRender(false);
      });
    });

    // 5. VTT Grid & Labels HUD toggles
    const gridButtons = document.querySelectorAll('[data-grid-mode]');
    gridButtons.forEach((btn) => {
      btn.addEventListener('click', () => {
        state.gridMode = btn.dataset.gridMode;
        gridButtons.forEach((b) => b.classList.toggle('active', b === btn));
        triggerRender(false);
      });
    });

    const btnLabels = document.getElementById('btnToggleLabels');
    if (btnLabels) {
      btnLabels.addEventListener('click', () => {
        state.showLabels = !state.showLabels;
        btnLabels.classList.toggle('active', state.showLabels);
        btnLabels.textContent = state.showLabels ? '标注：开' : '纯净底图';
        triggerRender(false);
      });
    }

    // 6. DM Notes Drawer
    const dmDrawer = document.getElementById('dmDrawer');
    const btnToggleDM = document.getElementById('btnToggleDM');
    const btnCloseDM = document.getElementById('btnCloseDM');

    function setDMOpen(open) {
      state.dmOpen = open;
      if (dmDrawer) dmDrawer.classList.toggle('collapsed', !open);
      if (btnToggleDM) btnToggleDM.classList.toggle('active', open);
    }

    if (btnToggleDM) btnToggleDM.addEventListener('click', () => setDMOpen(!state.dmOpen));
    if (btnCloseDM) btnCloseDM.addEventListener('click', () => setDMOpen(false));

    // 7. Interactive Zoom & Pan
    const viewport = document.getElementById('canvasViewport');
    const stage = document.getElementById('canvasStage');
    const zoomLabel = document.getElementById('zoomLabel');

    function applyTransform() {
      if (stage) {
        stage.style.transform = `translate(${state.panX}px, ${state.panY}px) scale(${state.zoom})`;
      }
      if (zoomLabel) {
        zoomLabel.textContent = Math.round(state.zoom * 100) + '%';
      }
    }

    function setZoom(next) {
      state.zoom = Math.max(0.5, Math.min(3.0, next));
      applyTransform();
    }

    function resetView() {
      state.zoom = 1;
      state.panX = 0;
      state.panY = 0;
      applyTransform();
    }

    const btnZoomIn = document.getElementById('btnZoomIn');
    const btnZoomOut = document.getElementById('btnZoomOut');
    const btnZoomReset = document.getElementById('btnZoomReset');
    if (btnZoomIn) btnZoomIn.addEventListener('click', () => setZoom(state.zoom + 0.2));
    if (btnZoomOut) btnZoomOut.addEventListener('click', () => setZoom(state.zoom - 0.2));
    if (btnZoomReset) btnZoomReset.addEventListener('click', resetView);

    if (viewport) {
      viewport.addEventListener(
        'wheel',
        (e) => {
          e.preventDefault();
          const delta = e.deltaY < 0 ? 0.14 : -0.14;
          setZoom(state.zoom + delta);
        },
        { passive: false }
      );

      let dragging = false;
      let startX = 0;
      let startY = 0;
      viewport.addEventListener('mousedown', (e) => {
        if (e.button !== 0) return;
        dragging = true;
        startX = e.clientX - state.panX;
        startY = e.clientY - state.panY;
        viewport.classList.add('dragging');
      });
      window.addEventListener('mousemove', (e) => {
        if (!dragging) return;
        state.panX = e.clientX - startX;
        state.panY = e.clientY - startY;
        applyTransform();
      });
      window.addEventListener('mouseup', () => {
        dragging = false;
        viewport.classList.remove('dragging');
      });
    }

    function showToast(msg) {
      let t = document.getElementById('toast');
      if (!t) {
        t = document.createElement('div');
        t.id = 'toast';
        t.className = 'toast';
        document.body.appendChild(t);
      }
      t.textContent = msg;
      t.classList.add('show');
      clearTimeout(t._tm);
      t._tm = setTimeout(() => t.classList.remove('show'), 2200);
    }

    function copyText(text) {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(text).then(
          () => showToast('链接已复制'),
          () => fallbackCopy(text)
        );
      } else {
        fallbackCopy(text);
      }
    }

    function fallbackCopy(text) {
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      try {
        document.execCommand('copy');
        showToast('链接已复制');
      } catch (e) {
        showToast('请手动复制地址栏链接');
      }
      ta.remove();
    }

    // 8. Share Button + URL Seed Restore
    const paramsFromUrl = new URLSearchParams(window.location.search);
    const hasSeedFromUrl = paramsFromUrl.has('seed') && paramsFromUrl.get('seed').trim().length > 0;
    if (hasSeedFromUrl && seedInput) {
      seedInput.value = paramsFromUrl.get('seed').trim();
    }
    if (hasSeedFromUrl) {
      document.querySelectorAll('[data-param]').forEach((el) => {
        if (!el.id || !paramsFromUrl.has(el.id)) return;
        const val = paramsFromUrl.get(el.id);
        if (el.type === 'checkbox') {
          el.checked = val === '1' || val === 'true';
        } else {
          el.value = val;
        }
        const valSpan = document.querySelector(`[data-val-for="${el.id}"]`);
        if (valSpan) {
          if (el.tagName === 'SELECT') {
            const txt = el.options[el.selectedIndex]?.text || el.value;
            valSpan.textContent = txt.split('（')[0];
          } else {
            valSpan.textContent = el.value + (el.dataset.unit || '');
          }
        }
      });
    }

    const btnShare = document.getElementById('btnShare');
    if (btnShare) {
      btnShare.addEventListener('click', () => {
        const u = new URL(window.location.href);
        u.search = '';
        u.searchParams.set('seed', ensureSeed());
        document.querySelectorAll('[data-param]').forEach((el) => {
          if (!el.id) return;
          if (el.type === 'checkbox') u.searchParams.set(el.id, el.checked ? '1' : '0');
          else u.searchParams.set(el.id, el.value);
        });
        copyText(u.toString());
      });
    }

    // 9. Export Buttons
    const btnPNG = document.getElementById('btnExportPNG');
    const btnTXT = document.getElementById('btnExportTXT');
    if (btnPNG) {
      btnPNG.addEventListener('click', () => {
        const seed = ensureSeed();
        if (config.renderAt && config.exportName) {
          // High-res export: re-render at export scale, download, then restore screen scale.
          const scale = config.exportScale || 2;
          const label = btnPNG.textContent;
          btnPNG.disabled = true;
          btnPNG.textContent = '⏳ 正在生成高清图…';
          setTimeout(() => {
            try {
              config.renderAt(scale);
              global.VTTEngine.downloadCanvasBlob(canvas, config.exportName(seed), () => {
                config.renderAt(global.VTTEngine.displayScale());
                btnPNG.disabled = false;
                btnPNG.textContent = label;
              });
            } catch (err) {
              console.error(err);
              config.renderAt(global.VTTEngine.displayScale());
              btnPNG.disabled = false;
              btnPNG.textContent = label;
            }
          }, 30);
        } else if (onExportPNG) {
          onExportPNG(seed);
        }
      });
      if (config.exportHint) btnPNG.title = config.exportHint;
    }
    if (btnTXT && onExportTXT) btnTXT.addEventListener('click', () => onExportTXT(ensureSeed()));

    // Initial generation after initWorkbench returns so caller's `ui` binding is ready
    queueMicrotask(() => triggerRender(!hasSeedFromUrl));
    // Labels are drawn on canvas with a web font; redraw once it has loaded so text never uses the fallback face.
    if (document.fonts && document.fonts.ready) {
      document.fonts.load('700 16px "Noto Serif SC"').then(() => triggerRender(false), () => {});
    }

    return {
      triggerRender,
      setDMNotes(items) {
        const list = document.getElementById('dmNotesList');
        if (!list) return;
        list.innerHTML = items
          .map(
            (item) => `
          <div class="dm-item">
            <div class="dm-item-head">
              ${item.num !== undefined ? `<span class="dm-item-num">${item.num}</span>` : ''}
              <span>${item.title}</span>
            </div>
            <div class="dm-item-desc">${item.desc}</div>
          </div>`
          )
          .join('');
      }
    };
  }

  global.VTTUI = { initWorkbench };
})(window);
