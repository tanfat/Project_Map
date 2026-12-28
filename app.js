(() => {
  'use strict';

  // =========================================================================
  // Constants & Sample Data
  // =========================================================================
  const STORAGE_KEY_STOPS = 'route_planner_stops_v1';
  const STORAGE_KEY_CACHE = 'route_planner_geocache_v2';
  const STORAGE_KEY_SETTINGS = 'route_planner_settings_v1';
  const STORAGE_KEY_START = 'route_planner_start_v1';

  const SAMPLE_HCM = [
    'Chợ Bến Thành, Quận 1, TP.HCM',
    'Dinh Độc Lập, Quận 1, TP.HCM',
    'Nhà thờ Đức Bà Sài Gòn, Quận 1, TP.HCM',
    'Bưu điện Trung tâm Sài Gòn, Quận 1, TP.HCM',
    'Landmark 81, Bình Thạnh, TP.HCM',
    'Thảo Cầm Viên Sài Gòn, Quận 1, TP.HCM',
    'Chợ Tân Định, Quận 1, TP.HCM',
    'Chợ Bình Tây, Quận 6, TP.HCM',
    'Công viên văn hóa Đầm Sen, Quận 11, TP.HCM',
    'Sân bay Tân Sơn Nhất, Tân Bình, TP.HCM',
    'Aeon Mall Tân Phú, Tân Phú, TP.HCM',
    'Cầu Ánh Sao, Quận 7, TP.HCM',
  ].join('\n');

  const SAMPLE_HN = [
    'Hồ Hoàn Kiếm, Hoàn Kiếm, Hà Nội',
    'Lăng Chủ tịch Hồ Chí Minh, Ba Đình, Hà Nội',
    'Văn Miếu Quốc Tử Giám, Đống Đa, Hà Nội',
    'Chợ Đồng Xuân, Hoàn Kiếm, Hà Nội',
    'Nhà hát Lớn Hà Nội, Hoàn Kiếm, Hà Nội',
    'Hồ Tây, Tây Hồ, Hà Nội',
    'Công viên Thống Nhất, Hai Bà Trưng, Hà Nội',
    'Times City, Hai Bà Trưng, Hà Nội',
    'Royal City, Thanh Xuân, Hà Nội',
    'Keangnam Landmark 72, Nam Từ Liêm, Hà Nội',
    'Bảo tàng Dân tộc học Việt Nam, Cầu Giấy, Hà Nội',
    'Aeon Mall Long Biên, Long Biên, Hà Nội',
  ].join('\n');

  // =========================================================================
  // Application State
  // =========================================================================
  const state = {
    stops: [], // { id, rawInput, displayName, lat, lng, status: 'ok'|'failed', enabled: true, isStartPoint?: boolean, legDistance?, legDuration? }
    startPoint: null, // { label, displayName, lat, lng }
    mode: 'optimize', // 'optimize' | 'sequential'
    fixStart: true,
    roundtrip: false,
    defaultCity: '',
    mapStyle: 'osm', // 'osm' | 'esri'
    pinMode: false,
    isGeocoding: false,
    cancelGeocode: false,
    routeSummary: null, // { distance, duration, roundtrip }
    geocache: {},
  };

  let map;
  let tileLayer;
  let markersLayer;
  let routeLayer;
  const markerById = new Map();

  // =========================================================================
  // DOM References
  // =========================================================================
  const $ = (id) => document.getElementById(id);

  const el = {
    sidebar: $('sidebar'),
    btnToggleSidebar: $('btn-toggle-sidebar'),
    tabBtns: document.querySelectorAll('.tab-btn'),
    tabPanels: document.querySelectorAll('.tab-panel'),
    badgeStops: $('badge-stops'),

    startAddress: $('start-address'),
    btnSetStartAddr: $('btn-set-start-addr'),
    btnUseGps: $('btn-use-gps'),
    btnClearStart: $('btn-clear-start'),
    startStatus: $('start-status'),
    btnGpsFab: $('btn-gps-fab'),

    bulkTextarea: $('bulk-addresses'),
    excelFileInput: $('excel-file-input'),
    optSkipDone: $('opt-skip-done'),
    btnClearTextarea: $('btn-clear-textarea'),
    lineCount: $('line-count'),
    btnSampleHcm: $('btn-sample-hcm'),
    btnSampleHn: $('btn-sample-hn'),
    defaultCity: $('default-city'),
    btnGeocodeReplace: $('btn-geocode-replace'),
    btnGeocodeAppend: $('btn-geocode-append'),

    progressBox: $('progress-box'),
    progressLabel: $('progress-label'),
    progressBarFill: $('progress-bar-fill'),
    progressDetail: $('progress-detail'),
    btnCancelGeocode: $('btn-cancel-geocode'),

    segBtns: document.querySelectorAll('.seg-btn'),
    optimizeOptions: $('optimize-options'),
    optFixStart: $('opt-fix-start'),
    optRoundtrip: $('opt-roundtrip'),

    btnRecalcRoute: $('btn-recalc-route'),
    btnAddPinMode: $('btn-add-pin-mode'),
    btnClearAll: $('btn-clear-all'),
    selectModeMini: $('select-mode-mini'),
    stopsList: $('stops-list'),

    gmapsChunks: $('gmaps-chunks'),
    btnCopyOrdered: $('btn-copy-ordered'),
    btnExportCsv: $('btn-export-csv'),

    summaryBar: $('summary-bar'),
    statStops: $('stat-stops'),
    statDistance: $('stat-distance'),
    statDuration: $('stat-duration'),
    statMode: $('stat-mode'),

    btnFitBounds: $('btn-fit-bounds'),
    btnToggleMapStyle: $('btn-toggle-map-style'),
    pinModeBanner: $('pin-mode-banner'),
    btnExitPinMode: $('btn-exit-pin-mode'),
    toast: $('toast'),
  };

  // =========================================================================
  // Utilities
  // =========================================================================
  let toastTimer = null;
  function showToast(message, duration = 3200) {
    el.toast.textContent = message;
    el.toast.classList.remove('hidden');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      el.toast.classList.add('hidden');
    }, duration);
  }

  function uid() {
    return 'st_' + Math.random().toString(36).slice(2, 9) + Date.now().toString(36).slice(-4);
  }

  function sleep(ms) {
    return new Promise((resolve) => setTimeout(resolve, ms));
  }

  function escapeHtml(str) {
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function formatDistance(meters) {
    if (meters == null || isNaN(meters)) return '—';
    if (meters < 1000) return `${Math.round(meters)} m`;
    return `${(meters / 1000).toFixed(1)} km`;
  }

  function formatDuration(seconds) {
    if (seconds == null || isNaN(seconds)) return '—';
    const mins = Math.round(seconds / 60);
    if (mins < 60) return `${mins} phút`;
    const h = Math.floor(mins / 60);
    const m = mins % 60;
    return m === 0 ? `${h} giờ` : `${h}g ${m}p`;
  }

  function extractCoordsFromGoogleMapsUrl(url) {
    if (!url || typeof url !== 'string') return null;

    // 1. Exact place pin: !3d<lat>!4d<lng> (take the last match in URL)
    const pinMatches = [...url.matchAll(/!3d(-?\d+\.\d+)!4d(-?\d+\.\d+)/g)];
    if (pinMatches.length > 0) {
      const last = pinMatches[pinMatches.length - 1];
      return { lat: parseFloat(last[1]), lng: parseFloat(last[2]) };
    }

    // 2. Directions waypoint: !1d<lng>!2d<lat> (only for single-destination dir links)
    const dirMatches = [...url.matchAll(/!1d(-?\d+\.\d+)!2d(-?\d+\.\d+)/g)];
    if (dirMatches.length === 1) {
      return { lat: parseFloat(dirMatches[0][2]), lng: parseFloat(dirMatches[0][1]) };
    }

    // 3. Fallback viewport center: @<lat>,<lng>
    const atMatch = url.match(/@(-?\d+\.\d+),(-?\d+\.\d+)/);
    if (atMatch) {
      return { lat: parseFloat(atMatch[1]), lng: parseFloat(atMatch[2]) };
    }

    return null;
  }

  function extractDirWaypointsFromUrl(url) {
    if (!url || typeof url !== 'string' || !url.includes('/maps/dir/')) return [];
    // Match !1d<lng>!2d<lat> pairs in order
    const coords = [...url.matchAll(/!1d(-?\d+\.\d+)!2d(-?\d+\.\d+)/g)].map((m) => ({
      lat: parseFloat(m[2]),
      lng: parseFloat(m[1]),
    }));

    // Also parse path segments after /maps/dir/ up to /@
    const dirPartMatch = url.match(/\/maps\/dir\/(.+?)(?:\/@|\/data=|\?|$)/);
    const labels = dirPartMatch
      ? dirPartMatch[1].split('/').map((s) => {
          try {
            return decodeURIComponent(s.replace(/\+/g, ' '));
          } catch {
            return s;
          }
        })
      : [];

    return coords.map((c, idx) => ({
      lat: c.lat,
      lng: c.lng,
      label: labels[idx] || '',
    }));
  }

  function normalizeForMatch(str) {
    return String(str || '')
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-z0-9]+/g, ' ')
      .trim();
  }

  function matchCoordFromDirPool(addressText, dirPool) {
    if (!addressText || !dirPool.length) return null;
    const normAddr = normalizeForMatch(addressText);
    // Extract leading house number or alphanumeric code (e.g. 105b, i1, f229, b73)
    const houseNum = (normAddr.match(/^[a-z]?\d+[a-z]?/) || [])[0];
    let best = null;
    let bestScore = 0;

    for (const item of dirPool) {
      const normLabel = normalizeForMatch(item.label);
      if (!normLabel) continue;
      let score = 0;
      if (houseNum && new RegExp(`\\b${houseNum}\\b`).test(normLabel)) score += 5;

      const tokens = normAddr.split(' ').filter((t) => t.length >= 3);
      for (const t of tokens) {
        if (normLabel.includes(t)) score += 1;
      }

      if (score > bestScore && score >= 5) {
        bestScore = score;
        best = item;
      }
    }
    return best ? { lat: best.lat, lng: best.lng } : null;
  }

  async function handleExcelImport(file) {
    if (typeof XLSX === 'undefined') {
      showToast('Chưa tải được thư viện đọc Excel. Vui lòng kiểm tra kết nối mạng.');
      return;
    }

    const skipDone = el.optSkipDone ? el.optSkipDone.checked : true;

    try {
      const buffer = await file.arrayBuffer();
      const workbook = XLSX.read(buffer, { type: 'array' });
      const sheetName = workbook.SheetNames[0];
      const sheet = workbook.Sheets[sheetName];
      if (!sheet || !sheet['!ref']) {
        showToast('File Excel trống!');
        return;
      }

      const range = XLSX.utils.decode_range(sheet['!ref']);

      // First pass: collect any Google Maps /dir/ waypoints from links in the sheet as fallback coordinate pool
      const dirPool = [];
      for (let r = range.s.r; r <= range.e.r; r++) {
        for (let c = range.s.c; c <= range.e.c; c++) {
          const cell = sheet[XLSX.utils.encode_cell({ r, c })];
          const url = cell && cell.l && cell.l.Target;
          if (url && url.includes('/maps/dir/')) {
            dirPool.push(...extractDirWaypointsFromUrl(url));
          }
        }
      }

      const importedRows = [];
      let skippedDoneCount = 0;
      let skippedEmptyCount = 0;

      for (let r = range.s.r; r <= range.e.r; r++) {
        const rowCells = [];
        let rowLinkUrl = null;
        let rowStatusText = '';

        for (let c = range.s.c; c <= range.e.c; c++) {
          const cell = sheet[XLSX.utils.encode_cell({ r, c })];
          const text = cell && cell.v != null ? String(cell.v).trim() : '';
          const link = cell && cell.l && cell.l.Target ? cell.l.Target : null;
          rowCells.push({ c, text, link });

          if (text) {
            const lower = text.toLowerCase();
            if (lower.includes('hoàn thành') || lower === 'done' || lower === 'đã đi') {
              rowStatusText = 'done';
            }
          }
        }

        if (skipDone && rowStatusText === 'done') {
          skippedDoneCount++;
          continue;
        }

        // Detect address cell: prefer cell with a Google Maps place/search link, or the longest text cell (excluding URLs/notes)
        let addressCell = rowCells.find(
          (item) => item.link && item.link.includes('google.com/maps') && !item.link.includes('/maps/dir/')
        );

        // If no place/search link, look for column D (index 3) or longest text cell that looks like an address
        if (!addressCell) {
          const candidates = rowCells.filter(
            (item) =>
              item.text.length >= 6 &&
              !/^https?:\/\//i.test(item.text) &&
              !/^link+$/i.test(item.text) &&
              !/^(chưa đi|hoàn thành|đã đi)$/i.test(item.text) &&
              !/^chặng\s*\d+/i.test(item.text) &&
              !/^[A-Z0-9_-]{4,15}$/.test(item.text)
          );
          if (candidates.length > 0) {
            // Prefer the longest candidate (usually full street address)
            addressCell = candidates.sort((a, b) => b.text.length - a.text.length)[0];
          }
        }

        if (!addressCell || !addressCell.text) {
          skippedEmptyCount++;
          continue;
        }

        // Skip header row if detected
        const lowerAddr = addressCell.text.toLowerCase();
        if (lowerAddr === 'địa chỉ' || lowerAddr === 'address') continue;

        rowLinkUrl = addressCell.link;

        // Find optional code/name (like SGPMC635) and city/district (usually right after address column)
        const codeCell = rowCells.find(
          (item) => item.c < addressCell.c && /^[A-Za-z]{2,}[0-9]+$/.test(item.text)
        );
        const cityCell = rowCells.find(
          (item) =>
            item.c === addressCell.c + 1 &&
            item.text.length >= 2 &&
            !/^(chưa đi|hoàn thành|link)/i.test(item.text)
        );

        const fullAddr =
          cityCell && !addressCell.text.toLowerCase().includes(cityCell.text.toLowerCase())
            ? `${addressCell.text}, ${cityCell.text}`
            : addressCell.text;

        const label = codeCell ? `[${codeCell.text}] ${fullAddr}` : fullAddr;

        // Try extracting exact coordinates from the cell's Google Maps hyperlink first
        let coords = extractCoordsFromGoogleMapsUrl(rowLinkUrl);
        if (!coords) {
          coords = matchCoordFromDirPool(addressCell.text, dirPool);
        }

        importedRows.push({
          label,
          query: fullAddr,
          coords,
        });
      }

      if (importedRows.length === 0) {
        showToast('Không tìm thấy địa chỉ hợp lệ nào trong file Excel.');
        return;
      }

      // Populate stops directly for rows with exact coords, and geocode the remaining ones
      state.stops = [];
      applyStartPointToStops();
      routeLayer.clearLayers();
      markersLayer.clearLayers();

      const needGeocode = [];
      importedRows.forEach((row) => {
        if (row.coords) {
          state.stops.push({
            id: uid(),
            rawInput: row.label,
            displayName: `Tọa độ chuẩn Google Maps (${row.coords.lat.toFixed(5)}, ${row.coords.lng.toFixed(5)})`,
            lat: row.coords.lat,
            lng: row.coords.lng,
            status: 'ok',
            enabled: true,
          });
        } else {
          const stopObj = {
            id: uid(),
            rawInput: row.label,
            displayName: 'Đang tìm tọa độ...',
            lat: null,
            lng: null,
            status: 'pending',
            enabled: false,
            _query: row.query,
          };
          state.stops.push(stopObj);
          needGeocode.push(stopObj);
        }
      });

      renderMarkers();
      updateBadge();

      if (needGeocode.length > 0) {
        state.isGeocoding = true;
        state.cancelGeocode = false;
        el.progressBox.classList.remove('hidden');

        for (let i = 0; i < needGeocode.length; i++) {
          if (state.cancelGeocode) break;
          const s = needGeocode[i];
          const pct = Math.round(((i + 1) / needGeocode.length) * 100);
          el.progressLabel.textContent = `Đang tìm nốt ${i + 1} / ${needGeocode.length} điểm chưa có tọa độ...`;
          el.progressBarFill.style.width = `${pct}%`;
          el.progressDetail.textContent = s._query;

          const res = await geocodeSingle(s._query);
          if (res) {
            s.lat = res.lat;
            s.lng = res.lng;
            s.displayName = res.displayName;
            s.status = 'ok';
            s.enabled = true;
          } else {
            s.displayName = 'Không tìm thấy tọa độ — bấm Sửa để thử lại';
            s.status = 'failed';
            s.enabled = false;
          }
          delete s._query;
          renderMarkers();
          if (res && !res.fromCache) {
            await sleep(res.source === 'nominatim' ? 1050 : 300);
          }
        }

        state.isGeocoding = false;
        el.progressBox.classList.add('hidden');
      }

      saveStops();
      renderStopsList();
      renderMarkers();
      fitMapToStops();

      if (getActiveValidStops().length >= 2) {
        await calculateAndDrawRoute();
      } else {
        renderExportChunks();
      }

      switchTab('stops');
      const okCount = state.stops.filter((s) => s.status === 'ok').length;
      const exactCount = importedRows.length - needGeocode.length;
      const skipMsg = skippedDoneCount > 0 ? ` (đã bỏ qua ${skippedDoneCount} điểm hoàn thành)` : '';
      showToast(`Đã nhập ${okCount}/${importedRows.length} điểm (${exactCount} điểm lấy tọa độ chuẩn từ link Maps)${skipMsg}!`, 5000);
    } catch (err) {
      console.error('Excel import error:', err);
      showToast('Không đọc được file Excel này. Hãy thử lưu lại dạng .xlsx chuẩn.');
    } finally {
      el.excelFileInput.value = '';
    }
  }

  function parseBulkLines(text) {
    return text
      .split(/\r?\n/)
      .map((line) => {
        const trimmed = line.trim();
        if (!trimmed) return '';
        // If pasted directly from Excel (tab-separated columns), pick the address + city columns cleanly
        if (trimmed.includes('\t')) {
          const cols = trimmed.split('\t').map((c) => c.trim()).filter(Boolean);
          const addrCandidates = cols.filter(
            (c) =>
              c.length >= 6 &&
              !/^https?:\/\//i.test(c) &&
              !/^link+$/i.test(c) &&
              !/^(chưa đi|hoàn thành|đã đi)$/i.test(c) &&
              !/^chặng\s*\d+/i.test(c) &&
              !/^[A-Za-z]{2,}[0-9]+$/.test(c)
          );
          if (addrCandidates.length >= 2) return `${addrCandidates[0]}, ${addrCandidates[1]}`;
          if (addrCandidates.length === 1) return addrCandidates[0];
        }
        return trimmed
          // Remove leading bullet or list numbering like "1. ", "12) ", "- ", "• "
          .replace(/^(\d+[\.\)\-:]\s+|[\-\•\*\+]\s+)/, '')
          .trim();
      })
      .filter((line) => line.length > 0);
  }

  function tryParseLatLng(input) {
    const match = input.match(/^\s*(-?\d{1,2}(?:\.\d+)?)\s*[,;\s]\s*(-?\d{1,3}(?:\.\d+)?)\s*$/);
    if (!match) return null;
    const lat = parseFloat(match[1]);
    const lng = parseFloat(match[2]);
    if (lat >= -90 && lat <= 90 && lng >= -180 && lng <= 180) {
      return { lat, lng };
    }
    return null;
  }

  function haversineMeters(a, b) {
    const R = 6371000;
    const toRad = (deg) => (deg * Math.PI) / 180;
    const dLat = toRad(b.lat - a.lat);
    const dLng = toRad(b.lng - a.lng);
    const lat1 = toRad(a.lat);
    const lat2 = toRad(b.lat);
    const h =
      Math.sin(dLat / 2) ** 2 +
      Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLng / 2) ** 2;
    return 2 * R * Math.asin(Math.sqrt(h));
  }

  // =========================================================================
  // Persistence
  // =========================================================================
  function loadStorage() {
    try {
      const cached = localStorage.getItem(STORAGE_KEY_CACHE);
      if (cached) state.geocache = JSON.parse(cached);

      const savedSettings = localStorage.getItem(STORAGE_KEY_SETTINGS);
      if (savedSettings) {
        const s = JSON.parse(savedSettings);
        state.mode = s.mode || 'optimize';
        state.fixStart = s.fixStart !== undefined ? s.fixStart : true;
        state.roundtrip = !!s.roundtrip;
        state.defaultCity = s.defaultCity || '';
      }

      const savedStops = localStorage.getItem(STORAGE_KEY_STOPS);
      if (savedStops) {
        state.stops = JSON.parse(savedStops);
      }

      const savedStart = localStorage.getItem(STORAGE_KEY_START);
      if (savedStart) {
        state.startPoint = JSON.parse(savedStart);
      }
    } catch (err) {
      console.warn('Could not load localStorage:', err);
    }
  }

  function saveStops() {
    try {
      localStorage.setItem(STORAGE_KEY_STOPS, JSON.stringify(state.stops));
    } catch (err) {
      console.warn('Could not save stops:', err);
    }
  }

  function saveStartPoint() {
    try {
      if (state.startPoint) {
        localStorage.setItem(STORAGE_KEY_START, JSON.stringify(state.startPoint));
      } else {
        localStorage.removeItem(STORAGE_KEY_START);
      }
    } catch (err) {
      console.warn('Could not save startPoint:', err);
    }
  }

  function renderStartPointUI() {
    if (!el.startStatus) return;
    if (state.startPoint) {
      el.startStatus.textContent = `Đang dùng: ${state.startPoint.label}`;
      el.startStatus.classList.add('active');
      el.btnClearStart.classList.remove('hidden');
      if (!el.startAddress.value.trim()) {
        el.startAddress.value = state.startPoint.label;
      }
    } else {
      el.startStatus.textContent = 'Chưa đặt (lấy dòng đầu danh sách)';
      el.startStatus.classList.remove('active');
      el.btnClearStart.classList.add('hidden');
    }
  }

  function applyStartPointToStops() {
    // Remove any existing pinned start point
    state.stops = state.stops.filter((s) => !s.isStartPoint);
    if (state.startPoint) {
      state.stops.unshift({
        id: 'start_point_pinned',
        isStartPoint: true,
        rawInput: state.startPoint.label,
        displayName: state.startPoint.displayName,
        lat: state.startPoint.lat,
        lng: state.startPoint.lng,
        status: 'ok',
        enabled: true,
      });
    }
  }

  async function setStartPointFromAddress() {
    const raw = el.startAddress.value.trim();
    if (!raw) {
      showToast('Hãy nhập địa chỉ nhà hoặc nơi bạn đang đứng.');
      return;
    }

    el.btnSetStartAddr.disabled = true;
    el.btnSetStartAddr.textContent = '...';
    try {
      const res = await geocodeSingle(raw);
      if (!res) {
        showToast('Không tìm thấy địa chỉ xuất phát này. Hãy ghi rõ hơn (thêm phường/quận/tỉnh) hoặc bấm Lấy GPS.');
        return;
      }
      state.startPoint = {
        label: `Xuất phát: ${raw}`,
        displayName: res.displayName,
        lat: res.lat,
        lng: res.lng,
      };
      saveStartPoint();
      renderStartPointUI();
      applyStartPointToStops();
      saveStops();
      renderMarkers();
      renderStopsList();
      map.flyTo([res.lat, res.lng], 15, { duration: 0.6 });
      if (getActiveValidStops().length >= 2) {
        await calculateAndDrawRoute();
      }
      showToast('Đã đặt điểm xuất phát (#1) thành công!');
    } finally {
      el.btnSetStartAddr.disabled = false;
      el.btnSetStartAddr.textContent = 'Đặt';
    }
  }

  function setStartPointFromGPS() {
    if (!navigator.geolocation) {
      showToast('Trình duyệt của bạn không hỗ trợ GPS.');
      return;
    }

    el.btnUseGps.disabled = true;
    const origText = el.btnUseGps.textContent;
    el.startStatus.textContent = 'Đang lấy tọa độ GPS...';

    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        const lat = pos.coords.latitude;
        const lng = pos.coords.longitude;
        const acc = Math.round(pos.coords.accuracy || 0);

        state.startPoint = {
          label: 'Vị trí GPS hiện tại của tôi',
          displayName: `Tọa độ GPS (${lat.toFixed(5)}, ${lng.toFixed(5)})${acc ? ` • sai số ~${acc}m` : ''}`,
          lat,
          lng,
        };
        el.startAddress.value = `${lat.toFixed(5)}, ${lng.toFixed(5)}`;
        saveStartPoint();
        renderStartPointUI();
        applyStartPointToStops();
        saveStops();
        renderMarkers();
        renderStopsList();
        map.flyTo([lat, lng], 15, { duration: 0.6 });

        if (getActiveValidStops().length >= 2) {
          await calculateAndDrawRoute();
        }
        el.btnUseGps.disabled = false;
        showToast('Đã định vị GPS và đặt làm điểm xuất phát (#1)!', 3800);
      },
      (err) => {
        el.btnUseGps.disabled = false;
        renderStartPointUI();
        if (err.code === 1) {
          showToast('Bạn đã từ chối quyền vị trí. Hãy cấp quyền GPS cho trình duyệt rồi thử lại.', 4500);
        } else if (err.code === 2) {
          showToast('Không lấy được tín hiệu GPS. Hãy bật Vị trí (Location) trên điện thoại.', 4500);
        } else {
          showToast('Hết thời gian chờ GPS. Vui lòng thử bấm lại.', 3500);
        }
      },
      {
        enableHighAccuracy: true,
        timeout: 12000,
        maximumAge: 15000,
      }
    );
  }

  async function clearStartPoint() {
    state.startPoint = null;
    el.startAddress.value = '';
    saveStartPoint();
    renderStartPointUI();
    applyStartPointToStops();
    saveStops();
    renderMarkers();
    renderStopsList();
    if (getActiveValidStops().length >= 2) {
      await calculateAndDrawRoute();
    } else {
      routeLayer.clearLayers();
      el.summaryBar.classList.add('hidden');
      renderExportChunks();
    }
    showToast('Đã bỏ điểm xuất phát cố định.');
  }

  function saveSettings() {
    try {
      localStorage.setItem(
        STORAGE_KEY_SETTINGS,
        JSON.stringify({
          mode: state.mode,
          fixStart: state.fixStart,
          roundtrip: state.roundtrip,
          defaultCity: state.defaultCity,
        })
      );
    } catch (err) {
      console.warn('Could not save settings:', err);
    }
  }

  function saveGeocache() {
    try {
      const keys = Object.keys(state.geocache);
      if (keys.length > 500) {
        // Keep cache size reasonable
        keys.slice(0, keys.length - 400).forEach((k) => delete state.geocache[k]);
      }
      localStorage.setItem(STORAGE_KEY_CACHE, JSON.stringify(state.geocache));
    } catch (err) {
      console.warn('Could not save geocache:', err);
    }
  }

  // =========================================================================
  // Map Initialization
  // =========================================================================
  function initMap() {
    map = L.map('map', {
      zoomControl: false,
    }).setView([10.7769, 106.7009], 12);

    L.control.zoom({ position: 'bottomright' }).addTo(map);
    setMapStyle(state.mapStyle);

    routeLayer = L.layerGroup().addTo(map);
    markersLayer = L.layerGroup().addTo(map);

    map.on('click', (e) => {
      if (state.pinMode) {
        addManualPin(e.latlng.lat, e.latlng.lng);
      }
    });

    map.on('contextmenu', (e) => {
      addManualPin(e.latlng.lat, e.latlng.lng);
    });
  }

  function setMapStyle(style) {
    state.mapStyle = style;
    if (tileLayer) map.removeLayer(tileLayer);

    if (style === 'esri') {
      tileLayer = L.tileLayer(
        'https://server.arcgisonline.com/ArcGIS/rest/services/World_Street_Map/MapServer/tile/{z}/{y}/{x}',
        {
          maxZoom: 19,
          attribution: 'Tiles &copy; Esri',
        }
      );
    } else {
      tileLayer = L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
        maxZoom: 19,
        attribution: '&copy; OpenStreetMap contributors',
      });
    }
    tileLayer.addTo(map);
  }

  function addManualPin(lat, lng) {
    const label = `Điểm ghim (${lat.toFixed(5)}, ${lng.toFixed(5)})`;
    state.stops.push({
      id: uid(),
      rawInput: label,
      displayName: label,
      lat,
      lng,
      status: 'ok',
      enabled: true,
    });
    saveStops();
    renderStopsList();
    renderMarkers();
    showToast('Đã thêm 1 điểm trên bản đồ');
    if (getActiveValidStops().length >= 2) {
      calculateAndDrawRoute();
    }
  }

  // =========================================================================
  // Geocoding (Nominatim primary + Photon fallback + Cache)
  // =========================================================================
  function normalizeVietnameseAddress(str) {
    return str
      .replace(/^\[[^\]]+\]\s*/g, '') // Strip leading [SGPMC1207] tags
      .replace(/\bTP\.?\s*HCM\b/gi, 'Hồ Chí Minh')
      .replace(/\bTPHCM\b/gi, 'Hồ Chí Minh')
      .replace(/\bTP\.?\s*Hồ Chí Minh\b/gi, 'Hồ Chí Minh')
      .replace(/\bQ\.?\s*(\d+)\b/gi, 'Quận $1')
      .replace(/\bP\.?\s*(\d+)\b/gi, 'Phường $1')
      .replace(/\s+/g, ' ')
      .trim();
  }

  function buildQuery(rawInput) {
    const normalized = normalizeVietnameseAddress(rawInput);
    const city = normalizeVietnameseAddress(state.defaultCity.trim());
    if (!city) return normalized;
    const lowerRaw = normalized.toLowerCase();
    const lowerCity = city.toLowerCase();
    if (lowerRaw.includes(lowerCity)) return normalized;
    return `${normalized}, ${city}`;
  }

  async function geocodeWithPhoton(query) {
    // Vietnam bounding box bias: lonMin, latMin, lonMax, latMax
    const url = `https://photon.komoot.io/api/?q=${encodeURIComponent(query)}&limit=1&bbox=102.1,8.1,109.5,23.4`;
    const res = await fetch(url);
    if (!res.ok) return null;
    const data = await res.json();
    if (!data.features || data.features.length === 0) return null;

    const feat = data.features[0];
    const [lng, lat] = feat.geometry.coordinates;
    const props = feat.properties || {};
    const parts = [props.name, props.street, props.district, props.city, props.state]
      .filter(Boolean)
      .filter((v, i, arr) => arr.indexOf(v) === i);
    return {
      lat,
      lng,
      displayName: parts.join(', ') || query,
    };
  }

  async function geocodeWithNominatim(query) {
    const url = `https://nominatim.openstreetmap.org/search?format=json&countrycodes=vn&limit=1&accept-language=vi&q=${encodeURIComponent(query)}`;
    const res = await fetch(url);
    if (!res.ok) return null;
    const data = await res.json();
    if (!Array.isArray(data) || data.length === 0) return null;
    return {
      lat: parseFloat(data[0].lat),
      lng: parseFloat(data[0].lon),
      displayName: data[0].display_name || query,
    };
  }

  async function geocodeSingle(rawInput) {
    // 1. Direct lat, lng
    const direct = tryParseLatLng(rawInput);
    if (direct) {
      return {
        lat: direct.lat,
        lng: direct.lng,
        displayName: `Tọa độ (${direct.lat.toFixed(5)}, ${direct.lng.toFixed(5)})`,
        fromCache: true,
      };
    }

    // 1b. Direct Google Maps URL pasted
    if (/google\.com\/maps/i.test(rawInput)) {
      const fromUrl = extractCoordsFromGoogleMapsUrl(rawInput);
      if (fromUrl) {
        return {
          lat: fromUrl.lat,
          lng: fromUrl.lng,
          displayName: `Tọa độ chuẩn Google Maps (${fromUrl.lat.toFixed(5)}, ${fromUrl.lng.toFixed(5)})`,
          fromCache: true,
        };
      }
    }

    const query = buildQuery(rawInput);
    const cacheKey = query.toLowerCase().trim();

    // 2. LocalStorage cache
    if (state.geocache[cacheKey]) {
      return { ...state.geocache[cacheKey], fromCache: true };
    }

    // 3. Primary: Nominatim (accurate for Vietnamese addresses & landmarks)
    try {
      const nomResult = await geocodeWithNominatim(query);
      if (nomResult) {
        state.geocache[cacheKey] = nomResult;
        saveGeocache();
        return { ...nomResult, fromCache: false, source: 'nominatim' };
      }
    } catch (err) {
      console.warn('Nominatim failed:', err);
    }

    // 4. Fallback: Photon
    try {
      const photonResult = await geocodeWithPhoton(query);
      if (photonResult) {
        state.geocache[cacheKey] = photonResult;
        saveGeocache();
        return { ...photonResult, fromCache: false, source: 'photon' };
      }
    } catch (err) {
      console.warn('Photon failed:', err);
    }

    // 5. Retry simplified Vietnamese address (strip lot numbers, Tổ, Khu phố, Kp3, Ấp, postal codes)
    const simplified = normalizeVietnameseAddress(rawInput)
      .replace(/^[A-Za-z]?\d+[A-Za-z]?(?:[\-\/][A-Za-z]?\d+[A-Za-z]?)?\s*,?\s*/i, '')
      .replace(/\b(tổ|khu phố|kp\.?|ấp)\s*[A-Za-z0-9À-ỹ\s]*?(?=,|$)/gi, '')
      .replace(/\b\d{5,6}\b/g, '')
      .replace(/,\s*,+/g, ',')
      .replace(/^,\s*|,\s*$/g, '')
      .trim();

    const fallbackQueries = [];
    if (simplified && simplified !== query && simplified.length >= 5) {
      fallbackQueries.push(simplified);
    }

    // Last-resort ward/city fallback if street/lot isn't indexed on OSM
    const parts = simplified.split(',').map((p) => p.trim()).filter(Boolean);
    if (parts.length >= 3) {
      fallbackQueries.push(parts.slice(1).join(', '));
    }

    for (const fq of fallbackQueries) {
      try {
        await sleep(550);
        const retryNom = await geocodeWithNominatim(fq);
        if (retryNom) {
          state.geocache[cacheKey] = retryNom;
          saveGeocache();
          return { ...retryNom, fromCache: false, source: 'nominatim' };
        }
        const retryPhoton = await geocodeWithPhoton(fq);
        if (retryPhoton) {
          state.geocache[cacheKey] = retryPhoton;
          saveGeocache();
          return { ...retryPhoton, fromCache: false, source: 'photon' };
        }
      } catch (err) {
        console.warn('Simplified address retry failed:', err);
      }
    }

    return null;
  }

  async function runBulkGeocode(append = false) {
    const lines = parseBulkLines(el.bulkTextarea.value);
    if (lines.length === 0) {
      showToast('Bạn chưa nhập địa chỉ nào!');
      return;
    }

    if (state.isGeocoding) return;
    state.isGeocoding = true;
    state.cancelGeocode = false;
    state.defaultCity = el.defaultCity.value.trim();
    saveSettings();

    el.btnGeocodeReplace.disabled = true;
    el.btnGeocodeAppend.disabled = true;
    el.progressBox.classList.remove('hidden');

    if (!append) {
      state.stops = [];
      applyStartPointToStops();
      routeLayer.clearLayers();
      markersLayer.clearLayers();
    }

    let okCount = 0;
    let failCount = 0;

    for (let i = 0; i < lines.length; i++) {
      if (state.cancelGeocode) break;

      const raw = lines[i];
      const pct = Math.round(((i + 1) / lines.length) * 100);
      el.progressLabel.textContent = `Đang tìm địa chỉ ${i + 1} / ${lines.length}...`;
      el.progressBarFill.style.width = `${pct}%`;
      el.progressDetail.textContent = raw;

      const result = await geocodeSingle(raw);
      if (result) {
        okCount++;
        state.stops.push({
          id: uid(),
          rawInput: raw,
          displayName: result.displayName,
          lat: result.lat,
          lng: result.lng,
          status: 'ok',
          enabled: true,
        });
      } else {
        failCount++;
        state.stops.push({
          id: uid(),
          rawInput: raw,
          displayName: 'Không tìm thấy tọa độ — bấm Sửa để thử lại',
          lat: null,
          lng: null,
          status: 'failed',
          enabled: false,
        });
      }

      // Live update map markers every few items so user sees pins appearing
      renderMarkers();
      updateBadge();

      if (result && !result.fromCache) {
        await sleep(result.source === 'nominatim' ? 1050 : 300);
      }
    }

    state.isGeocoding = false;
    el.btnGeocodeReplace.disabled = false;
    el.btnGeocodeAppend.disabled = false;
    el.progressBox.classList.add('hidden');

    saveStops();
    renderStopsList();
    renderMarkers();
    fitMapToStops();

    if (getActiveValidStops().length >= 2) {
      await calculateAndDrawRoute();
    } else {
      routeLayer.clearLayers();
      el.summaryBar.classList.add('hidden');
      renderExportChunks();
    }

    switchTab('stops');

    if (failCount > 0) {
      showToast(`Đã ghim ${okCount} điểm, còn ${failCount} địa chỉ chưa tìm thấy.`, 4500);
    } else {
      showToast(`Đã định vị thành công ${okCount} điểm và vẽ xong lộ trình!`, 3500);
    }
  }

  // =========================================================================
  // Routing & Optimization (OSRM + Local 2-opt fallback)
  // =========================================================================
  function getActiveValidStops() {
    return state.stops.filter((s) => s.status === 'ok' && s.enabled && s.lat != null && s.lng != null);
  }

  function optimizeOrderLocally(stops, fixStart, roundtrip) {
    if (stops.length <= 2) return stops.slice();

    // Nearest neighbor starting from index 0
    const remaining = stops.slice(1);
    const ordered = [stops[0]];

    while (remaining.length > 0) {
      const last = ordered[ordered.length - 1];
      let bestIdx = 0;
      let bestDist = Infinity;
      for (let i = 0; i < remaining.length; i++) {
        const d = haversineMeters(last, remaining[i]);
        if (d < bestDist) {
          bestDist = d;
          bestIdx = i;
        }
      }
      ordered.push(remaining.splice(bestIdx, 1)[0]);
    }

    // 2-opt improvement
    const n = ordered.length;
    const startIdx = fixStart ? 1 : 0;
    let improved = true;
    let guard = 0;

    while (improved && guard < 100) {
      improved = false;
      guard++;
      for (let i = startIdx; i < n - 1; i++) {
        for (let k = i + 1; k < n; k++) {
          const prev = i === 0 ? (roundtrip ? ordered[n - 1] : null) : ordered[i - 1];
          const next = k === n - 1 ? (roundtrip ? ordered[0] : null) : ordered[k + 1];

          let currentDist = 0;
          let swappedDist = 0;

          if (prev) {
            currentDist += haversineMeters(prev, ordered[i]);
            swappedDist += haversineMeters(prev, ordered[k]);
          }
          if (next) {
            currentDist += haversineMeters(ordered[k], next);
            swappedDist += haversineMeters(ordered[i], next);
          }

          if (swappedDist + 1 < currentDist) {
            const sub = ordered.slice(i, k + 1).reverse();
            ordered.splice(i, k - i + 1, ...sub);
            improved = true;
          }
        }
      }
    }

    return ordered;
  }

  async function fetchOsrmTrip(stops) {
    const coords = stops.map((s) => `${s.lng},${s.lat}`).join(';');
    const params = new URLSearchParams({
      overview: 'full',
      geometries: 'geojson',
      roundtrip: state.roundtrip ? 'true' : 'false',
    });

    if (state.fixStart) {
      params.set('source', 'first');
      if (!state.roundtrip) {
        params.set('destination', 'any');
      }
    }

    const url = `https://router.project-osrm.org/trip/v1/driving/${coords}?${params.toString()}`;
    const res = await fetch(url);
    if (!res.ok) throw new Error(`OSRM trip HTTP ${res.status}`);
    const data = await res.json();
    if (data.code !== 'Ok' || !data.trips || !data.trips.length) {
      throw new Error(data.message || 'OSRM trip failed');
    }

    // Reorder stops according to waypoint_index
    const reordered = new Array(stops.length);
    data.waypoints.forEach((wp, origIdx) => {
      reordered[wp.waypoint_index] = stops[origIdx];
    });

    const trip = data.trips[0];
    return {
      orderedStops: reordered,
      geometry: trip.geometry,
      distance: trip.distance,
      duration: trip.duration,
      legs: trip.legs || [],
    };
  }

  async function fetchOsrmRoute(stops) {
    const seq = state.roundtrip && stops.length >= 2 ? [...stops, stops[0]] : stops;
    const coords = seq.map((s) => `${s.lng},${s.lat}`).join(';');
    const url = `https://router.project-osrm.org/route/v1/driving/${coords}?overview=full&geometries=geojson`;
    const res = await fetch(url);
    if (!res.ok) throw new Error(`OSRM route HTTP ${res.status}`);
    const data = await res.json();
    if (data.code !== 'Ok' || !data.routes || !data.routes.length) {
      throw new Error(data.message || 'OSRM route failed');
    }

    const route = data.routes[0];
    return {
      orderedStops: stops,
      geometry: route.geometry,
      distance: route.distance,
      duration: route.duration,
      legs: route.legs || [],
    };
  }

  async function calculateAndDrawRoute() {
    const activeStops = getActiveValidStops();
    if (activeStops.length < 2) {
      routeLayer.clearLayers();
      state.routeSummary = null;
      el.summaryBar.classList.add('hidden');
      renderMarkers();
      renderStopsList();
      renderExportChunks();
      return;
    }

    el.btnRecalcRoute.disabled = true;
    el.btnRecalcRoute.textContent = 'Đang tính đường...';

    let result = null;

    try {
      if (state.mode === 'optimize' && activeStops.length >= 3) {
        try {
          result = await fetchOsrmTrip(activeStops);
        } catch (tripErr) {
          console.warn('OSRM trip failed, using local 2-opt + OSRM route fallback:', tripErr);
          const localOrdered = optimizeOrderLocally(activeStops, state.fixStart, state.roundtrip);
          result = await fetchOsrmRoute(localOrdered);
        }
      } else {
        result = await fetchOsrmRoute(activeStops);
      }

      // Apply optimized order back to state.stops (keep disabled/failed stops at the end)
      const activeIds = new Set(activeStops.map((s) => s.id));
      const inactiveStops = state.stops.filter((s) => !activeIds.has(s.id));

      // Attach per-leg distance/duration onto each stop (leg i leads to stop i+1)
      result.orderedStops.forEach((stop, idx) => {
        if (idx === 0) {
          stop.legDistance = null;
          stop.legDuration = null;
        } else {
          const leg = result.legs[idx - 1];
          stop.legDistance = leg ? leg.distance : null;
          stop.legDuration = leg ? leg.duration : null;
        }
      });

      state.stops = [...result.orderedStops, ...inactiveStops];
      state.routeSummary = {
        distance: result.distance,
        duration: result.duration,
        count: result.orderedStops.length,
      };

      saveStops();
      drawRouteGeometry(result.geometry);
      renderMarkers();
      renderStopsList();
      renderSummary();
      renderExportChunks();
      fitMapToStops();
    } catch (err) {
      console.error('Routing failed:', err);
      // Fallback: draw straight dashed lines so user still sees the path
      drawFallbackLines(activeStops);
      showToast('Không kết nối được máy chủ chỉ đường OSRM, tạm hiển thị đường nối thẳng.', 4500);
    } finally {
      el.btnRecalcRoute.disabled = false;
      el.btnRecalcRoute.textContent = 'Vẽ lại đường';
    }
  }

  function drawRouteGeometry(geojson) {
    routeLayer.clearLayers();
    if (!geojson) return;

    // Outer white/dark casing like Google Maps
    L.geoJSON(geojson, {
      style: {
        color: '#1e3a8a',
        weight: 8,
        opacity: 0.75,
        lineJoin: 'round',
        lineCap: 'round',
      },
    }).addTo(routeLayer);

    // Inner bright blue road line
    L.geoJSON(geojson, {
      style: {
        color: '#3b82f6',
        weight: 5,
        opacity: 1,
        lineJoin: 'round',
        lineCap: 'round',
      },
    }).addTo(routeLayer);
  }

  function drawFallbackLines(stops) {
    routeLayer.clearLayers();
    const latlngs = stops.map((s) => [s.lat, s.lng]);
    if (state.roundtrip && stops.length >= 2) {
      latlngs.push([stops[0].lat, stops[0].lng]);
    }
    L.polyline(latlngs, {
      color: '#2563eb',
      weight: 4,
      dashArray: '8, 8',
      opacity: 0.85,
    }).addTo(routeLayer);
  }

  // =========================================================================
  // Rendering Markers, Sidebar List, Summary & Export
  // =========================================================================
  function createNumberedIcon(num, role) {
    const roleClass = role === 'start' ? 'pin-start' : role === 'end' ? 'pin-end' : 'pin-mid';
    return L.divIcon({
      className: '',
      html: `<div class="custom-pin ${roleClass}"><span>${num}</span></div>`,
      iconSize: [30, 30],
      iconAnchor: [15, 30],
      popupAnchor: [0, -30],
    });
  }

  function renderMarkers() {
    markersLayer.clearLayers();
    markerById.clear();

    const active = getActiveValidStops();
    active.forEach((stop, idx) => {
      const num = idx + 1;
      let role = 'mid';
      if (idx === 0) role = 'start';
      else if (idx === active.length - 1) role = 'end';

      const marker = L.marker([stop.lat, stop.lng], {
        icon: createNumberedIcon(num, role),
        draggable: true,
      });

      const legHtml =
        stop.legDistance != null
          ? `<div style="margin-top:4px;font-size:12px;color:#2563eb;font-weight:600;">Từ điểm ${num - 1}: ${formatDistance(stop.legDistance)} • ${formatDuration(stop.legDuration)}</div>`
          : idx === 0
          ? `<div style="margin-top:4px;font-size:12px;color:#16a34a;font-weight:600;">Điểm xuất phát</div>`
          : '';

      const gmapsSingleUrl = `https://www.google.com/maps/search/?api=1&query=${stop.lat},${stop.lng}`;

      marker.bindPopup(`
        <div style="font-family:inherit;min-width:190px;max-width:250px;">
          <div style="font-weight:700;font-size:13px;color:#0f172a;">#${num}. ${escapeHtml(stop.rawInput)}</div>
          <div style="font-size:11.5px;color:#64748b;margin-top:3px;">${escapeHtml(stop.displayName)}</div>
          ${legHtml}
          <div style="margin-top:8px;display:flex;gap:8px;align-items:center;">
            <a href="${gmapsSingleUrl}" target="_blank" rel="noopener" style="font-size:12px;font-weight:600;color:#2563eb;text-decoration:none;">Mở Google Maps ↗</a>
          </div>
          <div style="margin-top:4px;font-size:10.5px;color:#94a3b8;">Mẹo: Kéo ghim để chỉnh lại vị trí</div>
        </div>
      `);

      marker.on('dragend', (ev) => {
        const pos = ev.target.getLatLng();
        stop.lat = pos.lat;
        stop.lng = pos.lng;
        saveStops();
        showToast(`Đã cập nhật vị trí điểm #${num}`);
        if (getActiveValidStops().length >= 2) {
          calculateAndDrawRoute();
        }
      });

      marker.addTo(markersLayer);
      markerById.set(stop.id, marker);
    });
  }

  function fitMapToStops() {
    const active = getActiveValidStops();
    if (active.length === 0) return;
    if (active.length === 1) {
      map.setView([active[0].lat, active[0].lng], 15);
      return;
    }
    const bounds = L.latLngBounds(active.map((s) => [s.lat, s.lng]));
    map.fitBounds(bounds, { padding: [55, 55], maxZoom: 16 });
  }

  function updateBadge() {
    el.badgeStops.textContent = String(state.stops.length);
  }

  function renderSummary() {
    if (!state.routeSummary) {
      el.summaryBar.classList.add('hidden');
      return;
    }
    el.summaryBar.classList.remove('hidden');
    el.statStops.textContent = `${state.routeSummary.count} điểm`;
    el.statDistance.textContent = formatDistance(state.routeSummary.distance);
    el.statDuration.textContent = formatDuration(state.routeSummary.duration);
    el.statMode.textContent = state.mode === 'optimize' ? 'Tối ưu' : 'Theo thứ tự';
  }

  function renderStopsList() {
    updateBadge();

    if (state.stops.length === 0) {
      el.stopsList.innerHTML = `
        <div class="empty-state">
          <p>Chưa có điểm nào.</p>
          <p class="muted-text">Hãy qua tab <strong>1. Nhập địa chỉ</strong> để dán danh sách hoặc dùng dữ liệu mẫu.</p>
        </div>
      `;
      return;
    }

    const active = getActiveValidStops();
    const activeIndexMap = new Map();
    active.forEach((s, idx) => activeIndexMap.set(s.id, idx));

    el.stopsList.innerHTML = '';

    state.stops.forEach((stop, listIdx) => {
      const activeIdx = activeIndexMap.get(stop.id);
      const isValidActive = activeIdx !== undefined;

      let badgeClass = '';
      let badgeText = '!';
      if (stop.status === 'failed') {
        badgeClass = 'failed';
        badgeText = '!';
      } else if (!stop.enabled) {
        badgeClass = 'disabled';
        badgeText = '—';
      } else {
        badgeText = String(activeIdx + 1);
        if (activeIdx === 0) badgeClass = 'start';
        else if (activeIdx === active.length - 1 && active.length > 1) badgeClass = 'end';
      }

      const item = document.createElement('div');
      item.className = `stop-item${stop.status === 'failed' ? ' failed' : ''}${!stop.enabled && stop.status === 'ok' ? ' disabled' : ''}`;

      const legBadge =
        isValidActive && stop.legDistance != null
          ? `<span class="stop-leg">+ ${formatDistance(stop.legDistance)} • ${formatDuration(stop.legDuration)}</span>`
          : isValidActive && activeIdx === 0
          ? `<span class="stop-leg" style="background:#dcfce7;color:#15803d;">Điểm xuất phát</span>`
          : '';

      item.innerHTML = `
        <div class="stop-num ${badgeClass}">${badgeText}</div>
        <div class="stop-body">
          <div class="stop-title">${escapeHtml(stop.rawInput)}</div>
          <div class="stop-sub">${escapeHtml(stop.displayName)}</div>
          ${legBadge}
        </div>
        <div class="stop-actions">
          <div class="stop-actions-row">
            <button class="mini-icon-btn" data-action="up" title="Đưa lên" ${listIdx === 0 ? 'disabled' : ''}>↑</button>
            <button class="mini-icon-btn" data-action="down" title="Đưa xuống" ${listIdx === state.stops.length - 1 ? 'disabled' : ''}>↓</button>
          </div>
          <div class="stop-actions-row">
            ${
              stop.status === 'failed'
                ? `<button class="mini-icon-btn" data-action="retry" title="Sửa &amp; tìm lại">✎</button>`
                : `<button class="mini-icon-btn" data-action="toggle" title="${stop.enabled ? 'Tạm bỏ qua điểm này' : 'Bật lại điểm này'}">${stop.enabled ? '✓' : '○'}</button>`
            }
            <button class="mini-icon-btn danger" data-action="delete" title="Xóa điểm">×</button>
          </div>
        </div>
      `;

      // Click card to focus marker on map
      item.addEventListener('click', (e) => {
        if (e.target.closest('button')) return;
        const m = markerById.get(stop.id);
        if (m) {
          map.flyTo([stop.lat, stop.lng], Math.max(map.getZoom(), 15), { duration: 0.5 });
          m.openPopup();
        }
      });

      // Action buttons
      item.querySelectorAll('button[data-action]').forEach((btn) => {
        btn.addEventListener('click', async (e) => {
          e.stopPropagation();
          const action = btn.dataset.action;

          if (action === 'up' && listIdx > 0) {
            [state.stops[listIdx - 1], state.stops[listIdx]] = [state.stops[listIdx], state.stops[listIdx - 1]];
            setMode('sequential');
            saveStops();
            renderStopsList();
            renderMarkers();
            await calculateAndDrawRoute();
          } else if (action === 'down' && listIdx < state.stops.length - 1) {
            [state.stops[listIdx + 1], state.stops[listIdx]] = [state.stops[listIdx], state.stops[listIdx + 1]];
            setMode('sequential');
            saveStops();
            renderStopsList();
            renderMarkers();
            await calculateAndDrawRoute();
          } else if (action === 'toggle') {
            stop.enabled = !stop.enabled;
            saveStops();
            renderStopsList();
            renderMarkers();
            await calculateAndDrawRoute();
          } else if (action === 'delete') {
            if (stop.isStartPoint) {
              state.startPoint = null;
              saveStartPoint();
              renderStartPointUI();
            }
            state.stops.splice(listIdx, 1);
            saveStops();
            renderStopsList();
            renderMarkers();
            await calculateAndDrawRoute();
          } else if (action === 'retry') {
            const edited = window.prompt(
              'Sửa lại địa chỉ (hoặc dán tọa độ lat, lng / link Google Maps):',
              stop.rawInput
            );
            if (edited && edited.trim()) {
              // Keep original label if user pasted a Google Maps URL or raw coordinates
              const trimmedEdit = edited.trim();
              if (!/google\.com\/maps/i.test(trimmedEdit) && !tryParseLatLng(trimmedEdit)) {
                stop.rawInput = trimmedEdit;
              }
              showToast('Đang tìm lại địa chỉ...');
              const res = await geocodeSingle(trimmedEdit);
              if (res) {
                stop.lat = res.lat;
                stop.lng = res.lng;
                stop.displayName = res.displayName;
                stop.status = 'ok';
                stop.enabled = true;
                saveStops();
                renderStopsList();
                renderMarkers();
                await calculateAndDrawRoute();
                showToast('Đã tìm thấy địa chỉ!');
              } else {
                showToast('Vẫn chưa tìm thấy. Bạn có thể thêm quận/huyện hoặc chấm trực tiếp trên bản đồ.');
              }
            }
          }
        });
      });

      el.stopsList.appendChild(item);
    });
  }

  function renderExportChunks() {
    const active = getActiveValidStops();
    if (active.length < 2) {
      el.gmapsChunks.innerHTML = `<p class="muted-text">Cần ít nhất 2 điểm hợp lệ để tạo link dẫn đường Google Maps.</p>`;
      return;
    }

    const seq = state.roundtrip ? [...active, active[0]] : active;
    // Google Maps supports 1 origin + up to 9 waypoints + 1 destination (safe limit: 10 stops per leg)
    const maxPerChunk = 10;
    const chunks = [];

    let start = 0;
    while (start < seq.length - 1) {
      const end = Math.min(start + maxPerChunk - 1, seq.length - 1);
      chunks.push({
        fromNum: start + 1,
        toNum: end + 1,
        stops: seq.slice(start, end + 1),
      });
      if (end === seq.length - 1) break;
      start = end; // Overlap end of chunk N with start of chunk N+1
    }

    el.gmapsChunks.innerHTML = '';
    chunks.forEach((chunk, idx) => {
      const origin = `${chunk.stops[0].lat},${chunk.stops[0].lng}`;
      const destination = `${chunk.stops[chunk.stops.length - 1].lat},${chunk.stops[chunk.stops.length - 1].lng}`;
      const middle = chunk.stops.slice(1, -1).map((s) => `${s.lat},${s.lng}`).join('|');

      let url = `https://www.google.com/maps/dir/?api=1&origin=${encodeURIComponent(origin)}&destination=${encodeURIComponent(destination)}&travelmode=driving`;
      if (middle) {
        url += `&waypoints=${encodeURIComponent(middle)}`;
      }

      const card = document.createElement('div');
      card.className = 'chunk-card';
      card.innerHTML = `
        <div class="chunk-info">
          <strong>Chặng ${idx + 1} (Điểm #${chunk.fromNum} → #${chunk.toNum})</strong>
          <span>${chunk.stops.length} điểm dừng</span>
        </div>
        <a href="${url}" target="_blank" rel="noopener" class="btn btn-primary btn-sm" style="text-decoration:none;">
          Mở Maps ↗
        </a>
      `;
      el.gmapsChunks.appendChild(card);
    });
  }

  // =========================================================================
  // UI Helpers & Events
  // =========================================================================
  function switchTab(tabName) {
    el.tabBtns.forEach((btn) => {
      const isActive = btn.dataset.tab === tabName;
      btn.classList.toggle('active', isActive);
      btn.setAttribute('aria-selected', String(isActive));
    });
    el.tabPanels.forEach((panel) => {
      panel.classList.toggle('active', panel.id === `tab-${tabName}`);
    });
  }

  function setMode(mode) {
    state.mode = mode;
    el.segBtns.forEach((b) => b.classList.toggle('active', b.dataset.mode === mode));
    el.selectModeMini.value = mode;
    el.optimizeOptions.classList.toggle('hidden', mode !== 'optimize');
    saveSettings();
  }

  function setPinMode(active) {
    state.pinMode = active;
    el.btnAddPinMode.classList.toggle('active-pin', active);
    el.pinModeBanner.classList.toggle('hidden', !active);
    map.getContainer().style.cursor = active ? 'crosshair' : '';
  }

  function updateLineCount() {
    const count = parseBulkLines(el.bulkTextarea.value).length;
    el.lineCount.textContent = `${count} địa chỉ`;
  }

  function bindEvents() {
    // Tabs
    el.tabBtns.forEach((btn) => {
      btn.addEventListener('click', () => switchTab(btn.dataset.tab));
    });

    // Mobile drawer toggle
    el.btnToggleSidebar.addEventListener('click', () => {
      el.sidebar.classList.toggle('collapsed');
      setTimeout(() => map.invalidateSize(), 260);
    });

    // Starting point (Home / GPS)
    if (el.btnSetStartAddr) {
      el.btnSetStartAddr.addEventListener('click', setStartPointFromAddress);
    }
    if (el.startAddress) {
      el.startAddress.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') {
          e.preventDefault();
          setStartPointFromAddress();
        }
      });
    }
    if (el.btnUseGps) {
      el.btnUseGps.addEventListener('click', setStartPointFromGPS);
    }
    if (el.btnGpsFab) {
      el.btnGpsFab.addEventListener('click', setStartPointFromGPS);
    }
    if (el.btnClearStart) {
      el.btnClearStart.addEventListener('click', clearStartPoint);
    }

    // Excel file import
    if (el.excelFileInput) {
      el.excelFileInput.addEventListener('change', (e) => {
        const file = e.target.files && e.target.files[0];
        if (file) handleExcelImport(file);
      });
    }

    // Bulk textarea
    el.bulkTextarea.addEventListener('input', updateLineCount);

    el.btnClearTextarea.addEventListener('click', () => {
      el.bulkTextarea.value = '';
      updateLineCount();
      el.bulkTextarea.focus();
    });

    el.btnSampleHcm.addEventListener('click', () => {
      el.bulkTextarea.value = SAMPLE_HCM;
      el.defaultCity.value = 'TP. Hồ Chí Minh';
      updateLineCount();
      showToast('Đã điền 12 điểm mẫu tại TP.HCM — bấm "Định vị & Vẽ lộ trình" để chạy!');
    });

    el.btnSampleHn.addEventListener('click', () => {
      el.bulkTextarea.value = SAMPLE_HN;
      el.defaultCity.value = 'Hà Nội';
      updateLineCount();
      showToast('Đã điền 12 điểm mẫu tại Hà Nội — bấm "Định vị & Vẽ lộ trình" để chạy!');
    });

    el.btnGeocodeReplace.addEventListener('click', () => runBulkGeocode(false));
    el.btnGeocodeAppend.addEventListener('click', () => runBulkGeocode(true));

    el.btnCancelGeocode.addEventListener('click', () => {
      state.cancelGeocode = true;
    });

    // Mode & options
    el.segBtns.forEach((btn) => {
      btn.addEventListener('click', () => {
        setMode(btn.dataset.mode);
        if (getActiveValidStops().length >= 2) {
          calculateAndDrawRoute();
        }
      });
    });

    el.selectModeMini.addEventListener('change', () => {
      setMode(el.selectModeMini.value);
      if (getActiveValidStops().length >= 2) {
        calculateAndDrawRoute();
      }
    });

    el.optFixStart.addEventListener('change', () => {
      state.fixStart = el.optFixStart.checked;
      saveSettings();
      if (state.mode === 'optimize' && getActiveValidStops().length >= 2) {
        calculateAndDrawRoute();
      }
    });

    el.optRoundtrip.addEventListener('change', () => {
      state.roundtrip = el.optRoundtrip.checked;
      saveSettings();
      if (getActiveValidStops().length >= 2) {
        calculateAndDrawRoute();
      }
    });

    // Stops tab actions
    el.btnRecalcRoute.addEventListener('click', () => calculateAndDrawRoute());

    el.btnAddPinMode.addEventListener('click', () => setPinMode(!state.pinMode));
    el.btnExitPinMode.addEventListener('click', () => setPinMode(false));

    el.btnClearAll.addEventListener('click', () => {
      if (state.stops.length === 0) return;
      if (!window.confirm('Bạn có chắc muốn xóa toàn bộ danh sách điểm dừng?')) return;
      state.stops = [];
      state.routeSummary = null;
      saveStops();
      routeLayer.clearLayers();
      markersLayer.clearLayers();
      el.summaryBar.classList.add('hidden');
      renderStopsList();
      renderExportChunks();
      showToast('Đã xóa toàn bộ danh sách.');
    });

    // Floating map controls
    el.btnFitBounds.addEventListener('click', fitMapToStops);
    el.btnToggleMapStyle.addEventListener('click', () => {
      const next = state.mapStyle === 'osm' ? 'esri' : 'osm';
      setMapStyle(next);
      showToast(next === 'osm' ? 'Bản đồ: OpenStreetMap tiêu chuẩn' : 'Bản đồ: Esri Đường phố');
    });

    // Export actions
    el.btnCopyOrdered.addEventListener('click', async () => {
      const active = getActiveValidStops();
      if (active.length === 0) {
        showToast('Chưa có điểm nào để sao chép.');
        return;
      }
      const text = active.map((s, idx) => `${idx + 1}. ${s.rawInput}`).join('\n');
      try {
        await navigator.clipboard.writeText(text);
        showToast('Đã sao chép danh sách theo thứ tự!');
      } catch {
        showToast('Trình duyệt không cho phép copy tự động.');
      }
    });

    el.btnExportCsv.addEventListener('click', () => {
      const active = getActiveValidStops();
      if (active.length === 0) {
        showToast('Chưa có điểm nào để xuất CSV.');
        return;
      }
      const header = ['STT', 'DiaChiNhap', 'DiaChiTimDuoc', 'ViDo', 'KinhDo', 'QuangDuongTuDiemTruoc_km'];
      const rows = active.map((s, idx) => [
        idx + 1,
        `"${(s.rawInput || '').replace(/"/g, '""')}"`,
        `"${(s.displayName || '').replace(/"/g, '""')}"`,
        s.lat,
        s.lng,
        s.legDistance != null ? (s.legDistance / 1000).toFixed(2) : '0',
      ]);
      const csvContent = '\uFEFF' + [header.join(','), ...rows.map((r) => r.join(','))].join('\n');
      const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `lo-trinh-${active.length}-diem.csv`;
      a.click();
      URL.revokeObjectURL(url);
      showToast('Đã tải file CSV!');
    });
  }

  // =========================================================================
  // Boot
  // =========================================================================
  function init() {
    loadStorage();
    initMap();
    bindEvents();

    // Sync loaded settings into UI
    setMode(state.mode);
    el.optFixStart.checked = state.fixStart;
    el.optRoundtrip.checked = state.roundtrip;
    el.defaultCity.value = state.defaultCity;
    renderStartPointUI();
    updateLineCount();

    if (state.stops.length > 0) {
      renderStopsList();
      renderMarkers();
      fitMapToStops();
      if (getActiveValidStops().length >= 2) {
        calculateAndDrawRoute();
      } else {
        renderExportChunks();
      }
    }
  }

  init();

  if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === '127.0.0.1' || location.hostname === 'localhost')) {
    window.addEventListener('load', () => {
      navigator.serviceWorker.register('/sw.js').catch(() => {});
    });
  }
})();
