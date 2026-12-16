(function () {
  const KEEP_ALIVE_INTERVAL_MS = 15000;
  let keepAliveCount = 0;

  function updateKeepAliveBadge(text) {
    const el = document.getElementById("nil-keepalive");
    if (el) {
      el.textContent = text;
    }
  }

  async function pingGameEndpoints() {
    const baseUrl = window.location.origin;
    const endpoints = [
      `${baseUrl}/api/server-status`,
      `${baseUrl}/api/sync-all`,
    ];

    let okCount = 0;

    for (const url of endpoints) {
      try {
        const res = await fetch(url, {
          method: "GET",
          credentials: "include",
          cache: "no-store",
        });
        if (res.ok || res.status === 204) {
          okCount++;
        }
      } catch (_) {
        // Abaikan error jaringan sementara saat latar belakang
      }
    }

    if (okCount > 0) {
      keepAliveCount++;
      updateKeepAliveBadge(
        `KA #${keepAliveCount} (${okCount}/${endpoints.length} OK)`
      );
    } else {
      updateKeepAliveBadge(`KA #${keepAliveCount} (retry)`);
    }
  }

  // Jalankan sekali saat siap, lalu ulangi berkala
  pingGameEndpoints();
  setInterval(pingGameEndpoints, KEEP_ALIVE_INTERVAL_MS);
})();
