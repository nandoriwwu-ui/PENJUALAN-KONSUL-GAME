
"use strict";

// =====================================================
// 1. KONFIGURASI SUPABASE
// =====================================================

const SUPABASE_URL =
  window.GAMESTORE_SUPABASE_URL ||
  window.SUPABASE_URL;

const SUPABASE_ANON_KEY =
  window.GAMESTORE_SUPABASE_ANON_KEY ||
  window.SUPABASE_ANON_KEY;

if (!window.supabase) {
  throw new Error("Library Supabase belum dimuat. Periksa index.html.");
}

if (!SUPABASE_URL || !SUPABASE_ANON_KEY) {
  throw new Error("URL atau Anon Key Supabase belum diatur di config.js.");
}

const supabaseClient = window.supabase.createClient(
  SUPABASE_URL,
  SUPABASE_ANON_KEY,
  {
    auth: {
      persistSession: true,
      autoRefreshToken: true,
      detectSessionInUrl: true
    }
  }
);

// =====================================================
// 2. VARIABEL APLIKASI
// =====================================================

const $ = id => document.getElementById(id);

let products = [];
let transactions = [];
let cart = [];

const currency = new Intl.NumberFormat("id-ID", {
  style: "currency",
  currency: "IDR",
  maximumFractionDigits: 0
});

const money = value => currency.format(Number(value) || 0);

const pageNames = {
  dashboard: "Dashboard",
  products: "Data Barang",
  sales: "Transaksi Baru",
  history: "Riwayat Transaksi",
  reports: "Laporan Penjualan"
};

// =====================================================
// 3. NOTIFIKASI
// =====================================================

function showToast(message, duration = 3000) {
  const toast = $("toast");

  if (!toast) {
    alert(message);
    return;
  }

  toast.textContent = message;
  toast.classList.add("show");

  clearTimeout(showToast.timer);

  showToast.timer = setTimeout(() => {
    toast.classList.remove("show");
  }, duration);
}

// =====================================================
// 4. TAMPILAN LOGIN DAN APLIKASI
// =====================================================

function showLogin() {
  $("authScreen").classList.remove("hidden");
  $("appScreen").classList.add("hidden");
}

function showApp() {
  $("authScreen").classList.add("hidden");
  $("appScreen").classList.remove("hidden");
}

function showPage(name) {
  if (!pageNames[name]) return;

  document.querySelectorAll(".page").forEach(page => {
    page.classList.remove("active");
  });

  const selectedPage = $("page-" + name);

  if (selectedPage) {
    selectedPage.classList.add("active");
  }

  document.querySelectorAll("[data-page]").forEach(button => {
    button.classList.toggle(
      "active",
      button.dataset.page === name
    );
  });

  $("pageHeading").textContent = pageNames[name];

  if ($("sidebar")) {
    $("sidebar").classList.remove("open");
  }
}

function escapeHtml(value) {
  return String(value ?? "").replace(/[&<>"']/g, character => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;"
  })[character]);
}

// =====================================================
// 5. LOGIN
// =====================================================

async function login(event) {
  event.preventDefault();

  const button = $("authSubmit");
  const email = $("authEmail").value.trim();
  const password = $("authPassword").value;

  button.disabled = true;
  button.textContent = "Memeriksa akun...";

  $("authMessage").textContent = "";

  try {
    const { data, error } =
      await supabaseClient.auth.signInWithPassword({
        email,
        password
      });

    if (error) throw error;

    if (!data.session) {
      throw new Error("Sesi login tidak ditemukan.");
    }

    await startApplication(data.session.user);

  } catch (error) {
    console.error("Login gagal:", error);

    $("authMessage").textContent =
      error.message || "Login gagal.";

  } finally {
    button.disabled = false;
    button.textContent = "Masuk ke aplikasi";
  }
}

// =====================================================
// 6. MEMULAI APLIKASI
// =====================================================

