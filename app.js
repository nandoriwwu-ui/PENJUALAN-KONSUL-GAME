
const $ = id => document.getElementById(id);

const money = value =>
  new Intl.NumberFormat("id-ID", {
    style: "currency",
    currency: "IDR",
    maximumFractionDigits: 0
  }).format(Number(value) || 0);

let products = [];
let transactions = [];

// ===============================
// TAMPILAN LOGIN DAN DASHBOARD
// ===============================

function showLogin() {
  $("authScreen").hidden = false;
  $("appScreen").hidden = true;
}

function showApp() {
  $("authScreen").hidden = true;
  $("appScreen").hidden = false;
}

function showPage(name) {
  document.querySelectorAll(".page").forEach(page => {
    page.hidden = true;
  });

  const selected = $("page-" + name);
  if (selected) selected.hidden = false;

  document.querySelectorAll("[data-page]").forEach(button => {
    button.classList.toggle(
      "active",
      button.dataset.page === name
    );
  });
}

function message(text) {
  $("authMessage").textContent = text;
}

// ===============================
// LOGIN
// ===============================

async function login(event) {
  event.preventDefault();

  const button = $("authSubmit");
  button.disabled = true;
  button.textContent = "Memeriksa akun...";
  message("");

  try {
    const { data, error } =
      await supabaseClient.auth.signInWithPassword({
        email: $("authEmail").value.trim(),
        password: $("authPassword").value
      });

    if (error) throw error;

    if (!data.session) {
      throw new Error("Sesi login tidak ditemukan.");
    }

    await startApplication(data.session.user);

  } catch (error) {
    message(error.message || "Login gagal.");
  } finally {
    button.disabled = false;
    button.textContent = "Masuk ke Aplikasi";
  }
}

// ===============================
// MEMULAI APLIKASI
// ===============================

async function startApplication(user) {
  showApp();

  $("userEmail").textContent = user.email || "";

  showPage("dashboard");

  try {
    await loadAllData();
  } catch (error) {
    console.error("Gagal memuat data:", error);
    alert("Gagal memuat data: " + error.message);
  }
}

// ===============================
// LOGOUT
// ===============================

async function logout() {
  const { error } = await supabaseClient.auth.signOut();

  if (error) {
    alert(error.message);
    return;
  }

  products = [];
  transactions = [];

  showLogin();
}

// ===============================
// MEMUAT DATA SUPABASE
// ===============================

