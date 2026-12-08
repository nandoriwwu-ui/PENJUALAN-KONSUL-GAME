
const supabaseClient = window.supabase.createClient(
  window.GAMESTORE_SUPABASE_URL,
  window.GAMESTORE_SUPABASE_ANON_KEY
);

const loginForm = document.getElementById("loginForm");
const loginScreen = document.getElementById("loginScreen");
const appScreen = document.getElementById("appScreen");
const loginMessage = document.getElementById("loginMessage");

loginForm.addEventListener("submit", async function (event) {
  event.preventDefault();

  const email = document.getElementById("email").value.trim();
  const password = document.getElementById("password").value;

  loginMessage.textContent = "Sedang memeriksa login...";

  try {
    const { data, error } =
      await supabaseClient.auth.signInWithPassword({
        email: email,
        password: password
      });

    if (error) throw error;

    if (!data.user) {
      throw new Error("Pengguna tidak ditemukan.");
    }

    // Tampilkan dashboard setelah login berhasil
    loginScreen.style.display = "none";
    appScreen.style.display = "block";

    const userEmail = document.getElementById("userEmail");
    if (userEmail) {
      userEmail.textContent = data.user.email;
    }

    console.log("LOGIN BERHASIL:", data.user);

  } catch (error) {
    console.error("LOGIN GAGAL:", error);
    loginMessage.textContent = error.message;
  }
});
