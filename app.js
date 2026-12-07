
/* ==================================================
   GAMESTORE - SISTEM INFORMASI PENJUALAN KONSOL GAME
   Supabase Authentication, Database, dan Storage
   ================================================== */

// 1. KONFIGURASI DAN KONEKSI
const $ = id => document.getElementById(id);

const ALLOWED_EMAILS = [
  "marioriwu4@gmail.com",
  "mariozentha1@gmail.com"
];

let supabaseClient = null;
let currentUser = null;
let products = [];
let transactions = [];
let cart = [];
let toastTimer = null;

const money = value =>
  new Intl.NumberFormat("id-ID", {
    style: "currency",
    currency: "IDR",
    maximumFractionDigits: 0
  }).format(Number(value) || 0);

const safe = value =>
  String(value ?? "").replace(/[&<>"']/g, char => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;"
  })[char]);

const dateFormat = value =>
  new Date(value).toLocaleString("id-ID", {
    dateStyle: "medium",
    timeStyle: "short"
  });

function toast(message) {
  const element = $("toast");
  if (!element) return;

  element.textContent = message;
  element.classList.add("show");

  clearTimeout(toastTimer);

  toastTimer = setTimeout(() => {
    element.classList.remove("show");
  }, 3000);
}

function message(id, text, color = "") {
  const element = $(id);
  if (!element) return;

  element.textContent = text;
  element.style.color = color || "";
}

function setButtonLoading(button, loading, text) {
  if (!button) return;

  button.disabled = loading;
  button.textContent = loading ? "Memproses..." : text;
}


// 2. KONEKSI SUPABASE
function connectSupabase() {
  if (!window.supabase) {
    throw new Error("Library Supabase tidak berhasil dimuat.");
  }

  const url = window.GAMESTORE_SUPABASE_URL;
  const key = window.GAMESTORE_SUPABASE_ANON_KEY;

  if (!url || !key || key.includes("MASUKKAN_")) {
    throw new Error(
      "Konfigurasi Supabase belum benar. Periksa file config.js."
    );
  }

  supabaseClient = window.supabase.createClient(url, key, {
    auth: {
      persistSession: true,
      autoRefreshToken: true,
      detectSessionInUrl: true
    }
  });
}


// 3. LOGIN ADMINISTRATOR
async function handleLogin(event) {
  event.preventDefault();

  const email = $("authEmail").value.trim().toLowerCase();
  const password = $("authPassword").value;
  const button = $("authSubmit");

  if (!ALLOWED_EMAILS.includes(email)) {
    message(
      "authMessage",
      "Email tidak terdaftar sebagai administrator."
    );
    return;
  }

  if (!password) {
    message("authMessage", "Password wajib diisi.");
    return;
  }

  setButtonLoading(button, true, "Masuk ke aplikasi");
  message("authMessage", "Menghubungkan ke Supabase...", "#3659d9");

  try {
    const { data, error } =
      await supabaseClient.auth.signInWithPassword({
        email,
        password
      });

    if (error) throw error;

    if (!data.user) {
      throw new Error("Pengguna tidak ditemukan.");
    }

    if (!ALLOWED_EMAILS.includes(
      data.user.email.toLowerCase()
    )) {
      await supabaseClient.auth.signOut();
      throw new Error("Akun ini tidak memiliki akses administrator.");
    }

    currentUser = data.user;

    $("authPassword").value = "";

    await showApplication();

  } catch (error) {
    console.error("Login error:", error);

    let text = error.message;

    if (text === "Invalid login credentials") {
      text = "Email atau password salah. Periksa akun Supabase Anda.";
    }

    message("authMessage", text, "#dc4545");

  } finally {
    setButtonLoading(button, false, "Masuk ke aplikasi");
  }
}