async function loadAllData() {
  const [productResult, transactionResult] =
    await Promise.all([
      supabaseClient
        .from("products")
        .select("*")
        .order("name"),

      supabaseClient
        .from("transactions")
        .select("*")
        .order("created_at", {
          ascending: false
        })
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
  renderTransactions();
  renderDashboard();
}

// ===============================
// DASHBOARD
// ===============================

function renderDashboard() {
  $("totalProducts").textContent = products.length;

  $("totalStock").textContent = products.reduce(
    (sum, product) =>
      sum + Number(product.stock || 0),
    0
  );

  $("totalTransactions").textContent =
    transactions.length;

  const revenue = transactions.reduce(
    (sum, transaction) =>
      sum + Number(transaction.total || 0),
    0
  );

  $("totalRevenue").textContent = money(revenue);

  $("reportTransactions").textContent =
    transactions.length;

  $("reportRevenue").textContent = money(revenue);
}

// ===============================
// DATA PRODUK
// ===============================

function renderProducts() {
  $("productList").innerHTML = "";

  $("saleProduct").innerHTML =
    '<option value="">Pilih produk</option>';

  products.forEach(product => {
    const card = document.createElement("article");
    card.className = "product-card";

    const img = document.createElement("img");

    img.src =
      product.image_url || "images/placeholder.png";

    img.alt = product.name || "Foto produk";

    img.onerror = () => {
      img.onerror = null;
      img.src =
        "https://placehold.co/400x250?text=GameStore";
    };

    const title = document.createElement("h3");
    title.textContent = product.name;

    const price = document.createElement("p");
    price.textContent = money(product.price);

    const stock = document.createElement("p");
    stock.textContent =
      "Stok: " + Number(product.stock || 0);

    const edit = document.createElement("button");
    edit.type = "button";
    edit.textContent = "Edit";
    edit.onclick = () => editProduct(product.id);

    const remove = document.createElement("button");
    remove.type = "button";
    remove.textContent = "Hapus";
    remove.onclick = () => deleteProduct(product.id);

    card.append(
      img,
      title,
      price,
      stock,
      edit,
      remove
    );

    $("productList").appendChild(card);

    const option = document.createElement("option");

    option.value = String(product.id);

    option.textContent =
      `${product.name} - ${money(product.price)} (Stok ${product.stock})`;

    option.disabled =
      Number(product.stock) <= 0;

    $("saleProduct").appendChild(option);
  });
}

// ===============================
// UPLOAD FOTO PRODUK
// ===============================

async function uploadImage(file) {
  if (!file) return null;

  if (
    !["image/jpeg", "image/png", "image/webp"]
      .includes(file.type)
  ) {
    throw new Error(
      "Foto harus JPG, PNG, atau WebP."
    );
  }

  if (file.size > 3 * 1024 * 1024) {
    throw new Error(
      "Ukuran foto maksimal 3 MB."
    );
  }

  const extension =
    file.name.split(".").pop().toLowerCase();

  const path =
    `${crypto.randomUUID()}.${extension}`;

  const { error } = await supabaseClient.storage
    .from("product-images")
    .upload(path, file);

  if (error) throw error;

  const { data } = supabaseClient.storage
    .from("product-images")
    .getPublicUrl(path);

  return data.publicUrl;
}

// ===============================
// SIMPAN PRODUK
// ===============================

async function saveProduct(event) {
  event.preventDefault();

  try {
    const id = $("productId").value;
    const file = $("productImage").files[0];

    const product = {
      name: $("productName").value.trim(),
      category: $("productCategory").value,
      price: Number($("productPrice").value),
      stock: Number($("productStock").value),
      description:
        $("productDescription").value.trim()
    };

    if (
      !product.name ||
      !Number.isFinite(product.price) ||
      product.price < 0 ||
      !Number.isInteger(product.stock) ||
      product.stock < 0
    ) {
      throw new Error(
        "Data barang tidak valid."
      );
    }

    if (file) {
      product.image_url =
        await uploadImage(file);
    }

    const query = id
      ? supabaseClient
          .from("products")
          .update(product)
          .eq("id", id)
      : supabaseClient
          .from("products")
          .insert(product);

    const { error } = await query;

    if (error) throw error;

    $("productForm").reset();
    $("productId").value = "";

    await loadAllData();

    alert("Barang berhasil disimpan.");

  } catch (error) {
    console.error(
      "Gagal menyimpan barang:",
      error
    );

    alert(
      "Gagal menyimpan barang: " +
      error.message
    );
  }
}

// ===============================
// EDIT PRODUK
// ===============================

function editProduct(id) {
  const product = products.find(
    item => String(item.id) === String(id)
  );

  if (!product) return;

  $("productId").value = product.id;
  $("productName").value = product.name;

  $("productCategory").value =
    product.category || "PlayStation";

  $("productPrice").value = product.price;
  $("productStock").value = product.stock;

  $("productDescription").value =
    product.description || "";

  $("productImage").value = "";

  showPage("products");

  $("productForm").scrollIntoView({
    behavior: "smooth"
  });
}

// ===============================
// HAPUS PRODUK
// ===============================

async function deleteProduct(id) {
  if (
    !confirm("Yakin ingin menghapus barang ini?")
  ) {
    return;
  }

  const { error } = await supabaseClient
    .from("products")
    .delete()
    .eq("id", id);

  if (error) {
    alert(error.message);
    return;
  }

  await loadAllData();
}

// ===============================
// RIWAYAT TRANSAKSI
// ===============================

function renderTransactions() {
  const rows = transactions.map(transaction => `
    <tr>
      <td>${escapeHtml(transaction.id)}</td>
      <td>${escapeHtml(transaction.customer_name)}</td>
      <td>${new Date(
        transaction.created_at
      ).toLocaleString("id-ID")}</td>
      <td>${escapeHtml(transaction.payment_method)}</td>
      <td>${money(transaction.total)}</td>
    </tr>
  `).join("");

  $("historyList").innerHTML =
    rows ||
    '<tr><td colspan="5">Belum ada transaksi.</td></tr>';

  $("reportList").innerHTML =
    rows ||
    '<tr><td colspan="5">Belum ada laporan.</td></tr>';

  $("dashboardTransactions").innerHTML =
    transactions.slice(0, 5).map(transaction => `
      <tr>
        <td>${escapeHtml(transaction.id)}</td>
        <td>${escapeHtml(transaction.customer_name)}</td>
        <td>${new Date(
          transaction.created_at
        ).toLocaleDateString("id-ID")}</td>
        <td>${money(transaction.total)}</td>
      </tr>
    `).join("") ||
    '<tr><td colspan="4">Belum ada transaksi.</td></tr>';
}

// ===============================
// KEAMANAN TAMPILAN TEKS
// ===============================

function escapeHtml(value) {
  return String(value ?? "").replace(
    /[&<>"']/g,
    char => ({
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#39;"
    })[char]
  );
}

// ===============================
// SIMPAN TRANSAKSI
// ===============================

async function saveSale(event) {
  event.preventDefault();

  const submitButton =
    $("salesForm").querySelector(
      'button[type="submit"], input[type="submit"]'
    );

  if (submitButton) {
    submitButton.disabled = true;
  }

  try {
    const productIdRaw =
      $("saleProduct").value;

    const productId = Number(productIdRaw);

    const quantity =
      Number($("saleQuantity").value);

    const customer =
      $("customerName").value.trim();

    const payment =
      $("paymentMethod").value;

    // Validasi data transaksi
    if (
      !customer ||
      !productIdRaw ||
      !Number.isSafeInteger(productId) ||
      productId <= 0 ||
      !Number.isInteger(quantity) ||
      quantity < 1 ||
      !payment
    ) {
      throw new Error(
        "Lengkapi data transaksi dengan benar."
      );
    }

    // Periksa sesi login Supabase
    const {
      data: sessionData,
      error: sessionError
    } = await supabaseClient.auth.getSession();

    if (sessionError) {
      throw sessionError;
    }

    if (!sessionData.session) {
      throw new Error(
        "Sesi login berakhir. Silakan login kembali."
      );
    }

    // Kirim transaksi ke fungsi PostgreSQL
    const { data, error } =
      await supabaseClient.rpc(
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

    $("salesForm").reset();

    await loadAllData();

    showPage("history");

    alert(
      "Transaksi berhasil disimpan. ID transaksi: " +
      data
    );

  } catch (error) {
    console.error(
      "Detail transaksi gagal:",
      error
    );

    alert(
      "Transaksi gagal: " +
      (error.message || "Terjadi kesalahan.")
    );

  } finally {
    if (submitButton) {
      submitButton.disabled = false;
    }
  }
}

// ===============================
// INISIALISASI APLIKASI
// ===============================

async function initialize() {
  $("authForm").addEventListener(
    "submit",
    login
  );

  $("logoutButton").addEventListener(
    "click",
    logout
  );

  $("productForm").addEventListener(
    "submit",
    saveProduct
  );

  $("salesForm").addEventListener(
    "submit",
    saveSale
  );

  $("cancelEdit").addEventListener(
    "click",
    () => {
      $("productForm").reset();
      $("productId").value = "";
    }
  );

  $("printReport").addEventListener(
    "click",
    () => window.print()
  );

  document.querySelectorAll(
    "[data-page]"
  ).forEach(button => {
    button.addEventListener(
      "click",
      () => {
        showPage(button.dataset.page);
      }
    );
  });

  showLogin();

  const { data, error } =
    await supabaseClient.auth.getSession();

  if (error) {
    console.error(error);
    message(error.message);
    return;
  }

  if (data.session) {
    await startApplication(data.session.user);
  }
}

initialize();
