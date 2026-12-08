
// =====================================
// GAMESTORE - LOGIN SUPABASE
// =====================================

const $ = id => document.getElementById(id);

let supabaseClient;

document.addEventListener("DOMContentLoaded", async () => {

    // Periksa konfigurasi
    if (!window.supabase) {
        showMessage("Library Supabase tidak ditemukan.");
        return;
    }

    if (
        !window.GAMESTORE_SUPABASE_URL ||
        !window.GAMESTORE_SUPABASE_ANON_KEY ||
        window.GAMESTORE_SUPABASE_ANON_KEY ===
            "MASUKKAN_PUBLISHABLE_KEY_SUPABASE_ANDA"
    ) {
        showMessage("Konfigurasi Supabase belum diisi dengan benar.");
        return;
    }

    // Hubungkan ke Supabase
    supabaseClient = window.supabase.createClient(
        window.GAMESTORE_SUPABASE_URL,
        window.GAMESTORE_SUPABASE_ANON_KEY
    );

    // Form login
    $("authForm").addEventListener("submit", handleLogin);

    // Tombol keluar
    $("logoutButton").addEventListener("click", handleLogout);

    // Pulihkan sesi jika sebelumnya sudah login
    await restoreLogin();
});


// =====================================
// PESAN LOGIN
// =====================================

function showMessage(message) {
    const messageElement = $("loginMessage");

    if (messageElement) {
        messageElement.textContent = message;
    }
}


// =====================================
// PROSES LOGIN
// =====================================

async function handleLogin(event) {
    event.preventDefault();

    const email = $("authEmail").value.trim().toLowerCase();
    const password = $("authPassword").value;

    const button = $("loginButton");

    button.disabled = true;
    button.textContent = "Sedang memeriksa...";
    showMessage("");

    try {
        const { data, error } =
            await supabaseClient.auth.signInWithPassword({
                email: email,
                password: password
            });

        if (error) {
            throw error;
        }

        if (!data.user) {
            throw new Error("Akun pengguna tidak ditemukan.");
        }

        // Ambil peran pengguna dari tabel profiles
        const { data: profile, error: profileError } =
            await supabaseClient
                .from("profiles")
                .select("email, role")
                .eq("id", data.user.id)
                .single();

        if (profileError) {
            await supabaseClient.auth.signOut();
            throw new Error(
                "Profil pengguna belum terdaftar. Periksa tabel profiles di Supabase."
            );
        }

        // Periksa peran
        if (!["admin", "customer"].includes(profile.role)) {
            await supabaseClient.auth.signOut();
            throw new Error("Peran pengguna tidak dikenali.");
        }

        showApplication(data.user, profile.role);

    } catch (error) {
        console.error("Kesalahan login:", error);
        showMessage("Login gagal: " + error.message);

    } finally {
        button.disabled = false;
        button.textContent = "Masuk ke Aplikasi";
    }
}


// =====================================
// TAMPILKAN HALAMAN SESUAI PERAN
// =====================================

function showApplication(user, role) {
    $("authScreen").classList.add("hidden");
    $("appScreen").classList.remove("hidden");

    $("userEmail").textContent = user.email;

    $("adminPanel").classList.add("hidden");
    $("customerPanel").classList.add("hidden");

    if (role === "admin") {
        $("adminPanel").classList.remove("hidden");
    }

    if (role === "customer") {
        $("customerPanel").classList.remove("hidden");
    }
}


// =====================================
// PULIHKAN LOGIN
// =====================================

async function restoreLogin() {
    try {
        const { data, error } =
            await supabaseClient.auth.getSession();

        if (error) throw error;

        if (!data.session) return;

        const user = data.session.user;

        const { data: profile, error: profileError } =
            await supabaseClient
                .from("profiles")
                .select("email, role")
                .eq("id", user.id)
                .single();

        if (profileError) {
            await supabaseClient.auth.signOut();
            return;
        }

        showApplication(user, profile.role);

    } catch (error) {
        console.error("Gagal memulihkan sesi:", error);
    }
}


// =====================================
// LOGOUT
// =====================================

async function handleLogout() {
    const { error } = await supabaseClient.auth.signOut();

    if (error) {
        alert("Gagal keluar: " + error.message);
        return;
    }

    $("appScreen").classList.add("hidden");
    $("authScreen").classList.remove("hidden");

    $("authForm").reset();
    showMessage("Anda berhasil keluar.");
}
