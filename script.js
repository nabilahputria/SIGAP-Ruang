// Data awal laporan internal Kampus USU Padang Bulan
let reports = [
  {
    id: 1,
    title: "Kabel Listrik Menjuntai Dekat Parkiran",
    location: "Fasilkom-TI (Gedung C)",
    category: "K3L & Bahaya Fisik",
    unit: "Unit K3L & Teknisi Listrik USU",
    desc: "Kabel melintang rendah di jalur pejalan kaki menuju gedung kuliah.",
    severityWeight: 5, // Skala 1-5
    upvotes: 14,
    hoursPending: 6,
    status: "Menunggu",
    x: 74,
    y: 32,
    afterProof: null
  },
  {
    id: 2,
    title: "Tiang Lampu Jalan Kampus Miring",
    location: "Perpustakaan Pusat USU",
    category: "Listrik & Penerangan",
    unit: "Biro Aset & Sarpras Rektorat",
    desc: "Pondasi tiang lampu miring ke arah badan jalan lingkar perpustakaan.",
    severityWeight: 4,
    upvotes: 9,
    hoursPending: 12,
    status: "Diproses",
    x: 52,
    y: 52,
    afterProof: null
  },
  {
    id: 3,
    title: "Saluran Drainase Tersumbat Daun & Sampah",
    location: "Area Parkir FIB & FEB",
    category: "Kebersihan & Pertamanan",
    unit: "Unit Kebersihan & Pertamanan USU",
    desc: "Air meluap saat hujan karena parit tersumbat ranting dan plastik.",
    severityWeight: 3,
    upvotes: 6,
    hoursPending: 24,
    status: "Selesai",
    x: 26,
    y: 72,
    afterProof: "Saluran parit telah dibersihkan tim pertamanan & aliran air kembali normal."
  }
];

let votedIds = new Set();
let currentFilter = "all";
let userPoints = 340;
const USER_NAME = "Nabilah Putri Ayli";

// Statistik kontribusi untuk lencana & profil
let profileStats = { validPhotos: 5, quickElectric: 1, validUpvotes: 10 };

// Riwayat perolehan poin (terbaru di atas)
let pointHistory = [
  { title: "Laporan Tervalidasi: Tiang Lampu Miring", date: "26 Nov 2026", pts: 50 },
  { title: "Laporan Selesai: Kabel Menjuntai Fasilkom-TI", date: "22 Nov 2026", pts: 75 },
  { title: "Validasi Komunitas (Upvote Akurat)", date: "20 Nov 2026", pts: 15 }
];

function todayLabel() {
  return new Date().toLocaleDateString("id-ID", { day: "2-digit", month: "short", year: "numeric" });
}

function addPoints(title, pts) {
  userPoints += pts;
  pointHistory.unshift({ title, date: todayLabel(), pts });
  document.getElementById("userPointsBadge").textContent = `⭐ ${userPoints} Poin`;
}
let pendingFinishId = null;

// Toast Notifikasi
function showToast(message) {
  const toast = document.getElementById("toastNotification");
  toast.textContent = message;
  toast.classList.remove("hidden");
  setTimeout(() => {
    toast.classList.add("hidden");
  }, 3500);
}

// Rumus Weighted Scoring sesuai proposal SIGAP Ruang
function calculatePriorityScore(report) {
  if (report.status === "Selesai") return 0;
  const score =
    report.severityWeight * 10 +
    report.upvotes * 3 +
    report.hoursPending * 0.5;
  return score.toFixed(1);
}

// Switch antara Portal Pelapor & Dasbor Sarpras USU
function switchAppMode(mode) {
  const pelaporView = document.getElementById("pelaporView");
  const adminView = document.getElementById("adminView");
  const btnPelapor = document.getElementById("btnModePelapor");
  const btnAdmin = document.getElementById("btnModeAdmin");

  if (mode === "pelapor") {
    pelaporView.classList.remove("hidden");
    adminView.classList.add("hidden");
    btnPelapor.classList.add("active");
    btnAdmin.classList.remove("active");
  } else {
    pelaporView.classList.add("hidden");
    adminView.classList.remove("hidden");
    btnPelapor.classList.remove("active");
    btnAdmin.classList.add("active");
    renderAdminDashboard();
  }
}

