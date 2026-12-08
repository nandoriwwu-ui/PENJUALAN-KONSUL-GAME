
async function handleLogin(event) {
    event.preventDefault();

    const email = $("authEmail").value.trim().toLowerCase();
    const password = $("authPassword").value;
    const button = $("loginButton");

    button.disabled = true;
    button.textContent = "Sedang memeriksa...";
    showMessage("Tombol login berhasil dijalankan. Memeriksa akun...");

    try {
        console.log("1. Tombol login dijalankan");

        const { data, error } = await supabaseClient.auth.signInWithPassword({
            email,
            password
        });

        if (error) throw error;

        console.log("2. Login Supabase berhasil", data.user.email);

        const { data: profile, error: profileError } =
            await supabaseClient
                .from("profiles")
                .select("email, role")
                .eq("id", data.user.id)
                .single();

        if (profileError) throw profileError;

        console.log("3. Profil ditemukan", profile);

        showApplication(data.user, profile.role);

        console.log("4. Halaman aplikasi ditampilkan");

        showMessage("");

    } catch (error) {
        console.error("LOGIN ERROR:", error);
        showMessage("Login gagal: " + error.message);

    } finally {
        button.disabled = false;
        button.textContent = "Masuk ke Aplikasi";
    }
}
