
document.addEventListener("DOMContentLoaded", async () => {
  const $ = (id) => document.getElementById(id);

  // =========================================
  // 1. KONEKSI SUPABASE
  // =========================================

  if (!window.supabase) {
    alert("Supabase belum dimuat. Periksa koneksi internet.");
    return;
  }

  if (!window.GAMESTORE_SUPABASE_URL ||
      !window.GAMESTORE_SUPABASE_ANON_KEY) {
    alert("Periksa konfigurasi config.js.");
    return;
  }

  const db = window.supabase.createClient(
    window.GAMESTORE_SUPABASE_URL,
    window.GAMESTORE_SUPABASE_ANON_KEY
  );

  let currentUser = null;
  let isAdmin = false;
  let products = [];
  let history = [];
  let liveProducts = [];

  const rupiah = (value) =>
    new Intl.NumberFormat("id-ID", {
      style: "currency",
      currency: "IDR",
      maximumFractionDigits: 0
    }).format(Number(value) || 0);

  const safe = (value) =>
    String(value ?? "").replace(/[&<>"']/g, (char) => ({
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#039;"
    })[char]);

  const message = (id, text, error = false) => {
    const element = $(id);
    if (!element) return;
    element.textContent = text;
    element.style.color = error ? "#dc2626" : "#15803d";
  };

  const dateFormat = (value) => {
    if (!value) return "-";
    return new Date(value).toLocaleString("id-ID");
  };

  // =========================================
  // 2. TAMPILKAN LOGIN / APLIKASI
  // =========================================

  function showLogin() {
    $("loginScreen").hidden = false;
    $("appScreen").hidden = true;
  }

  function showApp() {
    $("loginScreen").hidden = true;
    $("appScreen").hidden = false;
  }

  // =========================================
  // 3. NAVIGASI SESUAI INDEX.HTML
  // =========================================

  function openPage(name) {
    document.querySelectorAll(".page").forEach((page) => {
      page.hidden = page.id !== "page-" + name;
    });

    document.querySelectorAll("[data-page]").forEach((button) => {
      button.classList.toggle(
        "active",
        button.dataset.page === name
      );
    });

    if (name === "dashboard") loadDashboard();
    if (name === "products") loadProducts();
    if (name === "transactions") loadLiveProducts();
    if (name === "history") loadHistory();
    if (name === "reports") loadReports();
  }

  document.querySelectorAll("[data-page]").forEach((button) => {
    button.addEventListener("click", () => {
      const page = button.dataset.page;

      if (!isAdmin && (page === "products" || page === "reports")) {
        alert("Menu ini hanya untuk administrator.");
        return;
      }

      openPage(page);
    });
  });

  // =========================================
  // 4. LOGIN DAN PROFIL
  // =========================================

  async function checkRole(user) {
    isAdmin = false;

    const { data, error } = await db
      .from("profiles")
      .select("role")
      .eq("id", user.id)
      .maybeSingle();

    if (error) {
      console.warn("Profil:", error.message);
    }

    isAdmin = data?.role === "admin";

    $("userEmail").textContent = user.email || "";
    $("userRole").textContent = isAdmin
      ? "Administrator"
      : "Pengguna";
  }

  function updateMenu() {
    document.querySelectorAll("[data-page]").forEach((button) => {
      const page = button.dataset.page;

      if (page === "products" || page === "reports") {
        button.hidden = !isAdmin;
      }
    });
  }

  async function enterApp(user) {
    currentUser = user;

    await checkRole(user);
    updateMenu();
    showApp();

    await refreshAll();
    openPage("dashboard");
  }

  $("loginForm").addEventListener("submit", async (event) => {
    event.preventDefault();

    const email = $("email").value.trim();
    const password = $("password").value;
    const button = $("loginButton");

    button.disabled = true;
    button.textContent = "Memproses...";
    message("loginMessage", "Memeriksa akun...");

    try {
      const { data, error } = await db.auth.signInWithPassword({
        email,
        password
      });

      if (error) throw error;

      await enterApp(data.user);
      message("loginMessage", "Login berhasil.");
    } catch (error) {
      console.error("Login:", error);
      message("loginMessage", "Login gagal: " + error.message, true);
    } finally {
      button.disabled = false;
      button.textContent = "Masuk";
    }
  });

  // =========================================
  // 5. KELUAR
  // =========================================

  $("logoutButton").addEventListener("click", async () => {
    const { error } = await db.auth.signOut();

    if (error) {
      alert("Gagal keluar: " + error.message);
      return;
    }

    currentUser = null;
    isAdmin = false;
    showLogin();
  });

  // =========================================
  // 6. MEMUAT DATA PRODUK SIMULASI
  // =========================================

  async function loadProducts() {
    const table = $("productsTable");

    table.innerHTML =
      '<tr><td colspan="6">Memuat produk...</td></tr>';

    const { data, error } = await db
      .from("gamestore_demo_products")
      .select("id, name, category, price, stock, image_url")
      .order("id");

    if (error) {
      console.error("Produk:", error);
      table.innerHTML =
        `<tr><td colspan="6">Gagal membaca produk: ${safe(error.message)}</td></tr>`;
      return;
    }

    products = data || [];

    if (products.length === 0) {
      table.innerHTML =
        '<tr><td colspan="6">Belum ada produk di database simulasi.</td></tr>';
      return;
    }

    table.innerHTML = products.map((p) => {
      const photo = p.image_url
        ? `<img src="${safe(p.image_url)}" alt="${safe(p.name)}"
             style="width:65px;height:55px;object-fit:cover;border-radius:6px">`
        : `<span>Belum ada foto</span>`;

      return `
        <tr>
          <td>${photo}</td>
          <td>${safe(p.name)}</td>
          <td>${safe(p.category)}</td>
          <td>${rupiah(p.price)}</td>
          <td>${Number(p.stock)}</td>
          <td>Data simulasi</td>
        </tr>
      `;
    }).join("");
  }

  // =========================================
  // 7. PREVIEW FOTO PRODUK
  // =========================================

  const imageInput = $("productImage");
  const imagePreview = $("productImagePreview");

  imageInput?.addEventListener("change", () => {
    const file = imageInput.files?.[0];

    if (!file) {
      imagePreview.hidden = true;
      return;
    }

    if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) {
      alert("Gunakan foto JPG, PNG, atau WEBP.");
      imageInput.value = "";
      return;
    }

    if (file.size > 5 * 1024 * 1024) {
      alert("Ukuran foto maksimal 5 MB.");
      imageInput.value = "";
      return;
    }

    imagePreview.src = URL.createObjectURL(file);
    imagePreview.hidden = false;
  });

  // =========================================
  // 8. TAMBAH PRODUK DAN FOTO
  // =========================================

  $("productForm").addEventListener("submit", async (event) => {
    event.preventDefault();

    if (!isAdmin) {
      alert("Hanya administrator yang dapat menambah produk.");
      return;
    }

    const name = $("productName").value.trim();
    const category = $("productCategory").value.trim();
    const price = Number($("productPrice").value);
    const stock = Number($("productStock").value);
    const file = imageInput?.files?.[0];

    if (!name || !category || price < 0 || stock < 0) {
      message("productMessage", "Periksa data produk.", true);
      return;
    }

    const button = $("saveProductButton");
    button.disabled = true;
    button.textContent = "Menyimpan...";

    try {
      let imageUrl = null;

      if (file) {
        const extension = file.name.split(".").pop().toLowerCase();
        const fileName =
          `${crypto.randomUUID()}.${extension}`;

        const { error: uploadError } = await db.storage
          .from("product-images")
          .upload(fileName, file, {
            contentType: file.type,
            upsert: false
          });

        if (uploadError) throw uploadError;

        const { data: publicData } = db.storage
          .from("product-images")
          .getPublicUrl(fileName);

        imageUrl = publicData.publicUrl;
      }

      const { error } = await db
        .from("gamestore_demo_products")
        .insert({
          name,
          category,
          price,
          stock,
          image_url: imageUrl
        });

      if (error) throw error;

      message("productMessage", "Produk berhasil disimpan.");
      $("productForm").reset();
      imagePreview.hidden = true;

      await loadProducts();
      await loadDashboard();

    } catch (error) {
      console.error("Simpan produk:", error);
      message(
        "productMessage",
        "Gagal menyimpan: " + error.message +
        ". Periksa izin tabel dan Storage Supabase.",
        true
      );
    } finally {
      button.disabled = false;
      button.textContent = "Simpan Produk";
    }
  });

  // =========================================
  // 9. DASHBOARD
  // =========================================

  async function loadDashboard() {
    const [productResult, transactionResult] = await Promise.all([
      db.from("gamestore_demo_products")
        .select("id, stock"),

      db.from("gamestore_demo_transactions")
        .select("total")
    ]);

    if (productResult.error) {
      console.error("Dashboard produk:", productResult.error);
      return;
    }

    if (transactionResult.error) {
      console.error("Dashboard transaksi:", transactionResult.error);
      return;
    }

    const productData = productResult.data || [];
    const transactionData = transactionResult.data || [];

    const totalStock = productData.reduce(
      (sum, item) => sum + Number(item.stock || 0), 0
    );

    const totalSales = transactionData.reduce(
      (sum, item) => sum + Number(item.total || 0), 0
    );

    $("totalProducts").textContent = productData.length;
    $("totalStock").textContent = totalStock.toLocaleString("id-ID");
    $("totalTransactions").textContent = transactionData.length;
    $("totalSales").textContent = rupiah(totalSales);
  }

  // =========================================
  // 10. PRODUK UNTUK TRANSAKSI ASLI
  // =========================================

  async function loadLiveProducts() {
    const select = $("transactionProduct");

    const { data, error } = await db
      .from("products")
      .select("id, name, price, stock")
      .order("name");

    if (error) {
      console.error("Produk transaksi:", error);
      select.innerHTML =
        '<option value="">Produk belum dapat dimuat</option>';
      return;
    }

    liveProducts = data || [];
    select.innerHTML = '<option value="">Pilih produk</option>';

    liveProducts.forEach((p) => {
      const option = document.createElement("option");
      option.value = String(p.id);
      option.textContent =
        `${p.name} - ${rupiah(p.price)} (Stok ${p.stock})`;
      select.appendChild(option);
    });
  }

  // =========================================
  // 11. SIMPAN TRANSAKSI ASLI
  // =========================================

  $("transactionForm").addEventListener("submit", async (event) => {
    event.preventDefault();

    const customer = $("customerName").value.trim();
    const productId = $("transactionProduct").value;
    const quantity = Number($("quantity").value);
    const payment = $("paymentMethod").value;
    const button = $("saveTransactionButton");

    if (!customer || !productId || !payment ||
        !Number.isInteger(quantity) || quantity < 1) {
      message("transactionMessage", "Lengkapi data transaksi.", true);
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
        "Transaksi berhasil. ID: " + String(data)
      );

      $("transactionForm").reset();
      await loadLiveProducts();

    } catch (error) {
      console.error("Transaksi:", error);
      message(
        "transactionMessage",
        "Transaksi gagal: " + error.message,
        true
      );
    } finally {
      button.disabled = false;
      button.textContent = "Simpan Transaksi";
    }
  });

  // =========================================
  // 12. RIWAYAT SIMULASI 60 TRANSAKSI
  // =========================================

  async function loadHistory() {
    const table = $("historyTable");

    table.innerHTML =
      '<tr><td colspan="5">Memuat riwayat...</td></tr>';

    const { data, error } = await db
      .from("gamestore_demo_transactions")
      .select("demo_code, customer_name, product_name, quantity, payment_method, total, created_at")
      .order("created_at", { ascending: false });

    if (error) {
      console.error("Riwayat:", error);
      table.innerHTML =
        `<tr><td colspan="5">Gagal membaca riwayat: ${safe(error.message)}</td></tr>`;
      return;
    }

    history = data || [];

    if (!history.length) {
      table.innerHTML =
        '<tr><td colspan="5">Belum ada riwayat transaksi.</td></tr>';
      return;
    }

    table.innerHTML = history.map((item) => `
      <tr>
        <td>${safe(item.demo_code)}</td>
        <td>
          ${safe(item.customer_name)}
          <br><small>${safe(item.product_name)} × ${Number(item.quantity)}</small>
        </td>
        <td>${safe(item.payment_method)}</td>
        <td>${rupiah(item.total)}</td>
        <td>${dateFormat(item.created_at)}</td>
      </tr>
    `).join("");
  }

  // =========================================
  // 13. LAPORAN PENJUALAN
  // =========================================

  async function loadReports() {
    const { data, error } = await db
      .from("gamestore_demo_transactions")
      .select("total");

    if (error) {
      console.error("Laporan:", error);
      message("reportIncome", "Gagal membaca laporan", true);
      return;
    }

    const rows = data || [];
    const income = rows.reduce(
      (sum, item) => sum + Number(item.total || 0), 0
    );

    $("reportCount").textContent = rows.length;
    $("reportIncome").textContent = rupiah(income);
  }

  // =========================================
  // 14. TOMBOL CETAK LAPORAN
  // =========================================

  function printReport() {
    if (!history.length) {
      alert("Riwayat belum dimuat. Buka menu Riwayat dahulu.");
      return;
    }

    const total = history.reduce(
      (sum, item) => sum + Number(item.total || 0), 0
    );

    const rows = history.map((item, index) => `
      <tr>
        <td>${index + 1}</td>
        <td>${safe(item.demo_code)}</td>
        <td>${safe(item.customer_name)}</td>
        <td>${safe(item.product_name)}</td>
        <td>${Number(item.quantity)}</td>
        <td>${safe(item.payment_method)}</td>
        <td>${rupiah(item.total)}</td>
        <td>${dateFormat(item.created_at)}</td>
      </tr>
    `).join("");

    const win = window.open("", "_blank");

    if (!win) {
      alert("Izinkan pop-up browser untuk mencetak laporan.");
      return;
    }

    win.document.write(`
      <!DOCTYPE html>
      <html lang="id">
      <head>
        <meta charset="UTF-8">
        <title>Laporan GameStore</title>
        <style>
          body { font-family: Arial; padding: 20px; }
          h1, p { text-align: center; }
          table { width: 100%; border-collapse: collapse; font-size: 11px; }
          th, td { border: 1px solid #888; padding: 7px; }
          th { background: #eee; }
        </style>
      </head>
      <body>
        <h1>LAPORAN PENJUALAN GAMESTORE</h1>
        <p>Laporan transaksi simulasi</p>
        <h3>Total transaksi: ${history.length}</h3>
        <h3>Total penjualan: ${rupiah(total)}</h3>
        <table>
          <thead>
            <tr>
              <th>No</th><th>Kode</th><th>Pelanggan</th>
              <th>Produk</th><th>Jumlah</th><th>Pembayaran</th>
              <th>Total</th><th>Tanggal</th>
            </tr>
          </thead>
          <tbody>${rows}</tbody>
        </table>
        <p>Data ini merupakan transaksi simulasi.</p>
        <script>
          window.onload = () => window.print();
        <\/script>
      </body>
      </html>
    `);

    win.document.close();
  }

  // Tambahkan tombol cetak pada halaman laporan
  const printButton = document.createElement("button");
  printButton.type = "button";
  printButton.id = "printReportButton";
  printButton.className = "secondary-button";
  printButton.textContent = "Cetak Laporan";
  printButton.addEventListener("click", printReport);

  $("page-reports").appendChild(printButton);

  // =========================================
  // 15. MUAT ULANG
  // =========================================

  async function refreshAll() {
    await Promise.all([
      loadDashboard(),
      loadProducts(),
      loadHistory(),
      loadReports(),
      loadLiveProducts()
    ]);
  }

  $("refreshDashboard").addEventListener("click", refreshAll);
  $("refreshReports").addEventListener("click", loadReports);

  // =========================================
  // 16. PERIKSA SESI LOGIN
  // =========================================

  try {
    const { data, error } = await db.auth.getSession();

    if (error) throw error;

    if (data.session?.user) {
      await enterApp(data.session.user);
    } else {
      showLogin();
    }
  } catch (error) {
    console.error("Sesi login:", error);
    showLogin();
  }
});
