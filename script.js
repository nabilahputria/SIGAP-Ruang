// =====================================================
// SIGAP Ruang - script.js (portal pelapor, data dari Supabase)
// =====================================================
const LEVEL_STEP = 100;
let USER_NAME = "";
let currentFilter = "all";

// Batas koordinat GAMBAR PETA (juga dipakai sebagai batas geofence).
const MAP_BOUNDS = { north: 3.5700, south: 3.5590, west: 98.6510, east: 98.6640 };

let reports = [], votedIds = new Set(), userPoints = 0, pointHistory = [];
let profileStats = { validUpvotes: 0 };

async function loadData() {
  const [rep, vts, prof, hist] = await Promise.all([
    sb.from("reports").select("*").order("created_at", { ascending: false }),
    sb.from("upvotes").select("report_id").eq("user_id", currentUser.id),
    sb.from("profiles").select("*").eq("id", currentUser.id).single(),
    sb.from("point_history").select("*").eq("user_id", currentUser.id).order("created_at", { ascending: false })
  ]);
  const err = rep.error || vts.error || prof.error || hist.error;
  if (err) { showToast("⚠️ Gagal memuat data: " + err.message); return; }
  reports = rep.data.map(mapReport);
  votedIds = new Set(vts.data.map((v) => v.report_id));
  userPoints = prof.data.points;
  USER_NAME = prof.data.nama || currentUser.email;
  profileStats.validUpvotes = votedIds.size;
  pointHistory = hist.data.map((p) => ({
    title: p.title, pts: p.pts,
    date: new Date(p.created_at).toLocaleDateString("id-ID", { day: "2-digit", month: "short", year: "numeric" })
  }));
  document.querySelectorAll(".js-name").forEach((el) => (el.textContent = USER_NAME));
  document.querySelectorAll(".js-fak").forEach((el) => (el.textContent = prof.data.fakultas || ""));
  document.querySelectorAll(".js-nim").forEach((el) => (el.textContent = prof.data.nim || "-"));
}

function refreshAll() {
  renderPortalMapAndList();
  renderProfile();
}

function switchPortalTab(tabId, btnEl) {
  document.querySelectorAll(".tab-content").forEach((el) => el.classList.remove("active"));
  document.querySelectorAll(".tab-btn").forEach((el) => el.classList.remove("active"));
  document.getElementById(tabId).classList.add("active");
  btnEl.classList.add("active");

  if (tabId === "tabRiwayat") renderHistory();
  if (tabId === "tabProfil") renderProfile();
  if (tabId === "tabLapor") requestGPS();
}

function filterReports(status, chipEl) {
  currentFilter = status;
  document.querySelectorAll(".filter-chip").forEach((c) => c.classList.remove("active"));
  chipEl.classList.add("active");
  renderPortalMapAndList();
}

function renderPortalMapAndList() {
  const pinsContainer = document.getElementById("mapPinsContainer");
  const listContainer = document.getElementById("reportListContainer");
  const base = currentFilter === "all" ? reports : reports.filter((r) => r.status === currentFilter);

  // Laporan aktif diurutkan berdasarkan skor prioritas (dukungan, keparahan, lama menunggu).
  // Laporan yang sudah selesai ditaruh di bawah.
  const filtered = [...base].sort((a, b) => {
    const aDone = a.status === "Selesai";
    const bDone = b.status === "Selesai";
    if (aDone !== bDone) return aDone ? 1 : -1;
    if (!aDone) return Number(calculatePriorityScore(b)) - Number(calculatePriorityScore(a));
    return b.createdAt - a.createdAt;
  });

  document.getElementById("reportCountLabel").textContent = `${filtered.length} Laporan`;
  pinsContainer.innerHTML = "";
  listContainer.innerHTML = "";

  filtered.forEach((item) => {
    const pin = document.createElement("div");
    pin.className = `map-pin pin-${item.status}`;
    pin.style.left = `${item.x}%`;
    pin.style.top = `${item.y}%`;
    pin.title = `${item.title} — ${item.location} (${item.status})`;
    pinsContainer.appendChild(pin);

    const isVoted = votedIds.has(item.id);
    const card = document.createElement("div");
    card.className = "report-card";
    card.innerHTML = `
      <div class="card-top">
        <h4>${item.status !== "Selesai" && item.upvotes >= 2 ? "🔥 " : ""}${esc(item.title)}</h4>
        <span class="status-badge status-${item.status}">${item.status}</span>
      </div>
      <div class="card-meta">📍 ${esc(item.location)} • ${esc(item.category)}</div>
      <p class="card-desc">${esc(item.desc)}</p>
      ${photoBlock(item)}
      ${item.afterProof ? `<div class="before-after-box">✅ <strong>Bukti Perbaikan (After):</strong> ${esc(item.afterProof)}</div>` : ""}
      <div class="card-footer">
        <span>Tujuan: <strong>${esc(item.unit)}</strong></span>
        <button class="upvote-btn ${isVoted ? "voted" : ""}" onclick="toggleUpvote(${item.id})">👍 Dukung (${item.upvotes})</button>
      </div>`;
    listContainer.appendChild(card);
  });
}

