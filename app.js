
const supabaseClient = window.supabase.createClient(
    window.GAMESTORE_SUPABASE_URL,
    window.GAMESTORE_SUPABASE_ANON_KEY
);

const $ = id => document.getElementById(id);

// Tampilkan pesan
function message(text) {
    $("loginMessage").textContent = text;
}

// Tampilkan dashboard sesuai peran
function openDashboard(user, role) {
    $("loginScreen").classList.add("hidden");
    $("appScreen").classList.remove("hidden");

    $("adminDashboard").classList.add("hidden");
    $("customerDashboard").classList.add("hidden");

    $("userEmail").textContent = user.email;

    if (role === "admin") {
        $("adminDashboard").classList.remove("hidden");
    } else if (role === "customer") {
        $("customerDashboard").classList.remove("hidden");
    } else {
        throw new Error("Peran akun tidak dikenali.");
    }
}

// Ambil profil dan peran pengguna
async function getUserProfile(user) {
    const { data, error } = await supabaseClient
        .from("profiles")
        .select("email, role")
        .eq("id", user.id)
        .single();

    if (error) {
        throw new Error(
            "Login berhasil, tetapi profil tidak ditemukan. " +
            "Periksa tabel profiles di Supabase."
        );
    }

    return data;
}

// Proses login
$("loginForm").addEventListener("submit", async function(event) {
    event.preventDefault();

    const email = $("email").value.trim().toLowerCase();
    const password = $("password").value;
    const button = $("loginButton");

    button.disabled = true;
    button.textContent = "Memeriksa akun...";
    message("Sedang menghubungkan ke Supabase...");

    try {
        const { data, error } = await supabaseClient.auth
            .signInWithPassword({
                email: email,
                password: password
            });

        if (error) {
            throw error;
        }

        const profile = await getUserProfile(data.user);

        if (profile.role !== "admin" &&
            profile.role !== "customer") {
            throw new Error("Peran akun tidak valid.");
        }

        openDashboard(data.user, profile.role);
        message("");

    } catch (error) {
        console.error("Login gagal:", error);
        message(error.message);

        // Keluar dari sesi jika profil gagal diperiksa
        await supabaseClient.auth.signOut();

    } finally {
        button.disabled = false;
        button.textContent = "Masuk ke Aplikasi";
    }
});

// Pulihkan sesi saat halaman dibuka kembali
async function restoreSession() {
    const { data, error } =
        await supabaseClient.auth.getSession();

    if (error || !data.session) return;

    try {
        const user = data.session.user;
        const profile = await getUserProfile(user);
        openDashboard(user, profile.role);
    } catch (error) {
        console.error(error);
        await supabaseClient.auth.signOut();
    }
}

// Logout
$("logoutButton").addEventListener("click", async function() {
    const { error } = await supabaseClient.auth.signOut();

    if (error) {
        alert(error.message);
        return;
    }

    $("appScreen").classList.add("hidden");
    $("loginScreen").classList.remove("hidden");
    $("loginForm").reset();
    message("Anda sudah keluar dari aplikasi.");
});

// Jalankan pemulihan sesi
restoreSession();
