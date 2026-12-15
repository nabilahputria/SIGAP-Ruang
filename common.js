// =====================================================
// common.js - dipakai oleh index.html, login.html, dan admin/index.html
// =====================================================
const SUPABASE_URL = "https://sufknaofkylnnhkirguw.supabase.co";
const SUPABASE_KEY = "sb_publishable_Ezqi6cDMIw1xbMiAlRZaAQ_eGbwFl_h"; // publishable key: aman di frontend
const sb = supabase.createClient(SUPABASE_URL, SUPABASE_KEY);

const ROOT = new URL(".", document.currentScript.src).href;
const LOGIN_URL = ROOT + "login.html";
const HOME_URL = ROOT + "index.html";
const ADMIN_URL = ROOT + "admin/index.html";
const HOUR = 36e5;
let currentUser = null;

// Pastikan sudah login & role sesuai. Jika tidak, diarahkan ke halaman yang benar.
// Catatan: ini hanya untuk kenyamanan (UX). Keamanan sebenarnya ada di RLS database.
async function requireAuth(role) {
  const { data: { session } } = await sb.auth.getSession();
  if (!session) { location.replace(LOGIN_URL); return null; }
  const { data: p } = await sb.from("profiles").select("role").eq("id", session.user.id).single();
  const myRole = (p && p.role) || "user";
  if (myRole !== role) { location.replace(myRole === "admin" ? ADMIN_URL : HOME_URL); return null; }
  document.documentElement.style.visibility = "visible";
  return session.user;
}

async function goByRole(user) {
  const { data: p } = await sb.from("profiles").select("role").eq("id", user.id).single();
  location.replace(p && p.role === "admin" ? ADMIN_URL : HOME_URL);
}

async function logout() {
  await sb.auth.signOut();
  location.replace(LOGIN_URL);
}

// Baris database -> bentuk objek yang dipakai tampilan
function mapReport(r) {
  return {
    id: r.id, title: r.title, location: r.location, category: r.category, unit: r.unit,
    desc: r.description, severityWeight: r.severity_weight, upvotes: r.upvotes,
    createdAt: new Date(r.created_at).getTime(), status: r.status,
    x: Number(r.x), y: Number(r.y), photo: r.photo_url,
    afterProof: r.after_proof, afterPhoto: r.after_photo_url,
    mine: !!currentUser && r.user_id === currentUser.id
  };
}

// Upload foto (data URL hasil kompres) ke Supabase Storage, kembalikan URL publiknya
async function uploadDataUrl(dataUrl, path) {
  const blob = await (await fetch(dataUrl)).blob();
  const { error } = await sb.storage.from("report-photos").upload(path, blob, { contentType: "image/jpeg" });
  if (error) throw error;
  return sb.storage.from("report-photos").getPublicUrl(path).data.publicUrl;
}