async function startApplication(user) {
  showApp();

  $("profileEmail").textContent = user.email || "-";

  $("todayLabel").textContent =
    new Date().toLocaleDateString("id-ID", {
      weekday: "long",
      day: "numeric",
      month: "long",
      year: "numeric"
    });

  showPage("dashboard");

  try {
    await loadAllData();
  } catch (error) {
    console.error("Gagal memuat data:", error);

    showToast("Gagal memuat data: " + error.message, 5000);
  }
}

// =====================================================
// 7. LOGOUT
// =====================================================

async function logout() {
  const confirmed = confirm("Apakah Anda yakin ingin keluar?");

  if (!confirmed) return;

  const { error } = await supabaseClient.auth.signOut();

  if (error) {
    alert("Gagal keluar: " + error.message);
    return;
  }

  products = [];
  transactions = [];
  cart = [];

  showLogin();

  $("authPassword").value = "";

  showToast("Anda berhasil keluar.");
}

// =====================================================
// 8. MEMUAT DATA DARI SUPABASE
// =====================================================

async function loadAllData() {
  const [productResult, transactionResult] = await Promise.all([
    supabaseClient
      .from("products")
      .select("*")
      .order("name", { ascending: true }),

    supabaseClient
      .from("transactions")
      .select("*")
      .order("created_at", { ascending: false })
      .limit(500)
  ]);

  if (productResult.error) {
    throw productResult.error;
  }

  if (transactionResult.error) {
    throw transactionResult.error;
  }

  products = productResult.data || [];
  transactions = transactionResult.data || [];

  renderProducts();
  renderDashboard();
  renderTransactions();
  renderReports();
  renderCart();
}

// =====================================================
// 9. DASHBOARD
// =====================================================

function renderDashboard() {
  const totalStock = products.reduce(
    (sum, product) => sum + Number(product.stock || 0),
    0
  );

  const totalRevenue = transactions.reduce(
    (sum, transaction) => sum + Number(transaction.total || 0),
    0
  );

  $("statProducts").textContent = products.length;
  $("statStock").textContent = totalStock;
  $("statTransactions").textContent = transactions.length;
  $("statRevenue").textContent = money(totalRevenue);

  const lowStock = products.filter(
    product => Number(product.stock) <= 5
  );

  $("lowStockList").innerHTML = lowStock.length
    ? lowStock.map(product => `
        <div class="low-stock-item">
          <div>
            <strong>${escapeHtml(product.name)}</strong>
            <small>Stok tersisa</small>
          </div>
          <strong>${Number(product.stock)}</strong>
        </div>
      `).join("")
    : "<p>Semua stok produk tersedia.</p>";

  $("dashboardTransactions").innerHTML =
    transactions.slice(0, 5).map(transaction => `
      <tr>
        <td>${escapeHtml(transaction.id)}</td>
        <td>${escapeHtml(transaction.customer_name)}</td>
        <td>${new Date(transaction.created_at).toLocaleDateString("id-ID")}</td>
        <td>${money(transaction.total)}</td>
      </tr>
    `).join("") ||
    '<tr><td colspan="4">Belum ada transaksi.</td></tr>';
}

// =====================================================
// 10. MENAMPILKAN PRODUK
// =====================================================

function renderProducts() {
  const keyword = $("productSearch").value.toLowerCase();

  const filteredProducts = products.filter(product =>
    String(product.name).toLowerCase().includes(keyword) ||
    String(product.category || "").toLowerCase().includes(keyword)
  );

  $("productCount").textContent =
    filteredProducts.length + " produk";

  $("productsTable").innerHTML =
    filteredProducts.map(product => `
      <tr>
        <td>${escapeHtml(product.name)}</td>
        <td>${escapeHtml(product.category || "-")}</td>
        <td>${money(product.price)}</td>
        <td>${Number(product.stock)}</td>
        <td>${escapeHtml(product.description || "-")}</td>
        <td>
          <button
            type="button"
            class="btn btn-outline btn-small"
            data-edit-product="${escapeHtml(product.id)}">
            Edit
          </button>
          <button
            type="button"
            class="btn btn-small"
            data-delete-product="${escapeHtml(product.id)}">
            Hapus
          </button>
        </td>
      </tr>
    `).join("") ||
    '<tr><td colspan="6">Produk tidak ditemukan.</td></tr>';

  // Isi pilihan produk untuk transaksi
  $("saleProduct").innerHTML =
    '<option value="">Pilih produk</option>' +
    products.map(product => `
      <option
        value="${escapeHtml(product.id)}"
        ${Number(product.stock) <= 0 ? "disabled" : ""}>
        ${escapeHtml(product.name)} -
        ${money(product.price)}
        (Stok ${Number(product.stock)})
      </option>
    `).join("");
}

