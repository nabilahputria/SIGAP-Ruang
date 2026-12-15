// =====================================================
// admin/admin.js - Dasbor Sarpras (hanya role admin)
// =====================================================
let reports = [];
let pendingFinishId = null;

async function loadReports() {
  const { data, error } = await sb.from("reports").select("*").order("created_at", { ascending: false });
  if (error) { showToast("⚠️ Gagal memuat laporan: " + error.message); return; }
  reports = data.map(mapReport);
  renderAdminDashboard();
}

function renderAdminDashboard() {
  document.getElementById("statTotal").textContent = reports.length;
  document.getElementById("statMenunggu").textContent = reports.filter((r) => r.status === "Menunggu").length;
  document.getElementById("statDiproses").textContent = reports.filter((r) => r.status === "Diproses").length;
  document.getElementById("statSelesai").textContent = reports.filter((r) => r.status === "Selesai").length;

  const sorted = [...reports].sort((a, b) => Number(calculatePriorityScore(b)) - Number(calculatePriorityScore(a)));
  const tbody = document.getElementById("adminTableBody");
  tbody.innerHTML = "";

  sorted.forEach((item) => {
    let actionHtml = `<span>✅ Tuntas</span>`;
    if (item.status === "Menunggu") {
      actionHtml = `<button class="action-btn btn-process" onclick="processTicket(${item.id})">Proses Tiket</button>`;
    } else if (item.status === "Diproses") {
      actionHtml = `<button class="action-btn btn-finish" onclick="openProofModal(${item.id})">Selesaikan & Bukti</button>`;
    }
    const tr = document.createElement("tr");
    tr.innerHTML = `
      <td><span class="score-pill">${item.status === "Selesai" ? "-" : calculatePriorityScore(item) + " pts"}</span></td>
      <td>
        <strong>${esc(item.title)}</strong><br />
        <small style="color:#64748b">📍 ${esc(item.location)} (${esc(item.category)})</small>
        ${photoBlock(item)}
      </td>
      <td>${esc(item.unit)}</td>
      <td>👍 ${item.upvotes}</td>
      <td><span class="status-badge status-${item.status}">${item.status}</span></td>
      <td>${actionHtml}</td>`;
    tbody.appendChild(tr);
  });
}

async function processTicket(id) {
  const item = reports.find((r) => r.id === id);
  if (!item) return;
  const { error } = await sb.from("reports").update({ status: "Diproses" }).eq("id", id);
  if (error) { showToast("⚠️ Gagal: " + error.message); return; }
  item.status = "Diproses";
  showToast(`🟡 Tiket "${item.title}" sedang diproses petugas.`);
  renderAdminDashboard();
}

function openProofModal(id) {
  pendingFinishId = id;
  document.getElementById("proofPhotoInput").value = "";
  document.getElementById("proofModal").classList.remove("hidden");
}

function closeProofModal() {
  pendingFinishId = null;
  document.getElementById("proofModal").classList.add("hidden");
}

async function confirmFinishTicket() {
  const item = reports.find((r) => r.id === pendingFinishId);
  if (!item) return;
  const note = document.getElementById("proofNoteInput").value.trim() || "Perbaikan selesai dilakukan oleh tim Sarpras USU.";
  const file = document.getElementById("proofPhotoInput").files[0];
  let afterUrl = null;
  try {
    if (file) {
      const data = await compressImage(file, `Selesai • ${new Date().toLocaleString("id-ID")}`);
      afterUrl = await uploadDataUrl(data, `after/${item.id}-${Date.now()}.jpg`);
    }
    const { error } = await sb.from("reports")
      .update({ status: "Selesai", after_proof: note, after_photo_url: afterUrl }).eq("id", item.id);
    if (error) throw error;
  } catch (err) {
    showToast("⚠️ Gagal menyimpan: " + (err.message || err));
    return;
  }
  item.status = "Selesai"; item.afterProof = note; item.afterPhoto = afterUrl;
  closeProofModal();
  showToast(`🟢 Tiket "${item.title}" ditandai selesai (pelapor otomatis dapat poin).`);
  renderAdminDashboard();
}

(async function init() {
  currentUser = await requireAuth("admin");
  if (!currentUser) return;
  document.getElementById("adminEmail").textContent = currentUser.email;
  await loadReports();
  setInterval(loadReports, 30000);
})();