// Navigasi Tab Portal Web Pelapor
function switchPortalTab(tabId, btnEl) {
  document.querySelectorAll(".tab-content").forEach((el) => el.classList.remove("active"));
  document.querySelectorAll(".tab-btn").forEach((el) => el.classList.remove("active"));

  document.getElementById(tabId).classList.add("active");
  btnEl.classList.add("active");

  if (tabId === "tabRiwayat") renderHistory();
  if (tabId === "tabProfil") renderProfile();
}

// Filter Status pada Live Hazard Map
function filterReports(status, chipEl) {
  currentFilter = status;
  document.querySelectorAll(".filter-chip").forEach((c) => c.classList.remove("active"));
  chipEl.classList.add("active");
  renderPortalMapAndList();
renderProfile();
}

// Render Peta & Daftar Laporan di Portal Web
function renderPortalMapAndList() {
  const pinsContainer = document.getElementById("mapPinsContainer");
  const listContainer = document.getElementById("reportListContainer");
  const countLabel = document.getElementById("reportCountLabel");

  const filtered =
    currentFilter === "all"
      ? reports
      : reports.filter((r) => r.status === currentFilter);

  countLabel.textContent = `${filtered.length} Laporan`;
  pinsContainer.innerHTML = "";
  listContainer.innerHTML = "";

  filtered.forEach((item) => {
    // 1. Tambah Pin pada Peta Kampus
    const pin = document.createElement("div");
    pin.className = `map-pin pin-${item.status}`;
    pin.style.left = `${item.x}%`;
    pin.style.top = `${item.y}%`;
    pin.title = `${item.title} — ${item.location} (${item.status})`;
    pinsContainer.appendChild(pin);

    // 2. Tambah Kartu Laporan
    const isVoted = votedIds.has(item.id);
    const card = document.createElement("div");
    card.className = "report-card";
    card.innerHTML = `
      <div class="card-top">
        <h4>${item.title}</h4>
        <span class="status-badge status-${item.status}">${item.status}</span>
      </div>
      <div class="card-meta">📍 ${item.location} • ${item.category}</div>
      <p class="card-desc">${item.desc}</p>
      ${
        item.afterProof
          ? `<div class="before-after-box">✅ <strong>Bukti Perbaikan (After):</strong> ${item.afterProof}</div>`
          : ""
      }
      <div class="card-footer">
        <span>Tujuan: <strong>${item.unit}</strong></span>
        <button class="upvote-btn ${isVoted ? "voted" : ""}" onclick="toggleUpvote(${item.id})">
          👍 Dukung (${item.upvotes})
        </button>
      </div>
    `;
    listContainer.appendChild(card);
  });
}

// Fitur Validasi Komunitas (Upvote)
function toggleUpvote(id) {
  const target = reports.find((r) => r.id === id);
  if (!target) return;

  if (votedIds.has(id)) {
    votedIds.delete(id);
    target.upvotes -= 1;
    profileStats.validUpvotes = Math.max(0, profileStats.validUpvotes - 1);
  } else {
    votedIds.add(id);
    target.upvotes += 1;
    profileStats.validUpvotes += 1;
  }
  renderPortalMapAndList();
renderProfile();
}

// Simulasi Geofencing Kampus USU (Dalam vs Luar Pagar Kampus)
function setGeofence(isInside) {
  const blockedBox = document.getElementById("geofenceBlockedBox");
  const form = document.getElementById("reportForm");
  const btnIn = document.getElementById("geoInsideBtn");
  const btnOut = document.getElementById("geoOutsideBtn");

  if (isInside) {
    blockedBox.classList.add("hidden");
    form.classList.remove("hidden");
    btnIn.classList.add("active");
    btnOut.classList.remove("active");
  } else {
    blockedBox.classList.remove("hidden");
    form.classList.add("hidden");
    btnIn.classList.remove("active");
    btnOut.classList.add("active");
  }
}

// Auto-Routing Unit Internal Kampus USU
function getTargetUnit(location, category) {
  if (category === "K3L & Bahaya Fisik") return "Unit K3L & Keamanan Kampus USU";
  if (category === "Kebersihan & Pertamanan") return "Unit Kebersihan & Pertamanan USU";
  if (location.includes("Fasilkom") || location.includes("FIB")) {
    return "Sub-bagian Perlengkapan & Sarpras Fakultas";
  }
  return "Biro Aset & Sarpras Rektorat USU";
}

function updateAutoRouting() {
  const loc = document.getElementById("inputLocation").value;
  const cat = document.getElementById("inputCategory").value;
  document.getElementById("autoRoutingTarget").textContent = getTargetUnit(loc, cat);
}