// =====================================================
// 11. RESET FORM PRODUK
// =====================================================

function resetProductForm() {
  $("productForm").reset();
  $("productId").value = "";

  $("productFormTitle").textContent = "Tambah barang baru";
  $("saveProductButton").textContent = "Simpan barang";
}

// =====================================================
// 12. SIMPAN PRODUK
// =====================================================

async function saveProduct(event) {
  event.preventDefault();

  const button = $("saveProductButton");
  button.disabled = true;

  try {
    const id = $("productId").value;

    const product = {
      name: $("productName").value.trim(),
      category: $("productCategory").value,
      price: Number($("productPrice").value),
      stock: Number($("productStock").value),
      description: $("productDescription").value.trim()
    };

    if (!product.name) {
      throw new Error("Nama barang wajib diisi.");
    }

    if (
      !Number.isFinite(product.price) ||
      product.price < 0
    ) {
      throw new Error("Harga barang tidak valid.");
    }

    if (
      !Number.isInteger(product.stock) ||
      product.stock < 0
    ) {
      throw new Error("Stok barang tidak valid.");
    }

    let result;

    if (id) {
      result = await supabaseClient
        .from("products")
        .update(product)
        .eq("id", id);
    } else {
      result = await supabaseClient
        .from("products")
        .insert(product);
    }

    if (result.error) throw result.error;

    resetProductForm();

    await loadAllData();

    showToast("Barang berhasil disimpan.");

  } catch (error) {
    console.error("Gagal menyimpan produk:", error);

    alert("Gagal menyimpan barang: " + error.message);

  } finally {
    button.disabled = false;
  }
}

// =====================================================
// 13. EDIT PRODUK
// =====================================================

function editProduct(id) {
  const product = products.find(
    item => String(item.id) === String(id)
  );

  if (!product) {
    showToast("Produk tidak ditemukan.");
    return;
  }

  $("productId").value = product.id;
  $("productName").value = product.name;
  $("productCategory").value = product.category || "Konsol";
  $("productPrice").value = product.price;
  $("productStock").value = product.stock;
  $("productDescription").value = product.description || "";

  $("productFormTitle").textContent = "Edit barang";
  $("saveProductButton").textContent = "Perbarui barang";

  showPage("products");

  $("productFormPanel").scrollIntoView({
    behavior: "smooth",
    block: "start"
  });
}

// =====================================================
// 14. HAPUS PRODUK
// =====================================================

async function deleteProduct(id) {
  const confirmed = confirm(
    "Apakah Anda yakin ingin menghapus produk ini?"
  );

  if (!confirmed) return;

  try {
    const { error } = await supabaseClient
      .from("products")
      .delete()
      .eq("id", id);

    if (error) throw error;

    await loadAllData();

    showToast("Produk berhasil dihapus.");

  } catch (error) {
    console.error("Gagal menghapus produk:", error);

    alert("Gagal menghapus produk: " + error.message);
  }
}

// =====================================================
// 15. TAMBAH BARANG KE KERANJANG
// Satu jenis produk per transaksi sesuai fungsi SQL.
// =====================================================

