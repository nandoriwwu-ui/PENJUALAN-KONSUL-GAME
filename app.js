
document.addEventListener("DOMContentLoaded", async () => {
  const $ = (id) => document.getElementById(id);

  // ==========================================
  // 1. KONEKSI SUPABASE
  // ==========================================

  if (!window.supabase) {
    alert("Supabase belum dimuat. Periksa koneksi internet dan index.html.");
    return;
  }

  if (
    !window.GAMESTORE_SUPABASE_URL ||
    !window.GAMESTORE_SUPABASE_ANON_KEY
  ) {
    alert("Konfigurasi Supabase di config.js belum benar.");
    return;
  }

  const db = window.supabase.createClient(
    window.GAMESTORE_SUPABASE_URL,
    window.GAMESTORE_SUPABASE_ANON_KEY
  );

  let currentUser = null;
  let isAdmin = false;
  let demoProducts = [];
  let demoTransactions = [];
  let saleProducts = [];

  const rupiah = (value) =>
    new Intl.NumberFormat("id-ID", {
      style: "currency",
      currency: "IDR",
      maximumFractionDigits: 0
    }).format(Number(value) || 0);

  const formatDate = (value) => {
    if (!value) return "-";

    return new Date(value).toLocaleString("id-ID", {
      dateStyle: "medium",
      timeStyle: "short"
    });
  };

  const showMessage = (elementId, message, isError = false) => {
    const element = $(elementId);
    if (!element) return;

    element.textContent = message;
    element.style.color = isError ? "#dc2626" : "#15803d";
  };

  const escapeHTML = (value) =>
    String(value ?? "").replace(/[&<>"']/g, (character) => ({
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#039;"
    })[character]);

  // ==========================================
  // 2. ELEMEN LOGIN DAN APLIKASI
  // ==========================================

  const loginScreen = $("loginScreen");
  const appScreen = $("appScreen");
  const loginForm = $("loginForm");
  const loginButton = $("loginButton");

  function showLogin() {
    if (loginScreen) loginScreen.style.display = "flex";
    if (appScreen) appScreen.style.display = "none";
  }

  function showApplication() {
    if (loginScreen) loginScreen.style.display = "none";
    if (appScreen) appScreen.style.display = "block";
  }

  // ==========================================
  // 3. NAVIGASI HALAMAN
  // ==========================================

  function openPage(pageName) {
    document.querySelectorAll("[data-page]").forEach((button) => {
      button.classList.toggle(
        "active",
        button.dataset.page === pageName
      );
    });

    document.querySelectorAll(".page").forEach((page) => {
      page.style.display =
        page.id === pageName + "Page" ? "block" : "none";
    });

    if (pageName === "dashboard") loadDashboard();
    if (pageName === "products") loadProducts();
    if (pageName === "history") loadHistory();
    if (pageName === "reports") loadReports();
  }

  document.querySelectorAll("[data-page]").forEach((button) => {
    button.addEventListener("click", () => {
      const pageName = button.dataset.page;

      if (
        !isAdmin &&
        (pageName === "products" || pageName === "reports")
      ) {
        alert("Halaman ini hanya dapat dibuka oleh administrator.");
        return;
      }

      openPage(pageName);
    });
  });

  // ==========================================
  // 4. LOGIN SUPABASE
  // ==========================================

  async function checkUserRole(user) {
    const { data, error } = await db
      .from("profiles")
      .select("email, role")
      .eq("id", user.id)
      .maybeSingle();

    if (error) {
      console.warn("Profil pengguna:", error.message);
    }

    isAdmin = data?.role === "admin";
  }

  function updateMenuAccess() {
    document.querySelectorAll("[data-page]").forEach((button) => {
      const pageName = button.dataset.page;

      if (
        pageName === "products" ||
        pageName === "reports"
      ) {
        button.style.display = isAdmin ? "" : "none";
      }
    });
  }

  async function enterApplication(user) {
    currentUser = user;

    await checkUserRole(user);

    updateMenuAccess();
    showApplication();

    const userEmail = $("userEmail");
    if (userEmail) userEmail.textContent = user.email || "";

    await refreshAll();
    openPage("dashboard");
  }

  if (loginForm) {
    loginForm.addEventListener("submit", async (event) => {
      event.preventDefault();

      const email = $("email")?.value.trim();
      const password = $("password")?.value;

      if (!email || !password) {
        showMessage("loginMessage", "Email dan password wajib diisi.", true);
        return;
      }

      if (loginButton) {
        loginButton.disabled = true;
        loginButton.textContent = "Memproses...";
      }

      showMessage("loginMessage", "Sedang memeriksa akun...");

      try {
        const { data, error } = await db.auth.signInWithPassword({
          email,
          password
        });

        if (error) throw error;

        await enterApplication(data.user);
        showMessage("loginMessage", "Login berhasil.");
      } catch (error) {
        console.error("Login gagal:", error);
        showMessage(
          "loginMessage",
          "Login gagal: " + error.message,
          true
        );
      } finally {
        if (loginButton) {
          loginButton.disabled = false;
          loginButton.textContent = "Masuk";
        }
      }
    });
  }

  // ==========================================
  // 5. LOGOUT
  // ==========================================

  async function logout() {
    const { error } = await db.auth.signOut();

    if (error) {
      alert("Gagal keluar: " + error.message);
      return;
    }

    currentUser = null;
    isAdmin = false;
    showLogin();
  }

  $("logoutButton")?.addEventListener("click", logout);
  $("logoutBtn")?.addEventListener("click", logout);

  // ==========================================
  // 6. MEMUAT PRODUK SIMULASI
  // ==========================================

  async function loadProducts() {
    const table = $("productsTable");
    if (!table) return;

    table.innerHTML = `
      <tr>
        <td colspan="6">Memuat data produk...</td>
      </tr>
    `;

    const { data, error } = await db
      .from("gamestore_demo_products")
      .select("id, name, category, price, stock, image_url")
      .order("id");

    if (error) {
      console.error("Gagal memuat produk:", error);
      table.innerHTML = `
        <tr><td colspan="6">
          Gagal memuat produk: ${escapeHTML(error.message)}
        </td></tr>
      `;
      return;
    }

    demoProducts = data || [];

    if (demoProducts.length === 0) {
      table.innerHTML = `
        <tr><td colspan="6">Belum ada produk.</td></tr>
      `;
      return;
    }

    table.innerHTML = demoProducts.map((product) => {
      const photo = product.image_url
        ? `<img src="${escapeHTML(product.image_url)}"
             alt="${escapeHTML(product.name)}"
             class="product-photo">`
        : `<div class="product-photo"
             style="display:flex;align-items:center;justify-content:center;background:#eee">
             <span>Foto belum ada</span>
           </div>`;

      return `
        <tr>
          <td>${photo}</td>
          <td>${escapeHTML(product.name)}</td>
          <td>${escapeHTML(product.category)}</td>
          <td>${rupiah(product.price)}</td>
          <td>${Number(product.stock)}</td>
          <td>Data simulasi</td>
        </tr>
      `;
    }).join("");

    // Produk untuk pilihan transaksi sungguhan
    await loadSaleProducts();
  }

  // ==========================================
  // 7. MEMUAT PRODUK UNTUK FORM TRANSAKSI
  // ==========================================

  async function loadSaleProducts() {
    const select = $("transactionProduct");
    if (!select) return;

    const { data, error } = await db
      .from("products")
      .select("id, name, price, stock")
      .order("name");

    if (error) {
      console.warn("Produk transaksi:", error.message);
      select.innerHTML = `<option value="">Produk transaksi belum tersedia</option>`;
      return;
    }

    saleProducts = data || [];

    select.innerHTML = `<option value="">Pilih produk</option>`;

    saleProducts.forEach((product) => {
      const option = document.createElement("option");
      option.value = String(product.id);
      option.textContent =
        `${product.name} - ${rupiah(product.price)} (Stok: ${product.stock})`;

      select.appendChild(option);
    });
  }

  // ==========================================
  // 8. DASHBOARD
  // ==========================================

  async function loadDashboard() {
    const { data: products, error: productError } = await db
      .from("gamestore_demo_products")
      .select("id, stock");

    if (productError) {
      console.error(productError);
      return;
    }

    const { data: transactions, error: transactionError } = await db
      .from("gamestore_demo_transactions")
      .select("total");

    if (transactionError) {
      console.error(transactionError);
      return;
    }

    const totalProducts = products.length;
    const totalStock = products.reduce(
      (sum, product) => sum + Number(product.stock || 0),
      0
    );

    const totalTransactions = transactions.length;
    const totalSales = transactions.reduce(
      (sum, transaction) => sum + Number(transaction.total || 0),
      0
    );

    if ($("totalProducts")) {
      $("totalProducts").textContent = totalProducts;
    }

    if ($("totalStock")) {
      $("totalStock").textContent =
        totalStock.toLocaleString("id-ID");
    }

    if ($("totalTransactions")) {
      $("totalTransactions").textContent = totalTransactions;
    }

    if ($("totalSales")) {
      $("totalSales").textContent = rupiah(totalSales);
    }
  }

  // ==========================================
  // 9. RIWAYAT 60 TRANSAKSI SIMULASI
  // ==========================================

  async function loadHistory() {
    const table = $("historyTable");
    if (!table) return;

    table.innerHTML = `
      <tr><td colspan="5">Memuat riwayat transaksi...</td></tr>
    `;

    const { data, error } = await db
      .from("gamestore_demo_transactions")
      .select(`
        id,
        demo_code,
        customer_name,
        product_name,
        quantity,
        payment_method,
        total,
        created_at
      `)
      .order("created_at", { ascending: false });

    if (error) {
      console.error("Gagal memuat riwayat:", error);
      table.innerHTML = `
        <tr><td colspan="5">
          Gagal memuat riwayat: ${escapeHTML(error.message)}
        </td></tr>
      `;
      return;
    }

    demoTransactions = data || [];

    if (demoTransactions.length === 0) {
      table.innerHTML = `
        <tr><td colspan="5">Belum ada riwayat transaksi.</td></tr>
      `;
      return;
    }

    table.innerHTML = demoTransactions.map((transaction) => `
      <tr>
        <td>${escapeHTML(transaction.demo_code)}</td>
        <td>
          ${escapeHTML(transaction.customer_name)}
          <br>
          <small>${escapeHTML(transaction.product_name)} × ${Number(transaction.quantity)}</small>
        </td>
        <td>${escapeHTML(transaction.payment_method)}</td>
        <td>${rupiah(transaction.total)}</td>
        <td>${formatDate(transaction.created_at)}</td>
      </tr>
    `).join("");
  }

  // ==========================================
  // 10. LAPORAN PENJUALAN
  // ==========================================

  async function loadReports() {
    const { data, error } = await db
      .from("gamestore_demo_transactions")
      .select("total");

    if (error) {
      console.error("Gagal memuat laporan:", error);
      return;
    }

    const transactions = data || [];
    const totalIncome = transactions.reduce(
      (sum, item) => sum + Number(item.total || 0),
      0
    );

    if ($("reportCount")) {
      $("reportCount").textContent = transactions.length;
    }

    if ($("reportIncome")) {
      $("reportIncome").textContent = rupiah(totalIncome);
    }
  }

  // ==========================================
  // 11. CETAK LAPORAN
  // ==========================================

  function printReport() {
    if (!demoTransactions.length) {
      alert("Data laporan belum dimuat. Tekan Perbarui terlebih dahulu.");
      return;
    }

    const totalIncome = demoTransactions.reduce(
      (sum, item) => sum + Number(item.total || 0),
      0
    );

    const rows = demoTransactions.map((item, index) => `
      <tr>
        <td>${index + 1}</td>
        <td>${escapeHTML(item.demo_code)}</td>
        <td>${escapeHTML(item.customer_name)}</td>
        <td>${escapeHTML(item.product_name)}</td>
        <td>${Number(item.quantity)}</td>
        <td>${escapeHTML(item.payment_method)}</td>
        <td>${rupiah(item.total)}</td>
        <td>${formatDate(item.created_at)}</td>
      </tr>
    `).join("");

    const printWindow = window.open("", "_blank");

    if (!printWindow) {
      alert("Pop-up diblokir. Izinkan pop-up untuk situs GameStore.");
      return;
    }

    printWindow.document.write(`
      <!DOCTYPE html>
      <html lang="id">
      <head>
        <meta charset="UTF-8">
        <title>Laporan Penjualan GameStore</title>
        <style>
          body {
            font-family: Arial, sans-serif;
            padding: 25px;
            color: #222;
          }
          h1, p { text-align: center; }
          .summary {
            margin: 25px 0;
            padding: 15px;
            border: 1px solid #ccc;
          }
          table {
            width: 100%;
            border-collapse: collapse;
            font-size: 11px;
          }
          th, td {
            border: 1px solid #999;
            padding: 7px;
            text-align: left;
          }
          th { background: #eee; }
          @media print {
            body { padding: 0; }
          }
        </style>
      </head>
      <body>
        <h1>LAPORAN PENJUALAN GAMESTORE</h1>
        <p>Laporan transaksi simulasi</p>

        <div class="summary">
          <p><strong>Total Produk:</strong> ${demoProducts.length}</p>
          <p><strong>Total Stok:</strong> ${
            demoProducts.reduce((sum, item) => sum + Number(item.stock || 0), 0)
          }</p>
          <p><strong>Total Transaksi:</strong> ${demoTransactions.length}</p>
          <p><strong>Total Penjualan:</strong> ${rupiah(totalIncome)}</p>
        </div>

        <table>
          <thead>
            <tr>
              <th>No.</th>
              <th>Kode</th>
              <th>Pelanggan</th>
              <th>Produk</th>
              <th>Jumlah</th>
              <th>Pembayaran</th>
              <th>Total</th>
              <th>Tanggal</th>
            </tr>
          </thead>
          <tbody>${rows}</tbody>
        </table>

        <p style="margin-top:25px;font-size:11px">
          Catatan: Data pada laporan ini merupakan transaksi simulasi.
        </p>

        <script>
          window.onload = function () {
            window.print();
          };
        <\/script>
      </body>
      </html>
    `);

    printWindow.document.close();
  }

  // Buat tombol cetak jika belum ada di halaman laporan.
  if (!$("printReportButton")) {
    const reportPage = $("reportsPage");

    if (reportPage) {
      const button = document.createElement("button");
      button.id = "printReportButton";
      button.type = "button";
      button.textContent = "Cetak Laporan";
      button.className = "primary-button";
      reportPage.appendChild(button);
    }
  }

  $("printReportButton")?.addEventListener("click", printReport);

  // ==========================================
  // 12. FORM TRANSAKSI SUNGGUHAN
  // ==========================================

  const transactionForm = $("transactionForm");

  if (transactionForm) {
    transactionForm.addEventListener("submit", async (event) => {
      event.preventDefault();

      const customer = $("customerName")?.value.trim();
      const productId = $("transactionProduct")?.value;
      const quantity = Number($("quantity")?.value);
      const payment = $("paymentMethod")?.value;

      if (!customer || !productId || !payment || quantity < 1) {
        showMessage(
          "transactionMessage",
          "Lengkapi semua data transaksi.",
          true
        );
        return;
      }

      const button = $("saveTransactionButton");
      if (button) {
        button.disabled = true;
        button.textContent = "Menyimpan...";
      }

      try {
        const { data, error } = await db.rpc("create_game_sale", {
          p_customer_name: customer,
          p_payment_method: payment,
          p_product_id: productId,
          p_quantity: quantity
        });

        if (error) throw error;

        showMessage(
          "transactionMessage",
          "Transaksi berhasil disimpan. ID: " + data
        );

        transactionForm.reset();
        await loadSaleProducts();
      } catch (error) {
        console.error("Transaksi gagal:", error);

        showMessage(
          "transactionMessage",
          "Transaksi gagal: " + error.message,
          true
        );
      } finally {
        if (button) {
          button.disabled = false;
          button.textContent = "Simpan Transaksi";
        }
      }
    });
  }

  // ==========================================
  // 13. PREVIEW FOTO PRODUK
  // ==========================================

  const imageInput = $("productImage");
  const imagePreview = $("productImagePreview") || $("imagePreview");

  if (imageInput && imagePreview) {
    imageInput.addEventListener("change", () => {
      const file = imageInput.files?.[0];
      if (!file) return;

      if (!file.type.startsWith("image/")) {
        alert("Pilih file gambar, misalnya JPG atau PNG.");
        imageInput.value = "";
        return;
      }

      imagePreview.src = URL.createObjectURL(file);
      imagePreview.style.display = "block";
    });
  }

  // ==========================================
  // 14. TOMBOL PERBARUI
  // ==========================================

  async function refreshAll() {
    await Promise.all([
      loadDashboard(),
      loadProducts(),
      loadHistory(),
      loadReports()
    ]);
  }

  $("refreshDashboard")?.addEventListener("click", refreshAll);
  $("refreshReports")?.addEventListener("click", loadReports);

  // ==========================================
  // 15. PERIKSA SESI LOGIN
  // ==========================================

  try {
    const { data, error } = await db.auth.getSession();

    if (error) throw error;

    if (data.session?.user) {
      await enterApplication(data.session.user);
    } else {
      showLogin();
    }
  } catch (error) {
    console.error("Pemeriksaan sesi gagal:", error);
    showLogin();
  }

});
