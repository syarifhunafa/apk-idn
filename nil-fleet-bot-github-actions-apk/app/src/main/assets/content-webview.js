(() => {
  "use strict";
  if (window.__NAFA_IMPERIAL_LUXURY_BOT__) return;
  window.__NAFA_IMPERIAL_LUXURY_BOT__ = true;

  const DEFAULTS = {
    gameRefreshMs: 600000,
    standbyDelayMs: 1500,
    retryDelayMs: 15000,
    perUnitDelayMs: 120000,
    diffRouteDelayMs: 60000,
    checkIntervalMs: 8000,
    menuName: "Armada Bus",
    autoOpenMenu: true,
    autoServis80: true,
    autoServisBodi10: true,
    jatahJalan: 7,
    jatahServis: 2,
    botEnabled: true,
    maxJalan: 0,
    batasServis: 90,
    batasBodi: 50,
    keepAliveMs: 25000
  };

  const BATAS_SERVIS_UMUM = 90;
  const BATAS_AVG_BODI = 50;
  const JEDA_SETELAH_KLIK_DETAIL_MS = 1600;
  const JEDA_SETELAH_TUTUP_DETAIL_MS = 850;
  const TTL_PRIORITAS_JALAN_MS = 2 * 60 * 1000;
  const TTL_CACHE_BODI_AMAN_MS = 10 * 60 * 1000;
  const TTL_CACHE_RUTE_LENGKAP_MS = 5 * 60 * 1000;

  let cfg = { ...DEFAULTS };
  let busy = false;
  let servisBusy = false;
  let refreshBusy = false;
  let insidenBusy = false;
  let insidenStartedAt = 0;
  let sedangProsesScanUlangDanBodi = false;
  let menuOpened = false;
  let pausedForLogin = false;
  let groupsInitialized = false;
  let diminimize = false;
  let nyangkutCount = 0;
  const batasSiklusNyangkut = 3;

  let discoveredGroups = new Map();
  let selectedGroups = new Set();
  let busStates = new Map();
  let lastRouteByUnit = new Map();
  let lastDispatchByRoute = new Map();
  let lastDispatchedRouteKey = "";
  let lastDispatchAt = 0;
  let jumlahBerangkatSejakServis = 0;
  let totalJalanSesiIni = 0;
  let jumlahPpUnit = new Map();

  let keepAliveCount = 0;
  let lastKeepAliveAt = 0;
  let lastKeepAliveLabel = "Belum";
  let keepAliveBusy = false;

  function isBotEnabled() {
    return cfg.botEnabled !== false;
  }

  function getMaxJalan() {
    const n = Number(cfg.maxJalan);
    return Number.isFinite(n) && n > 0 ? Math.floor(n) : 0;
  }

  function getJatahJalan() {
    const n = Number(cfg.jatahJalan);
    return Number.isFinite(n) && n >= 1 ? Math.floor(n) : 7;
  }

  function getJatahServis() {
    const n = Number(cfg.jatahServis);
    return Number.isFinite(n) && n >= 1 ? Math.floor(n) : 2;
  }

  function getBatasServis() {
    const n = Number(cfg.batasServis);
    if (!Number.isFinite(n)) return BATAS_SERVIS_UMUM;
    return Math.min(100, Math.max(0, Math.floor(n)));
  }

  function getBatasBodi() {
    const n = Number(cfg.batasBodi);
    if (!Number.isFinite(n)) return BATAS_AVG_BODI;
    return Math.min(100, Math.max(0, Math.floor(n)));
  }

  function getKeepAliveInterval() {
    const n = Number(cfg.keepAliveMs);
    return Number.isFinite(n) && n >= 5000 ? Math.floor(n) : 25000;
  }

  function tercapaiBatasJalan() {
    const maxJ = getMaxJalan();
    return maxJ > 0 && totalJalanSesiIni >= maxJ;
  }

  function sinkronkanTampilanKontrolTambahan() {
    const btnToggle = document.getElementById("nil-bot-toggle");
    const inpMax = document.getElementById("nil-max-jalan");
    const inpJatahJalan = document.getElementById("nil-jatah-jalan");
    const inpJatahServis = document.getElementById("nil-jatah-servis");
    const inpSrv = document.getElementById("nil-batas-servis");
    const inpBdy = document.getElementById("nil-batas-bodi");
    const lblHitungan = document.getElementById("nil-hitung-jalan");
    const lblSrv = document.getElementById("nil-lbl-servis");
    const lblBdy = document.getElementById("nil-lbl-bodi");
    const cbSiklus = document.getElementById("nil-servis-siklus");
    const kaEl = document.getElementById("nil-keepalive");

    const aktif = isBotEnabled();
    const maxJ = getMaxJalan();
    const jjVal = getJatahJalan();
    const jsVal = getJatahServis();
    const srvVal = getBatasServis();
    const bdyVal = getBatasBodi();

    if (btnToggle) {
      btnToggle.textContent = aktif ? "BOT ON" : "BOT OFF";
      btnToggle.style.background = aktif ? "rgba(34,197,94,.24)" : "rgba(239,68,68,.25)";
      btnToggle.style.borderColor = aktif ? "rgba(74,222,128,.65)" : "rgba(248,113,113,.65)";
      btnToggle.style.color = aktif ? "#bbf7d0" : "#fecaca";
    }

    if (inpMax && document.activeElement !== inpMax) {
      inpMax.value = String(maxJ);
    }
    if (inpJatahJalan && document.activeElement !== inpJatahJalan) {
      inpJatahJalan.value = String(jjVal);
    }
    if (inpJatahServis && document.activeElement !== inpJatahServis) {
      inpJatahServis.value = String(jsVal);
    }
    if (inpSrv && document.activeElement !== inpSrv) {
      inpSrv.value = String(srvVal);
    }
    if (inpBdy && document.activeElement !== inpBdy) {
      inpBdy.value = String(bdyVal);
    }
    if (lblHitungan) {
      lblHitungan.textContent = maxJ > 0 ? `${totalJalanSesiIni}/${maxJ}` : `${totalJalanSesiIni}/∞`;
    }
    if (lblSrv) lblSrv.textContent = `${srvVal}%`;
    if (lblBdy) lblBdy.textContent = `${bdyVal}%`;
    if (cbSiklus && cbSiklus.nextSibling) {
      cbSiklus.nextSibling.textContent = ` Siklus Servis <=${srvVal}% & Bodi <=${bdyVal}%`;
    }
    if (kaEl) {
      const kaText = formatKeepAliveStatus();
      if (kaEl.textContent !== kaText) kaEl.textContent = kaText;
    }
  }

  function formatKeepAliveStatus() {
    if (!lastKeepAliveAt) return `#${keepAliveCount} (${lastKeepAliveLabel})`;
    const detikLalu = Math.max(0, Math.floor((Date.now() - lastKeepAliveAt) / 1000));
    return `#${keepAliveCount} (${lastKeepAliveLabel}) • ${detikLalu}s lalu`;
  }

  function ambilJumlahPp(name) {
    return jumlahPpUnit.get(norm(name)) || 0;
  }

  function hitungInfoSesiArmada() {
    const aktifNames = selectedBusNames();
    if (!aktifNames.length) {
      return { sesi: 1, selesaiCount: 0, totalCount: 0 };
    }
    const counts = aktifNames.map((n) => ambilJumlahPp(n));
    const minPp = Math.min(...counts);
    const sesi = minPp + 1;
    const selesaiDiSesiIni = counts.filter((c) => c >= sesi).length;
    return {
      sesi,
      selesaiCount: selesaiDiSesiIni,
      totalCount: aktifNames.length
    };
  }

  let prioritasJalanUnit = new Map();
  let mapRuteLengkapUnit = new Map();
  let mapProsesServisUnit = {};
  let mapProsesServisBodiUnit = {};
  let mapHasilScanBodiUnit = {};
  let mapServisLanjutanUnit = {};
  let mapTahanJalanSetelahServis = {};
  let mapSudahDicekTanpaServis = {};
  const cooldownServisUnitMs = 2 * 60 * 1000;
  const cooldownTidakAdaServisMs = 2 * 60 * 1000;
  const cooldownServisBodiMs = 60 * 1000;
  const cooldownJalanSetelahServisMs = 10 * 1000;
  const cooldownCekUlangTanpaServisMs = 15 * 60 * 1000;
  const ttlServisLanjutanMs = 2 * 60 * 1000;
  const verifikasiServisMs = 15 * 1000;

  let nextRefresh = Date.now() + DEFAULTS.gameRefreshMs;
  let timers = [];
  let pendingFastScanTimer = null;
  let lastMessage = "Memulai";
  let lastError = "";
  let lastRouteSummary = "Rute sama: memantau...";
  let lastRenderSnapshot = "";
  let visibleCache = null;
  let poolCache = null;
  let poolCacheTs = 0;
  let lastUnitStatusList = [];
  let monitorTerbuka = false;

  const norm = (s) =>
    (s || "")
      .replace(/[–—−‐‑‒-]/g, "-")
      .replace(/[()+%±]/g, " ")
      .replace(/\s+/g, " ")
      .trim()
      .toLowerCase();
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const $ = (s) => document.querySelector(s);

  function kirimSinyalPresenceRingan() {
    try {
      const w = window.innerWidth || 1024;
      const h = window.innerHeight || 768;
      const x = Math.max(20, Math.min(w - 20, Math.floor(w * 0.5)));
      const y = Math.max(20, Math.min(h - 20, Math.floor(h * 0.5)));
      try {
        window.dispatchEvent(new Event("focus"));
      } catch (_) {}
      try {
        document.dispatchEvent(new Event("visibilitychange"));
      } catch (_) {}
      try {
        window.dispatchEvent(new MouseEvent("mousemove", { bubbles: true, cancelable: true, clientX: x, clientY: y }));
      } catch (_) {}
    } catch (_) {}
  }

  async function fetchKeepAliveWithTimeout(url, options = {}, timeoutMs = 8000) {
    const controller = new AbortController();
    const timerId = setTimeout(() => controller.abort(), timeoutMs);
    try {
      return await fetch(url, {
        ...options,
        signal: controller.signal
      });
    } finally {
      clearTimeout(timerId);
    }
  }

  async function kirimPingSinkronisasiRingan() {
    const baseUrl = window.location.origin;
    const targets = [
      { path: "/api/server-status", method: "GET" },
      { path: "/api/sync-all", method: "GET" },
      { path: "/server-status", method: "GET" },
      { path: "/sync-all", method: "GET" }
    ];

    const seenUrls = new Set();
    let okCount = 0;
    let attemptedCount = 0;
    const okPaths = [];

    for (const item of targets) {
      let fullUrl = "";
      try {
        fullUrl = new URL(item.path, baseUrl).toString();
      } catch (_) {
        continue;
      }
      if (seenUrls.has(fullUrl)) continue;
      seenUrls.add(fullUrl);
      attemptedCount++;

      try {
        const res = await fetchKeepAliveWithTimeout(
          fullUrl,
          {
            method: item.method,
            credentials: "include",
            cache: "no-store",
            headers: {
              Accept: "application/json, text/plain, */*"
            }
          },
          8000
        );
        if (res && (res.ok || res.status === 204)) {
          okCount++;
          okPaths.push(item.path.replace(/^\/api\//, ""));
        }
      } catch (_) {}
    }

    if (okCount > 0) {
      return `${okCount}/${attemptedCount} OK (${okPaths.slice(0, 2).join("+")})`;
    }
    return "";
  }

  async function jalankanKeepAlive(alasan = "interval") {
    if (keepAliveBusy || pausedForLogin) return;
    keepAliveBusy = true;
    try {
      keepAliveCount++;
      lastKeepAliveAt = Date.now();
      kirimSinyalPresenceRingan();

      let label = `pulse:${alasan}`;
      const pingInfo = await kirimPingSinkronisasiRingan();
      if (pingInfo) {
        label = pingInfo;
      } else if (alasan === "resume" || alasan === "visibility") {
        const btnRef = findRefreshButton();
        if (btnRef && isBotEnabled() && !refreshBusy && !busy && !servisBusy && !sedangProsesScanUlangDanBodi) {
          picuKlikElemen(btnRef, { skipScroll: true, singleDispatch: true });
          label = `sync-icon:${alasan}`;
        }
      }

      lastKeepAliveLabel = label;
      poolCache = null;
      visibleCache = null;
      render(false);
    } finally {
      keepAliveBusy = false;
    }
  }

  function renderMonitorUnit() {
    let modal = document.getElementById("nil-unit-monitor");
    if (!monitorTerbuka) {
      if (modal) modal.style.display = "none";
      return;
    }

    if (!modal) {
      modal = document.createElement("div");
      modal.id = "nil-unit-monitor";
      modal.style.cssText = `
        position:fixed; left:12px; bottom:14px; z-index:2147483647;
        width:min(380px, calc(100vw - 24px)); max-height:72vh; overflow:auto;
        background:linear-gradient(165deg,#0d241a 0%,#07140f 100%);
        color:#ecfdf3; border:1px solid rgba(74,222,128,.35);
        border-radius:14px; padding:11px 12px;
        box-shadow:0 12px 28px rgba(0,0,0,.6);
        font:11px/1.38 "Segoe UI",Arial,sans-serif; font-variant-numeric:tabular-nums;
      `;
      (document.body || document.documentElement).appendChild(modal);
    }

    modal.style.display = "block";

    const siap = lastUnitStatusList.filter((u) => u.kategori === "SIAP").length;
    const ketahan = lastUnitStatusList.filter((u) => u.kategori === "KETAHAN").length;
    const aktif = lastUnitStatusList.filter((u) => u.kategori === "AKTIF").length;

    const rowsHtml = lastUnitStatusList.length
      ? lastUnitStatusList
          .map((u, idx) => {
            let badgeBg = "rgba(250,204,21,.16)";
            let badgeColor = "#fde047";
            if (u.kategori === "SIAP") {
              badgeBg = "rgba(74,222,128,.18)";
              badgeColor = "#86efac";
            } else if (u.kategori === "AKTIF") {
              badgeBg = "rgba(56,189,248,.16)";
              badgeColor = "#7dd3fc";
            }

            return `
              <div style="padding:6px 7px;margin-bottom:5px;border-radius:8px;background:rgba(255,255,255,.035);border:1px solid rgba(134,239,172,.1)">
                <div style="display:flex;justify-content:space-between;align-items:center;gap:6px">
                  <strong style="color:#ecfdf3;font-size:11px">${idx + 1}. ${u.name}</strong>
                  <span style="background:${badgeBg};color:${badgeColor};padding:1px 6px;border-radius:999px;font-size:9.5px;font-weight:700">${u.badge}</span>
                </div>
                <div style="color:#a7f3d0;font-size:10px;margin-top:2px">${u.alasan}</div>
              </div>
            `;
          })
          .join("")
      : `<div style="color:#9ec2ad;padding:8px 0">Belum ada data unit terbaca...</div>`;

    modal.innerHTML = `
      <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:8px;padding-bottom:7px;border-bottom:1px solid rgba(134,239,172,.16)">
        <strong style="font-size:12px;color:#86efac">Monitor Semua Unit (${lastUnitStatusList.length})</strong>
        <button id="nil-close-monitor" type="button" style="background:rgba(255,255,255,.08);color:#dcfce7;border:1px solid rgba(134,239,172,.28);border-radius:6px;padding:2px 8px;cursor:pointer;font-size:10.5px">Tutup</button>
      </div>
      <div style="display:flex;gap:6px;margin-bottom:8px;font-size:10px;font-weight:700">
        <span style="flex:1;text-align:center;padding:4px;border-radius:7px;background:rgba(74,222,128,.14);color:#86efac">SIAP: ${siap}</span>
        <span style="flex:1;text-align:center;padding:4px;border-radius:7px;background:rgba(250,204,21,.14);color:#fde047">KETAHAN: ${ketahan}</span>
        <span style="flex:1;text-align:center;padding:4px;border-radius:7px;background:rgba(56,189,248,.14);color:#7dd3fc">JALAN/SERVIS: ${aktif}</span>
        <span style="flex:1;text-align:center;padding:4px;border-radius:7px;background:rgba(167,243,208,.12);color:#a7f3d0">SESI ${hitungInfoSesiArmada().sesi}: ${hitungInfoSesiArmada().selesaiCount}/${hitungInfoSesiArmada().totalCount}</span>
      </div>
      <div>${rowsHtml}</div>
    `;

    document.getElementById("nil-close-monitor")?.addEventListener("click", () => {
      monitorTerbuka = false;
      renderMonitorUnit();
    });
  }

  function simpanCacheScanBodi(name, cekAngka) {
    if (!name || !cekAngka) return;
    const key = norm(name);
    mapHasilScanBodiUnit[key] = {
      persenBodi: cekAngka.persenBodi,
      persenInterior: cekAngka.persenInterior,
      avgBodi: cekAngka.avgBodi,
      layakServisBodi: Boolean(cekAngka.layakServisBodi),
      semuaAngkaCukupAman: Boolean(cekAngka.semuaAngkaCukupAman),
      updatedAt: Date.now()
    };
  }

  function ambilCacheScanBodi(name) {
    if (!name) return null;
    const key = norm(name);
    const entry = mapHasilScanBodiUnit[key];
    if (!entry) return null;
    if (Date.now() - entry.updatedAt > TTL_CACHE_BODI_AMAN_MS) {
      delete mapHasilScanBodiUnit[key];
      return null;
    }
    return entry;
  }

  function hapusCacheScanBodi(name) {
    if (!name) return;
    delete mapHasilScanBodiUnit[norm(name)];
  }

  function bersihkanFastScanTimer() {
    if (pendingFastScanTimer) {
      clearTimeout(pendingFastScanTimer);
      pendingFastScanTimer = null;
    }
  }

  function jadwalScanCepat(delayMs = 700) {
    bersihkanFastScanTimer();
    pendingFastScanTimer = setTimeout(() => {
      pendingFastScanTimer = null;
      scan();
    }, Math.max(350, delayMs));
  }

  function bersihkanPrioritasKadaluarsa() {
    const now = Date.now();
    for (const [k, exp] of prioritasJalanUnit.entries()) {
      if (!exp || now >= exp) {
        prioritasJalanUnit.delete(k);
      }
    }
  }

  function punyaPrioritasJalan(name) {
    if (!name) return false;
    bersihkanPrioritasKadaluarsa();
    const key = norm(name);
    const exp = prioritasJalanUnit.get(key) || 0;
    return exp > Date.now();
  }

  function hapusPrioritasJalan(name) {
    if (!name) return;
    prioritasJalanUnit.delete(norm(name));
  }

  function tandaiSiapJalanLangsung(name) {
    if (!name) return;
    const sekarang = Date.now();
    const stateLama = busStates.get(name);
    busStates.set(name, {
      phase: "standby",
      due: sekarang,
      standbySince: stateLama?.standbySince || sekarang
    });
    jadwalScanCepat(700);
  }

  function tandaiSudahDicekTanpaServis(name) {
    if (!name) return;
    mapSudahDicekTanpaServis[norm(name)] = Date.now() + cooldownCekUlangTanpaServisMs;
  }

  function sedangCooldownCekUlangTanpaServis(name) {
    if (!name) return false;
    const key = norm(name);
    const exp = mapSudahDicekTanpaServis[key] || 0;
    if (Date.now() < exp) return true;
    if (exp) delete mapSudahDicekTanpaServis[key];
    return false;
  }

  function bersihkanCekTanpaServis(name) {
    if (!name) return;
    delete mapSudahDicekTanpaServis[norm(name)];
  }

  function lepaskanLockJikaKadaluarsa() {
    if (insidenBusy && Date.now() - insidenStartedAt > 30000) {
      insidenBusy = false;
    }
  }

  function orderedSelectedGroups() {
    return [...selectedGroups].filter((g) => discoveredGroups.has(g));
  }

  function bukanSegmenTitikSinggah(segmen, unitName = "") {
    const clean = String(segmen || "").replace(/\s+/g, " ").trim();
    const low = norm(clean);
    if (!low || low.length < 3 || low.length > 36) return true;
    if (low === norm(unitName)) return true;
    if (/^\d+\s*%?$/.test(low) || /\bkm\/jam\b/i.test(low)) return true;
    if (/^(pilih rute|semua rute|rute|via|ke|dari|tujuan|asal|itb)$/i.test(low)) return true;
    if (/\b(standby|berjalan|servis|perawatan|bengkel|jalan|detail|bodi|kursi|interior|sopir|laba|menit|detik|jam|rp|idr|status|aksi|menu|nav|tab|filter|cari)\b/i.test(low)) {
      return true;
    }
    if (/^(HDD|HDDS|MHD|SHD|HC|ND|HD|DD|DDB|DDS|EV|MINI|AIR)\s*-?\s*0*\d+$/i.test(clean)) {
      return true;
    }
    return false;
  }

  function bukanTeksRuteValid(kandidat, unitName = "") {
    const low = norm(kandidat);
    if (!low || low.length < 5 || low.length > 500) return true;
    if (low === norm(unitName)) return true;
    if (/^\d+\s*%$/.test(low) || /\bkm\/jam\b/i.test(low)) return true;
    if (/^(pilih rute|semua rute|rute)$/i.test(low)) return true;
    if (/^(HDD|HDDS|MHD|SHD|HC|ND|HD|DD|DDB|DDS|EV|MINI|AIR)\s*-?\s*0*\d+$/i.test(String(kandidat || "").trim())) {
      return true;
    }
    return false;
  }

  function normalisasiKunciRute(ruteRaw) {
    if (!ruteRaw) return "";
    const tanpaEllipsis = String(ruteRaw)
      .replace(/\.{2,}|…/g, " ")
      .replace(/\([^)]*\)/g, " ");
    return norm(tanpaEllipsis);
  }

  function ambilTeksRuteBersihDariKontainer(container) {
    if (!container) return "";
    const bagian = [];
    const nodes = container.querySelectorAll("span,div,p,td,li,option,label,a");
    let count = 0;

    for (const el of nodes) {
      if (++count > 250) break;
      if (el.closest("#nafa-imperial-luxury-bot") || el.closest("#nil-unit-monitor") || !visible(el)) continue;
      if (el.closest("button,[role='button'],nav,aside,[role='navigation']")) continue;

      const t = (el.innerText || el.textContent || "").replace(/\s+/g, " ").trim();
      if (!t || t.length > 140) continue;
      if (/^(standby|berjalan|servis|perawatan|bengkel|jalan|detail|bodi|kursi|interior)$/i.test(t)) continue;

      if (/(-+|–|—|->|→|>|\bke\b|\bvia\b)/i.test(t)) {
        bagian.push(t);
      }
    }

    return bagian.length ? bagian.join(" | ") : (container.innerText || "");
  }

  function tutupDropdownRuteTanpaMemilih(btnPanah) {
    try {
      document.dispatchEvent(
        new KeyboardEvent("keydown", { key: "Escape", code: "Escape", keyCode: 27, which: 27, bubbles: true })
      );
    } catch (_) {}
    if (btnPanah) {
      picuKlikElemen(btnPanah);
    }
  }

  function cariTombolPanahRuteDiBaris(row) {
    if (!row) return null;
    const candidates = [...row.querySelectorAll("button,[role='button'],a,div,span,svg")].filter((el) => {
      if (el.closest("#nafa-imperial-luxury-bot") || el.closest("#nil-unit-monitor") || !visible(el)) return false;
      const lbl = norm(el.innerText || "");
      const aria = norm(el.getAttribute?.("aria-label") || "");
      const cls = norm(
        typeof el.className === "string"
          ? el.className
          : (typeof el.className?.baseVal === "string" ? el.className.baseVal : "")
      );
      const dataLucide = norm(el.getAttribute?.("data-lucide") || "");
      const svgLucide = norm(el.querySelector("svg")?.getAttribute("data-lucide") || "");

      if (/\b(jalan|detail|servis|perawatan)\b/.test(lbl)) return false;
      return (
        lbl === "⌄" ||
        lbl === "v" ||
        aria.includes("chevron") ||
        aria.includes("expand") ||
        aria.includes("dropdown") ||
        aria.includes("buka") ||
        cls.includes("chevron") ||
        cls.includes("caret") ||
        cls.includes("arrow-down") ||
        cls.includes("expand") ||
        dataLucide.includes("chevron") ||
        svgLucide.includes("chevron")
      );
    });

    if (!candidates.length) return null;
    return temukanTargetInteraktif(candidates[0]);
  }

  function ekstrakSemuaRuteDariKontainer(container, unitName = "") {
    if (!container) return "";
    const teksKandidat = [];

    const options = [...container.querySelectorAll("option,[role='option'],li,[data-value]")].filter(visible);
    for (const opt of options) {
      const t = (opt.innerText || opt.textContent || "").replace(/\s+/g, " ").trim();
      if (t && !bukanTeksRuteValid(t, unitName)) {
        teksKandidat.push(t);
      }
    }

    const barisTeks = ambilTeksRuteBersihDariKontainer(container)
      .replace(/\.{2,}|…/g, " ")
      .replace(/\s+/g, " ")
      .trim();

    if (barisTeks) {
      const chainRegex =
        /\b([a-zA-Z0-9.()\-]{3,28}(?:\s+[a-zA-Z0-9.()\-]{3,28}){0,3})\s*(?:\s*(?:-+|–|—|->|→|>|\bke\b|\bvia\b)\s*[a-zA-Z0-9.()\-]{3,28}(?:\s+[a-zA-Z0-9.()\-]{3,28}){0,3})+/gi;
      let m;
      while ((m = chainRegex.exec(barisTeks)) !== null) {
        const parts = m[0]
          .split(/\s*(?:-+|–|—|->|→|>|\bke\b|\bvia\b)\s*/i)
          .map((p) => p.replace(/\.+$/g, "").trim())
          .filter((p) => !bukanSegmenTitikSinggah(p, unitName));
        if (parts.length >= 2) {
          teksKandidat.push(parts.join(" - "));
        }
      }
    }

    const unik = [...new Set(teksKandidat.map((x) => x.replace(/\s+/g, " ").trim()).filter(Boolean))];
    unik.sort((a, b) => b.length - a.length);
    return (unik[0] || "").toUpperCase();
  }

  function ekstrakRuteSinkronDariBaris(rowInfo, unitName = "") {
    const row = rowInfo?.row;

    if (row) {
      const selects = [...row.querySelectorAll("select")];
      for (const sel of selects) {
        const selectedOption = sel.selectedIndex >= 0 ? sel.options[sel.selectedIndex] : null;
        const kandidat = String(selectedOption?.textContent || sel.value || "")
          .replace(/\s+/g, " ")
          .trim();

        if (!bukanTeksRuteValid(kandidat, unitName)) {
          return kandidat.toUpperCase();
        }
      }
    }

    const rawCombined = row
      ? ambilTeksRuteBersihDariKontainer(row)
      : (rowInfo?.rowText || "");

    const clean = rawCombined
      .replace(/\.{2,}|…/g, " ")
      .replace(/\s+/g, " ")
      .trim();

    if (clean) {
      const chainRegex =
        /\b([a-zA-Z0-9.()\-]{2,32}(?:\s+[a-zA-Z0-9.()\-]{2,32}){0,3})\s*(?:\s*(?:-+|–|—|->|→|>|\bke\b|\bvia\b)\s*[a-zA-Z0-9.()\-]{2,32}(?:\s+[a-zA-Z0-9.()\-]{2,32}){0,3})+/gi;

      let terbaik = "";
      let m;

      while ((m = chainRegex.exec(clean)) !== null) {
        const parts = m[0]
          .split(/\s*(?:-+|–|—|->|→|>|\bke\b|\bvia\b)\s*/i)
          .map((p) => p.replace(/\.+$/g, "").trim())
          .filter((p) => !bukanSegmenTitikSinggah(p, unitName));

        if (parts.length >= 2) {
          const gabungan = parts.join(" - ").toUpperCase();
          if (!bukanTeksRuteValid(gabungan, unitName) && gabungan.length > terbaik.length) {
            terbaik = gabungan;
          }
        }
      }

      if (terbaik) return terbaik;
    }

    return "";
  }

  async function ekstrakRuteDariBaris(rowInfo, unitName = "", allowExpandDropdown = false) {
    const key = norm(unitName);
    const cached = key ? mapRuteLengkapUnit.get(key) : null;
    if (cached && Date.now() - cached.ts < TTL_CACHE_RUTE_LENGKAP_MS && cached.rute) {
      return cached.rute;
    }

    const row = rowInfo?.row;
    const ruteAwal = ekstrakRuteSinkronDariBaris(rowInfo, unitName);
    const adaEllipsis = /\.{2,}|…/.test(rowInfo?.rowText || "");
    const perluBukaPanah = allowExpandDropdown && row && (!ruteAwal || adaEllipsis);

    if (perluBukaPanah) {
      const btnPanah = cariTombolPanahRuteDiBaris(row);
      if (btnPanah) {
        picuKlikElemen(btnPanah);
        await sleep(320);
        visibleCache = null;

        const ruteSetelahBuka = ekstrakSemuaRuteDariKontainer(row, unitName);

        tutupDropdownRuteTanpaMemilih(btnPanah);
        await sleep(180);
        visibleCache = null;

        if (ruteSetelahBuka && ruteSetelahBuka.length >= ruteAwal.length) {
          if (key) mapRuteLengkapUnit.set(key, { rute: ruteSetelahBuka, ts: Date.now() });
          return ruteSetelahBuka;
        }
      }
    }

    if (key && ruteAwal) {
      mapRuteLengkapUnit.set(key, { rute: ruteAwal, ts: Date.now() });
    }
    return ruteAwal;
  }

  async function buildDispatchQueueByRoute(cachedCandidates = null, allowExpandDropdown = false) {
    bersihkanPrioritasKadaluarsa();
    const groups = orderedSelectedGroups();
    const targets = [];
    for (const group of groups) {
      targets.push(...(discoveredGroups.get(group) || []));
    }
    if (!targets.length) return [];

    const pool = cachedCandidates || ambilKandidatLabelUnit();
    const byRoute = new Map();
    const fallbackQueue = [];
    let adaPerubahanRute = false;
    let expandCount = 0;

    for (const name of targets) {
      const rowInfo = strictRow(name, pool);
      const canExpand = allowExpandDropdown && expandCount < 2;
      const ruteRaw = rowInfo ? await ekstrakRuteDariBaris(rowInfo, name, canExpand) : "";
      if (canExpand && !mapRuteLengkapUnit.has(norm(name))) {
        expandCount++;
      }
      const ruteKey = normalisasiKunciRute(ruteRaw);
      const unitKey = norm(name);
      const prevRoute = lastRouteByUnit.get(unitKey);

      if (prevRoute !== undefined && prevRoute !== ruteKey) {
        adaPerubahanRute = true;
      }
      if (ruteRaw) {
        lastRouteByUnit.set(unitKey, ruteRaw);
      }

      if (ruteKey) {
        if (!byRoute.has(ruteKey)) byRoute.set(ruteKey, []);
        byRoute.get(ruteKey).push(name);
      } else {
        fallbackQueue.push(name);
      }
    }

    if (adaPerubahanRute) {
      message("Perubahan rute unit terdeteksi -> antrean rute diperbarui");
    }

    const baseQueue = !byRoute.size
      ? fallbackQueue
      : (() => {
          const routeQueues = [...byRoute.values()];
          const q = [];
          let adaSisa = true;
          let idx = 0;
          while (adaSisa) {
            adaSisa = false;
            for (const list of routeQueues) {
              if (idx < list.length) {
                q.push(list[idx]);
                adaSisa = true;
              }
            }
            idx++;
          }
          return q.concat(fallbackQueue);
        })();

    if (!prioritasJalanUnit.size) return baseQueue;

    const prioritas = [];
    const sisanya = [];
    for (const unitName of baseQueue) {
      if (punyaPrioritasJalan(unitName)) {
        prioritas.push(unitName);
      } else {
        sisanya.push(unitName);
      }
    }
    return prioritas.concat(sisanya);
  }

  function tandaiServisLanjutan(name) {
    if (!name) return;
    mapServisLanjutanUnit[norm(name)] = Date.now() + ttlServisLanjutanMs;
  }

  function punyaHakServisLanjutan(name) {
    if (!name) return false;
    const key = norm(name);
    const exp = mapServisLanjutanUnit[key] || 0;
    if (Date.now() <= exp) return true;
    if (exp) delete mapServisLanjutanUnit[key];
    return false;
  }

  function bersihkanHakServisLanjutan(name) {
    if (!name) return;
    delete mapServisLanjutanUnit[norm(name)];
  }

  function tahanJalanSetelahServis(name, durasiMs = cooldownJalanSetelahServisMs) {
    if (!name) return;
    mapTahanJalanSetelahServis[norm(name)] = Date.now() + durasiMs;
  }

  function sedangDitahanJalan(name) {
    if (!name) return false;
    const key = norm(name);
    const exp = mapTahanJalanSetelahServis[key] || 0;
    if (Date.now() < exp) return true;
    if (exp) delete mapTahanJalanSetelahServis[key];
    return false;
  }

  function visible(el) {
    if (!el || !el.isConnected) return false;
    if (visibleCache && visibleCache.has(el)) return visibleCache.get(el);
    const rect = el.getBoundingClientRect();
    let res = false;
    if (rect.width > 0 || rect.height > 0) {
      const s = getComputedStyle(el);
      res = s.display !== "none" && s.visibility !== "hidden" && Number(s.opacity) !== 0;
    }
    if (visibleCache) visibleCache.set(el, res);
    return res;
  }

  function temukanTargetInteraktif(el) {
    if (!el) return null;
    const interactive = el.closest("button,[role='button'],a,[onclick],input[type='button'],input[type='submit']");
    if (interactive && visible(interactive) && !interactive.disabled && interactive.getAttribute("aria-disabled") !== "true") {
      const r = interactive.getBoundingClientRect();
      if (r.width >= 10 && r.height >= 8) return interactive;
    }

    let cur = el;
    for (let i = 0; i < 6 && cur; i++, cur = cur.parentElement) {
      const btnInside = cur.querySelector("button,[role='button'],input[type='button'],input[type='submit']");
      if (btnInside && visible(btnInside) && !btnInside.disabled && btnInside.getAttribute("aria-disabled") !== "true") {
        return btnInside;
      }
      const r = cur.getBoundingClientRect();
      let st = "";
      try {
        st = getComputedStyle(cur).cursor || "";
      } catch (_) {}
      if (
        (st === "pointer" || cur.hasAttribute("onclick") || cur.getAttribute("role") === "button" || cur.tagName === "BUTTON") &&
        r.width >= 16 &&
        r.height >= 12 &&
        r.height <= 420
      ) {
        return cur;
      }
    }

    return el;
  }

  function kirimEventKlikKeNode(node, clientX, clientY) {
    if (!node) return;
    try {
      node.focus({ preventScroll: true });
    } catch (_) {}

    const baseOpts = {
      bubbles: true,
      cancelable: true,
      view: window,
      clientX,
      clientY,
      button: 0,
      buttons: 1
    };

    try {
      node.dispatchEvent(new PointerEvent("pointerdown", { ...baseOpts, pointerId: 1, pointerType: "mouse", isPrimary: true }));
    } catch (_) {}
    try {
      node.dispatchEvent(new MouseEvent("mousedown", baseOpts));
    } catch (_) {}
    try {
      node.dispatchEvent(new MouseEvent("mouseup", baseOpts));
    } catch (_) {}
    try {
      node.dispatchEvent(new PointerEvent("pointerup", { ...baseOpts, pointerId: 1, pointerType: "mouse", isPrimary: true }));
    } catch (_) {}

    if (typeof node.click === "function") {
      node.click();
    } else {
      try {
        node.dispatchEvent(new MouseEvent("click", baseOpts));
      } catch (_) {}
    }
  }

  function picuKlikElemen(el, options = {}) {
    if (!el) return;
    const { skipScroll = false, singleDispatch = false } = options;
    poolCache = null;
    const target = temukanTargetInteraktif(el);
    if (!skipScroll) {
      try {
        target.scrollIntoView({ block: "nearest", inline: "nearest", behavior: "instant" });
      } catch (_) {
        try {
          target.scrollIntoView();
        } catch (__) {}
      }
    }

    const rect = target.getBoundingClientRect();
    const cx = rect.width > 0 ? rect.left + rect.width / 2 : 0;
    const cy = rect.height > 0 ? rect.top + rect.height / 2 : 0;

    kirimEventKlikKeNode(target, cx, cy);
    if (!singleDispatch && el !== target && typeof el.click === "function") {
      try {
        el.click();
      } catch (_) {}
    }
  }

  async function klikDetailSantai(btnDetail, name = "", konteks = "") {
    if (!btnDetail) return false;
    picuKlikElemen(btnDetail);
    visibleCache = null;
    message(
      konteks
        ? `${konteks}: klik Detail ${name}, nunggu tampilan stabil...`
        : `Klik Detail ${name}, nunggu tampilan stabil...`
    );
    await sleep(JEDA_SETELAH_KLIK_DETAIL_MS);
    visibleCache = null;
    return true;
  }

  async function scrollKeAreaServisHasilScan() {
    const containers = [...document.querySelectorAll("div,section,main,article,[role='dialog']")].filter((el) => {
      if (el.closest("#nafa-imperial-luxury-bot") || el.closest("#nil-unit-monitor") || !visible(el)) return false;
      const st = getComputedStyle(el);
      const canScrollY =
        (st.overflowY === "auto" || st.overflowY === "scroll" || st.overflow === "auto" || st.overflow === "scroll") &&
        el.scrollHeight > el.clientHeight + 40;
      return canScrollY;
    });

    for (const c of containers.reverse()) {
      c.scrollTop = c.scrollHeight;
    }
    try {
      window.scrollTo({ top: document.body.scrollHeight, behavior: "instant" });
    } catch (_) {
      window.scrollTo(0, document.body.scrollHeight);
    }
    await sleep(350);
    visibleCache = null;
  }

  const LOCAL_STORAGE_CFG_KEY = "__NIL_BOT_CFG_V1__";

  function bacaLocalStorageCfg() {
    try {
      const raw = window.localStorage?.getItem(LOCAL_STORAGE_CFG_KEY);
      if (!raw) return {};
      const parsed = JSON.parse(raw);
      return parsed && typeof parsed === "object" ? parsed : {};
    } catch (_) {
      return {};
    }
  }

  function tulisLocalStorageCfg(patch) {
    try {
      const current = bacaLocalStorageCfg();
      const next = { ...current, ...patch };
      window.localStorage?.setItem(LOCAL_STORAGE_CFG_KEY, JSON.stringify(next));
    } catch (_) {}
  }

  function terapkanDataKonfigurasi(data) {
    const groups = Array.isArray(data.selectedGroups)
      ? data.selectedGroups.map((x) => String(x))
      : [];
    selectedGroups = new Set(groups);
    groupsInitialized = Array.isArray(data.selectedGroups) && data.selectedGroups.length > 0;
  }

  function loadConfig() {
    return new Promise((resolve) => {
      const lsData = bacaLocalStorageCfg();
      let sudahResolve = false;

      const selesaiDengan = (sumberData) => {
        if (sudahResolve) return;
        sudahResolve = true;
        const merged = { ...DEFAULTS, ...lsData, ...(sumberData || {}) };
        terapkanDataKonfigurasi(merged);
        resolve(merged);
      };

      try {
        if (typeof chrome !== "undefined" && chrome.storage && chrome.storage.local) {
          chrome.storage.local.get(DEFAULTS, (data) => {
            if (chrome.runtime?.lastError) {
              selesaiDengan(lsData);
            } else {
              selesaiDengan(data || {});
            }
          });
          setTimeout(() => selesaiDengan(lsData), 400);
          return;
        }
      } catch (_) {}

      selesaiDengan(lsData);
    });
  }

  function saveConfigPartial(patch) {
    cfg = { ...cfg, ...patch };
    tulisLocalStorageCfg(patch);
    try {
      if (typeof chrome !== "undefined" && chrome.storage && chrome.storage.local) {
        chrome.storage.local.set(patch);
      }
    } catch (_) {}
  }

  function saveGroups() {
    const groupsArr = [...selectedGroups];
    tulisLocalStorageCfg({ selectedGroups: groupsArr });
    try {
      if (typeof chrome !== "undefined" && chrome.storage && chrome.storage.local) {
        chrome.storage.local.set({ selectedGroups: groupsArr });
      }
    } catch (_) {}
  }

  function loginDetected() {
    const pwInputs = document.querySelectorAll('input[type="password"]');
    for (const inp of pwInputs) {
      if (visible(inp)) return true;
    }
    return false;
  }

  function fmt(ms) {
    const n = Math.max(0, Math.ceil(ms / 1000));
    return `${String(Math.floor(n / 60)).padStart(2, "0")}:${String(n % 60).padStart(2, "0")}`;
  }

  function selectedBusNames() {
    const names = [];
    for (const group of orderedSelectedGroups()) {
      names.push(...(discoveredGroups.get(group) || []));
    }
    return names;
  }

  function dashboard() {
    if ($("#nafa-imperial-luxury-bot")) return;
    if (!document.getElementById("nafa-imperial-luxury-style")) {
      const style = document.createElement("style");
      style.id = "nafa-imperial-luxury-style";
      style.textContent = `
        #nafa-imperial-luxury-bot{position:fixed;right:12px;bottom:14px;z-index:2147483647;width:min(312px,calc(100vw - 24px));max-height:68vh;overflow:auto;box-sizing:border-box;padding:11px 12px;background:linear-gradient(165deg,#0f2b1f 0%,#091b14 100%);color:#ecfdf3;border:1px solid rgba(74,222,128,.28);border-radius:14px;box-shadow:0 10px 24px rgba(0,0,0,.5);font:11.5px/1.38 "Segoe UI",Arial,sans-serif;pointer-events:auto;font-variant-numeric:tabular-nums}
        #nafa-imperial-luxury-bot::-webkit-scrollbar{width:5px}
        #nafa-imperial-luxury-bot::-webkit-scrollbar-track{background:transparent}
        #nafa-imperial-luxury-bot::-webkit-scrollbar-thumb{background:rgba(134,239,172,.22);border-radius:999px}
        #nafa-imperial-luxury-bot .head{display:flex;align-items:center;gap:7px;margin-bottom:9px;padding-bottom:8px;border-bottom:1px solid rgba(134,239,172,.14);font-weight:700;font-size:12px;letter-spacing:.2px}
        #nafa-imperial-luxury-bot .dot{width:8px;height:8px;flex:0 0 8px;border-radius:50%;background:#4ade80;box-shadow:0 0 7px rgba(74,222,128,.75)}
        #nafa-imperial-luxury-bot .active{margin-left:auto;color:#86efac;font-size:9.5px;font-weight:700;letter-spacing:.5px;background:rgba(34,197,94,.14);padding:2px 7px;border-radius:999px;border:1px solid rgba(74,222,128,.32)}
        #nafa-imperial-luxury-bot .min-btn{background:rgba(255,255,255,.06);color:#dcfce7;border:1px solid rgba(134,239,172,.24);border-radius:7px;padding:1px 7px;cursor:pointer;font-size:11px;line-height:1.25}
        #nafa-imperial-luxury-bot .min-btn:hover{background:rgba(74,222,128,.18);border-color:rgba(74,222,128,.5)}
        #nafa-imperial-luxury-bot .section-box{background:rgba(255,255,255,.03);border:1px solid rgba(134,239,172,.11);border-radius:10px;padding:7px 8px;margin-bottom:7px}
        #nafa-imperial-luxury-bot .groups{display:flex;flex-wrap:wrap;gap:4px;margin-top:6px}
        #nafa-imperial-luxury-bot .group{display:inline-flex;align-items:center;gap:4px;padding:3px 7px;border:1px solid rgba(134,239,172,.2);border-radius:8px;background:rgba(20,58,41,.65);color:#dcfce7;font-size:10px;font-weight:600;cursor:pointer}
        #nafa-imperial-luxury-bot .group:hover{background:rgba(34,197,94,.2);border-color:rgba(74,222,128,.45)}
        #nafa-imperial-luxury-bot .group input{margin:0;accent-color:#4ade80;cursor:pointer}
        #nafa-imperial-luxury-bot .line{display:flex;justify-content:space-between;align-items:center;gap:8px;margin:4px 0;font-size:10.5px}
        #nafa-imperial-luxury-bot .line span{color:#9ec2ad}
        #nafa-imperial-luxury-bot b{color:#86efac;font-weight:700;text-align:right}
        #nafa-imperial-luxury-bot .opt{display:flex;align-items:center;justify-content:space-between;gap:6px;margin:5px 0;padding:5px 7px;background:rgba(255,255,255,.035);border:1px solid rgba(134,239,172,.1);border-radius:9px}
        #nafa-imperial-luxury-bot .opt label{display:flex;align-items:center;gap:6px;cursor:pointer;font-size:10.5px;color:#e6f9ed}
        #nafa-imperial-luxury-bot .opt input[type="checkbox"]{margin:0;accent-color:#4ade80;cursor:pointer}
        #nafa-imperial-luxury-bot .num-inp{width:48px;background:#103022;color:#ecfdf3;border:1px solid rgba(134,239,172,.28);border-radius:6px;font-size:10.5px;padding:2px 5px;text-align:right;outline:none}
        #nafa-imperial-luxury-bot .num-inp:focus{border-color:#4ade80}
        #nafa-imperial-luxury-bot select{background:#103022;color:#ecfdf3;border:1px solid rgba(134,239,172,.25);border-radius:7px;font-size:10.5px;padding:3px 6px;cursor:pointer;outline:none}
        #nafa-imperial-luxury-bot select:focus{border-color:#4ade80}
        #nafa-imperial-luxury-bot button.act{background:linear-gradient(180deg,#194833 0%,#123525 100%);color:#bbf7d0;border:1px solid rgba(74,222,128,.34);border-radius:7px;font-size:10px;font-weight:700;padding:3px 8px;cursor:pointer;white-space:nowrap}
        #nafa-imperial-luxury-bot button.act:hover{background:linear-gradient(180deg,#225e43 0%,#174330 100%);border-color:#4ade80;color:#fff}
        #nafa-imperial-luxury-bot button.act:active{transform:scale(.97)}
        #nafa-imperial-luxury-bot .note{font-size:10px;color:#8fb39e}
        #nafa-imperial-luxury-bot .status-box{margin-top:7px;padding:7px 8px;background:rgba(0,0,0,.22);border:1px solid rgba(134,239,172,.12);border-radius:10px}
        #nafa-imperial-luxury-bot .last{font-size:10px;margin-top:6px;padding-top:6px;border-top:1px solid rgba(134,239,172,.14);color:#a7f3d0;overflow-wrap:anywhere}
        #nafa-imperial-luxury-bot .route-log{font-size:9.5px;line-height:1.35;margin-top:6px;padding-top:6px;border-top:1px dashed rgba(134,239,172,.14);color:#86efac;white-space:pre-line;max-height:120px;overflow:auto;overflow-wrap:anywhere}
      `;
      document.head?.appendChild(style);
    }

    const el = document.createElement("div");
    el.id = "nafa-imperial-luxury-bot";
    el.innerHTML = `
      <div class="head">
        <i class="dot"></i>
        <span>Nafa Imperial Luxury</span>
        <span class="active" id="nil-mode">ACTIVE</span>
        <button id="nil-bot-toggle" class="act" type="button">BOT ON</button>
        <button id="nil-min" class="min-btn" type="button">${diminimize ? "+" : "_"}</button>
      </div>
      <div id="nil-body" style="display:${diminimize ? "none" : "block"}">
        <div class="section-box">
          <div class="note">Grup armada (prioritas rute beda)</div>
          <div class="groups" id="nil-groups">Memindai armada...</div>
        </div>

        <div class="opt">
          <span>Max jalan (0 = bebas):</span>
          <div style="display:flex;align-items:center;gap:4px">
            <input id="nil-max-jalan" class="num-inp" type="number" min="0" max="9999" step="1" />
            <span id="nil-hitung-jalan" class="note">0/∞</span>
            <button id="nil-reset-jalan" class="act" type="button">Reset</button>
          </div>
        </div>

        <div class="opt">
          <span>Jatah jalan / servis:</span>
          <div style="display:flex;align-items:center;gap:4px">
            <input id="nil-jatah-jalan" class="num-inp" type="number" min="1" max="999" step="1" />
            <span class="note">jalan &rarr;</span>
            <input id="nil-jatah-servis" class="num-inp" type="number" min="1" max="50" step="1" />
            <span class="note">servis</span>
          </div>
        </div>

        <div class="opt">
          <span>Batas servis (&le;%):</span>
          <input id="nil-batas-servis" class="num-inp" type="number" min="0" max="100" step="1" />
        </div>

        <div class="opt">
          <span>Batas avg bodi (&le;%):</span>
          <input id="nil-batas-bodi" class="num-inp" type="number" min="0" max="100" step="1" />
        </div>

        <div class="opt">
          <span>Jeda rute sama:</span>
          <select id="nil-unit-delay">
            <option value="1000">1 Detik</option>
            <option value="3000">3 Detik</option>
            <option value="5000">5 Detik</option>
            <option value="10000">10 Detik</option>
            <option value="30000">30 Detik</option>
            <option value="50000">50 Detik</option>
            <option value="60000">1 Menit</option>
            <option value="90000">1 Menit 30 Detik</option>
            <option value="120000">2 Menit</option>
            <option value="150000">2 Menit 30 detik</option>
            <option value="180000">3 Menit</option>
          </select>
        </div>

        <div class="opt">
          <span>Jeda rute berbeda:</span>
          <select id="nil-diff-route-delay">
            <option value="1000">1 Detik</option>
            <option value="3000">3 Detik</option>
            <option value="5000">5 Detik</option>
            <option value="10000">10 detik</option>
            <option value="15000">15 detik</option>
            <option value="30000">30 Detik</option>
            <option value="60000">1 Menit</option>
            <option value="90000">1 Menit 30 Detik</option>
            <option value="120000">2 Menit</option>
            <option value="180000">3 Menit</option>
          </select>
        </div>

        <div class="opt">
          <span>Refresh ikon:</span>
          <select id="nil-refresh-select">
            <option value="120000">2 Menit</option>
            <option value="300000">5 Menit</option>
            <option value="600000">10 Menit</option>
            <option value="1200000">20 Menit</option>
            <option value="0">Mati</option>
          </select>
        </div>

        <div class="opt">
          <label><input id="nil-servis-siklus" type="checkbox" checked /> Siklus Servis &lt;=<span id="nil-lbl-servis">90%</span> &amp; Bodi &lt;=<span id="nil-lbl-bodi">50%</span></label>
          <div style="display:flex;gap:4px">
            <button id="nil-btn-monitor" class="act" type="button">Monitor Unit</button>
            <button id="nil-btn-servis" class="act" type="button">Cek Siklus</button>
          </div>
        </div>

        <div class="opt">
          <label><input id="nil-auto-menu" type="checkbox" checked /> Auto ke Armada Bus</label>
        </div>

        <div class="status-box">
          <div class="line"><span>Refresh Halaman</span><b id="nil-page">DIHINDARI</b></div>
          <div class="line"><span>Refresh Icon</span><b id="nil-refresh">10:00</b></div>
          <div class="line"><span>Keep-Alive</span><b id="nil-keepalive">#0 (Belum)</b></div>
          <div class="line"><span>Jalan</span><b id="nil-jalan">Menunggu Standby</b></div>
          <div class="line"><span>Armada aktif</span><b id="nil-target">Memindai...</b></div>
          <div class="line"><span>Status</span><b id="nil-status">Memulai</b></div>
          <div class="line"><span>Sesi / PP</span><b id="nil-sesi">Sesi 1 (0/0)</b></div>
          <div class="last" id="nil-last">Memulai</div>
          <div class="route-log" id="nil-routes">Rute sama: memantau...</div>
        </div>
      </div>
    `;
    (document.body || document.documentElement).appendChild(el);

    $("#nil-bot-toggle")?.addEventListener("click", () => {
      const nextState = !isBotEnabled();
      saveConfigPartial({ botEnabled: nextState });
      sinkronkanTampilanKontrolTambahan();
      message(nextState ? "Bot diaktifkan (ON)" : "Bot dimatikan sementara (OFF)");
      render(true);
      if (nextState) jadwalScanCepat(450);
    });

    const inpMaxJalan = $("#nil-max-jalan");
    if (inpMaxJalan) {
      inpMaxJalan.value = String(getMaxJalan());
      const simpanMax = () => {
        const val = Math.max(0, Math.floor(Number(inpMaxJalan.value) || 0));
        saveConfigPartial({ maxJalan: val });
        sinkronkanTampilanKontrolTambahan();
        message(val > 0 ? `Max jalan diatur ke ${val} kali` : "Max jalan diatur ke bebas (0)");
        render(true);
      };
      inpMaxJalan.addEventListener("change", simpanMax);
      inpMaxJalan.addEventListener("blur", simpanMax);
    }

    $("#nil-reset-jalan")?.addEventListener("click", () => {
      totalJalanSesiIni = 0;
      sinkronkanTampilanKontrolTambahan();
      message("Hitungan jalan sesi direset ke 0");
      render(true);
      if (isBotEnabled()) jadwalScanCepat(500);
    });

    const inpJatahJalan = $("#nil-jatah-jalan");
    const inpJatahServis = $("#nil-jatah-servis");
    if (inpJatahJalan) {
      inpJatahJalan.value = String(getJatahJalan());
      const simpanJJ = () => {
        const val = Math.max(1, Math.floor(Number(inpJatahJalan.value) || 7));
        saveConfigPartial({ jatahJalan: val });
        inpJatahJalan.value = String(val);
        message(`Jatah jalan diatur tiap ${val}x jalan`);
        render(true);
      };
      inpJatahJalan.addEventListener("change", simpanJJ);
      inpJatahJalan.addEventListener("blur", simpanJJ);
    }
    if (inpJatahServis) {
      inpJatahServis.value = String(getJatahServis());
      const simpanJS = () => {
        const val = Math.max(1, Math.floor(Number(inpJatahServis.value) || 2));
        saveConfigPartial({ jatahServis: val });
        inpJatahServis.value = String(val);
        message(`Jatah servis diatur ${val} unit`);
        render(true);
      };
      inpJatahServis.addEventListener("change", simpanJS);
      inpJatahServis.addEventListener("blur", simpanJS);
    }

    const inpBatasServis = $("#nil-batas-servis");
    if (inpBatasServis) {
      inpBatasServis.value = String(getBatasServis());
      const simpanServis = () => {
        const val = Math.min(100, Math.max(0, Math.floor(Number(inpBatasServis.value) || 0)));
        saveConfigPartial({ batasServis: val });
        sinkronkanTampilanKontrolTambahan();
        message(`Batas servis diatur <=${val}%`);
        render(true);
      };
      inpBatasServis.addEventListener("change", simpanServis);
      inpBatasServis.addEventListener("blur", simpanServis);
    }

    const inpBatasBodi = $("#nil-batas-bodi");
    if (inpBatasBodi) {
      inpBatasBodi.value = String(getBatasBodi());
      const simpanBodi = () => {
        const val = Math.min(100, Math.max(0, Math.floor(Number(inpBatasBodi.value) || 0)));
        saveConfigPartial({ batasBodi: val });
        sinkronkanTampilanKontrolTambahan();
        message(`Batas rata-rata bodi diatur <=${val}%`);
        render(true);
      };
      inpBatasBodi.addEventListener("change", simpanBodi);
      inpBatasBodi.addEventListener("blur", simpanBodi);
    }

    const selUnitDelay = $("#nil-unit-delay");
    if (selUnitDelay) {
      selUnitDelay.value = String(cfg.perUnitDelayMs ?? DEFAULTS.perUnitDelayMs);
      selUnitDelay.addEventListener("change", () => {
        saveConfigPartial({ perUnitDelayMs: Number(selUnitDelay.value) || DEFAULTS.perUnitDelayMs });
      });
    }

    const selDiffRouteDelay = $("#nil-diff-route-delay");
    if (selDiffRouteDelay) {
      selDiffRouteDelay.value = String(cfg.diffRouteDelayMs ?? DEFAULTS.diffRouteDelayMs);
      selDiffRouteDelay.addEventListener("change", () => {
        saveConfigPartial({ diffRouteDelayMs: Number(selDiffRouteDelay.value) || DEFAULTS.diffRouteDelayMs });
      });
    }

    const selRef = $("#nil-refresh-select");
    if (selRef) {
      selRef.value = String(cfg.gameRefreshMs);
      selRef.addEventListener("change", () => {
        const ms = Number(selRef.value) || 0;
        saveConfigPartial({ gameRefreshMs: ms });
        nextRefresh = ms > 0 ? Date.now() + ms : 0;
        render(true);
      });
    }

    const cbSiklus = $("#nil-servis-siklus");
    if (cbSiklus) {
      const aktifAwal = Boolean(cfg.autoServis80 || cfg.autoServisBodi10);
      cbSiklus.checked = aktifAwal;
      cbSiklus.addEventListener("change", () => {
        saveConfigPartial({
          autoServis80: cbSiklus.checked,
          autoServisBodi10: cbSiklus.checked
        });
      });
    }

    const cbMenu = $("#nil-auto-menu");
    if (cbMenu) {
      cbMenu.checked = Boolean(cfg.autoOpenMenu);
      cbMenu.addEventListener("change", () => saveConfigPartial({ autoOpenMenu: cbMenu.checked }));
    }

    $("#nil-min")?.addEventListener("click", () => {
      diminimize = !diminimize;
      const body = $("#nil-body");
      const btn = $("#nil-min");
      if (body) body.style.display = diminimize ? "none" : "block";
      if (btn) btn.textContent = diminimize ? "+" : "_";
    });

    $("#nil-btn-monitor")?.addEventListener("click", () => {
      monitorTerbuka = !monitorTerbuka;
      renderMonitorUnit();
    });

    $("#nil-btn-servis")?.addEventListener("click", () => {
      prosesSiklusServisTerpadu(false);
    });

    sinkronkanTampilanKontrolTambahan();
    renderGroups();
    render(true);
  }

  function perbaruiRingkasanRute(petaInfoRute) {
    if (!petaInfoRute || !petaInfoRute.size) {
      lastRouteSummary = "Rute sama: tidak ada data";
      return;
    }

    const daftar = [...petaInfoRute.values()];
    const ruteSamaList = daftar.filter((info) => info.units.length >= 2 || info.sisaMs > 0);
    const targetList = ruteSamaList.length ? ruteSamaList : daftar;

    const baris = [];
    let idx = 1;
    for (const info of targetList) {
      const tagSama = info.units.length >= 2 ? `RUTE SAMA (${info.units.length} unit)` : "1 unit";
      const statusJeda = info.sisaMs > 0 ? `JEDA ${fmt(info.sisaMs)}` : "SIAP";
      const daftarUnit =
        info.units.slice(0, 4).join(", ") +
        (info.units.length > 4 ? ` +${info.units.length - 4}` : "");
      baris.push(`${idx++}. [${statusJeda}] [${tagSama}] ${info.label} -> ${daftarUnit}`);
    }

    lastRouteSummary = baris.join("\n");
  }

  function render(force = false) {
    if (!$("#nafa-imperial-luxury-bot")) dashboard();
    sinkronkanTampilanKontrolTambahan();

    const aktif = isBotEnabled();
    const modeEl = $("#nil-mode");
    if (modeEl) {
      modeEl.textContent = aktif ? "ACTIVE" : "OFF";
      modeEl.style.color = aktif ? "#86efac" : "#fca5a5";
      modeEl.style.background = aktif ? "rgba(34,197,94,.14)" : "rgba(239,68,68,.18)";
      modeEl.style.borderColor = aktif ? "rgba(74,222,128,.32)" : "rgba(248,113,113,.45)";
    }

    const pageText = pausedForLogin ? "LOGIN DIPERLUKAN" : "DIHINDARI";
    const refreshText = refreshBusy
      ? "MEMUAT..."
      : (cfg.gameRefreshMs > 0 ? fmt(nextRefresh - Date.now()) : "MATI");
    const kaText = formatKeepAliveStatus();
    const waits = [...busStates.values()].filter((s) => s.phase === "standby" || s.phase === "retry");
    const jalanText = !aktif
      ? "Bot OFF"
      : (tercapaiBatasJalan()
          ? `Limit ${totalJalanSesiIni}/${getMaxJalan()}`
          : (waits.length
              ? fmt(Math.min(...waits.map((s) => s.due - Date.now())))
              : "Menunggu Standby"));
    const activeNames = selectedBusNames();
    const targetText = activeNames.length
      ? `${activeNames.length} bus / ${selectedGroups.size} grup`
      : "Tidak ada";
    const statusText = pausedForLogin
      ? "Login diperlukan"
      : (!aktif
          ? "Bot OFF"
          : (tercapaiBatasJalan()
              ? "Target jalan tercapai"
              : (insidenBusy ? "Insiden & Mogok" : (servisBusy ? `Servis <=${getBatasServis()}% & Bodi <=${getBatasBodi()}%` : (busy ? "Memindai" : "Memantau")))));
    const infoSesi = hitungInfoSesiArmada();
    const sesiText = `Sesi ${infoSesi.sesi} (${infoSesi.selesaiCount}/${infoSesi.totalCount})`;
    const lastText = lastError ? `${lastMessage} — ${lastError}` : lastMessage;
    const routesText = lastRouteSummary || "Rute sama: memantau...";

    const snap = `${pageText}|${refreshText}|${kaText}|${jalanText}|${targetText}|${statusText}|${sesiText}|${lastText}|${routesText}|${lastUnitStatusList.length}|${totalJalanSesiIni}|${getMaxJalan()}|${getJatahJalan()}|${getJatahServis()}|${getBatasServis()}|${getBatasBodi()}`;
    if (!force && snap === lastRenderSnapshot) {
      if (monitorTerbuka) renderMonitorUnit();
      return;
    }
    lastRenderSnapshot = snap;

    const pageEl = $("#nil-page");
    const refEl = $("#nil-refresh");
    const kaEl = $("#nil-keepalive");
    const jalanEl = $("#nil-jalan");
    const targetEl = $("#nil-target");
    const statusEl = $("#nil-status");
    const sesiEl = $("#nil-sesi");
    const lastEl = $("#nil-last");
    const routesEl = $("#nil-routes");

    if (pageEl && pageEl.textContent !== pageText) pageEl.textContent = pageText;
    if (refEl && refEl.textContent !== refreshText) refEl.textContent = refreshText;
    if (kaEl && kaEl.textContent !== kaText) kaEl.textContent = kaText;
    if (jalanEl && jalanEl.textContent !== jalanText) jalanEl.textContent = jalanText;
    if (targetEl && targetEl.textContent !== targetText) targetEl.textContent = targetText;
    if (statusEl && statusEl.textContent !== statusText) statusEl.textContent = statusText;
    if (sesiEl && sesiEl.textContent !== sesiText) sesiEl.textContent = sesiText;
    if (lastEl && lastEl.textContent !== lastText) lastEl.textContent = lastText;
    if (routesEl && routesEl.textContent !== routesText) routesEl.textContent = routesText;

    if (monitorTerbuka) renderMonitorUnit();
  }

  function message(text, error = "") {
    if (lastMessage === text && lastError === error) return;
    lastMessage = text;
    lastError = error;
    render();
  }

  function findRefreshButton() {
    const controls = [...document.querySelectorAll("button,[role='button'],a,svg.lucide-refresh-cw,svg.lucide-refresh")].filter(visible);
    for (const rawEl of controls) {
      if (rawEl.closest("#nafa-imperial-luxury-bot") || rawEl.closest("#nil-unit-monitor")) continue;
      const el = rawEl.tagName.toLowerCase() === "svg"
        ? (rawEl.closest("button,[role='button'],a") || rawEl)
        : rawEl;
      if (el.disabled || el.getAttribute("aria-disabled") === "true") continue;

      const svg = el.querySelector("svg");
      const meta = norm([
        el.getAttribute("aria-label"),
        el.getAttribute("title"),
        el.getAttribute("data-testid"),
        typeof el.className === "string" ? el.className : "",
        el.innerText,
        svg?.getAttribute("aria-label"),
        svg?.getAttribute("data-lucide"),
        typeof svg?.className?.baseVal === "string" ? svg.className.baseVal : ""
      ].join(" "));

      if (/\b(logout|keluar|sign out|signout|admin)\b/.test(meta)) continue;
      if (/\b(sinkronkan data|sinkron|refresh|reload|refresh-cw|refresh-ccw|rotate-cw)\b/.test(meta)) {
        return el;
      }
    }
    return null;
  }

  async function refreshGame() {
    if (!isBotEnabled() || pausedForLogin || refreshBusy || cfg.gameRefreshMs <= 0) return;

    const button = findRefreshButton();
    if (!button) {
      nextRefresh = Date.now() + cfg.gameRefreshMs;
      message("Ikon refresh belum dikenali", "Tidak mengeklik kontrol lain");
      return;
    }

    refreshBusy = true;
    visibleCache = null;
    poolCache = null;
    bersihkanFastScanTimer();
    render();

    try {
      picuKlikElemen(button);
      nextRefresh = Date.now() + cfg.gameRefreshMs;
      menuOpened = false;
      nyangkutCount = 0;
      message("Refresh game diklik; jadwal dan status servis dipertahankan");
      await sleep(1500);
    } finally {
      refreshBusy = false;
      visibleCache = null;
      poolCache = null;
      render();
      jadwalScanCepat(800);
    }
  }

  async function openMenu() {
    if (!cfg.autoOpenMenu) return false;
    for (const el of document.querySelectorAll("a,button,[role='button'],[role='menuitem']")) {
      if (!el.closest("#nafa-imperial-luxury-bot") && !el.closest("#nil-unit-monitor") && visible(el) && norm(el.innerText) === norm(cfg.menuName)) {
        picuKlikElemen(el);
        await sleep(1300);
        menuOpened = true;
        return true;
      }
    }
    return false;
  }

  async function pastikanTabSemua() {
    const tabSemua = [...document.querySelectorAll("button,a,[role='button'],[role='tab']")].find((el) => {
      if (el.closest("#nafa-imperial-luxury-bot") || el.closest("#nil-unit-monitor") || !visible(el)) return false;
      const t = norm(el.innerText);
      return t === "semua" || t.startsWith("semua ");
    });
    if (tabSemua) {
      picuKlikElemen(tabSemua);
      await sleep(550);
      return true;
    }
    return false;
  }

  function jalanButtons(root) {
    return [...root.querySelectorAll("button,a,[role='button'],input[type='button'],input[type='submit']")].filter((el) => {
      if (el.closest("#nafa-imperial-luxury-bot") || el.closest("#nil-unit-monitor")) return false;
      if (!visible(el) || el.disabled || el.getAttribute("aria-disabled") === "true") return false;
      const raw = (el.innerText || el.value || "").replace(/^[^a-zA-Z0-9]+|[^a-zA-Z0-9]+$/g, "");
      const lbl = norm(raw);
      const aria = norm(el.getAttribute("aria-label"));
      return (
        lbl === "jalan" ||
        aria === "jalan" ||
        (/\bjalan\b/.test(lbl) && lbl.length <= 18 && !/\b(berjalan|sedang jalan|lanjut jalan|perjalanan)\b/.test(lbl))
      );
    });
  }

  function ekstrakPersenKondisi(teks) {
    const batasServis = getBatasServis();
    const clean = (teks || "").replace(/\s+/g, " ");
    const matches = [...clean.matchAll(/(\d{1,3})\s*%/g)]
      .map((m) => Number(m[1]))
      .filter((v) => v >= 0 && v <= 100);
    if (!matches.length) return null;
    if (matches.includes(100) && !matches.some((v) => v <= batasServis)) return 100;
    return matches[0];
  }

  function bukanServisBodi(teks) {
    const lower = (teks || "").toLowerCase();
    return !(/\b(servis\s*bodi|bodi|body|cat|interior|kursi|kabin)\b/.test(lower));
  }

  function ambilRootAksiServis() {
    const dialog = [...document.querySelectorAll("[role='dialog'], [aria-modal='true'], .modal")].reverse().find(visible);
    return dialog || document;
  }

  function tampilanDetailMasihTerbuka() {
    if (sedangProsesScanUlangDanBodi) return true;
    const dialog = [...document.querySelectorAll("[role='dialog'], [aria-modal='true'], .modal")].reverse().find(visible);
    if (dialog) return true;

    const txt = norm(document.body?.innerText || "");
    if (!txt) return false;
    return (
      txt.includes("scan ulang") ||
      txt.includes("scan diagnosis") ||
      txt.includes("hasil scan") ||
      txt.includes("servis bodi") ||
      txt.includes("servis ringan") ||
      txt.includes("servis berat") ||
      txt.includes("selesaikan sekarang") ||
      txt.includes("percepat")
    );
  }

  function deteksiStatusBaris(rowText, btns = []) {
    const low = norm(rowText);
    if (/\b(servis|perawatan|bengkel)\b/.test(low)) return "servicing";
    if (/\b(berjalan|sedang jalan|dalam perjalanan)\b/.test(low)) return "berjalan";
    if (/\bstandby\b/.test(low)) return "standby";
    if (btns.length === 1) return "standby";
    return "";
  }

  function ambilKandidatLabelUnit(forceRefresh = false) {
    const now = Date.now();
    if (!forceRefresh && poolCache && now - poolCacheTs < 1500) {
      return poolCache;
    }
    const items = [];
    const nodes = document.querySelectorAll("span,div,p,strong,b,td,label,a");
    for (const el of nodes) {
      if (el.closest("#nafa-imperial-luxury-bot") || el.closest("#nil-unit-monitor")) continue;
      if (el.children.length > 4) continue;
      const raw = (el.textContent || "").trim();
      if (raw.length > 0 && raw.length <= 85) {
        items.push(el);
      }
    }
    poolCache = items;
    poolCacheTs = now;
    return items;
  }

  function strictRow(name, cachedCandidates = null) {
    const targetNorm = norm(name);
    const pool = cachedCandidates || ambilKandidatLabelUnit();
    const candidates = pool.filter((el) => {
      if (!visible(el)) return false;
      const raw = el.textContent || "";
      const n = norm(raw);
      if (n === targetNorm) return true;
      const firstLine = norm(raw.split(/\r?\n/)[0] || "");
      return firstLine === targetNorm && raw.length <= 90;
    });
    if (!candidates.length) return null;

    for (const nameEl of candidates) {
      const tr = nameEl.closest("tr");
      if (tr && !tr.closest("#nafa-imperial-luxury-bot") && !tr.closest("#nil-unit-monitor")) {
        const btnsTr = jalanButtons(tr);
        if (btnsTr.length === 1) {
          const rowText = tr.innerText || "";
          const statusText = deteksiStatusBaris(rowText, btnsTr);
          const persen = ekstrakPersenKondisi(rowText);
          return { row: tr, rowText, nameEl, statusText, persen, button: btnsTr[0] };
        }
      }

      let ancestor = nameEl.parentElement;
      for (let i = 0; i < 14 && ancestor; i++, ancestor = ancestor.parentElement) {
        if (ancestor.closest("#nafa-imperial-luxury-bot") || ancestor.closest("#nil-unit-monitor")) continue;
        const btns = jalanButtons(ancestor);
        if (btns.length === 1) {
          const rowText = ancestor.innerText || "";
          if (rowText.length > 2600) break;
          const statusText = deteksiStatusBaris(rowText, btns);
          const persen = ekstrakPersenKondisi(rowText);
          return { row: ancestor, rowText, nameEl, statusText, persen, button: btns[0] };
        }
      }
    }
    return null;
  }

  function memuatNamaUnitLain(container, currentUnitNorm, pool) {
    for (const el of pool) {
      const lbl = norm(el.textContent || "");
      if (!lbl || lbl === currentUnitNorm) continue;
      if (/^.+?-\d+$/.test(lbl) || /\b(?:hdd|hdds|mhd|shd|hc|nd|hd|dd|ddb|dds|ev|mini|air)\s*0*\d+\b/i.test(lbl)) {
        if (container.contains(el) && visible(el)) {
          return true;
        }
      }
    }
    return false;
  }

  function cariBarisDanDetailServis(name, cachedCandidates = null) {
    const targetNorm = norm(name);
    const pool = cachedCandidates || ambilKandidatLabelUnit();
    const candidates = pool.filter((el) => {
      if (!visible(el)) return false;
      const raw = el.textContent || "";
      const n = norm(raw);
      if (n === targetNorm) return true;
      const firstLine = norm(raw.split(/\r?\n/)[0] || "");
      return firstLine === targetNorm && raw.length <= 90;
    });
    for (const nameEl of candidates) {
      const tr = nameEl.closest("tr");
      if (tr && !tr.closest("#nafa-imperial-luxury-bot") && !tr.closest("#nil-unit-monitor")) {
        const btnDetailTr = [...tr.querySelectorAll("button,a,[role='button']")].find((b) => {
          const lbl = norm(b.innerText);
          return visible(b) && !b.disabled && (lbl === "detail" || lbl.includes("detail"));
        });
        if (btnDetailTr) {
          const txt = tr.innerText || "";
          const persen = ekstrakPersenKondisi(txt);
          return { persen, btnDetail: btnDetailTr, statusText: deteksiStatusBaris(txt), rowText: txt };
        }
      }

      let anc = nameEl.parentElement;
      for (let i = 0; i < 12 && anc; i++, anc = anc.parentElement) {
        if (memuatNamaUnitLain(anc, targetNorm, pool)) break;
        const btnDetail = [...anc.querySelectorAll("button,a,[role='button']")].find((b) => {
          const lbl = norm(b.innerText);
          return (
            visible(b) &&
            !b.disabled &&
            !b.closest("nav, aside, [role='navigation']") &&
            (lbl === "detail" || lbl.includes("detail"))
          );
        });
        if (btnDetail) {
          const txt = anc.innerText || "";
          if (!txt || txt.length > 2200) continue;
          const persen = ekstrakPersenKondisi(txt);
          return { persen, btnDetail, statusText: deteksiStatusBaris(txt), rowText: txt };
        }
      }
    }
    return null;
  }

  function hasilScanMenyatakanBaikDanBelumPerluServis(rootScope = document) {
    const txt = norm(rootScope.body?.innerText || rootScope.innerText || "");
    if (!txt) return false;
    return (
      txt.includes("semua komponen baik") ||
      txt.includes("belum perlu servis") ||
      txt.includes("hasil scan: baik") ||
      txt.includes("hasil scan baik")
    );
  }

  function ekstrakPersenBagianDariTeks(teks, labelRegex) {
    const clean = (teks || "").replace(/\s+/g, " ");
    const m1 = clean.match(new RegExp(`${labelRegex.source}[^\d%]{0,45}(\d{1,3})\s*%`, "i"));
    if (m1) return Number(m1[1]);
    const m2 = clean.match(new RegExp(`(\d{1,3})\s*%[^\d%]{0,45}${labelRegex.source}`, "i"));
    if (m2) return Number(m2[1]);
    return null;
  }

  function bacaPersenBodiDanInterior(rootScope = document) {
    let persenBodi = null;
    let persenInterior = null;

    const wadahList = [...rootScope.querySelectorAll("div,section,article,li,tr")].filter((el) => {
      if (el.closest("#nafa-imperial-luxury-bot") || el.closest("#nil-unit-monitor") || !visible(el)) return false;
      const raw = (el.innerText || "").trim();
      if (!raw || raw.length > 360) return false;
      const txt = norm(raw);
      return (
        /\b(bodi|body|cat)\b/.test(txt) ||
        /\b(interior\s*&\s*kursi|interior\s+dan\s+kursi|interior|kursi|kabin)\b/.test(txt)
      );
    });

    for (const el of wadahList) {
      const txt = norm(el.innerText);
      const pct = ekstrakPersenKondisi(txt);
      if (pct === null) continue;
      if (/\b(bodi|body|cat)\b/.test(txt) && !/\b(kursi|interior|kabin)\b/.test(txt) && persenBodi === null) {
        persenBodi = pct;
      }
      if (/\b(interior\s*&\s*kursi|interior\s+dan\s+kursi|interior|kursi|kabin)\b/.test(txt) && persenInterior === null) {
        persenInterior = pct;
      }
    }

    if (persenBodi === null || persenInterior === null) {
      const fullText = rootScope.body?.innerText || rootScope.innerText || "";
      if (persenBodi === null) {
        persenBodi =
          ekstrakPersenBagianDariTeks(fullText, /\bbodi\b/) ??
          ekstrakPersenBagianDariTeks(fullText, /\bbody\b/) ??
          ekstrakPersenBagianDariTeks(fullText, /\bcat\b/);
      }
      if (persenInterior === null) {
        persenInterior =
          ekstrakPersenBagianDariTeks(fullText, /\binterior\s*&\s*kursi\b/) ??
          ekstrakPersenBagianDariTeks(fullText, /\binterior\s+dan\s+kursi\b/) ??
          ekstrakPersenBagianDariTeks(fullText, /\bkursi\b/) ??
          ekstrakPersenBagianDariTeks(fullText, /\binterior\b/) ??
          ekstrakPersenBagianDariTeks(fullText, /\bkabin\b/);
      }
    }

    return { persenBodi, persenInterior };
  }

  function bodiDiBawah10Persen(rootScope = document) {
    const batasBodi = getBatasBodi();
    const { persenBodi, persenInterior } = bacaPersenBodiDanInterior(rootScope);
    const nilaiTerbaca = [persenBodi, persenInterior].filter((v) => v !== null);
    const avgBodi = nilaiTerbaca.length
      ? nilaiTerbaca.reduce((acc, v) => acc + v, 0) / nilaiTerbaca.length
      : null;

    const layakServisBodi = avgBodi !== null && avgBodi <= batasBodi;
    const semuaAngkaCukupAman = avgBodi !== null && avgBodi > batasBodi;

    return {
      persenBodi,
      persenInterior,
      avgBodi,
      layakServisBodi,
      semuaAngkaCukupAman
    };
  }

  function cariKartuAtauTombolServis(rootScope, matcherFn, options = {}) {
    const {
      izinkanYakin = false,
      maxLength = 900
    } = options;

    const semua = [...rootScope.querySelectorAll("button,[role='button'],input[type='button'],input[type='submit'],a,div,span,p")].filter((el) => {
      if (
        el.closest("#nafa-imperial-luxury-bot") ||
        el.closest("#nil-unit-monitor") ||
        el.closest("nav, aside, [role='navigation']") ||
        !visible(el)
      ) {
        return false;
      }
      if (el.disabled || el.getAttribute("aria-disabled") === "true") return false;
      const raw = (el.innerText || el.value || "").trim();
      const lbl = norm(raw);
      if (!lbl || lbl.length > maxLength) return false;
      if (!izinkanYakin && lbl.startsWith("yakin")) return false;
      if (/\b(belum perlu servis|semua komponen baik)\b/.test(lbl)) return false;
      return matcherFn(lbl, el);
    });

    if (!semua.length) return null;

    const tombolAsli = semua.filter((el) =>
      el.matches("button,[role='button'],input[type='button'],input[type='submit']")
    );
    const interaktif = tombolAsli.length
      ? tombolAsli
      : semua.filter((el) => {
          if (el.matches("a,[onclick]")) return true;
          try {
            return getComputedStyle(el).cursor === "pointer";
          } catch (_) {
            return false;
          }
        });

    const pool = interaktif.length ? interaktif : semua;
    const terdalam = pool.filter(
      (el) => !pool.some((anak) => anak !== el && el.contains(anak))
    );
    const kandidat = terdalam[0] || pool[0];
    return temukanTargetInteraktif(kandidat);
  }

  function cariDariRootAtauDokumen(matcherFn, options = {}) {
    const root = ambilRootAksiServis();
    const roots = root === document ? [document] : [root, document];
    for (const scope of roots) {
      const found = cariKartuAtauTombolServis(scope, matcherFn, options);
      if (found) return found;
    }
    return null;
  }

  function cariTombolServisRingan() {
    return cariDariRootAtauDokumen(
      (lbl) =>
        !lbl.includes("selesaikan") &&
        !lbl.includes("percepat") &&
        !lbl.includes("servis bodi") &&
        !lbl.includes("servis body") &&
        !lbl.includes("servis berat") &&
        !lbl.includes("perawatan berat") &&
        /\b(servis\s*ringan|perawatan\s*ringan|perbaikan\s*ringan|perbaiki\s*ringan)\b/.test(lbl)
    );
  }

  function cariTombolServisBerat() {
    return cariDariRootAtauDokumen(
      (lbl) =>
        !lbl.includes("selesaikan") &&
        !lbl.includes("percepat") &&
        !lbl.includes("servis bodi") &&
        !lbl.includes("servis body") &&
        !lbl.includes("servis ringan") &&
        !lbl.includes("perawatan ringan") &&
        /\b(servis\s*berat|perawatan\s*berat|perbaikan\s*berat|perbaiki\s*berat)\b/.test(lbl)
    );
  }

  function cariTombolDiDalamKartuBodi() {
    const root = ambilRootAksiServis();
    const scopes = root === document ? [document] : [root, document];
    const bodiKeywordRegex = /\b(servis\s*bodi|servis\s*body|bodi|body|cat|interior\s*&\s*kursi|interior\s+dan\s+kursi|interior|kursi|kabin)\b/;
    const aksiRegex = /\b(servis|perbaiki|perbaikan|perawatan|mulai|kerjakan|pilih|eksekusi|bengkel)\b/;

    for (const scope of scopes) {
      const semuaBtn = [...scope.querySelectorAll("button,[role='button'],input[type='button'],input[type='submit'],a")].filter((btn) => {
        if (
          btn.closest("#nafa-imperial-luxury-bot") ||
          btn.closest("#nil-unit-monitor") ||
          btn.closest("nav, aside, [role='navigation']") ||
          !visible(btn) ||
          btn.disabled ||
          btn.getAttribute("aria-disabled") === "true"
        ) {
          return false;
        }
        const lbl = norm(btn.innerText || btn.value || "");
        if (!lbl || lbl.length > 140) return false;
        if (/\b(selesaikan|percepat|scan ulang|scan diagnosis|tutup|close|batal|detail|jalan)\b/.test(lbl)) return false;
        return aksiRegex.test(lbl);
      });

      for (const btn of semuaBtn) {
        const btnLbl = norm(btn.innerText || btn.value || "");
        if (bodiKeywordRegex.test(btnLbl)) {
          return temukanTargetInteraktif(btn);
        }

        let anc = btn.parentElement;
        for (let i = 0; i < 6 && anc && anc !== scope; i++, anc = anc.parentElement) {
          if (anc.closest("#nafa-imperial-luxury-bot") || anc.closest("#nil-unit-monitor")) break;
          const cardTxt = norm(anc.innerText || "");
          if (!cardTxt || cardTxt.length > 520) continue;
          if (/\b(servis\s*ringan|servis\s*berat|mesin|transmisi|rem|suspensi)\b/.test(cardTxt)) break;
          if (bodiKeywordRegex.test(cardTxt)) {
            return temukanTargetInteraktif(btn);
          }
        }
      }
    }
    return null;
  }

  function cariTombolServisBodi() {
    const dariKartu = cariTombolDiDalamKartuBodi();
    if (dariKartu) return dariKartu;

    return cariDariRootAtauDokumen((lbl) => {
      if (lbl.includes("selesaikan") || lbl.includes("percepat") || lbl.includes("scan ulang")) return false;
      return (
        /\bservis\s*bodi\b/.test(lbl) ||
        /\bperbaiki\s*bodi\b/.test(lbl) ||
        /\bperbaikan\s*bodi\b/.test(lbl) ||
        /\bperawatan\s*bodi\b/.test(lbl) ||
        /\bservis\s*body\b/.test(lbl) ||
        /\bperbaiki\s*body\b/.test(lbl) ||
        /\bperbaikan\s*body\b/.test(lbl) ||
        /\bservis\s*interior\b/.test(lbl) ||
        /\bperbaiki\s*interior\b/.test(lbl) ||
        /\bperawatan\s*interior\b/.test(lbl) ||
        /\bservis\s*kursi\b/.test(lbl) ||
        /\bperbaiki\s*kursi\b/.test(lbl)
      );
    });
  }

  function cariTombolScanUlang() {
    const semuaElemen = [...document.querySelectorAll("button,[role='button'],a,div,span,p,label")].filter(
      (b) =>
        !b.closest("#nafa-imperial-luxury-bot") &&
        !b.closest("#nil-unit-monitor") &&
        !b.closest("nav, aside, [role='navigation']") &&
        visible(b) &&
        !(b.disabled || b.getAttribute("aria-disabled") === "true")
    );
    const cocok = semuaElemen.filter((el) => {
      const lbl = norm(el.innerText);
      if (!lbl || lbl.length > 90) return false;
      return lbl.includes("scan ulang") || lbl.includes("scan diagnosis");
    });
    if (!cocok.length) return null;
    const terdalam = cocok.filter((el) => !cocok.some((anak) => anak !== el && el.contains(anak)));
    return temukanTargetInteraktif(terdalam[0] || cocok[0]);
  }

  function sedangLoadingScanDiLayar() {
    const txt = norm(document.body?.innerText || "");
    if (
      txt.includes("sedang memindai") ||
      txt.includes("memindai...") ||
      txt.includes("scanning...") ||
      txt.includes("menyiapkan hasil scan") ||
      txt.includes("mendiagnosis")
    ) {
      return true;
    }
    const spinners = [...document.querySelectorAll("[class*='spin'],[class*='loader'],[class*='loading'],[aria-busy='true']")].filter(
      (el) => !el.closest("#nafa-imperial-luxury-bot") && !el.closest("#nil-unit-monitor") && visible(el)
    );
    return spinners.length > 0;
  }

  function hasilScanUlangSudahSiapDiLayar() {
    if (sedangLoadingScanDiLayar()) return false;
    if (hasilScanMenyatakanBaikDanBelumPerluServis(document)) return true;
    if (cariTombolServisBodi() || cariTombolSelesaikanServis()) return true;
    const cekAngka = bodiDiBawah10Persen(document);
    if (cekAngka.persenBodi !== null || cekAngka.persenInterior !== null) return true;
    const txt = norm(document.body?.innerText || "");
    return txt.includes("hasil scan") || txt.includes("servis yang disarankan");
  }

  async function tungguHasilScanUlangSelesai(name = "", maxWaitMs = 25000) {
    const start = Date.now();
    let lastTick = 0;
    let sempatMulai = false;
    let loadingTerakhir = 0;

    await sleep(1100);

    while (Date.now() - start < maxWaitMs) {
      visibleCache = null;

      const sedangLoading = sedangLoadingScanDiLayar();
      const elapsed = Date.now() - start;

      if (sedangLoading) {
        sempatMulai = true;
        loadingTerakhir = Date.now();
      }

      const selesaiSetelahLoading =
        sempatMulai &&
        !sedangLoading &&
        Date.now() - loadingTerakhir >= 1400;

      const selesaiTanpaSpinner =
        !sempatMulai &&
        elapsed >= 5500 &&
        !sedangLoading &&
        hasilScanUlangSudahSiapDiLayar();

      if (selesaiSetelahLoading || selesaiTanpaSpinner) {
        await sleep(900);
        visibleCache = null;
        return true;
      }

      if (Date.now() - lastTick >= 1800) {
        const sisaDetik = Math.max(1, Math.ceil((maxWaitMs - elapsed) / 1000));
        message(
          name
            ? `Scan ulang ${name} masih jalan (${sisaDetik}d)...`
            : `Scan ulang masih jalan (${sisaDetik}d)...`
        );
        lastTick = Date.now();
      }
      await sleep(550);
    }

    visibleCache = null;
    return true;
  }

  async function evaluasiDanEksekusiBodiDiTempat(name = "", cekAngkaAwal = null) {
    const batasBodi = getBatasBodi();
    if (!cfg.autoServisBodi10) return { diservis: false, infoText: "servis bodi mati", detailTertutup: false };
    await sleep(600);
    visibleCache = null;

    if (hasilScanMenyatakanBaikDanBelumPerluServis(document)) {
      return { diservis: false, infoText: "hasil scan baik", detailTertutup: false };
    }

    let cekAngka = bodiDiBawah10Persen(document);
    if (cekAngka.avgBodi === null && cekAngkaAwal && cekAngkaAwal.avgBodi !== null) {
      cekAngka = cekAngkaAwal;
    }

    if (name && cekAngka.avgBodi !== null) {
      simpanCacheScanBodi(name, cekAngka);
    }

    let btnBodi = cariTombolServisBodi();
    for (let coba = 0; coba < 4 && !btnBodi; coba++) {
      await scrollKeAreaServisHasilScan();
      await sleep(550);
      visibleCache = null;
      const fresh = bodiDiBawah10Persen(document);
      if (fresh.avgBodi !== null) {
        cekAngka = fresh;
        if (name) simpanCacheScanBodi(name, cekAngka);
      }
      btnBodi = cariTombolServisBodi();
    }

    const infoAvg = cekAngka.avgBodi !== null ? `avg ${Math.round(cekAngka.avgBodi)}%` : "avg ?";

    if (cekAngka.semuaAngkaCukupAman || (cekAngka.avgBodi !== null && !cekAngka.layakServisBodi)) {
      return { diservis: false, infoText: `bodi aman (${infoAvg} > ${batasBodi}%)`, detailTertutup: false };
    }

    if (!btnBodi) {
      return { diservis: false, infoText: `bodi ${infoAvg} (tombol bodi tidak muncul)`, detailTertutup: false };
    }

    const judulKartu = (btnBodi.innerText || "Servis Bodi").replace(/\s+/g, " ").trim().slice(0, 48);
    picuKlikElemen(btnBodi);
    message(
      name
        ? `Bodi ${infoAvg} <=${batasBodi}% (${cekAngka.persenBodi ?? "?"}% / ${cekAngka.persenInterior ?? "?"}%): kerjakan ${judulKartu} ${name}`
        : `Bodi ${infoAvg} <=${batasBodi}%: kerjakan ${judulKartu}`
    );
    await sleep(800);
    await selesaikanServisLangsungDiTempat(judulKartu);

    await sleep(450);
    await selesaikanServisLangsungDiTempat(`${judulKartu} (lanjutan)`);

    if (name) {
      const key = norm(name);
      mapProsesServisBodiUnit[key] = Date.now();
      hapusCacheScanBodi(name);
    }
    return { diservis: true, infoText: `servis bodi ${infoAvg} selesai`, detailTertutup: false };
  }

  async function scanUlangDiTempatLaluCekBodiDiBawah10(name = "", cekAngkaAwal = null) {
    if (!cfg.autoServisBodi10) return { diservis: false, detailTertutup: false };
    sedangProsesScanUlangDanBodi = true;
    try {
      visibleCache = null;

      if (hasilScanMenyatakanBaikDanBelumPerluServis(document)) {
        if (name) {
          tandaiSudahDicekTanpaServis(name);
          tandaiSiapJalanLangsung(name);
        }
        message(`${name || "Unit"}: hasil scan baik -> siap jalan`);
        return { diservis: false, detailTertutup: false };
      }

      let btnScanUlang = cariTombolScanUlang();
      for (let coba = 0; coba < 4 && !btnScanUlang; coba++) {
        await sleep(650);
        visibleCache = null;
        btnScanUlang = cariTombolScanUlang();
      }

      if (btnScanUlang) {
        const lblScan = (btnScanUlang.innerText || "Scan ulang").replace(/\s+/g, " ").trim().slice(0, 32);
        picuKlikElemen(btnScanUlang);
        message(name ? `Klik [${lblScan}] ${name} buat cek bodi...` : `Klik [${lblScan}] buat cek bodi...`);

        await tungguHasilScanUlangSelesai(name, 25000);
        await scrollKeAreaServisHasilScan();
        await sleep(600);
      } else {
        await tungguHasilScanUlangSelesai(name, 12000);
        await scrollKeAreaServisHasilScan();
        await sleep(450);
      }

      visibleCache = null;

      const resBodi = await evaluasiDanEksekusiBodiDiTempat(name, cekAngkaAwal);
      if (resBodi.diservis) {
        if (name) {
          const key = norm(name);
          const now = Date.now();
          mapProsesServisBodiUnit[key] = now;
          mapProsesServisUnit[key] = now - (cooldownTidakAdaServisMs - cooldownServisUnitMs);
          bersihkanHakServisLanjutan(name);
          bersihkanCekTanpaServis(name);
          tahanJalanSetelahServis(name, 15000);
          tandaiSiapJalanLangsung(name);
        }
        return { diservis: true, detailTertutup: false };
      }

      if (resBodi.infoText) {
        message(`${name || "Unit"}: ${resBodi.infoText}`);
      }
      return { diservis: false, detailTertutup: false };
    } finally {
      sedangProsesScanUlangDanBodi = false;
    }
  }

  function hasilScanSudahMunculDiLayar() {
    if (sedangLoadingScanDiLayar()) return false;
    if (hasilScanMenyatakanBaikDanBelumPerluServis(document)) return true;
    const txt = norm(document.body?.innerText || "");
    if (
      txt.includes("hasil scan") ||
      txt.includes("servis yang disarankan") ||
      txt.includes("rekomendasi") ||
      txt.includes("scan ulang")
    ) {
      return true;
    }
    const aksi = cariTombolAksiPerawatan();
    return Boolean(aksi.btnServisRingan || aksi.btnServisBerat || aksi.btnServisUmum || cariTombolServisBodi() || cariTombolSelesaikanServis());
  }

  async function tungguHasilScanMuncul(maxWaitMs = 15000, teksSebelumScan = "") {
    const start = Date.now();
    let sempatLoading = false;

    while (Date.now() - start < maxWaitMs) {
      visibleCache = null;

      if (sedangLoadingScanDiLayar()) {
        sempatLoading = true;
        await sleep(450);
        continue;
      }

      const teksSekarang = norm(document.body?.innerText || "");
      const hasilAda = hasilScanSudahMunculDiLayar();
      const hasilBerubah = teksSekarang !== teksSebelumScan;

      if (hasilAda && (sempatLoading || hasilBerubah)) {
        await sleep(500);
        visibleCache = null;

        if (!sedangLoadingScanDiLayar() && hasilScanSudahMunculDiLayar()) {
          return true;
        }
      }

      await sleep(450);
    }

    return false;
  }

  async function klikTombolScanDiagnosisJikaAda(name = "") {
    visibleCache = null;

    const btnScan = cariTombolScanDiagnosisLangsung();
    if (!btnScan) {
      message(name ? `SCAN TIDAK KETEMU di ${name}` : "SCAN TIDAK KETEMU");
      return { diklik: false, hasilMuncul: false };
    }

    const teksSebelumScan = norm(document.body?.innerText || "");
    const tag = (btnScan.tagName || "el").toLowerCase();
    const lblScan = (btnScan.innerText || "Scan diagnosis bus")
      .replace(/\s+/g, " ")
      .trim()
      .slice(0, 32);

    picuKlikElemen(btnScan);
    message(
      name
        ? `Klik [${lblScan} <${tag}>] ${name}, nunggu hasil...`
        : `Klik [${lblScan} <${tag}>], nunggu hasil...`
    );

    const hasilMuncul = await tungguHasilScanMuncul(15000, teksSebelumScan);
    if (hasilMuncul) {
      await scrollKeAreaServisHasilScan();
    } else {
      message(
        name
          ? `Scan ${name}: hasil scan belum terkonfirmasi`
          : "Scan: hasil scan belum terkonfirmasi"
      );
    }

    visibleCache = null;
    return { diklik: true, hasilMuncul };
  }

  function tentukanGrupDariNamaUnit(label) {
    const clean = (label || "").replace(/[–—−‐‑‒-]/g, "-").replace(/\s+/g, " ").trim();
    const dashMatch = clean.match(/^(.+?)-(\d+)$/);
    if (dashMatch && dashMatch[1].trim()) return dashMatch[1].trim().toUpperCase();
    const kodeMatch = clean.match(/\b(HDD|HDDS|MHD|SHD|HC|ND|HD|DD|DDB|DDS|EV|MINI|AIR)\s*0*\d+\b/i);
    if (kodeMatch) return kodeMatch[1].toUpperCase();
    return "";
  }

  function discoverBusGroups(cachedCandidates = null) {
    const found = new Map();
    const busDashPattern = /^(.+?)[–—−‐‑‒-](\d+)$/;
    const kodeUnitPattern = /\b(?:HDD|HDDS|MHD|SHD|HC|ND|HD|DD|DDB|DDS|EV|MINI|AIR)\s*0*\d+\b/i;

    const labels = (cachedCandidates || ambilKandidatLabelUnit()).filter((el) => {
      const value = (el.textContent || "").replace(/\s+/g, " ").trim();
      return busDashPattern.test(value) || kodeUnitPattern.test(value);
    });

    for (const el of labels) {
      const busName = (el.textContent || "").replace(/\s+/g, " ").trim();
      const group = tentukanGrupDariNamaUnit(busName);
      if (!group) continue;
      if (!found.has(group)) found.set(group, new Set());
      found.get(group).add(busName);
    }

    if (found.size) {
      const old = new Set(selectedGroups);
      const changed =
        [...found.keys()].join("|") !== [...discoveredGroups.keys()].join("|") ||
        [...found].some(
          ([g, buses]) => [...buses].sort().join("|") !== [...(discoveredGroups.get(g) || [])].sort().join("|")
        );
      discoveredGroups = found;
      if (!groupsInitialized) {
        selectedGroups = new Set(found.has("ELECTRIC") ? ["ELECTRIC"] : [...found.keys()].slice(0, 1));
        groupsInitialized = true;
        saveGroups();
      } else {
        selectedGroups = new Set([...old].filter((g) => found.has(g)));
      }
      if (changed) renderGroups();
    }
    return found;
  }

  function renderGroups() {
    const host = $("#nil-groups");
    if (!host) return;
    host.innerHTML = "";
    if (!discoveredGroups.size) {
      host.textContent = "Belum ada nama armada yang terbaca";
      return;
    }
    for (const [group, buses] of discoveredGroups.entries()) {
      const label = document.createElement("label");
      label.className = "group";
      const input = document.createElement("input");
      input.type = "checkbox";
      input.checked = selectedGroups.has(group);
      input.addEventListener("change", () => {
        if (input.checked) selectedGroups.add(group);
        else selectedGroups.delete(group);
        saveGroups();
        busStates.clear();
        render(true);
      });
      const text = document.createElement("span");
      text.textContent = `${group} (${buses.size})`;
      label.append(input, text);
      host.appendChild(label);
    }
  }

  function pilihKandidatTombolPendek(elements, predikat, izinkanTandaTanya = false, maxLen = 95) {
    const cocok = elements.filter((el) => {
      const raw = (el.innerText || el.value || "").trim();
      if (!raw || raw.length > maxLen) return false;
      if (!izinkanTandaTanya && raw.includes("?")) return false;
      const lbl = norm(raw);
      if (!lbl) return false;
      if (!izinkanTandaTanya && /\b(apakah|ingin|akan|biaya|tarif|estimasi)\b/.test(lbl)) return false;
      return predikat(lbl, el);
    });
    if (!cocok.length) return null;

    const tombolAsli = cocok.filter((el) =>
      el.matches("button,[role='button'],input[type='button'],input[type='submit']")
    );
    const interaktif = tombolAsli.length
      ? tombolAsli
      : cocok.filter((el) => {
          if (el.matches("a,[onclick]")) return true;
          try {
            return getComputedStyle(el).cursor === "pointer";
          } catch (_) {
            return false;
          }
        });

    const pool = interaktif.length ? interaktif : cocok;
    const terdalam = pool.filter(
      (el) => !pool.some((anak) => anak !== el && el.contains(anak))
    );
    return terdalam[0] || pool[0];
  }

  function cariTombolScanDiagnosisLangsung() {
    const semuaElemen = [...document.querySelectorAll("button,[role='button'],a,div,span,p,label")].filter(
      (b) =>
        !b.closest("#nafa-imperial-luxury-bot") &&
        !b.closest("#nil-unit-monitor") &&
        !b.closest("nav, aside, [role='navigation']") &&
        visible(b) &&
        !(b.disabled || b.getAttribute("aria-disabled") === "true")
    );

    const cocok = semuaElemen.filter((el) => {
      const lbl = norm(el.innerText);
      if (!lbl || lbl.length > 90) return false;
      if (lbl.includes("scan ulang") || lbl.includes("hasil scan")) return false;
      return (
        lbl.includes("scan diagnosis bus") ||
        lbl.includes("scan diagnosis") ||
        lbl.includes("diagnosis bus") ||
        lbl === "scan" ||
        lbl.startsWith("scan ")
      );
    });

    if (!cocok.length) return null;
    const terdalam = cocok.filter((el) => !cocok.some((anak) => anak !== el && el.contains(anak)));
    const terbaik = terdalam[0] || cocok[0];
    return temukanTargetInteraktif(terbaik);
  }

  function cariTombolAksiPerawatan() {
    if (hasilScanMenyatakanBaikDanBelumPerluServis(document)) {
      return { btnScan: null, btnServisRingan: null, btnServisBerat: null, btnServisUmum: null };
    }
    const btnScan = cariTombolScanDiagnosisLangsung();
    const btnServisRingan = cariTombolServisRingan();
    const btnServisBerat = cariTombolServisBerat();
    const btnServisUmum = cariDariRootAtauDokumen(
      (lbl) =>
        !lbl.includes("selesaikan") &&
        !lbl.includes("percepat") &&
        !lbl.includes("servis bodi") &&
        !lbl.includes("servis body") &&
        !lbl.includes("scan diagnosis") &&
        !lbl.includes("scan ulang") &&
        bukanServisBodi(lbl) &&
        (/\b(servis\s*umum|servis|perbaikan|perbaiki|bengkel)\b/.test(lbl))
    );

    return { btnScan, btnServisRingan, btnServisBerat, btnServisUmum };
  }

  async function tungguTombolScanDiagnosisMuncul(name = "", maxWaitMs = 20000) {
    const start = Date.now();
    let lastTick = 0;

    while (Date.now() - start < maxWaitMs) {
      visibleCache = null;

      if (cariTombolScanDiagnosisLangsung()) {
        return true;
      }

      if (Date.now() - lastTick >= 1800) {
        const sisaDetik = Math.max(1, Math.ceil((maxWaitMs - (Date.now() - start)) / 1000));
        message(
          name
            ? `Nunggu Scan diagnosis bus ${name} (${sisaDetik}d)...`
            : `Nunggu Scan diagnosis bus (${sisaDetik}d)...`
        );
        lastTick = Date.now();
      }

      await sleep(500);
    }

    return false;
  }

  function cariTombolPercepatanServis() {
    return cariDariRootAtauDokumen(
      (lbl) => {
        if (/\b(nunggu|menunggu|batal|tidak|gak|nggak)\b/.test(lbl)) return false;
        return (
          /\bpercepat\b/.test(lbl) ||
          lbl.includes("percepatan") ||
          lbl.includes("selesaikan cepat") ||
          lbl.includes("selesaikan instan") ||
          lbl.includes("selesai instan") ||
          lbl.includes("bayar percepat")
        );
      },
      { izinkanYakin: false, maxLen: 240 }
    );
  }

  function cariTombolSelesaikanServis() {
    const btnPercepat = cariTombolPercepatanServis();
    if (btnPercepat) return btnPercepat;

    return cariDariRootAtauDokumen(
      (lbl) => {
        if (/\b(nunggu|menunggu|lain|belum|batal)\b/.test(lbl)) return false;
        return (
          lbl.includes("selesaikan sekarang") ||
          lbl.includes("selesaikan servis") ||
          lbl.includes("selesai servis") ||
          lbl.includes("selesai sekarang") ||
          lbl === "selesaikan" ||
          lbl === "selesai" ||
          lbl.includes("bayar servis")
        );
      },
      { izinkanYakin: false, maxLen: 200 }
    );
  }

  function cariTombolYakinLangsung() {
    visibleCache = null;
    const semuaEl = [...document.querySelectorAll("button,[role='button'],input[type='button'],input[type='submit'],a,div,span,p")].filter((el) => {
      if (el.closest("#nafa-imperial-luxury-bot") || el.closest("#nil-unit-monitor") || el.closest("nav, aside, [role='navigation']")) return false;
      if (el.disabled || el.getAttribute("aria-disabled") === "true") return false;
      const raw = (el.innerText || el.textContent || el.value || "").trim();
      if (!raw || raw.length > 48) return false;
      const low = norm(raw);
      return (
        low === "yakin?" ||
        low === "yakin" ||
        low === "ya, yakin" ||
        low === "oke, yakin" ||
        low === "yakin!"
      );
    });

    if (!semuaEl.length) return null;

    const kelihatan = semuaEl.filter(visible);
    const pool = kelihatan.length ? kelihatan : semuaEl;
    const terdalam = pool.filter((el) => !pool.some((anak) => anak !== el && el.contains(anak)));
    const target = terdalam[0] || pool[0];
    return temukanTargetInteraktif(target);
  }

  function cariTombolKonfirmasiYakin() {
    const yakinPasti = cariTombolYakinLangsung();
    if (yakinPasti) return yakinPasti;

    const semuaBtn = [...document.querySelectorAll("button,[role='button'],input[type='button'],input[type='submit'],a,div,span,p")].filter(
      (b) =>
        !b.closest("#nafa-imperial-luxury-bot") &&
        !b.closest("#nil-unit-monitor") &&
        !b.closest("nav, aside, [role='navigation']") &&
        visible(b) &&
        !(b.disabled || b.getAttribute("aria-disabled") === "true")
    );

    const yakinPersisAtauServis = pilihKandidatTombolPendek(
      semuaBtn,
      (lbl) => {
        if (/\b(nunggu|menunggu|batal|tidak|gak|nggak)\b/.test(lbl)) return false;
        if (lbl === "yakin" || lbl === "yakin?" || lbl === "ya, yakin" || lbl === "oke, yakin") return true;
        return (
          (lbl.includes("yakin") || lbl.startsWith("ya ") || lbl.startsWith("oke ")) &&
          (/\b(percepat|percepatan|servis\s*ringan|servis\s*berat|servis\s*umum|servis|perawatan|selesaikan|selesai)\b/.test(lbl) || lbl.endsWith("yakin"))
        );
      },
      true,
      120
    );
    if (yakinPersisAtauServis) return yakinPersisAtauServis;

    return pilihKandidatTombolPendek(
      semuaBtn,
      (lbl) => {
        if (/\b(nunggu|menunggu|batal|tidak|gak|nggak)\b/.test(lbl)) return false;
        return (
          lbl === "yakin" ||
          lbl === "yakin?" ||
          lbl === "ya" ||
          lbl === "iya" ||
          lbl === "ok" ||
          lbl === "oke" ||
          lbl === "lanjut" ||
          lbl === "konfirmasi" ||
          lbl === "ya, yakin" ||
          lbl === "oke, yakin" ||
          lbl === "yakin!" ||
          lbl.endsWith(" yakin") ||
          lbl.includes("konfirmasi") ||
          lbl.includes("lanjutkan")
        );
      },
      true,
      120
    );
  }

  async function tungguDanKlikTombol(pencariFn, labelTunggu, labelKlik, maxWaitMs = 8000) {
    const start = Date.now();
    let lastTick = 0;
    while (Date.now() - start < maxWaitMs) {
      visibleCache = null;
      const btn = pencariFn();
      if (btn) {
        const teksBtn = (btn.innerText || btn.value || "").replace(/\s+/g, " ").trim().slice(0, 48);
        picuKlikElemen(btn);
        visibleCache = null;
        message(`${labelKlik} [${teksBtn}]`);
        await sleep(550);
        return true;
      }
      if (labelTunggu && Date.now() - lastTick >= 1200) {
        message(labelTunggu);
        lastTick = Date.now();
      }
      await sleep(450);
    }
    return false;
  }

  async function selesaikanServisLangsungDiTempat(labelAksi = "Servis") {
    visibleCache = null;
    await sleep(450);
    await scrollKeAreaServisHasilScan();

    let adaAksi = false;
    let jumlahKonfirmasiTerklik = 0;

    for (let putaran = 0; putaran < 16; putaran++) {
      visibleCache = null;
      const btnYakin = cariTombolKonfirmasiYakin();
      const btnPercepat = cariTombolPercepatanServis();
      const btnSelesai = cariTombolSelesaikanServis();

      if (btnYakin) {
        jumlahKonfirmasiTerklik++;
        const teksYakin = (btnYakin.innerText || btnYakin.textContent || btnYakin.value || "Yakin?").replace(/\s+/g, " ").trim().slice(0, 48);
        picuKlikElemen(btnYakin);
        if (typeof btnYakin.click === "function") {
          try { btnYakin.click(); } catch (_) {}
        }
        visibleCache = null;
        message(`${labelAksi}: pencet #${jumlahKonfirmasiTerklik} [${teksYakin}]`);
        adaAksi = true;
        await sleep(650);
        continue;
      }

      if (btnPercepat) {
        jumlahKonfirmasiTerklik++;
        const teksPercepat = (btnPercepat.innerText || btnPercepat.value || "Percepat").replace(/\s+/g, " ").trim().slice(0, 48);
        picuKlikElemen(btnPercepat);
        visibleCache = null;
        message(`${labelAksi}: percepat #${jumlahKonfirmasiTerklik} [${teksPercepat}]`);
        adaAksi = true;
        await sleep(550);
        const btnKonfirmasiSetelahPercepat = cariTombolKonfirmasiYakin();
        if (btnKonfirmasiSetelahPercepat) {
          jumlahKonfirmasiTerklik++;
          const teksKonf = (btnKonfirmasiSetelahPercepat.innerText || btnKonfirmasiSetelahPercepat.value || "Yakin?").replace(/\s+/g, " ").trim().slice(0, 48);
          picuKlikElemen(btnKonfirmasiSetelahPercepat);
          if (typeof btnKonfirmasiSetelahPercepat.click === "function") {
            try { btnKonfirmasiSetelahPercepat.click(); } catch (_) {}
          }
          visibleCache = null;
          message(`${labelAksi}: konfirmasi percepatan #${jumlahKonfirmasiTerklik} [${teksKonf}]`);
          await sleep(650);
        }
        continue;
      }

      if (btnSelesai) {
        jumlahKonfirmasiTerklik++;
        const teksSelesai = (btnSelesai.innerText || btnSelesai.value || "Selesaikan sekarang").replace(/\s+/g, " ").trim().slice(0, 48);
        picuKlikElemen(btnSelesai);
        visibleCache = null;
        message(`${labelAksi}: pencet #${jumlahKonfirmasiTerklik} [${teksSelesai}]`);
        adaAksi = true;
        await sleep(650);
        continue;
      }

      await scrollKeAreaServisHasilScan();
      const ketemuKonfirmasiLanjutan = await tungguDanKlikTombol(
        () => cariTombolKonfirmasiYakin() || cariTombolPercepatanServis() || cariTombolSelesaikanServis(),
        `${labelAksi}: nunggu percepatan/konfirmasi #${jumlahKonfirmasiTerklik + 1}...`,
        `${labelAksi}: pencet #${jumlahKonfirmasiTerklik + 1}`,
        4200
      );
      if (ketemuKonfirmasiLanjutan) {
        jumlahKonfirmasiTerklik++;
        adaAksi = true;
        continue;
      }

      break;
    }

    return adaAksi;
  }

  function ekstrakBadgeAngkaDariElemen(el) {
    if (!el) return 0;
    const badgeEls = [...el.querySelectorAll("span,div,b,strong,i,sup")].filter((c) => {
      if (!visible(c)) return false;
      const t = (c.innerText || "").trim();
      if (!/^\d{1,3}$/.test(t)) return false;
      const val = Number(t);
      return val >= 1 && val <= 200;
    });
    if (badgeEls.length) {
      return Math.max(...badgeEls.map((c) => Number((c.innerText || "").trim())));
    }

    const raw = norm(el.innerText);
    const m = raw.match(/(?:insiden\s*&\s*mogok|insiden|mogok|kecelakaan)\s*(\d{1,3})\b/);
    return m ? Number(m[1]) : 0;
  }

  function cariMenuInsidenDanMogokDenganNotif() {
    const candidates = [...document.querySelectorAll("a,button,[role='button'],[role='menuitem'],li,div")].filter((el) => {
      if (el.closest("#nafa-imperial-luxury-bot") || el.closest("#nil-unit-monitor") || !visible(el)) return false;
      const raw = (el.innerText || "").trim();
      if (!raw || raw.length > 90) return false;
      const txt = norm(raw);
      return /\b(insiden\s*&\s*mogok|insiden dan mogok|insiden|mogok)\b/.test(txt);
    });

    const tersempit = candidates.filter((el) => !candidates.some((anak) => anak !== el && el.contains(anak)));
    for (const el of tersempit) {
      const jumlahNotif = ekstrakBadgeAngkaDariElemen(el);
      if (jumlahNotif > 0) {
        const clickable = el.matches("a,button,[role='button'],[role='menuitem']")
          ? el
          : (el.closest("a,button,[role='button'],[role='menuitem']") || el.querySelector("a,button,[role='button']") || el);
        return { el: clickable, jumlahNotif };
      }
    }
    return null;
  }

  function adaModalInsidenMogokTerbuka() {
    const txt = norm(document.body?.innerText || "");
    return (
      txt.includes("bus mogok di jalan") ||
      txt.includes("insiden darurat di jalan raya") ||
      txt.includes("pilih keputusan operasional")
    );
  }

  function tombolTidakTersediaAtauSedangJalan(btn, containerText) {
    const lbl = norm(btn.innerText);
    const parentText = norm(btn.parentElement?.innerText || "");
    const combined = `${lbl} ${parentText} ${containerText}`;
    if (btn.disabled || btn.getAttribute("aria-disabled") === "true") return true;
    if (/\b(sedang jalan|sedang bertugas|tidak tersedia|kosong|sibuk|habis|on duty|in use)\b/.test(lbl)) return true;
    if (/\b(servis car|service car)\b/.test(lbl) && /\b(sedang jalan|tidak tersedia|habis|kosong)\b/.test(combined) && !/\bkirim\b/.test(lbl)) {
      return true;
    }
    return false;
  }

  function adalahOpsiMekanikDiTempat(lbl) {
    return (
      /\bmekanik\s+di\s+tempat\b/.test(lbl) ||
      /\blanjut\s+jalan\b/.test(lbl) ||
      /\bperbaiki\s+di\s+tempat\b/.test(lbl) ||
      /\bperbaiki\s+disini\b/.test(lbl) ||
      /\bperbaiki\s+di\s+sini\b/.test(lbl)
    );
  }

  function cariElemenKlikOpsiMekanik(rootScope = document) {
    const candidates = [...rootScope.querySelectorAll("button,[role='button'],a,div,li,section")].filter((el) => {
      if (
        el.closest("#nafa-imperial-luxury-bot") ||
        el.closest("#nil-unit-monitor") ||
        el.closest("nav, aside, [role='navigation']") ||
        !visible(el)
      ) {
        return false;
      }
      if (el.disabled || el.getAttribute("aria-disabled") === "true") return false;
      const raw = (el.innerText || "").trim();
      if (!raw || raw.length > 260) return false;
      const lbl = norm(raw);
      if (lbl.includes("derek") || lbl.includes("perjalanan batal")) return false;
      return adalahOpsiMekanikDiTempat(lbl);
    });

    const leafCandidates = candidates.filter(
      (el) => !candidates.some((anak) => anak !== el && el.contains(anak))
    );

    for (const el of leafCandidates) {
      const clickable = el.matches("button,[role='button'],a")
        ? el
        : el.closest("button,[role='button'],a") || el;
      if (clickable && !clickable.disabled && clickable.getAttribute("aria-disabled") !== "true") {
        return clickable;
      }
    }
    return null;
  }

  function cariElemenServisCarAktif(rootScope = document, scopeText = "") {
    const candidates = [...rootScope.querySelectorAll("button,[role='button'],a,div,li,section")].filter((el) => {
      if (
        el.closest("#nafa-imperial-luxury-bot") ||
        el.closest("#nil-unit-monitor") ||
        el.closest("nav, aside, [role='navigation']") ||
        !visible(el)
      ) {
        return false;
      }
      const raw = (el.innerText || "").trim();
      if (!raw || raw.length > 320) return false;
      const lbl = norm(raw);
      return /\b(kirim\s+servis\s+car|servis\s+car|service\s+car|panggil\s+servis\s+car)\b/.test(lbl);
    });

    const leafCandidates = candidates.filter(
      (el) => !candidates.some((anak) => anak !== el && el.contains(anak))
    );

    for (const el of leafCandidates) {
      const clickable = el.matches("button,[role='button'],a")
        ? el
        : el.closest("button,[role='button'],a") || el;
      if (!clickable) continue;
      if (!tombolTidakTersediaAtauSedangJalan(clickable, scopeText)) {
        return clickable;
      }
    }
    return null;
  }

  async function jalankanInstruksiLaluPilihServisCarAtauPerbaiki(rootScope = document) {
    const scopeText = norm(rootScope.innerText || "");

    const semuaBtn = [...rootScope.querySelectorAll("button,[role='button'],a")].filter(
      (b) =>
        !b.closest("#nafa-imperial-luxury-bot") &&
        !b.closest("#nil-unit-monitor") &&
        !b.closest("nav, aside, [role='navigation']") &&
        visible(b) &&
        !(b.disabled || b.getAttribute("aria-disabled") === "true")
    );

    const btnInstruksi = semuaBtn.find((b) => {
      const lbl = norm(b.innerText);
      return /\b(instruksi|beri instruksi|berikan instruksi|tangani|proses|tindak lanjuti|evakuasi)\b/.test(lbl);
    });

    if (btnInstruksi) {
      picuKlikElemen(btnInstruksi);
      message("Insiden & Mogok -> jalankan instruksi");
      await tungguDanKlikTombol(cariTombolKonfirmasiYakin, "", "Insiden -> pencet", 3500);
      await sleep(600);
    }

    const postInstrText = norm(rootScope.innerText || "");
    const btnServisCar = cariElemenServisCarAktif(rootScope, postInstrText);
    const btnMekanikLanjut = cariElemenKlikOpsiMekanik(rootScope);

    const servisCarSedangJalan = /\b(servis car|service car)\b/.test(postInstrText) &&
      /\b(sedang jalan|tidak tersedia|kosong|sibuk|habis)\b/.test(postInstrText);

    if (btnServisCar && !servisCarSedangJalan) {
      picuKlikElemen(btnServisCar);
      message("Insiden/mogok -> pilih Kirim Servis Car");
      await tungguDanKlikTombol(cariTombolKonfirmasiYakin, "", "Servis Car -> pencet", 3500);
      await sleep(650);

      if (adaModalInsidenMogokTerbuka()) {
        const postText = norm(rootScope.innerText || "");
        const btnMekanikLanjutan = cariElemenKlikOpsiMekanik(rootScope);
        if (btnMekanikLanjutan && /\b(sedang jalan|tidak tersedia|kosong|sibuk|habis|gagal)\b/.test(postText)) {
          picuKlikElemen(btnMekanikLanjutan);
          message("Servis Car jalan -> Mekanik di tempat & lanjut jalan");
          await tungguDanKlikTombol(cariTombolKonfirmasiYakin, "", "Mekanik -> pencet", 3500);
          await sleep(650);
        }
      }
      return true;
    }

    if (btnMekanikLanjut) {
      picuKlikElemen(btnMekanikLanjut);
      message("Insiden/mogok -> Mekanik di tempat & lanjut jalan");
      await tungguDanKlikTombol(cariTombolKonfirmasiYakin, "", "Mekanik -> pencet", 3500);
      await sleep(650);
      return true;
    }

    return Boolean(btnInstruksi);
  }

  async function tanganiNotifInsidenDanMogok() {
    if (!isBotEnabled()) return false;
    lepaskanLockJikaKadaluarsa();
    if (insidenBusy) return false;
    const notif = cariMenuInsidenDanMogokDenganNotif();
    const modalLangsung = adaModalInsidenMogokTerbuka();
    if (!notif && !modalLangsung) return false;

    insidenBusy = true;
    insidenStartedAt = Date.now();
    try {
      if (notif) {
        message(`Notif Insiden & Mogok (${notif.jumlahNotif}) -> buka menu`);
        picuKlikElemen(notif.el);
        await sleep(900);
      } else {
        message("Modal Insiden Mogok muncul -> tangani keputusan");
      }

      for (let putaran = 0; putaran < 4; putaran++) {
        const tertangani = await jalankanInstruksiLaluPilihServisCarAtauPerbaiki(document);
        if (!tertangani && !adaModalInsidenMogokTerbuka()) break;
        await sleep(450);
      }

      menuOpened = false;
      if (!adaModalInsidenMogokTerbuka() && cfg.autoOpenMenu) {
        await openMenu();
        await pastikanTabSemua();
      }
      return true;
    } finally {
      insidenBusy = false;
      insidenStartedAt = 0;
    }
  }

  function cariTombolSilangTutup() {
    const dialog = [...document.querySelectorAll("[role='dialog'], [aria-modal='true'], .modal")].reverse().find(visible);
    const scope = dialog || document;
    const semuaBtn = [...scope.querySelectorAll("button,[role='button'],a")].filter(
      (b) =>
        !b.closest("#nafa-imperial-luxury-bot") &&
        !b.closest("#nil-unit-monitor") &&
        !b.closest("nav, aside, [role='navigation']") &&
        visible(b) &&
        !(b.disabled || b.getAttribute("aria-disabled") === "true")
    );
    return semuaBtn.find((b) => {
      const lbl = norm(b.innerText);
      const aria = norm(b.getAttribute("aria-label"));
      const title = norm(b.getAttribute("title"));
      const cls = norm(typeof b.className === "string" ? b.className : "");
      return lbl === "×" || lbl === "✕" || lbl === "x" || lbl === "tutup" || lbl === "close" ||
        aria.includes("close") || aria.includes("tutup") || title.includes("close") || title.includes("tutup") ||
        cls.includes("close") || cls.includes("modal-close") || cls.includes("btn-close");
    }) || null;
  }

  async function tutupDanKembaliKeTabel(paksaTutup = false) {
    if (sedangProsesScanUlangDanBodi && !paksaTutup) return;
    visibleCache = null;
    poolCache = null;
    const btnSilang = cariTombolSilangTutup();
    if (btnSilang) {
      picuKlikElemen(btnSilang);
      await sleep(JEDA_SETELAH_TUTUP_DETAIL_MS);
    }
    await pastikanTabSemua();
    await sleep(350);
    visibleCache = null;
  }

  async function bukaUlangDetailUnitSetelahServisUmum(name) {
    if (!name) return false;

    message(`Tutup detail ${name} pasca servis umum, buka lagi...`);
    await tutupDanKembaliKeTabel(true);
    await sleep(650);
    visibleCache = null;

    const poolFresh = ambilKandidatLabelUnit(true);
    let infoFresh = cariBarisDanDetailServis(name, poolFresh);

    if (!infoFresh?.btnDetail) {
      await pastikanTabSemua();
      await sleep(450);
      visibleCache = null;
      infoFresh = cariBarisDanDetailServis(name, ambilKandidatLabelUnit(true));
    }

    if (!infoFresh?.btnDetail) {
      tahanJalanSetelahServis(name, 60000);
      message(`${name}: tombol Detail tidak ketemu -> keberangkatan DITAHAN`);
      return false;
    }

    await klikDetailSantai(
      infoFresh.btnDetail,
      `${name} (${infoFresh.persen ?? "?"}%)`,
      "Buka Ulang Pasca Umum"
    );

    const siapScan = await tungguTombolScanDiagnosisMuncul(name, 20000);
    if (!siapScan) {
      tahanJalanSetelahServis(name, 60000);
      message(`${name}: scan belum siap setelah buka ulang -> keberangkatan DITAHAN`);
      return false;
    }

    const resScan = await klikTombolScanDiagnosisJikaAda(name);
    if (!resScan.hasilMuncul) {
      tahanJalanSetelahServis(name, 60000);
      message(`${name}: hasil scan belum muncul -> keberangkatan DITAHAN`);
      return false;
    }

    await scrollKeAreaServisHasilScan();
    visibleCache = null;
    return true;
  }

  async function pulihkanJikaNyangkut() {
    message("Terdeteksi nyangkut di luar armada -> pemulihan");
    visibleCache = null;
    poolCache = null;
    const btnSilang = cariTombolSilangTutup();
    if (btnSilang) {
      picuKlikElemen(btnSilang);
      await sleep(450);
    }
    await pastikanTabSemua();
    discoverBusGroups(ambilKandidatLabelUnit(true));
    if (!discoveredGroups.size && cfg.autoOpenMenu) {
      menuOpened = false;
      await openMenu();
    }
    nyangkutCount = 0;
  }

  async function prosesSiklusServisTerpadu(senyap = true, cachedCandidates = null) {
    if (!isBotEnabled()) {
      if (!senyap) message("Bot sedang OFF; aktifkan BOT ON dulu");
      return false;
    }
    if (servisBusy) return false;
    const batasServis = getBatasServis();
    const batasBodi = getBatasBodi();
    const aktifServisUmum = Boolean(cfg.autoServis80);
    const aktifServisBodi = Boolean(cfg.autoServisBodi10);
    if (!aktifServisUmum && !aktifServisBodi) return false;

    const targets = selectedBusNames();
    if (!targets.length) {
      if (!senyap) message("Pilih grup armada dulu sebelum cek servis");
      return false;
    }

    servisBusy = true;
    try {
      if (await tanganiNotifInsidenDanMogok()) {
        return true;
      }

      const pool = cachedCandidates || ambilKandidatLabelUnit();
      const targetsTerurut = [...targets].sort((a, b) => {
        const tglA = lastDispatchByRoute.get(`__unit__:${norm(a)}`) || 0;
        const tglB = lastDispatchByRoute.get(`__unit__:${norm(b)}`) || 0;

        const belumJalanA = tglA === 0 ? 0 : 1;
        const belumJalanB = tglB === 0 ? 0 : 1;
        if (belumJalanA !== belumJalanB) {
          return belumJalanA - belumJalanB;
        }

        return tglA - tglB;
      });
      for (const name of targetsTerurut) {
        if (!isBotEnabled()) return false;
        if (sedangCooldownCekUlangTanpaServis(name)) continue;

        const cooldownKey = norm(name);
        const info = cariBarisDanDetailServis(name, pool);
        if (!info || info.statusText === "berjalan" || info.statusText === "servicing") continue;

        const cachedBodi = ambilCacheScanBodi(name);
        const bolehLanjutan = punyaHakServisLanjutan(name);
        const perluCekUmum =
          aktifServisUmum &&
          ((info.persen !== null && info.persen <= batasServis) || bolehLanjutan);

        const bodiSudahDiketahuiAman =
          Boolean(cachedBodi && cachedBodi.avgBodi !== null && !cachedBodi.layakServisBodi);

        const perluCekBodiSaja =
          !perluCekUmum &&
          aktifServisBodi &&
          !bodiSudahDiketahuiAman &&
          (info.persen === null || info.persen <= batasServis);

        if (!perluCekUmum && !perluCekBodiSaja) {
          bersihkanHakServisLanjutan(name);
          bersihkanCekTanpaServis(name);
          continue;
        }

        if (mapProsesServisUnit[cooldownKey] && Date.now() - mapProsesServisUnit[cooldownKey] < cooldownTidakAdaServisMs) {
          continue;
        }
        if (
          perluCekBodiSaja &&
          mapProsesServisBodiUnit[cooldownKey] &&
          Date.now() - mapProsesServisBodiUnit[cooldownKey] < cooldownServisBodiMs
        ) {
          continue;
        }

        await klikDetailSantai(info.btnDetail, `${name} (${info.persen ?? "?"}%)`, "Siklus Servis");
        const siapScan = await tungguTombolScanDiagnosisMuncul(name, 20000);

        if (await tanganiNotifInsidenDanMogok()) {
          await tutupDanKembaliKeTabel(true);
          return true;
        }

        if (!siapScan) {
          tahanJalanSetelahServis(name, 60000);
          await tutupDanKembaliKeTabel(true);
          message(`${name}: scan belum siap -> keberangkatan DITAHAN`);
          return true;
        }

        const resScan = await klikTombolScanDiagnosisJikaAda(name);
        if (!resScan.hasilMuncul) {
          tahanJalanSetelahServis(name, 60000);
          await tutupDanKembaliKeTabel(true);
          message(`${name}: hasil scan belum terkonfirmasi -> keberangkatan DITAHAN`);
          return true;
        }

        await scrollKeAreaServisHasilScan();
        visibleCache = null;

        const cekBodiPertama = bodiDiBawah10Persen(document);
        if (cekBodiPertama.avgBodi !== null) {
          simpanCacheScanBodi(name, cekBodiPertama);
        }

        if (hasilScanMenyatakanBaikDanBelumPerluServis(document)) {
          mapProsesServisUnit[cooldownKey] = Date.now();
          tandaiSudahDicekTanpaServis(name);
          bersihkanHakServisLanjutan(name);
          tandaiSiapJalanLangsung(name);
          await tutupDanKembaliKeTabel(true);
          message(`${name}: semua komponen baik (belum perlu servis) -> prioritas jalan`);
          return false;
        }

        let adaServisDikerjakan = false;
        let adaBodiDikerjakan = false;

        sedangProsesScanUlangDanBodi = true;
        try {
          const aksi = perluCekUmum ? cariTombolAksiPerawatan() : null;
          const targetServisPertama = aksi
            ? (aksi.btnServisRingan || aksi.btnServisBerat || aksi.btnServisUmum)
            : null;

          if (targetServisPertama) {
            const namaServis1 = (targetServisPertama.innerText || "Servis")
              .replace(/\s+/g, " ")
              .trim()
              .slice(0, 44);

            picuKlikElemen(targetServisPertama);
            visibleCache = null;
            message(`Servis #1 [${namaServis1}]: ${name}`);
            await sleep(700);
            await selesaikanServisLangsungDiTempat(namaServis1);
            adaServisDikerjakan = true;
            await sleep(800);
            visibleCache = null;

            const scanUlangPascaUmumBerhasil = await bukaUlangDetailUnitSetelahServisUmum(name);
            if (!scanUlangPascaUmumBerhasil) {
              await tutupDanKembaliKeTabel(true);
              message(`${name}: scan pasca servis umum gagal -> keberangkatan DITAHAN`);
              return true;
            }
          }

          if (adaServisDikerjakan || aktifServisBodi) {
            await scrollKeAreaServisHasilScan();
            visibleCache = null;
            const cekBodiSebelumScan = bodiDiBawah10Persen(document);
            const bodiJelasAman =
              !adaServisDikerjakan &&
              cekBodiSebelumScan.avgBodi !== null &&
              !cekBodiSebelumScan.layakServisBodi;

            if (!bodiJelasAman) {
              const resScanUlang = await scanUlangDiTempatLaluCekBodiDiBawah10(name, cekBodiSebelumScan);
              adaBodiDikerjakan = Boolean(resScanUlang?.diservis);

              if (!adaBodiDikerjakan && aktifServisBodi) {
                await scrollKeAreaServisHasilScan();
                visibleCache = null;
                const cekBodiPascaScan = bodiDiBawah10Persen(document);
                const btnBodiLanjutan = cekBodiPascaScan.layakServisBodi ? cariTombolServisBodi() : null;
                if (btnBodiLanjutan) {
                  const namaBodi = (btnBodiLanjutan.innerText || "Servis Bodi")
                    .replace(/\s+/g, " ")
                    .trim()
                    .slice(0, 44);
                  picuKlikElemen(btnBodiLanjutan);
                  visibleCache = null;
                  message(`Servis #2 [${namaBodi}] setelah scan ulang: ${name}`);
                  await sleep(700);
                  await selesaikanServisLangsungDiTempat(namaBodi);
                  adaBodiDikerjakan = true;
                  hapusCacheScanBodi(name);
                }
              }
            } else {
              message(`${name}: bodi avg ${Math.round(cekBodiSebelumScan.avgBodi)}% > ${batasBodi}% (aman)`);
            }
          }
        } finally {
          sedangProsesScanUlangDanBodi = false;
        }

        const now = Date.now();
        mapProsesServisUnit[cooldownKey] = (adaServisDikerjakan || adaBodiDikerjakan)
          ? now - (cooldownTidakAdaServisMs - cooldownServisUnitMs)
          : now;
        if (perluCekBodiSaja || adaBodiDikerjakan) {
          mapProsesServisBodiUnit[cooldownKey] = now;
        }
        tandaiSudahDicekTanpaServis(name);
        tahanJalanSetelahServis(name, 15000);
        bersihkanHakServisLanjutan(name);
        tandaiSiapJalanLangsung(name);
        if (tampilanDetailMasihTerbuka()) {
          await tutupDanKembaliKeTabel(true);
        }
        return adaServisDikerjakan || adaBodiDikerjakan || perluCekBodiSaja;
      }

      if (!senyap) {
        message(`Tidak ada unit <=${batasServis}% atau bodi avg <=${batasBodi}% yang perlu diservis`);
      }
      return false;
    } finally {
      servisBusy = false;
      sedangProsesScanUlangDanBodi = false;
    }
  }

  function hitungSisaJedaRute(ruteKey, jedaRuteSamaMs) {
    if (!ruteKey || jedaRuteSamaMs <= 0) return 0;
    const waktuTerakhir = lastDispatchByRoute.get(ruteKey) || 0;
    if (!waktuTerakhir) return 0;
    const sisa = jedaRuteSamaMs - (Date.now() - waktuTerakhir);
    return sisa > 0 ? sisa : 0;
  }

  async function scan() {
    lepaskanLockJikaKadaluarsa();
    bersihkanPrioritasKadaluarsa();
    if (pausedForLogin || busy || servisBusy || refreshBusy || insidenBusy || sedangProsesScanUlangDanBodi) return;
    busy = true;
    visibleCache = new WeakMap();
    poolCache = null;
    const petaInfoRute = new Map();
    const snapshotUnit = [];

    try {
      if (loginDetected()) {
        pausedForLogin = true;
        nyangkutCount = 0;
        message("Halaman login terdeteksi", "Login diperlukan; gunakan autofill browser");
        return;
      }

      if (!isBotEnabled()) {
        message("Bot dimatikan sementara (OFF) — klik BOT ON untuk lanjut");
        return;
      }

      if (await tanganiNotifInsidenDanMogok()) {
        return;
      }

      if (!menuOpened && cfg.autoOpenMenu) {
        if (await openMenu()) message("Menu Armada Bus dibuka");
        else message("Mencari menu Armada Bus");
        return;
      }

      const bodyText = document.body?.innerText || "";
      if (/tidak ada bus dengan status ini/i.test(bodyText)) {
        await pastikanTabSemua();
      }

      const cachedCandidates = ambilKandidatLabelUnit(true);
      const foundGroups = discoverBusGroups(cachedCandidates);
      if (!foundGroups.size) {
        nyangkutCount++;
        if (nyangkutCount >= batasSiklusNyangkut) {
          await pulihkanJikaNyangkut();
          return;
        }
        message(`Armada belum terbaca (cek nyangkut ${nyangkutCount}/${batasSiklusNyangkut})`);
        return;
      }
      nyangkutCount = 0;

      const dispatchQueue = await buildDispatchQueueByRoute(cachedCandidates, true);
      if (!dispatchQueue.length) {
        message("Pilih minimal satu grup armada");
        return;
      }

      const batasServis = getBatasServis();
      const maxJ = getMaxJalan();
      const sudahLimit = tercapaiBatasJalan();
      const jedaRuteSama = Number(cfg.perUnitDelayMs) || DEFAULTS.perUnitDelayMs;
      const jedaBedaRute = Number(cfg.diffRouteDelayMs) || DEFAULTS.diffRouteDelayMs;

      let adaBarisValid = false;
      let adaStandby = false;
      let alasanTertahan = "";
      const kandidatSiapJalan = [];

      for (const name of dispatchQueue) {
        if (sedangDitahanJalan(name) || punyaHakServisLanjutan(name)) {
          alasanTertahan = `Ditahan pasca servis: ${name}`;
          snapshotUnit.push({ name, kategori: "KETAHAN", badge: `DITAHAN • ${ambilJumlahPp(name)} PP`, alasan: "Ditahan sementara pasca servis" });
          continue;
        }

        const t = strictRow(name, cachedCandidates);
        if (!t) {
          busStates.delete(name);
          continue;
        }
        adaBarisValid = true;

        const cooldownKey = norm(name);
        const waktuServisTerakhir = mapProsesServisUnit[cooldownKey] || 0;
        const baruDiservis = waktuServisTerakhir && (Date.now() - waktuServisTerakhir < verifikasiServisMs);

        if (t.statusText === "servicing") {
          hapusPrioritasJalan(name);
          busStates.set(name, { phase: "servicing", due: 0 });
          alasanTertahan = `Unit lagi diservis: ${name}`;
          snapshotUnit.push({ name, kategori: "AKTIF", badge: `SERVIS • ${ambilJumlahPp(name)} PP`, alasan: "Sedang dalam proses servis" });
          continue;
        }

        if (baruDiservis && t.statusText !== "berjalan") {
          alasanTertahan = `Mastiin status servis: ${name}`;
          snapshotUnit.push({ name, kategori: "AKTIF", badge: `VERIFIKASI • ${ambilJumlahPp(name)} PP`, alasan: "Memastikan status setelah servis" });
          continue;
        }

        if (t.statusText === "berjalan") {
          hapusPrioritasJalan(name);
          busStates.set(name, { phase: "running", due: 0 });
          snapshotUnit.push({ name, kategori: "AKTIF", badge: `BERJALAN • ${ambilJumlahPp(name)} PP`, alasan: "Sedang beroperasi di rute" });
          continue;
        }

        if (
          t.persen !== null &&
          t.persen <= batasServis &&
          !sedangCooldownCekUlangTanpaServis(name)
        ) {
          alasanTertahan = `${name}: kondisi ${t.persen}% (<= ${batasServis}%) — ditahan, tunggu giliran servis`;
          snapshotUnit.push({
            name,
            kategori: "KETAHAN",
            badge: `KETAHAN • ${ambilJumlahPp(name)} PP`,
            alasan: `Kondisi ${t.persen}% <= ${batasServis}% (nunggu giliran cek servis)`
          });
          continue;
        }

        if (t.statusText !== "standby") {
          snapshotUnit.push({ name, kategori: "KETAHAN", badge: `STATUS • ${ambilJumlahPp(name)} PP`, alasan: `Status baris: ${t.statusText || "tidak jelas"}` });
          continue;
        }

        adaStandby = true;
        const state = busStates.get(name) || { phase: "idle", due: 0 };

        if (state.phase === "unknown" || state.phase === "running" || state.phase === "servicing") {
          state.phase = "idle";
          state.due = 0;
        }

        if (state.phase === "retry" && Date.now() < state.due) {
          alasanTertahan = `Menunggu konfirmasi jalan: ${name}`;
          snapshotUnit.push({ name, kategori: "KETAHAN", badge: `KONFIRMASI • ${ambilJumlahPp(name)} PP`, alasan: `Menunggu konfirmasi jalan (${fmt(state.due - Date.now())})` });
          continue;
        }

        if (state.phase !== "standby" && state.phase !== "retry") {
          const sekarang = Date.now();
          const dueBaru = sekarang + cfg.standbyDelayMs;
          busStates.set(name, {
            phase: "standby",
            due: dueBaru,
            standbySince: sekarang
          });
          alasanTertahan = `Siap jalan (${name}) dalam ${fmt(dueBaru - sekarang)}`;
          snapshotUnit.push({ name, kategori: "KETAHAN", badge: `STANDBY • ${ambilJumlahPp(name)} PP`, alasan: `Masuk standby, siap dalam ${fmt(dueBaru - sekarang)}` });
          continue;
        }

        if (!state.standbySince) {
          state.standbySince = Date.now();
          busStates.set(name, state);
        }

        if (Date.now() < state.due) {
          alasanTertahan = `Nunggu standby ${name} (${fmt(state.due - Date.now())})`;
          snapshotUnit.push({ name, kategori: "KETAHAN", badge: `STANDBY • ${ambilJumlahPp(name)} PP`, alasan: `Nunggu standby sisa ${fmt(state.due - Date.now())}` });
          continue;
        }

        const unitNorm = norm(name);
        const ruteTerbaca = ekstrakRuteSinkronDariBaris(t, name);
        const ruteCache = mapRuteLengkapUnit.get(unitNorm)?.rute || "";
        const ruteUnit = ruteTerbaca || ruteCache || lastRouteByUnit.get(unitNorm) || "";

        if (ruteTerbaca) {
          mapRuteLengkapUnit.set(unitNorm, { rute: ruteTerbaca, ts: Date.now() });
          lastRouteByUnit.set(unitNorm, ruteTerbaca);
        }

        const ruteKeySekarang = normalisasiKunciRute(ruteUnit);

        if (!ruteKeySekarang) {
          alasanTertahan = `Rute ${name} belum terbaca, keberangkatan ditahan`;
          snapshotUnit.push({ name, kategori: "KETAHAN", badge: `RUTE KOSONG • ${ambilJumlahPp(name)} PP`, alasan: "Rute belum terbaca, keberangkatan ditahan" });
          continue;
        }

        const sisaJedaRute = hitungSisaJedaRute(ruteKeySekarang, jedaRuteSama);
        const mapKeyInfo = ruteKeySekarang;
        const labelRuteTampil = ruteUnit.toLowerCase();

        if (!petaInfoRute.has(mapKeyInfo)) {
          petaInfoRute.set(mapKeyInfo, {
            label: labelRuteTampil,
            key: ruteKeySekarang,
            unitNorm,
            sisaMs: sisaJedaRute,
            units: []
          });
        }

        const entryRute = petaInfoRute.get(mapKeyInfo);
        entryRute.units.push(name);
        if (sisaJedaRute > entryRute.sisaMs) {
          entryRute.sisaMs = sisaJedaRute;
        }

        if (sisaJedaRute > 0) {
          alasanTertahan = `Rute ${ruteKeySekarang} nahan jeda rute sama (${fmt(sisaJedaRute)})`;
          snapshotUnit.push({
            name,
            kategori: "KETAHAN",
            badge: `JEDA RUTE • ${ambilJumlahPp(name)} PP`,
            alasan: `Jeda rute sama (${ruteKeySekarang}) sisa ${fmt(sisaJedaRute)}`
          });
          continue;
        }

        if (
          lastDispatchedRouteKey &&
          ruteKeySekarang !== lastDispatchedRouteKey &&
          lastDispatchAt > 0
        ) {
          const sisaJedaBedaRute = jedaBedaRute - (Date.now() - lastDispatchAt);
          if (sisaJedaBedaRute > 0) {
            alasanTertahan = `Rute berbeda menunggu ${fmt(sisaJedaBedaRute)}`;
            snapshotUnit.push({
              name,
              kategori: "KETAHAN",
              badge: `JEDA BEDA • ${ambilJumlahPp(name)} PP`,
              alasan: `Jeda rute berbeda sisa ${fmt(sisaJedaBedaRute)}`
            });
            continue;
          }
        }

        const tglTerakhir = lastDispatchByRoute.get(`__unit__:${unitNorm}`) || 0;
        const infoGiliran = tglTerakhir === 0
          ? "Belum jalan di sesi ini (prioritas tinggi)"
          : `Terakhir jalan ${fmt(Date.now() - tglTerakhir)} lalu`;

        kandidatSiapJalan.push({
          name,
          t,
          ruteKeySekarang,
          ruteUnit,
          unitNorm,
          terakhirJalanUnit: tglTerakhir,
          waktuMenungguSejak: busStates.get(name)?.standbySince || Date.now()
        });

        snapshotUnit.push({
          name,
          kategori: sudahLimit ? "KETAHAN" : "SIAP",
          badge: `${sudahLimit ? "LIMIT" : "SIAP"} • ${ambilJumlahPp(name)} PP`,
          alasan: sudahLimit
            ? `[${ruteUnit}] • Limit jalan ${totalJalanSesiIni}/${maxJ} tercapai`
            : `[${ruteUnit}] • ${infoGiliran}`
        });
      }

      lastUnitStatusList = snapshotUnit;

      if (
        (cfg.autoServis80 || cfg.autoServisBodi10) &&
        jumlahBerangkatSejakServis >= getJatahJalan()
      ) {
        jumlahBerangkatSejakServis = 0;
        const jatahUnit = getJatahServis();
        for (let i = 0; i < jatahUnit; i++) {
          const adaSiklusJatah = await prosesSiklusServisTerpadu(true, cachedCandidates);
          if (!adaSiklusJatah) break;
        }
        return;
      }

      if (sudahLimit) {
        perbaruiRingkasanRute(petaInfoRute);
        message(`Target max jalan (${totalJalanSesiIni}/${maxJ}) tercapai — klik Reset atau ubah Max Jalan`);
        return;
      }

      if (kandidatSiapJalan.length) {
        kandidatSiapJalan.sort((a, b) => {
          const selisihTerakhirJalan = a.terakhirJalanUnit - b.terakhirJalanUnit;
          if (selisihTerakhirJalan !== 0) {
            return selisihTerakhirJalan;
          }

          const selisihWaktu = a.waktuMenungguSejak - b.waktuMenungguSejak;
          if (selisihWaktu !== 0) {
            return selisihWaktu;
          }

          const aBeda = a.ruteKeySekarang && a.ruteKeySekarang !== lastDispatchedRouteKey ? 0 : 1;
          const bBeda = b.ruteKeySekarang && b.ruteKeySekarang !== lastDispatchedRouteKey ? 0 : 1;
          return aBeda - bBeda;
        });

        const terpilih = kandidatSiapJalan[0];
        picuKlikElemen(terpilih.t.button, { skipScroll: true, singleDispatch: true });
        hapusPrioritasJalan(terpilih.name);
        const nowDispatch = Date.now();

        lastDispatchAt = nowDispatch;
        totalJalanSesiIni++;
        jumlahBerangkatSejakServis++;
        jumlahPpUnit.set(terpilih.unitNorm, ambilJumlahPp(terpilih.name) + 1);
        lastDispatchByRoute.set(`__unit__:${terpilih.unitNorm}`, nowDispatch);
        if (terpilih.ruteKeySekarang) {
          lastDispatchByRoute.set(terpilih.ruteKeySekarang, nowDispatch);
          lastDispatchedRouteKey = terpilih.ruteKeySekarang;
        }
        busStates.set(terpilih.name, {
          phase: "retry",
          due: nowDispatch + cfg.retryDelayMs,
          standbySince: nowDispatch
        });
        const infoRuteLog = terpilih.ruteUnit ? `[${terpilih.ruteUnit.toLowerCase()}]` : "[RUTE KOSONG]";
        const infoLimit = maxJ > 0 ? ` [${totalJalanSesiIni}/${maxJ}]` : ` [${totalJalanSesiIni}x]`;
        message(
          `Perintah Jalan dikirim: ${terpilih.name} ${infoRuteLog}${infoLimit} (jeda beda rute ${Math.round(jedaBedaRute / 1000)}d)`
        );
        perbaruiRingkasanRute(petaInfoRute);
        await sleep(Math.min(jedaBedaRute, 1500));
        jadwalScanCepat(Math.max(1200, jedaBedaRute));
        return;
      }

      if (cfg.autoServis80 || cfg.autoServisBodi10) {
        const adaSiklus = await prosesSiklusServisTerpadu(true, cachedCandidates);
        if (adaSiklus) return;
      }
      perbaruiRingkasanRute(petaInfoRute);

      if (!adaBarisValid) {
        message("Baris unit/tombol Jalan belum cocok di layar", "Cek grup terpilih atau tampilan tabel");
      } else if (!adaStandby) {
        message("Semua bus terpilih sedang berjalan/servis");
      } else if (alasanTertahan) {
        message(alasanTertahan);
      } else {
        message("Memantau antrean jalan armada");
      }
    } catch (e) {
      console.error("[NAFA IMPERIAL LUXURY]", e);
      message("Kesalahan pemindaian", e.message || String(e));
    } finally {
      visibleCache = null;
      poolCache = null;
      busy = false;
      render();
    }
  }

  async function init() {
    cfg = await loadConfig();
    nextRefresh = cfg.gameRefreshMs > 0 ? Date.now() + cfg.gameRefreshMs : 0;
    dashboard();
    if (loginDetected()) {
      pausedForLogin = true;
      message("Halaman login terdeteksi", "Silakan login dengan autofill browser");
    } else if (!isBotEnabled()) {
      message("Bot dimatikan sementara (OFF) — klik BOT ON untuk lanjut");
    } else {
      message("Otomasi aktif");
    }

    timers.push(setInterval(scan, cfg.checkIntervalMs));
    timers.push(
      setInterval(() => {
        if (isBotEnabled() && !pausedForLogin && cfg.gameRefreshMs > 0 && Date.now() >= nextRefresh) {
          refreshGame();
        }
      }, 4000)
    );
    timers.push(
      setInterval(() => {
        jalankanKeepAlive("interval");
      }, getKeepAliveInterval())
    );
    timers.push(setInterval(() => render(false), 5000));

    document.addEventListener("visibilitychange", () => {
      if (!document.hidden) {
        jalankanKeepAlive("visibility");
        if (isBotEnabled() && !pausedForLogin) {
          jadwalScanCepat(600);
        }
      }
    });
    window.addEventListener("focus", () => {
      jalankanKeepAlive("focus");
      if (isBotEnabled() && !pausedForLogin) {
        jadwalScanCepat(600);
      }
    });
    window.addEventListener("pageshow", () => {
      jalankanKeepAlive("pageshow");
      if (isBotEnabled() && !pausedForLogin) {
        jadwalScanCepat(600);
      }
    });

    jalankanKeepAlive("init");
    scan();
  }

  window.addEventListener(
    "pagehide",
    () => {
      bersihkanFastScanTimer();
      timers.forEach(clearInterval);
    },
    { once: true }
  );
  init();
})();