// 4. TAMPILKAN APLIKASI
async function showApplication() {
  $("authScreen").classList.add("hidden");
  $("appScreen").classList.remove("hidden");

  $("profileEmail").textContent = currentUser.email;

  $("todayLabel").textContent =
    new Date().toLocaleDateString("id-ID", {
      weekday: "long",
      day: "2-digit",
      month: "long",
      year: "numeric"
    });

  navigate("dashboard");

  try {
    await loadAllData();
  } catch (error) {
    console.error("Load data:", error);
    toast("Gagal mengambil data: " + error.message);
  }
}


// 5. LOGOUT
async function logout() {
  if (!confirm("Apakah Anda yakin ingin keluar?")) return;

  try {
    const { error } = await supabaseClient.auth.signOut();

    if (error) throw error;

    currentUser = null;
    products = [];
    transactions = [];
    cart = [];

    $("appScreen").classList.add("hidden");
    $("authScreen").classList.remove("hidden");

    message("authMessage", "Anda telah keluar.", "green");

  } catch (error) {
    toast("Gagal keluar: " + error.message);
  }
}


// 6. NAVIGASI
function navigate(page) {
  document.querySelectorAll(".page").forEach(section => {
    section.classList.add("hidden");
    section.classList.remove("active");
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

  $("pageHeading").textContent = titles[page] || "Dashboard";

  $("sidebar").classList.remove("sidebar-open");
}


// 7. MEMUAT SEMUA DATA
async function loadAllData() {
  await Promise.all([
    loadProducts(),
    loadTransactions()
  ]);

  renderDashboard();
  renderReports();
}


// 8. DATA PRODUK
async function loadProducts() {
  const { data, error } = await supabaseClient
    .from("products")
    .select("*")
    .order("name", { ascending: true });

  if (error) throw error;

  products = data || [];

  renderProducts();
  renderDashboardProducts();
  fillSaleProducts();
  renderDashboard();
}


// 9. DATA TRANSAKSI
async function loadTransactions() {
  const { data, error } = await supabaseClient
    .from("transactions")
    .select("*")
    .order("created_at", { ascending: false })
    .limit(500);

  if (error) throw error;

  transactions = data || [];

  renderHistory();
  renderReports();
  renderDashboard();
}


// 10. GAMBAR PRODUK
function localProductImage(name) {
  const images = {
    "ps1": "images/ps1.jpg",
    "ps2": "images/ps2.jpg",
    "ps3": "images/ps3.jpg",
    "ps4": "images/ps4.jpg",
    "ps5": "images/ps5.jpg",
    "nintendo switch": "images/nintendo-switch.jpg"
  };

  return images[String(name).trim().toLowerCase()] || "";
}

function productImage(product) {
  return product.image_url || localProductImage(product.name);
}

async function uploadProductImage(file) {
  if (!file) return null;

  if (!file.type.startsWith("image/")) {
    throw new Error("File harus berupa gambar.");
  }

  if (file.size > 3 * 1024 * 1024) {
    throw new Error("Ukuran gambar maksimal 3 MB.");
  }

  const extension = file.name.split(".").pop().toLowerCase();

  const path =
    currentUser.id + "/" +
    crypto.randomUUID() + "." + extension;

  const { error } = await supabaseClient.storage
    .from("product-images")
    .upload(path, file);

  if (error) throw error;

  const { data } = supabaseClient.storage
    .from("product-images")
    .getPublicUrl(path);

  return data.publicUrl;
}


// 11. TAMPILKAN DATA PRODUK
function renderProducts() {
  const search = $("productSearch").value.toLowerCase();

  const filtered = products.filter(product =>
    String(product.name).toLowerCase().includes(search)
  );

  $("productCount").textContent =
    filtered.length + " produk";

  $("productsTable").innerHTML = filtered.map(product => `
    <tr>
      <td>
        <img
          class="table-image"
          src="${safe(productImage(product))}"
          alt="${safe(product.name)}"
          onerror="this.style.display='none'"
        >
      </td>

      <td>${safe(product.name)}</td>
      <td>${safe(product.category)}</td>
      <td>${money(product.price)}</td>
      <td>${Number(product.stock)}</td>
      <td>${safe(product.description || "-")}</td>

      <td>
        <button class="btn btn-outline btn-small"
          onclick="editProduct('${product.id}')">
          Edit
        </button>

        <button class="btn btn-small danger"
          onclick="deleteProduct('${product.id}')">
          Hapus
        </button>
      </td>
    </tr>
  `).join("") || `
    <tr><td colspan="7">Belum ada data produk.</td></tr>
  `;
}


// 12. KATALOG DASHBOARD
function renderDashboardProducts() {
  $("dashboardProducts").innerHTML = products.map(product => `
    <article class="product-card">
      <img
        src="${safe(productImage(product))}"
        alt="${safe(product.name)}"
        onerror="this.style.display='none'"
      >

      <div class="product-info">
        <h3>${safe(product.name)}</h3>
        <p>${money(product.price)}</p>
        <p>Stok: ${Number(product.stock)} unit</p>
      </div>
    </article>
  `).join("") || "<p>Belum ada produk.</p>";
}


// 13. DASHBOARD
function renderDashboard() {
  if (!$("statProducts")) return;

  $("statProducts").textContent = products.length;

  $("statStock").textContent = products.reduce(
    (total, product) => total + Number(product.stock),
    0
  );

  $("statTransactions").textContent = transactions.length;

  const revenue = transactions.reduce(
    (total, transaction) =>
      total + Number(transaction.total),
    0
  );

  $("statRevenue").textContent = money(revenue);

  $("dashboardTransactions").innerHTML =
    transactions.slice(0, 5).map(transaction => `
      <tr>
        <td>${safe(transaction.transaction_code || transaction.id.slice(0, 8))}</td>
        <td>${safe(transaction.customer_name || "Pelanggan umum")}</td>
        <td>${dateFormat(transaction.created_at)}</td>
        <td>${money(transaction.total)}</td>
      </tr>
    `).join("") || `
      <tr><td colspan="4">Belum ada transaksi.</td></tr>
    `;

  const lowStock = products.filter(
    product => Number(product.stock) <= 5
  );

  $("lowStockList").innerHTML = lowStock.map(product => `
    <div class="low-stock-item">
      <div>
        <strong>${safe(product.name)}</strong>
        <small>${safe(product.category)}</small>
      </div>
      <span>${Number(product.stock)} unit</span>
    </div>
  `).join("") || "<p>Tidak ada stok menipis.</p>";
}


// 14. FORM PRODUK
function clearProductForm() {
  $("productForm").reset();
  $("productId").value = "";
  $("imagePreview").src = "";
  $("imagePreview").classList.add("hidden");
  $("productFormTitle").textContent = "Tambah barang baru";
}

async function saveProduct(event) {
  event.preventDefault();

  const id = $("productId").value;
  const oldProduct = products.find(p => p.id === id);

  const button = $("productForm").querySelector(
    'button[type="submit"]'
  );

  setButtonLoading(button, true, "Simpan barang");

  try {
    let imageUrl = oldProduct?.image_url || null;

    const file = $("productImage").files[0];

    if (file) {
      imageUrl = await uploadProductImage(file);
    }

    const payload = {
      name: $("productName").value.trim(),
      category: $("productCategory").value,
      price: Number($("productPrice").value),
      stock: Number($("productStock").value),
      description: $("productDescription").value.trim(),
      image_url: imageUrl
    };

    if (!payload.name) {
      throw new Error("Nama barang harus diisi.");
    }

    if (payload.price < 0 || payload.stock < 0) {
      throw new Error("Harga dan stok tidak boleh negatif.");
    }

    let result;

    if (id) {
      result = await supabaseClient
        .from("products")
        .update(payload)
        .eq("id", id);
    } else {
      result = await supabaseClient
        .from("products")
        .insert(payload);
    }

    if (result.error) throw result.error;

    clearProductForm();

    await loadProducts();

    toast("Data barang berhasil disimpan.");

  } catch (error) {
    console.error(error);
    message("productMessage", error.message);
  } finally {
    setButtonLoading(button, false, "Simpan barang");
  }
}


// 15. EDIT PRODUK
function editProduct(id) {
  const product = products.find(p => p.id === id);

  if (!product) return;

  $("productId").value = product.id;
  $("productName").value = product.name;
  $("productCategory").value = product.category;
  $("productPrice").value = product.price;
  $("productStock").value = product.stock;
  $("productDescription").value = product.description || "";

  const image = productImage(product);

  if (image) {
    $("imagePreview").src = image;
    $("imagePreview").classList.remove("hidden");
  } else {
    $("imagePreview").classList.add("hidden");
  }

  $("productFormTitle").textContent = "Edit barang";

  navigate("products");

  $("productFormPanel").scrollIntoView({
    behavior: "smooth"
  });
}


// 16. HAPUS PRODUK
async function deleteProduct(id) {
  if (!confirm("Apakah Anda yakin ingin menghapus produk ini?")) {
    return;
  }

  try {
    const { error } = await supabaseClient
      .from("products")
      .delete()
      .eq("id", id);

    if (error) throw error;

    await loadProducts();

    toast("Produk berhasil dihapus.");

  } catch (error) {
    alert("Gagal menghapus: " + error.message);
  }
}


// 17. PREVIEW FOTO
function previewProductImage(event) {
  const file = event.target.files[0];

  if (!file) return;

  if (!file.type.startsWith("image/")) {
    toast("Pilih file gambar.");
    event.target.value = "";
    return;
  }

  $("imagePreview").src = URL.createObjectURL(file);
  $("imagePreview").classList.remove("hidden");
}


// 18. PILIH PRODUK UNTUK TRANSAKSI
function fillSaleProducts() {
  const available = products.filter(
    product => Number(product.stock) > 0
  );

  $("saleProduct").innerHTML = available.map(product => `
    <option value="${product.id}">
      ${safe(product.name)} -
      ${money(product.price)} -
      Stok ${product.stock}
    </option>
  `).join("") || `
    <option value="">Tidak ada stok tersedia</option>
  `;
}


// 19. TAMBAH KE KERANJANG
function addToCart() {
  const id = $("saleProduct").value;

  const product = products.find(p => p.id === id);

  const quantity = Number($("saleQuantity").value);

  if (!product) {
    toast("Pilih produk terlebih dahulu.");
    return;
  }

  if (!Number.isInteger(quantity) || quantity < 1) {
    toast("Jumlah barang tidak valid.");
    return;
  }

  const existing = cart.find(item => item.product_id === id);

  const totalQuantity =
    quantity + (existing ? existing.quantity : 0);

  if (totalQuantity > Number(product.stock)) {
    toast("Jumlah melebihi stok yang tersedia.");
    return;
  }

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

  $("saleQuantity").value = 1;

  renderCart();
}


// 20. TAMPILKAN KERANJANG
function renderCart() {
  $("cartTable").innerHTML = cart.map((item, index) => `
    <tr>
      <td>${safe(item.name)}</td>
      <td>${money(item.price)}</td>
      <td>${item.quantity}</td>
      <td>${money(item.price * item.quantity)}</td>
      <td>
        <button class="btn btn-small danger"
          onclick="removeCartItem(${index})">
          Hapus
        </button>
      </td>
    </tr>
  `).join("") || `
    <tr><td colspan="5">Keranjang masih kosong.</td></tr>
  `;

  const units = cart.reduce(
    (sum, item) => sum + item.quantity,
    0
  );

  const total = cart.reduce(
    (sum, item) => sum + item.price * item.quantity,
    0
  );

  $("cartKinds").textContent = cart.length;
  $("cartUnits").textContent = units;
  $("cartTotal").textContent = money(total);
}


// 21. HAPUS ITEM KERANJANG
function removeCartItem(index) {
  cart.splice(index, 1);
  renderCart();
}


// 22. SIMPAN TRANSAKSI
async function checkout() {
  if (cart.length === 0) {
    toast("Keranjang masih kosong.");
    return;
  }

  const customerName =
    $("customerName").value.trim() || "Pelanggan umum";

  const paymentMethod = $("paymentMethod").value;

  const button = $("checkoutButton");

  setButtonLoading(button, true, "Simpan transaksi");

  try {
    // Validasi ulang stok dari database
    const { data: latestProducts, error: stockReadError } =
      await supabaseClient
        .from("products")
        .select("*");

    if (stockReadError) throw stockReadError;

    for (const item of cart) {
      const latest = latestProducts.find(
        p => p.id === item.product_id
      );

      if (!latest || Number(latest.stock) < item.quantity) {
        throw new Error(
          "Stok " + item.name + " tidak mencukupi."
        );
      }
    }

    const total = cart.reduce(
      (sum, item) => sum + item.price * item.quantity,
      0
    );

    // Buat transaksi utama
    const { data: transaction, error: transactionError } =
      await supabaseClient
        .from("transactions")
        .insert({
          user_id: currentUser.id,
          customer_name: customerName,
          payment_method: paymentMethod,
          total: total
        })
        .select()
        .single();

    if (transactionError) throw transactionError;

    // Simpan detail barang
    const details = cart.map(item => ({
      transaction_id: transaction.id,
      product_id: item.product_id,
      product_name: item.name,
      price: item.price,
      quantity: item.quantity,
      subtotal: item.price * item.quantity
    }));

    const { error: detailError } =
      await supabaseClient
        .from("transaction_items")
        .insert(details);

    if (detailError) throw detailError;

    // Kurangi stok setiap barang
    for (const item of cart) {
      const latest = latestProducts.find(
        p => p.id === item.product_id
      );

      const { error } = await supabaseClient
        .from("products")
        .update({
          stock: Number(latest.stock) - item.quantity
        })
        .eq("id", item.product_id);

      if (error) throw error;
    }

    cart = [];

    $("customerName").value = "";
    $("saleQuantity").value = 1;

    renderCart();

    await loadAllData();

    toast("Transaksi berhasil disimpan.");

    navigate("history");

  } catch (error) {
    console.error("Checkout error:", error);

    message("saleMessage", error.message);

  } finally {
    setButtonLoading(button, false, "Simpan transaksi");
  }
}


// 23. RIWAYAT TRANSAKSI
function renderHistory() {
  const search = $("historySearch").value.toLowerCase();

  const filtered = transactions.filter(transaction =>
    String(transaction.customer_name || "")
      .toLowerCase().includes(search) ||
    String(transaction.id).toLowerCase().includes(search)
  );

  $("historyTable").innerHTML = filtered.map(transaction => `
    <tr>
      <td>${safe(transaction.transaction_code || transaction.id.slice(0, 8))}</td>
      <td>${dateFormat(transaction.created_at)}</td>
      <td>${safe(transaction.customer_name || "Pelanggan umum")}</td>
      <td>${safe(transaction.payment_method)}</td>
      <td>${money(transaction.total)}</td>
      <td>
        <button class="btn btn-outline btn-small"
          onclick="showTransactionDetail('${transaction.id}')">
          Detail
        </button>
      </td>
    </tr>
  `).join("") || `
    <tr><td colspan="6">Belum ada transaksi.</td></tr>
  `;
}


// 24. DETAIL TRANSAKSI
async function showTransactionDetail(id) {
  const transaction = transactions.find(t => t.id === id);

  if (!transaction) return;

  try {
    const { data, error } = await supabaseClient
      .from("transaction_items")
      .select("*")
      .eq("transaction_id", id);

    if (error) throw error;

    $("detailTransactionId").textContent =
      transaction.transaction_code || transaction.id;

    $("detailTransactionContent").innerHTML = `
      <p><strong>Pelanggan:</strong>
        ${safe(transaction.customer_name || "Pelanggan umum")}
      </p>

      <p><strong>Tanggal:</strong>
        ${dateFormat(transaction.created_at)}
      </p>

      <p><strong>Pembayaran:</strong>
        ${safe(transaction.payment_method)}
      </p>

      <div class="table-scroll">
        <table>
          <thead>
            <tr>
              <th>Produk</th>
              <th>Jumlah</th>
              <th>Subtotal</th>
            </tr>
          </thead>

          <tbody>
            ${(data || []).map(item => `
              <tr>
                <td>${safe(item.product_name)}</td>
                <td>${item.quantity}</td>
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
    toast("Gagal mengambil detail: " + error.message);
  }
}


// 25. LAPORAN PENJUALAN
function renderReports() {
  const total = transactions.reduce(
    (sum, item) => sum + Number(item.total),
    0
  );

  const average = transactions.length
    ? total / transactions.length
    : 0;

  $("reportCount").textContent = transactions.length;
  $("reportRevenue").textContent = money(total);
  $("reportAverage").textContent = money(average);

  $("reportTable").innerHTML = transactions.map(t => `
    <tr>
      <td>${safe(t.transaction_code || t.id.slice(0, 8))}</td>
      <td>${dateFormat(t.created_at)}</td>
      <td>${safe(t.customer_name || "Pelanggan umum")}</td>
      <td>${safe(t.payment_method)}</td>
      <td>${money(t.total)}</td>
    </tr>
  `).join("") || `
    <tr><td colspan="5">Belum ada laporan penjualan.</td></tr>
  `;
}


// 26. CETAK LAPORAN
function printReport() {
  navigate("reports");
  window.print();
}


// 27. SEMUA EVENT LISTENER
function setupEvents() {

  $("authForm").addEventListener(
    "submit",
    handleLogin
  );

  $("logoutButton").addEventListener(
    "click",
    logout
  );

  document.querySelectorAll("[data-page]").forEach(button => {
    button.addEventListener("click", () => {
      navigate(button.dataset.page);
    });
  });

  document.querySelectorAll("[data-open-page]").forEach(button => {
    button.addEventListener("click", () => {
      navigate(button.dataset.openPage);
    });
  });

  $("productForm").addEventListener(
    "submit",
    saveProduct
  );

  $("newProductButton").addEventListener("click", () => {
    clearProductForm();
    navigate("products");
    $("productFormPanel").scrollIntoView({
      behavior: "smooth"
    });
  });

  $("cancelProductButton").addEventListener(
    "click",
    clearProductForm
  );

  $("productImage").addEventListener(
    "change",
    previewProductImage
  );

  $("productSearch").addEventListener(
    "input",
    renderProducts
  );

  $("addCartButton").addEventListener(
    "click",
    addToCart
  );

  $("checkoutButton").addEventListener(
    "click",
    checkout
  );

  $("historySearch").addEventListener(
    "input",
    renderHistory
  );

  $("refreshHistoryButton").addEventListener(
    "click",
    async () => {
      try {
        await loadTransactions();
        toast("Riwayat berhasil diperbarui.");
      } catch (error) {
        toast(error.message);
      }
    }
  );

  $("closeDetailButton").addEventListener("click", () => {
    $("transactionDetail").classList.add("hidden");
  });

  $("printReportButton").addEventListener(
    "click",
    printReport
  );

  $("menuButton").addEventListener("click", () => {
    $("sidebar").classList.toggle("sidebar-open");
  });
}


// 28. PEMULIHAN LOGIN
async function restoreSession() {
  try {
    const { data, error } = await supabaseClient.auth.getSession();

    if (error) throw error;

    if (data.session) {
      const user = data.session.user;

      if (ALLOWED_EMAILS.includes(user.email.toLowerCase())) {
        currentUser = user;
        await showApplication();
      } else {
        await supabaseClient.auth.signOut();
      }
    }

  } catch (error) {
    console.error("Restore session:", error);
    message("authMessage", error.message);
  }
}


// 29. MULAI APLIKASI
document.addEventListener("DOMContentLoaded", async () => {
  try {
    connectSupabase();

    setupEvents();

    await restoreSession();

    console.log("GameStore siap digunakan.");

  } catch (error) {
    console.error("GameStore error:", error);
    message("authMessage", error.message);
  }
});