function esc(s) {
  return String(s ?? "").replace(/[&<>"']/g, (c) =>
    ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
}

function showToast(message) {
  const toast = document.getElementById("toastNotification");
  toast.textContent = message;
  toast.classList.remove("hidden");
  clearTimeout(showToast.t);
  showToast.t = setTimeout(() => toast.classList.add("hidden"), 3500);
}

function hoursPending(r) {
  return Math.max(0, (Date.now() - r.createdAt) / HOUR);
}

function calculatePriorityScore(r) {
  if (r.status === "Selesai") return 0;
  return (r.severityWeight * 10 + r.upvotes * 3 + hoursPending(r) * 0.5).toFixed(1);
}

function photoBlock(r) {
  if (!r.photo && !r.afterPhoto) return "";
  const before = r.photo ? `<figure><img src="${r.photo}" alt="Foto laporan" /><figcaption>Before</figcaption></figure>` : "";
  const after = r.afterPhoto ? `<figure><img src="${r.afterPhoto}" alt="Foto perbaikan" /><figcaption>After</figcaption></figure>` : "";
  return `<div class="ba-grid">${before}${after}</div>`;
}

function compressImage(file, stampText, maxW = 1280, quality = 0.75) {
  return new Promise((resolve, reject) => {
    const fr = new FileReader();
    fr.onerror = reject;
    fr.onload = () => {
      const img = new Image();
      img.onerror = reject;
      img.onload = () => {
        const s = Math.min(1, maxW / img.width);
        const c = document.createElement("canvas");
        c.width = Math.round(img.width * s);
        c.height = Math.round(img.height * s);
        const ctx = c.getContext("2d");
        ctx.drawImage(img, 0, 0, c.width, c.height);
        if (stampText) {
          const fs = Math.max(13, Math.round(c.width / 70)); // ukuran cap ikut skala foto
          ctx.font = `${fs}px monospace`;
          const w = ctx.measureText(stampText).width + fs;
          const h = fs + 10;
          ctx.fillStyle = "rgba(0,0,0,0.6)";
          ctx.fillRect(c.width - w - 6, c.height - h - 6, w, h);
          ctx.fillStyle = "#fff";
          ctx.fillText(stampText, c.width - w - 6 + fs / 2, c.height - 6 - Math.round((h - fs) / 2) - 2);
        }
        resolve(c.toDataURL("image/jpeg", quality));
      };
      img.src = fr.result;
    };
    fr.readAsDataURL(file);
  });
}

// ---------- Lightbox: klik foto untuk memperbesar ----------
(function () {
  const css = document.createElement("style");
  css.textContent = `
    .ba-grid img, #photoPreview { cursor: zoom-in; }
    #lightbox { position: fixed; inset: 0; z-index: 9999; background: rgba(2,6,23,.92); display: none; flex-direction: column; align-items: center; justify-content: center; padding: 16px; }
    #lightbox.open { display: flex; }
    #lightbox img { max-width: 96vw; max-height: 78vh; object-fit: contain; border-radius: 8px; background: #000; }
    #lightbox .lb-bar { color: #fff; margin-top: 14px; display: flex; gap: 10px; align-items: center; justify-content: center; flex-wrap: wrap; font-size: 14px; }
    #lightbox .lb-btn { background: rgba(255,255,255,.16); color: #fff; border: none; border-radius: 8px; padding: 8px 14px; font-size: 14px; cursor: pointer; text-decoration: none; }
    #lightbox .lb-btn:hover { background: rgba(255,255,255,.28); }
    #lightbox .lb-close { position: absolute; top: 14px; right: 14px; font-size: 18px; }
  `;
  document.head.appendChild(css);

  let el = null, list = [], idx = 0;

  function build() {
    el = document.createElement("div");
    el.id = "lightbox";
    el.innerHTML = `
      <button class="lb-btn lb-close" type="button" aria-label="Tutup">✕</button>
      <img alt="Foto diperbesar" />
      <div class="lb-bar">
        <button class="lb-btn lb-nav lb-prev" type="button">‹ Sebelumnya</button>
        <span class="lb-cap"></span>
        <button class="lb-btn lb-nav lb-next" type="button">Berikutnya ›</button>
        <a class="lb-btn lb-open" target="_blank" rel="noopener">Buka ukuran penuh ↗</a>
      </div>`;
    el.addEventListener("click", (e) => {
      if (e.target === el || e.target.closest(".lb-close")) close();
      else if (e.target.closest(".lb-prev")) step(-1);
      else if (e.target.closest(".lb-next")) step(1);
    });
    document.body.appendChild(el);
  }

  function render() {
    const it = list[idx];
    el.querySelector("img").src = it.src;
    el.querySelector(".lb-cap").textContent = it.cap + (list.length > 1 ? ` (${idx + 1}/${list.length})` : "");
    el.querySelector(".lb-open").href = it.src;
    el.querySelectorAll(".lb-nav").forEach((b) => (b.style.display = list.length > 1 ? "" : "none"));
  }

  function open(items, i) {
    if (!el) build();
    list = items; idx = i;
    render();
    el.classList.add("open");
    document.body.style.overflow = "hidden";
  }
  function close() { el.classList.remove("open"); document.body.style.overflow = ""; }
  function step(d) { idx = (idx + d + list.length) % list.length; render(); }

  document.addEventListener("click", (e) => {
    const img = e.target.closest(".ba-grid img, #photoPreview");
    if (!img || !img.src) return;
    const grid = img.closest(".ba-grid");
    const imgs = grid ? [...grid.querySelectorAll("img")] : [img];
    open(imgs.map((m) => {
      const cap = m.closest("figure") && m.closest("figure").querySelector("figcaption");
      return { src: m.src, cap: cap ? cap.textContent : "Foto laporan" };
    }), imgs.indexOf(img));
  });

  document.addEventListener("keydown", (e) => {
    if (!el || !el.classList.contains("open")) return;
    if (e.key === "Escape") close();
    else if (e.key === "ArrowLeft" && list.length > 1) step(-1);
    else if (e.key === "ArrowRight" && list.length > 1) step(1);
  });
})();
