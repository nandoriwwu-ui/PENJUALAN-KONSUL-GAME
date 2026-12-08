
document.addEventListener("DOMContentLoaded", async () => {
  const imageInput = document.getElementById("productImage");
const imagePreview = document.getElementById("imagePreview");

imageInput.addEventListener("change", () => {
  const file = imageInput.files[0];

  if (file) {
    imagePreview.src = URL.createObjectURL(file);
    imagePreview.style.display = "block";
  }
});

async function uploadProductImage(file) {
  const extension = file.name.split(".").pop();
  const fileName = `${crypto.randomUUID()}.${extension}`;

  const { error } = await db.storage
    .from("product-images")
    .upload(fileName, file);

  if (error) throw error;

  const { data } = db.storage
    .from("product-images")
    .getPublicUrl(fileName);

  return data.publicUrl;
}
  const $ = (id) => document.getElementById(id);

  const loginScreen = $("loginScreen");
  const appScreen = $("appScreen");
  const loginForm = $("loginForm");
  const loginMessage = $("loginMessage");

  const formatRupiah = (value) =>
    new Intl.NumberFormat("id-ID", {
      style: "currency",
      currency: "IDR",
      maximumFractionDigits: 0
    }).format(Number(value || 0));

  function message(id, text, success = false) {
    const el = $(id);
    if (!el) return;
    el.textContent = text;
    el.style.color = success ? "#16803c" : "#b42318";
  }

  function showLogin() {
    loginScreen.hidden = false;
    appScreen.hidden = true;
  }

  function showApp(user, role) {
    loginScreen.hidden = true;
    appScreen.hidden = false;
    $("userEmail").textContent = user.email || "";
    $("userRole").textContent =
      role === "admin" ? "Administrator" : "Pelanggan";

    document.querySelectorAll("[data-page]").forEach((button) => {
      const page = button.dataset.page;
      button.hidden = role !== "admin" &&
        ["products", "reports"].includes(page);
    });

    openPage("dashboard");
  }

  if (
    !window.supabase ||
    !window.GAMESTORE_SUPABASE_URL ||
    !window.GAMESTORE_SUPABASE_ANON_KEY
  ) {
    showLogin();
    message(
      "loginMessage",
      "Supabase belum terhubung. Periksa config.js dan urutan script."
    );
    return;
  }

  const db = window.supabase.createClient(
    window.GAMESTORE_SUPABASE_URL,
    window.GAMESTORE_SUPABASE_ANON_KEY
  );

  let currentUser = null;
  let currentRole = "customer";
  let products = [];

  async function getProfile(user) {
    const { data, error } = await db
      .from("profiles")
      .select("email, role")
      .eq("id", user.id)
      .maybeSingle();

    if (error) throw error;

    if (!data) {
      throw new Error(
        "Profil akun belum tersedia. Jalankan SQL database.sql setelah akun dibuat."
      );
    }

    return data;
  }

  async function loadUser(user) {
    try {
      const profile = await getProfile(user);
      currentUser = user;
      currentRole = profile.role;
      showApp(user, currentRole);
      await refreshAll();
    } catch (error) {
      console.error("Gagal memuat profil:", error);
      message("loginMessage", error.message);
      await db.auth.signOut();
      showLogin();
    }
  }

  // LOGIN
  loginForm.addEventListener("submit", async (event) => {
    event.preventDefault();

    const email = $("email").value.trim();
    const password = $("password").value;
    const button = $("loginButton");

    button.disabled = true;
    button.textContent = "Memeriksa...";
    message("loginMessage", "Sedang menghubungkan ke Supabase...");

    try {
      const { data, error } = await db.auth.signInWithPassword({
        email,
        password
      });

      if (error) throw error;

      if (!data.user) {
        throw new Error("Akun tidak ditemukan.");
      }

      await loadUser(data.user);
    } catch (error) {
      console.error("Login gagal:", error);
      message("loginMessage", "Login gagal: " + error.message);
    } finally {
      button.disabled = false;
      button.textContent = "Masuk";
    }
  });

  // NAVIGASI HALAMAN
  function openPage(pageName) {
    if (
      currentRole !== "admin" &&
      ["products", "reports"].includes(pageName)
    ) {
      return;
    }

    document.querySelectorAll(".page").forEach((page) => {
      page.hidden = true;
    });

    const selected = $("page-" + pageName);
    if (selected) selected.hidden = false;

    document.querySelectorAll("[data-page]").forEach((button) => {
      button.classList.toggle(
        "active",
        button.dataset.page === pageName
      );
    });
  }

  document.querySelectorAll("[data-page]").forEach((button) => {
    button.addEventListener("click", async () => {
      openPage(button.dataset.page);

      if (button.dataset.page === "products") await loadProducts();
      if (button.dataset.page === "transactions") await loadProducts();
      if (button.dataset.page === "history") await loadHistory();
      if (button.dataset.page === "reports") await loadReports();
    });
  });

  // PRODUK
  async function loadProducts() {
    const { data, error } = await db
      .from("products")
      .select("id, name, category, price, stock")
      .order("id");

    if (error) throw error;

    products = data || [];

    const table = $("productsTable");
    table.innerHTML = "";

    products.forEach((product) => {
      const row = document.createElement("tr");

      const values = [
        product.name,
        product.category || "-",
        formatRupiah(product.price),
        product.stock
      ];

      values.forEach((value) => {
        const cell = document.createElement("td");
        cell.textContent = value;
        row.appendChild(cell);
      });

      const actionCell = document.createElement("td");

      if (currentRole === "admin") {
        const deleteButton = document.createElement("button");
        deleteButton.textContent = "Hapus";
        deleteButton.addEventListener("click", () => {
          deleteProduct(product.id);
        });
        actionCell.appendChild(deleteButton);
      } else {
        actionCell.textContent = "Pelanggan";
      }

      row.appendChild(actionCell);
      table.appendChild(row);
    });

    const select = $("transactionProduct");
    const previous = select.value;

    select.innerHTML = '<option value="">Pilih produk</option>';

    products.forEach((product) => {
      const option = document.createElement("option");
      option.value = String(product.id);
      option.textContent =
        `${product.name} - ${formatRupiah(product.price)} (Stok: ${product.stock})`;
      option.disabled = product.stock <= 0;
      select.appendChild(option);
    });

    if (previous) select.value = previous;
  }

  $("productForm").addEventListener("submit", async (event) => {
    event.preventDefault();

    if (currentRole !== "admin") return;

    const name = $("productName").value.trim();
    const category = $("productCategory").value.trim();
    const price = Number($("productPrice").value);
    const stock = Number($("productStock").value);

    if (!name || !Number.isFinite(price) || price < 0 ||
        !Number.isInteger(stock) || stock < 0) {
      message("productMessage", "Periksa nama, harga, dan stok produk.");
      return;
    }

    const { error } = await db.from("products").insert({
      name,
      category,
      price,
      stock
    });

    if (error) {
      message("productMessage", error.message);
      return;
    }

    $("productForm").reset();
    $("productCategory").value = "Game Konsol";
    message("productMessage", "Produk berhasil ditambahkan.", true);
    await refreshAll();
  });

  async function deleteProduct(id) {
    if (!confirm("Yakin ingin menghapus produk ini?")) return;

    const { error } = await db
      .from("products")
      .delete()
      .eq("id", id);

    if (error) {
      alert("Gagal menghapus produk: " + error.message);
      return;
    }

    await refreshAll();
  }

  // TRANSAKSI
  $("transactionForm").addEventListener("submit", async (event) => {
    event.preventDefault();

    const customer = $("customerName").value.trim();
    const productId = Number($("transactionProduct").value);
    const quantity = Number($("quantity").value);
    const payment = $("paymentMethod").value;
    const button = event.submitter;

    if (!customer || !Number.isInteger(productId) ||
        !Number.isInteger(quantity) || quantity <= 0) {
      message("transactionMessage", "Lengkapi data transaksi dengan benar.");
      return;
    }

    button.disabled = true;
    button.textContent = "Menyimpan...";

    try {
      const { data, error } = await db.rpc("create_game_sale", {
        p_customer_name: customer,
        p_payment_method: payment,
        p_product_id: productId,
        p_quantity: quantity
      });

      if (error) throw error;

      message(
        "transactionMessage",
        "Transaksi berhasil. Nomor transaksi: " + data,
        true
      );

      $("transactionForm").reset();
      await refreshAll();
    } catch (error) {
      console.error("Transaksi gagal:", error);
      message("transactionMessage", "Transaksi gagal: " + error.message);
    } finally {
      button.disabled = false;
      button.textContent = "Simpan Transaksi";
    }
  });

  // RIWAYAT TRANSAKSI
 
  // TRANSAKSI
  $("transactionForm").addEventListener("submit", async (event) => {
    event.preventDefault();

    const customer = $("customerName").value.trim();

    // ID produk dipertahankan sebagai teks agar UUID tidak berubah
    const productId = $("transactionProduct").value.trim();

    const quantity = Number($("quantity").value);
    const payment = $("paymentMethod").value;

    const button = $("saveTransactionButton");

    // Validasi data transaksi
    if (
      !customer ||
      !productId ||
      !Number.isSafeInteger(quantity) ||
      quantity <= 0 ||
      !payment
    ) {
      message(
        "transactionMessage",
        "Lengkapi nama pelanggan, produk, jumlah, dan pembayaran."
      );
      return;
    }

    // Periksa ketersediaan produk
    const selectedProduct = products.find(
      (item) => String(item.id) === productId
    );

    if (!selectedProduct) {
      message("transactionMessage", "Produk tidak ditemukan. Muat ulang data produk.");
      return;
    }

    if (quantity > Number(selectedProduct.stock)) {
      message("transactionMessage", "Stok produk tidak mencukupi.");
      return;
    }

    button.disabled = true;
    button.textContent = "Menyimpan...";

    try {
      const { data, error } = await db.rpc("create_game_sale", {
        p_customer_name: customer,
        p_payment_method: payment,
        p_product_id: productId,
        p_quantity: quantity
      });

      if (error) throw error;

      message(
        "transactionMessage",
        "Transaksi berhasil. Nomor transaksi: " + data,
        true
      );

      $("transactionForm").reset();

      await refreshAll();

    } catch (error) {
      console.error("Transaksi gagal:", error);

      message(
        "transactionMessage",
        "Transaksi gagal: " + error.message
      );

    } finally {
      button.disabled = false;
      button.textContent = "Simpan Transaksi";
    }
  });


  // LAPORAN
  async function loadReports() {
    if (currentRole !== "admin") return;

    const { data, error } = await db
      .from("transactions")
      .select("total");

    if (error) throw error;

    const rows = data || [];
    const income = rows.reduce(
      (sum, item) => sum + Number(item.total || 0),
      0
    );

    $("reportCount").textContent = rows.length;
    $("reportIncome").textContent = formatRupiah(income);
  }

  // DASHBOARD DAN PEMBARUAN DATA
  async function refreshAll() {
    try {
      await loadProducts();
      await loadHistory();
      await loadReports();

      $("totalProducts").textContent = products.length;
      $("totalStock").textContent = products.reduce(
        (sum, item) => sum + Number(item.stock || 0),
        0
      );

      const { data, error } = await db
        .from("transactions")
        .select("total");

      if (error) throw error;

      const rows = data || [];
      $("totalTransactions").textContent = rows.length;

      const sales = rows.reduce(
        (sum, item) => sum + Number(item.total || 0),
        0
      );

      $("totalSales").textContent = formatRupiah(sales);
    } catch (error) {
      console.error("Gagal memuat data aplikasi:", error);
    }
  }

  $("refreshReports").addEventListener("click", loadReports);

  // LOGOUT
  $("logoutButton").addEventListener("click", async () => {
    const { error } = await db.auth.signOut();

    if (error) {
      alert("Gagal logout: " + error.message);
      return;
    }

    currentUser = null;
    currentRole = "customer";
    showLogin();
    $("loginForm").reset();
    message("loginMessage", "Kamu sudah keluar dari aplikasi.", true);
  });

  // PULIHKAN SESSION JIKA HALAMAN DIMUAT ULANG
  try {
    const { data, error } = await db.auth.getSession();

    if (error) throw error;

    if (data.session?.user) {
      await loadUser(data.session.user);
    } else {
      showLogin();
    }
  } catch (error) {
    console.error("Pemeriksaan sesi gagal:", error);
    showLogin();
    message("loginMessage", error.message);
  }
});