function addToCart() {
  const productId = $("saleProduct").value;
  const quantity = Number($("saleQuantity").value);

  if (!productId) {
    showToast("Silakan pilih produk.");
    return;
  }

  if (!Number.isInteger(quantity) || quantity < 1) {
    showToast("Jumlah produk tidak valid.");
    return;
  }

  const product = products.find(
    item => String(item.id) === String(productId)
  );

  if (!product) {
    showToast("Produk tidak ditemukan.");
    return;
  }

  if (quantity > Number(product.stock)) {
    showToast("Stok produk tidak mencukupi.");
    return;
  }

  if (
    cart.length > 0 &&
    String(cart[0].product_id) !== String(product.id)
  ) {
    showToast(
      "Satu transaksi hanya dapat berisi satu jenis produk. Selesaikan transaksi sebelumnya terlebih dahulu."
    );
    return;
  }

  const existing = cart.find(
    item => String(item.product_id) === String(product.id)
  );

  if (existing) {
    existing.quantity += quantity;
  } else {
    cart.push({
      product_id: product.id,
      name: product.name,
      price: Number(product.price),
      quantity
    });
  }

  const totalQuantity = cart.reduce(
    (sum, item) => sum + item.quantity,
    0
  );

  if (totalQuantity > Number(product.stock)) {
    cart = [];
    showToast("Jumlah melebihi stok yang tersedia.");
    renderCart();
    return;
  }

  $("saleQuantity").value = 1;

  renderCart();

  showToast("Produk ditambahkan.");
}

// =====================================================
// 16. TAMPILKAN KERANJANG
// =====================================================

function renderCart() {
  $("cartTable").innerHTML = cart.map((item, index) => `
    <tr>
      <td>${escapeHtml(item.name)}</td>
      <td>${money(item.price)}</td>
      <td>${item.quantity}</td>
      <td>${money(item.price * item.quantity)}</td>
      <td>
        <button
          type="button"
          class="btn btn-small"
          data-remove-cart="${index}">
          Hapus
        </button>
      </td>
    </tr>
  `).join("") ||
  '<tr><td colspan="5">Belum ada barang dipilih.</td></tr>';

  const totalKinds = cart.length;

  const totalUnits = cart.reduce(
    (sum, item) => sum + item.quantity,
    0
  );

  const total = cart.reduce(
    (sum, item) => sum + item.price * item.quantity,
    0
  );

  $("cartKinds").textContent = totalKinds;
  $("cartUnits").textContent = totalUnits;
  $("cartTotal").textContent = money(total);
}

// =====================================================
// 17. HAPUS ITEM KERANJANG
// =====================================================

function removeCartItem(index) {
  cart.splice(index, 1);
  renderCart();

  showToast("Produk dihapus dari keranjang.");
}

// =====================================================
// 18. SIMPAN TRANSAKSI KE SUPABASE
// MENGGUNAKAN RPC create_game_sale
// =====================================================

async function saveSale() {
  const button = $("checkoutButton");

  if (cart.length === 0) {
    showToast("Tambahkan produk terlebih dahulu.");
    return;
  }

  const customer =
    $("customerName").value.trim() || "Pelanggan umum";

  const payment =
    $("paymentMethod").value;

  const item = cart[0];

  const productId = Number(item.product_id);
  const quantity = Number(item.quantity);

  if (
    !Number.isSafeInteger(productId) ||
    productId <= 0
  ) {
    showToast("ID produk tidak valid.");
    return;
  }

  if (!Number.isInteger(quantity) || quantity < 1) {
    showToast("Jumlah produk tidak valid.");
    return;
  }

  button.disabled = true;
  button.textContent = "Menyimpan transaksi...";

  try {
    // Pastikan pengguna masih login
    const {
      data: sessionData,
      error: sessionError
    } = await supabaseClient.auth.getSession();

    if (sessionError) throw sessionError;

    if (!sessionData.session) {
      throw new Error(
        "Sesi login berakhir. Silakan login kembali."
      );
    }

    // Pastikan produk masih tersedia
    const { data: currentProduct, error: productError } =
      await supabaseClient
        .from("products")
        .select("id, name, price, stock")
        .eq("id", productId)
        .single();

    if (productError) throw productError;

    if (Number(currentProduct.stock) < quantity) {
      throw new Error("Stok produk tidak mencukupi.");
    }

    // PANGGIL FUNGSI SQL SUPABASE
    const { data, error } = await supabaseClient.rpc(
      "create_game_sale",
      {
        p_customer_name: customer,
        p_payment_method: payment,
        p_product_id: productId,
        p_quantity: quantity
      }
    );

    if (error) {
      throw error;
    }

    // Kosongkan keranjang setelah transaksi berhasil
    cart = [];

    $("saleForm").reset();

    $("saleQuantity").value = 1;

    renderCart();

    await loadAllData();

    showPage("history");

    alert(
      "Transaksi berhasil disimpan!\n\n" +
      "Nomor transaksi: " + data
    );

  } catch (error) {
    console.error("Detail transaksi gagal:", error);

    alert(
      "Transaksi gagal: " +
      (error.message || "Terjadi kesalahan.")
    );

  } finally {
    button.disabled = false;
    button.textContent = "Simpan transaksi";
  }
}