async function toggleUpvote(id) {
  const target = reports.find((r) => r.id === id);
  if (!target) return;
  const voted = votedIds.has(id);
  const { error } = voted
    ? await sb.from("upvotes").delete().eq("user_id", currentUser.id).eq("report_id", id)
    : await sb.from("upvotes").insert({ user_id: currentUser.id, report_id: id });
  if (error) { showToast("⚠️ Gagal: " + error.message); return; }
  if (voted) { votedIds.delete(id); target.upvotes = Math.max(0, target.upvotes - 1); }
  else { votedIds.add(id); target.upvotes += 1; }
  profileStats.validUpvotes = votedIds.size;
  refreshAll();
}

function renderHistory() {
  const container = document.getElementById("historyContainer");
  const mine = reports.filter((r) => r.mine);
  container.innerHTML = mine.length ? "" : `<p class="card-desc">Belum ada laporan. Buat laporan pertama Anda!</p>`;
  mine.forEach((item) => {
    const card = document.createElement("div");
    card.className = "report-card";
    card.innerHTML = `
      <div class="card-top">
        <h4>${esc(item.title)}</h4>
        <span class="status-badge status-${item.status}">${item.status}</span>
      </div>
      <div class="card-meta">📍 ${esc(item.location)} • Unit: ${esc(item.unit)}</div>
      ${photoBlock(item)}
      ${item.afterProof
        ? `<div class="before-after-box">📸 <strong>Dokumentasi Selesai:</strong> ${esc(item.afterProof)}</div>`
        : `<p class="card-desc">Menunggu pembaruan dokumentasi dari petugas kampus.</p>`}`;
    container.appendChild(card);
  });
}

function getTargetUnit(location, category) {
  if (category === "K3L & Bahaya Fisik") return "Unit K3L & Keamanan Kampus USU";
  if (category === "Kebersihan & Pertamanan") return "Unit Kebersihan & Pertamanan USU";
  if (location.startsWith("Fakultas")) return "Sub-bagian Perlengkapan & Sarpras Fakultas";
  return "Biro Aset & Sarpras Rektorat USU";
}

function updateAutoRouting() {
  const loc = document.getElementById("inputLocation").value;
  const cat = document.getElementById("inputCategory").value;
  document.getElementById("autoRoutingTarget").textContent = getTargetUnit(loc, cat);
}

function pilihKategori(btn) {
  document.querySelectorAll(".cat-card").forEach((c) => c.classList.remove("active"));
  btn.classList.add("active");
  document.getElementById("inputCategory").value = btn.dataset.cat;
  updateAutoRouting();
}

function locationChanged() {
  locationManual = true; // pengguna mengubah manual: pin memakai titik gedung, bukan GPS
  updateAutoRouting();
}

// ---------- GPS & Geofencing ----------
let gps = null;             // {lat, lng, acc} posisi perangkat saat ini
let gpsStatus = "idle";     // idle | loading | ok | error
let locationManual = false;
let photoData = null;
let photoMeta = null;       // {lat, lng, time} dibaca dari foto

function insideBounds(lat, lng) {
  return lat <= MAP_BOUNDS.north && lat >= MAP_BOUNDS.south && lng >= MAP_BOUNDS.west && lng <= MAP_BOUNDS.east;
}

function latLngToXY(lat, lng) {
  return {
    x: ((lng - MAP_BOUNDS.west) / (MAP_BOUNDS.east - MAP_BOUNDS.west)) * 100,
    y: ((MAP_BOUNDS.north - lat) / (MAP_BOUNDS.north - MAP_BOUNDS.south)) * 100
  };
}

function xyToLatLng(x, y) {
  return {
    lat: MAP_BOUNDS.north - (y / 100) * (MAP_BOUNDS.north - MAP_BOUNDS.south),
    lng: MAP_BOUNDS.west + (x / 100) * (MAP_BOUNDS.east - MAP_BOUNDS.west)
  };
}

// Melapor boleh dari mana saja. Lokasi & waktu diambil dari foto (EXIF), bukan dari posisi pengirim.
function requestGPS() {
  if (!navigator.geolocation) { gpsStatus = "error"; updateCameraClock(); return; }
  gpsStatus = "loading";
  updateCameraClock();
  navigator.geolocation.getCurrentPosition(
    (pos) => {
      gps = { lat: pos.coords.latitude, lng: pos.coords.longitude, acc: pos.coords.accuracy };
      gpsStatus = "ok";
      updateCameraClock();
      if (!photoData) pickNearest(gps.lat, gps.lng);
    },
    () => { gpsStatus = "error"; updateCameraClock(); },
    { enableHighAccuracy: true, timeout: 10000, maximumAge: 30000 }
  );
}