// Submit Laporan Baru
function submitReport(e) {
  e.preventDefault();
  const locSelect = document.getElementById("inputLocation");
  const selectedOpt = locSelect.options[locSelect.selectedIndex];

  const location = locSelect.value;
  const category = document.getElementById("inputCategory").value;
  const title = document.getElementById("inputTitle").value;
  const desc = document.getElementById("inputDesc").value;

  const severityMap = {
    "K3L & Bahaya Fisik": 5,
    "Listrik & Penerangan": 4,
    "Infrastruktur Gedung": 3,
    "Kebersihan & Pertamanan": 2
  };

  const newReport = {
    id: Date.now(),
    title,
    location,
    category,
    unit: getTargetUnit(location, category),
    desc,
    severityWeight: severityMap[category] || 3,
    upvotes: 1,
    hoursPending: 0,
    status: "Menunggu",
    x: Number(selectedOpt.dataset.x) + (Math.random() * 6 - 3),
    y: Number(selectedOpt.dataset.y) + (Math.random() * 6 - 3),
    afterProof: null
  };

  newReport.mine = true;
  reports.unshift(newReport);
  profileStats.validPhotos += 1;
  if (category === "Listrik & Penerangan" || category === "K3L & Bahaya Fisik") profileStats.quickElectric += 1;
  addPoints(`Laporan Baru: ${title}`, 15);

  e.target.reset();
  updateAutoRouting();
  showToast(`✅ Laporan diteruskan ke ${newReport.unit} (+15 Poin)!`);

  // Kembali ke tab Peta
  const firstTabBtn = document.querySelector(".sub-nav-tabs .tab-btn");
  switchPortalTab("tabPeta", firstTabBtn);
  renderPortalMapAndList();
renderProfile();
}

// Render Tab Riwayat
function renderHistory() {
  const container = document.getElementById("historyContainer");
  container.innerHTML = "";
  reports.forEach((item) => {
    const card = document.createElement("div");
    card.className = "report-card";
    card.innerHTML = `
      <div class="card-top">
        <h4>${item.title}</h4>
        <span class="status-badge status-${item.status}">${item.status}</span>
      </div>
      <div class="card-meta">📍 ${item.location} • Unit: ${item.unit}</div>
      ${
        item.afterProof
          ? `<div class="before-after-box">📸 <strong>Dokumentasi Selesai:</strong> ${item.afterProof}</div>`
          : `<p class="card-desc">Menunggu pembaruan dokumentasi dari petugas kampus.</p>`
      }
    `;
    container.appendChild(card);
  });
}

// Render Dasbor Admin & Pengelola Internal Kampus
function renderAdminDashboard() {
  document.getElementById("statTotal").textContent = reports.length;
  document.getElementById("statMenunggu").textContent = reports.filter((r) => r.status === "Menunggu").length;
  document.getElementById("statDiproses").textContent = reports.filter((r) => r.status === "Diproses").length;
  document.getElementById("statSelesai").textContent = reports.filter((r) => r.status === "Selesai").length;

  const sorted = [...reports].sort(
    (a, b) => Number(calculatePriorityScore(b)) - Number(calculatePriorityScore(a))
  );

  const tbody = document.getElementById("adminTableBody");
  tbody.innerHTML = "";

  sorted.forEach((item) => {
    const score = calculatePriorityScore(item);
    let actionHtml = `<span>✅ Tuntas</span>`;

    if (item.status === "Menunggu") {
      actionHtml = `<button class="action-btn btn-process" onclick="processTicket(${item.id})">Proses Tiket</button>`;
    } else if (item.status === "Diproses") {
      actionHtml = `<button class="action-btn btn-finish" onclick="openProofModal(${item.id})">Selesaikan & Bukti</button>`;
    }

    const tr = document.createElement("tr");
    tr.innerHTML = `
      <td><span class="score-pill">${item.status === "Selesai" ? "-" : score + " pts"}</span></td>
      <td>
        <strong>${item.title}</strong><br />
        <small style="color:#64748b">📍 ${item.location} (${item.category})</small>
      </td>
      <td>${item.unit}</td>
      <td>👍 ${item.upvotes}</td>
      <td><span class="status-badge status-${item.status}">${item.status}</span></td>
      <td>${actionHtml}</td>
    `;
    tbody.appendChild(tr);
  });
}

