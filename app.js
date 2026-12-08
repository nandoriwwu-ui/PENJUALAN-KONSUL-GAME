
document.addEventListener("DOMContentLoaded", () => {
  // Hubungkan ke Supabase
  const supabaseClient = window.supabase.createClient(
    window.GAMESTORE_SUPABASE_URL,
    window.GAMESTORE_SUPABASE_ANON_KEY
  );

  // Cari elemen berdasarkan ID
  const loginForm =
    document.getElementById("loginForm") ||
    document.getElementById("authForm");

  const loginScreen =
    document.getElementById("loginScreen") ||
    document.getElementById("authScreen") ||
    document.getElementById("loginPage");

  const appScreen =
    document.getElementById("appScreen") ||
    document.getElementById("dashboard") ||
    document.getElementById("appPage");

  const emailInput =
    document.getElementById("email") ||
    document.getElementById("authEmail");

  const passwordInput =
    document.getElementById("password") ||
    document.getElementById("authPassword");

  const message =
    document.getElementById("loginMessage");

  function tampilkanPesan(teks) {
    if (message) message.textContent = teks;
    console.log(teks);
  }

  function bukaDashboard(email) {
    if (!loginScreen || !appScreen) {
      tampilkanPesan(
        "Elemen halaman login atau dashboard tidak ditemukan. Periksa ID di index.html."
      );
      return;
    }

    loginScreen.hidden = true;
    loginScreen.style.setProperty("display", "none", "important");

    appScreen.hidden = false;
    appScreen.style.setProperty("display", "block", "important");

    const userEmail = document.getElementById("userEmail");
    if (userEmail) userEmail.textContent = email;

    tampilkanPesan("Login berhasil.");
  }

  if (!loginForm || !emailInput || !passwordInput) {
    tampilkanPesan(
      "Form login tidak ditemukan. Periksa ID loginForm, email, dan password di index.html."
    );
    return;
  }

  if (!window.GAMESTORE_SUPABASE_URL ||
      !window.GAMESTORE_SUPABASE_ANON_KEY) {
    tampilkanPesan("Konfigurasi Supabase belum terbaca. Periksa config.js.");
    return;
  }

  loginForm.addEventListener("submit", async (event) => {
    event.preventDefault();

    const email = emailInput.value.trim();
    const password = passwordInput.value;

    if (!email || !password) {
      tampilkanPesan("Email dan password wajib diisi.");
      return;
    }

    tampilkanPesan("Sedang memeriksa akun...");

    try {
      const { data, error } =
        await supabaseClient.auth.signInWithPassword({
          email,
          password
        });

      if (error) throw error;

      if (!data.user) {
        throw new Error("Akun tidak ditemukan.");
      }

      console.log("Login Supabase berhasil:", data.user);

      bukaDashboard(data.user.email);

    } catch (error) {
      console.error("Kesalahan login:", error);
      tampilkanPesan("Login gagal: " + error.message);
    }
  });

  const logoutButton = document.getElementById("logoutButton");

  if (logoutButton) {
    logoutButton.addEventListener("click", async () => {
      const { error } = await supabaseClient.auth.signOut();

      if (error) {
        tampilkanPesan("Gagal keluar: " + error.message);
        return;
      }

      if (appScreen) {
        appScreen.hidden = true;
        appScreen.style.setProperty("display", "none", "important");
      }

      if (loginScreen) {
        loginScreen.hidden = false;
        loginScreen.style.removeProperty("display");
      }
    });
  }
});