// Pilih gedung terdekat dari sebuah koordinat (jika di dalam peta kampus)
function pickNearest(lat, lng) {
  if (locationManual || !insideBounds(lat, lng)) return false;
  const me = latLngToXY(lat, lng);
  const select = document.getElementById("inputLocation");
  let best = null, min = Infinity;
  [...select.options].forEach((o) => {
    const d = Math.hypot(me.x - Number(o.dataset.x), me.y - Number(o.dataset.y));
    if (d < min) { min = d; best = o; }
  });
  if (!best) return false;
  select.value = best.value;
  updateAutoRouting();
  showToast(`📍 Lokasi terdeteksi: ${best.text}`);
  return true;
}

function coordText() {
  if (gps) return `${gps.lat.toFixed(5)}° N, ${gps.lng.toFixed(5)}° E`;
  const sel = document.getElementById("inputLocation");
  const o = sel.options[sel.selectedIndex];
  const c = xyToLatLng(Number(o.dataset.x), Number(o.dataset.y));
  return `${c.lat.toFixed(5)}° N, ${c.lng.toFixed(5)}° E`;
}

function updateCameraClock() {
  const wm = document.getElementById("cameraWatermark");
  const tag = document.getElementById("gpsTag");
  if (!wm || !tag) return;
  wm.textContent = `${coordText()} • ${new Date().toLocaleTimeString("id-ID")} WIB`;
  if (gpsStatus === "loading") tag.textContent = "⏳ Mencari GPS...";
  else if (gpsStatus === "error") tag.textContent = "⚠️ GPS tidak aktif (pilih lokasi manual)";
  else if (gpsStatus === "ok" && insideBounds(gps.lat, gps.lng)) tag.textContent = "📍 Anda berada di area kampus USU";
  else if (gpsStatus === "ok") tag.textContent = "🏠 Di luar kampus - tetap bisa melapor";
  else tag.textContent = "📍 Lokasi dibaca dari foto";
}

// Baca lokasi & waktu ambil foto dari data EXIF (berlaku untuk foto kamera maupun galeri)
async function readPhotoMeta(file) {
  let lat = null, lng = null, time = new Date(file.lastModified || Date.now());
  try {
    const g = await exifr.gps(file);
    if (g && g.latitude != null) { lat = g.latitude; lng = g.longitude; }
  } catch (e) {}
  try {
    const t = await exifr.parse(file, { tiff: true, exif: true });
    if (t && t.DateTimeOriginal) time = t.DateTimeOriginal;
  } catch (e) {}
  // Foto baru saja diambil tapi EXIF tanpa lokasi: pakai GPS perangkat
  const fresh = Date.now() - time.getTime() < 3 * 60 * 1000;
  if (lat == null && fresh && gps) { lat = gps.lat; lng = gps.lng; }
  return { lat, lng, time };
}

async function handlePhoto(e) {
  const file = e.target.files[0];
  if (!file) return;
  requestGPS();
  try {
    const m = await readPhotoMeta(file);
    photoMeta = m;
    const where = m.lat != null ? `${m.lat.toFixed(5)}° N, ${m.lng.toFixed(5)}° E` : "Lokasi foto tidak terekam";
    photoData = await compressImage(file, `${where} • ${m.time.toLocaleString("id-ID")}`);
    const prev = document.getElementById("photoPreview");
    prev.src = photoData;
    prev.classList.remove("hidden");
    document.getElementById("cameraPrompt").classList.add("hidden");
    document.getElementById("retakeBtn").classList.remove("hidden");
    if (m.lat == null) showToast("ℹ️ Lokasi foto tidak terbaca. Pilih gedung secara manual.");
    else if (insideBounds(m.lat, m.lng)) { if (!pickNearest(m.lat, m.lng)) showToast("✅ Foto diambil di area kampus."); }
    else showToast("⚠️ Foto diambil di luar area kampus. Pastikan gedung yang dipilih sudah benar.");
  } catch (err) {
    photoData = null; photoMeta = null;
    showToast("⚠️ Foto tidak bisa dibaca. Coba foto lain.");
  }
}

function resetPhotoUI() {
  photoData = null;
  photoMeta = null;
  locationManual = false;
  document.getElementById("photoPreview").classList.add("hidden");
  document.getElementById("cameraPrompt").classList.remove("hidden");
  document.getElementById("retakeBtn").classList.add("hidden");
  document.getElementById("inputCategory").value = "";
  document.querySelectorAll(".cat-card").forEach((c) => c.classList.remove("active"));
}