// Proses Tiket oleh Petugas
function processTicket(id) {
  const item = reports.find((r) => r.id === id);
  if (!item) return;
  item.status = "Diproses";
  showToast(`🟡 Tiket "${item.title}" sedang diproses petugas.`);
  renderAdminDashboard();
  renderPortalMapAndList();
renderProfile();
}

// Modal Bukti Penyelesaian Tiket
function openProofModal(id) {
  pendingFinishId = id;
  document.getElementById("proofModal").classList.remove("hidden");
}

function closeProofModal() {
  pendingFinishId = null;
  document.getElementById("proofModal").classList.add("hidden");
}

function confirmFinishTicket() {
  const item = reports.find((r) => r.id === pendingFinishId);
  if (!item) return;

  const note = document.getElementById("proofNoteInput").value.trim();
  item.status = "Selesai";
  item.afterProof = note || "Perbaikan selesai dilakukan oleh tim Sarpras USU.";

  if (item.mine) addPoints(`Laporan Selesai: ${item.title}`, 75);

  closeProofModal();
  showToast(`🟢 Tiket "${item.title}" ditandai selesai.`);
  renderAdminDashboard();
  renderPortalMapAndList();
renderProfile();
}

// Update Watermark Waktu Kamera Geotagging
function updateCameraClock() {
  const wm = document.getElementById("cameraWatermark");
  if (!wm) return;
  const now = new Date();
  wm.textContent = `3.5625° N, 98.6565° E • ${now.toLocaleTimeString("id-ID")} WIB`;
}

// ===== Profil Kontributor =====
const LEVEL_STEP = 100; // setiap 100 poin naik 1 level

function getRankTitle(level) {
  if (level >= 3) return "🛡️ Duta Kampus";
  if (level === 2) return "🌟 Pelapor Aktif";
  return "🌱 Pelapor Baru";
}

function renderProfile() {
  const level = Math.max(1, Math.floor(userPoints / LEVEL_STEP));
  const into = userPoints - level * LEVEL_STEP;
  const pct = Math.max(0, Math.min(100, (into / LEVEL_STEP) * 100));

  document.getElementById("profPoints").textContent = userPoints;
  document.getElementById("profLevel").textContent = `Level ${level}`;
  document.getElementById("profRank").textContent = getRankTitle(level);
  document.getElementById("profLevelFill").style.width = `${pct}%`;
  document.getElementById("profLevelHint").textContent =
    `${(level + 1) * LEVEL_STEP - userPoints} poin lagi menuju Level ${level + 1}`;
  document.getElementById("profAvatar").textContent = USER_NAME.split(" ")
    .slice(0, 2).map((w) => w[0]).join("").toUpperCase();

  const mine = reports.filter((r) => r.mine);
  document.getElementById("profStatReports").textContent = mine.length + 3;
  document.getElementById("profStatDone").textContent = mine.filter((r) => r.status === "Selesai").length + 1;
  document.getElementById("profStatVotes").textContent = profileStats.validUpvotes;

  const badges = [
    { icon: "👁️", name: "Mata Elang", color: "green", desc: "5+ Foto Valid", val: profileStats.validPhotos, goal: 5 },
    { icon: "⚡", name: "Tanggap Cepat", color: "amber", desc: "Lapor Bahaya Listrik", val: profileStats.quickElectric, goal: 1 },
    { icon: "👥", name: "Warga Peduli", color: "blue", desc: "10+ Upvote Valid", val: profileStats.validUpvotes, goal: 10 }
  ];
  document.getElementById("badgeContainer").innerHTML = badges.map((b) => {
    const done = b.val >= b.goal;
    const pctB = Math.min(100, (b.val / b.goal) * 100);
    return `
      <div class="badge-card badge-${b.color} ${done ? "" : "locked"}">
        <div class="badge-icon">${b.icon}</div>
        <strong>${b.name}</strong>
        <small>${b.desc}</small>
        <div class="badge-progress"><div style="width:${pctB}%"></div></div>
        <small>${done ? "Terbuka ✓" : `${b.val}/${b.goal}`}</small>
      </div>`;
  }).join("");

  document.getElementById("pointHistoryList").innerHTML = pointHistory.map((p) => `
    <div class="point-item">
      <div><strong>${p.title}</strong><small>${p.date}</small></div>
      <span class="point-plus">+${p.pts}</span>
    </div>`).join("");
}

// Inisialisasi Awal
setInterval(updateCameraClock, 1000);
updateCameraClock();
updateAutoRouting();
renderPortalMapAndList();
renderProfile();