// =====================================================
// 19. RIWAYAT TRANSAKSI
// =====================================================

function renderTransactions() {
  const keyword = $("historySearch").value.toLowerCase();

  const filtered = transactions.filter(transaction =>
    String(transaction.id).toLowerCase().includes(keyword) ||
    String(transaction.customer_name).toLowerCase().includes(keyword)
  );

  $("historyTable").innerHTML = filtered.map(transaction => `
    <tr>
      <td>${escapeHtml(transaction.id)}</td>
      <td>${new Date(transaction.created_at).toLocaleString("id-ID")}</td>
      <td>${escapeHtml(transaction.customer_name)}</td>
      <td>${escapeHtml(transaction.payment_method)}</td>
      <td>${money(transaction.total)}</td>
      <td>
        <button
          type="button"
          class="btn btn-outline btn-small"
          data-detail-transaction="${escapeHtml(transaction.id)}">
          Detail
        </button>
      </td>
    </tr>
  `).join("") ||
  '<tr><td colspan="6">Belum ada transaksi.</td></tr>';
}

// =====================================================
// 20. DETAIL TRANSAKSI
// =====================================================

async function showTransactionDetail(id) {
  try {
    const transaction = transactions.find(
      item => String(item.id) === String(id)
    );

    if (!transaction) {
      throw new Error("Transaksi tidak ditemukan.");
    }

    const { data: items, error } = await supabaseClient
      .from("transaction_items")
      .select("*")
      .eq("transaction_id", id);

    if (error) throw error;

    $("detailTransactionId").textContent =
      "Nomor transaksi: " + transaction.id;

    $("detailTransactionContent").innerHTML = `
      <p><strong>Pelanggan:</strong>
        ${escapeHtml(transaction.customer_name)}
      </p>
      <p><strong>Pembayaran:</strong>
        ${escapeHtml(transaction.payment_method)}
      </p>
      <p><strong>Tanggal:</strong>
        ${new Date(transaction.created_at).toLocaleString("id-ID")}
      </p>

      <div class="table-scroll">
        <table>
          <thead>
            <tr>
              <th>Produk</th>
              <th>Harga</th>
              <th>Jumlah</th>
              <th>Subtotal</th>
            </tr>
          </thead>
          <tbody>
            ${(items || []).map(item => `
              <tr>
                <td>${escapeHtml(item.product_name)}</td>
                <td>${money(item.price)}</td>
                <td>${Number(item.quantity)}</td>
                <td>${money(item.subtotal)}</td>
              </tr>
            `).join("")}
          </tbody>
        </table>
      </div>

      <h3>Total: ${money(transaction.total)}</h3>
    `;

    $("transactionDetail").classList.remove("hidden");

  } catch (error) {
    console.error("Gagal membuka detail:", error);

    alert("Gagal membuka detail: " + error.message);
  }
}

// =====================================================
// 21. LAPORAN PENJUALAN
// =====================================================