// ---------- Kirim laporan ----------
async function submitReport(e) {
  e.preventDefault();
  const form = e.target;
  if (!photoData) { showToast("📷 Ambil foto kerusakan dulu."); return; }
  const category = document.getElementById("inputCategory").value;
  if (!category) { showToast("⚠️ Pilih jenis kerusakan dulu."); return; }

  const locSelect = document.getElementById("inputLocation");
  const selectedOpt = locSelect.options[locSelect.selectedIndex];
  const location = locSelect.value;
  const desc = document.getElementById("inputDesc").value.trim();
  let title = document.getElementById("inputTitle").value.trim();
  if (!title) title = `${category} - ${selectedOpt.text}`;

  const severityMap = { "K3L & Bahaya Fisik": 5, "Listrik & Penerangan": 4, "Infrastruktur Gedung": 3, "Kebersihan & Pertamanan": 2 };
  const clamp = (v) => Math.max(3, Math.min(97, v));
  let x, y;
  if (photoMeta && photoMeta.lat != null && insideBounds(photoMeta.lat, photoMeta.lng) && !locationManual) {
    const p = latLngToXY(photoMeta.lat, photoMeta.lng);
    x = clamp(p.x); y = clamp(p.y);
  } else {
    x = clamp(Number(selectedOpt.dataset.x) + (Math.random() * 2 - 1));
    y = clamp(Number(selectedOpt.dataset.y) + (Math.random() * 2 - 1));
  }

  const btn = form.querySelector("button[type=submit]");
  btn.disabled = true;
  let unit;
  try {
    const photoUrl = await uploadDataUrl(photoData, `${currentUser.id}/${Date.now()}.jpg`);
    const { data, error } = await sb.from("reports").insert({
      user_id: currentUser.id, title, location, category,
      unit: getTargetUnit(location, category), description: desc,
      severity_weight: severityMap[category] || 3, x, y, photo_url: photoUrl
    }).select().single();
    if (error) throw error;
    await sb.from("upvotes").insert({ user_id: currentUser.id, report_id: data.id }); // dukungan dari pelapor sendiri
    data.upvotes = 1;
    votedIds.add(data.id);
    profileStats.validUpvotes = votedIds.size;
    reports.unshift(mapReport(data));
    unit = data.unit;
  } catch (err) {
    showToast("⚠️ Gagal mengirim laporan: " + (err.message || err));
    btn.disabled = false;
    return;
  }
  btn.disabled = false;
  form.reset();
  resetPhotoUI();
  updateAutoRouting();
  showToast(`✅ Laporan diteruskan ke ${unit}!`);
  switchPortalTab("tabPeta", document.querySelector(".sub-nav-tabs .tab-btn"));
  refreshAll();
}

// ---------- Profil ----------
function getRankTitle(level) {
  if (level >= 3) return "🛡️ Duta Kampus";
  if (level === 2) return "🌟 Pelapor Aktif";
  return "🌱 Pelapor Baru";
}

function renderProfile() {
  const level = Math.max(1, Math.floor(userPoints / LEVEL_STEP));
  const pct = Math.max(0, Math.min(100, ((userPoints % LEVEL_STEP) / LEVEL_STEP) * 100));
  const mine = reports.filter((r) => r.mine);

  document.getElementById("userPointsBadge").textContent = `⭐ ${userPoints} Poin`;
  document.getElementById("profPoints").textContent = userPoints;
  document.getElementById("profLevel").textContent = `Level ${level}`;
  document.getElementById("profRank").textContent = getRankTitle(level);
  document.getElementById("histRank").textContent = getRankTitle(level);
  document.getElementById("profLevelFill").style.width = `${pct}%`;
  document.getElementById("profLevelHint").textContent =
    `${LEVEL_STEP - (userPoints % LEVEL_STEP)} poin lagi menuju Level ${level + 1}`;
  document.getElementById("profAvatar").textContent =
    USER_NAME.split(" ").slice(0, 2).map((w) => w[0]).join("").toUpperCase();

  document.getElementById("profStatReports").textContent = mine.length;
  document.getElementById("profStatDone").textContent = mine.filter((r) => r.status === "Selesai").length;
  document.getElementById("profStatVotes").textContent = profileStats.validUpvotes;

  document.getElementById("pointHistoryList").innerHTML = pointHistory.map((p) => `
    <div class="point-item">
      <div><strong>${esc(p.title)}</strong><small>${esc(p.date)}</small></div>
      <span class="point-plus">+${p.pts}</span>
    </div>`).join("");
}

// ---------- Inisialisasi ----------
(async function init() {
  currentUser = await requireAuth("user");
  if (!currentUser) return;
  await loadData();
  setInterval(updateCameraClock, 1000);
  updateAutoRouting();
  requestGPS();
  updateCameraClock();
  refreshAll();
})();


setInterval(async () => { await loadData(); refreshAll(); }, 30000); // cek tiap 30 detik