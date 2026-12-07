
/* =====================================
   GAMESTORE - LOGIN ADMINISTRATOR
   ===================================== */

// EMAIL ADMINISTRATOR YANG DIIZINKAN
const ALLOWED_EMAILS = [
  "marioriwu4@gmail.com",
  "mariozentha1@gmail.com"
];

// PERIKSA KONFIGURASI
const SUPABASE_URL = window.GAMESTORE_SUPABASE_URL;
const SUPABASE_KEY = window.GAMESTORE_SUPABASE_ANON_KEY;

const $ = (id) => document.getElementById(id);

let client = null;
let currentUser = null;

// BATAS WAKTU PERMINTAAN
function withTimeout(promise, ms = 15000) {
  return Promise.race([
    promise,
    new Promise((_, reject) => {
      setTimeout(
        () => reject(new Error(
          "Koneksi terlalu lama. Periksa internet dan konfigurasi Supabase."
        )),
        ms
      );
    })
  ]);
}

// PESAN LOGIN
function showLoginMessage(message, color = "red") {
  const element = $("authMessage");
  if (!element) return;

  element.textContent = message;
  element.style.color = color;
}

// TAMPILKAN DASHBOARD
function openDashboard(user) {
  currentUser = user;

  $("authScreen").classList.add("hidden");
  $("appScreen").classList.remove("hidden");

  $("profileEmail").textContent = user.email;

  $("pageHeading").textContent = "Dashboard";
  $("todayLabel").textContent =
    new Date().toLocaleDateString("id-ID", {
      weekday: "long",
      day: "2-digit",
      month: "long",
      year: "numeric"
    });

  navigate("dashboard");
}

// NAVIGASI MENU
function navigate(page) {
  document.querySelectorAll(".page").forEach(section => {
    section.classList.remove("active");
    section.classList.add("hidden");
  });

  const selected = $("page-" + page);

  if (selected) {
    selected.classList.remove("hidden");
    selected.classList.add("active");
  }

  document.querySelectorAll("[data-page]").forEach(button => {
    button.classList.toggle(
      "active",
      button.dataset.page === page
    );
  });

  const titles = {
    dashboard: "Dashboard",
    products: "Data Barang",
    sales: "Transaksi Baru",
    history: "Riwayat Transaksi",
    reports: "Laporan Penjualan"
  };

  $("pageHeading").textContent =
    titles[page] || "Dashboard";
}

// PROSES LOGIN
async function handleLogin(event) {
  event.preventDefault();

  const email = $("authEmail").value.trim().toLowerCase();
  const password = $("authPassword").value;

  const button = $("authSubmit");

  if (!ALLOWED_EMAILS.includes(email)) {
    showLoginMessage("Email tidak terdaftar sebagai administrator.");
    return;
  }

  if (!password) {
    showLoginMessage("Masukkan password Anda.");
    return;
  }

  button.disabled = true;
  button.textContent = "Sedang masuk...";

  showLoginMessage("Menghubungkan ke Supabase...", "#3659d9");

  try {
    if (!client) {
      throw new Error("Supabase belum berhasil diinisialisasi.");
    }

    const result = await withTimeout(
      client.auth.signInWithPassword({
        email: email,
        password: password
      })
    );

    if (result.error) {
      throw result.error;
    }

    if (!result.data.user || !result.data.session) {
      throw new Error("Sesi login tidak berhasil dibuat.");
    }

    showLoginMessage("Login berhasil!", "green");

    openDashboard(result.data.user);

    $("authPassword").value = "";

  } catch (error) {
    console.error("LOGIN ERROR:", error);

    let message = error.message || "Login gagal.";

    if (message.includes("Invalid login credentials")) {
      message = "Email atau password salah.";
    }

    showLoginMessage(message);

  } finally {
    button.disabled = false;
    button.textContent = "Masuk ke aplikasi";
  }
}

// KELUAR DARI APLIKASI
async function logout() {
  try {
    const { error } = await client.auth.signOut();

    if (error) throw error;

    currentUser = null;

    $("appScreen").classList.add("hidden");
    $("authScreen").classList.remove("hidden");

    $("authPassword").value = "";
    showLoginMessage("Anda sudah keluar.", "green");

  } catch (error) {
    alert("Gagal keluar: " + error.message);
  }
}

// INISIALISASI APLIKASI
async function initializeApp() {
  try {
    if (!window.supabase) {
      throw new Error("Library Supabase gagal dimuat. Periksa koneksi internet.");
    }

    if (!SUPABASE_URL || !SUPABASE_KEY ||
        SUPABASE_KEY.includes("MASUKKAN_")) {
      throw new Error("URL atau Publishable Key Supabase belum diisi.");
    }

    client = window.supabase.createClient(
      SUPABASE_URL,
      SUPABASE_KEY,
      {
        auth: {
          persistSession: true,
          autoRefreshToken: true,
          detectSessionInUrl: true
        }
      }
    );

    // FORM LOGIN
    $("authForm").addEventListener(
      "submit",
      handleLogin
    );

    // TOMBOL LOGOUT
    $("logoutButton").addEventListener(
      "click",
      logout
    );

    // MENU NAVIGASI
    document.querySelectorAll("[data-page]").forEach(button => {
      button.addEventListener("click", () => {
        navigate(button.dataset.page);
      });
    });

    // TOMBOL BUKA HALAMAN
    document.querySelectorAll("[data-open-page]").forEach(button => {
      button.addEventListener("click", () => {
        navigate(button.dataset.openPage);
      });
    });

    // MENU MOBILE
    const menuButton = $("menuButton");

    if (menuButton) {
      menuButton.addEventListener("click", () => {
        $("sidebar").classList.toggle("sidebar-open");
      });
    }

    // PERIKSA SESI SEBELUMNYA
    const { data, error } = await withTimeout(
      client.auth.getSession()
    );

    if (error) throw error;

    if (data.session) {
      const user = data.session.user;

      if (ALLOWED_EMAILS.includes(
        user.email.toLowerCase()
      )) {
        openDashboard(user);
      } else {
        await client.auth.signOut();
      }
    }

    console.log("GameStore berhasil diinisialisasi.");

  } catch (error) {
    console.error("INIT ERROR:", error);
    showLoginMessage(error.message);
  }
}

// JALANKAN APLIKASI
document.addEventListener(
  "DOMContentLoaded",
  initializeApp
);