function renderReports() {
  const totalRevenue = transactions.reduce(
    (sum, transaction) =>
      sum + Number(transaction.total || 0),
    0
  );

  const average = transactions.length
    ? totalRevenue / transactions.length
    : 0;

  $("reportCount").textContent = transactions.length;
  $("reportRevenue").textContent = money(totalRevenue);
  $("reportAverage").textContent = money(average);

  $("reportTable").innerHTML =
    transactions.map(transaction => `
      <tr>
        <td>${escapeHtml(transaction.id)}</td>
        <td>${new Date(transaction.created_at).toLocaleString("id-ID")}</td>
        <td>${escapeHtml(transaction.customer_name)}</td>
        <td>${escapeHtml(transaction.payment_method)}</td>
        <td>${money(transaction.total)}</td>
      </tr>
    `).join("") ||
    '<tr><td colspan="5">Belum ada laporan penjualan.</td></tr>';
}

// =====================================================
// 22. EVENT LISTENER
// =====================================================

function initializeEvents() {

  // Login
  $("authForm").addEventListener("submit", login);

  // Logout
  $("logoutButton").addEventListener("click", logout);

  // Produk
  $("productForm").addEventListener("submit", saveProduct);

  $("cancelProductButton").addEventListener("click", resetProductForm);

  $("newProductButton").addEventListener("click", () => {
    resetProductForm();
    $("productFormPanel").scrollIntoView({
      behavior: "smooth"
    });
  });

  $("productSearch").addEventListener("input", renderProducts);

  $("productsTable").addEventListener("click", event => {
    const editButton = event.target.closest("[data-edit-product]");
    const deleteButton = event.target.closest("[data-delete-product]");

    if (editButton) {
      editProduct(editButton.dataset.editProduct);
    }

    if (deleteButton) {
      deleteProduct(deleteButton.dataset.deleteProduct);
    }
  });

  // Keranjang transaksi
  $("addCartButton").addEventListener("click", addToCart);

  $("cartTable").addEventListener("click", event => {
    const button = event.target.closest("[data-remove-cart]");

    if (button) {
      removeCartItem(Number(button.dataset.removeCart));
    }
  });

  // Simpan transaksi
  $("checkoutButton").addEventListener("click", saveSale);

  // Riwayat
  $("historySearch").addEventListener("input", renderTransactions);

  $("refreshHistoryButton").addEventListener("click", async () => {
    try {
      await loadAllData();
      showToast("Riwayat berhasil diperbarui.");
    } catch (error) {
      alert("Gagal memuat riwayat: " + error.message);
    }
  });

  $("historyTable").addEventListener("click", event => {
    const button = event.target.closest("[data-detail-transaction]");

    if (button) {
      showTransactionDetail(button.dataset.detailTransaction);
    }
  });

  // Tutup detail transaksi
  $("closeDetailButton").addEventListener("click", () => {
    $("transactionDetail").classList.add("hidden");
  });

  $("transactionDetail").addEventListener("click", event => {
    if (event.target === $("transactionDetail")) {
      $("transactionDetail").classList.add("hidden");
    }
  });

  // Navigasi
  document.querySelectorAll("[data-page]").forEach(button => {
    button.addEventListener("click", () => {
      showPage(button.dataset.page);
    });
  });

  document.querySelectorAll("[data-open-page]").forEach(button => {
    button.addEventListener("click", () => {
      showPage(button.dataset.openPage);
    });
  });

  // Menu mobile
  $("menuButton").addEventListener("click", () => {
    $("sidebar").classList.toggle("open");
  });

  // Cetak laporan
  $("printReportButton").addEventListener("click", () => {
    window.print();
  });
}

// =====================================================
// 23. INISIALISASI APLIKASI
// =====================================================

async function initialize() {
  try {
    initializeEvents();

    showLogin();

    const { data, error } =
      await supabaseClient.auth.getSession();

    if (error) throw error;

    if (data.session) {
      await startApplication(data.session.user);
    }

    // Pantau perubahan sesi login
    supabaseClient.auth.onAuthStateChange(
      (event, session) => {
        if (event === "SIGNED_OUT") {
          products = [];
          transactions = [];
          cart = [];
          showLogin();
        }
      }
    );

  } catch (error) {
    console.error("Inisialisasi gagal:", error);

    alert(
      "Aplikasi gagal dimulai: " + error.message
    );
  }
}

// Jalankan aplikasi
initialize();
