
const $ = id => document.getElementById(id);

const money = value =>
  new Intl.NumberFormat("id-ID", {
    style: "currency",
    currency: "IDR",
    maximumFractionDigits: 0
  }).format(value || 0);

let products = [];
let transactions = [];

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
    message(error.message);
  } finally {
    button.disabled = false;
    button.textContent = "Masuk ke Aplikasi";
  }
}

async function startApplication(user) {
  showApp();
  $("userEmail").textContent = user.email || "";
  showPage("dashboard");

  try {
    await loadAllData();
  } catch (error) {
    console.error(error);
    alert("Gagal memuat data: " + error.message);
  }
}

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

async function loadAllData() {
  const [p, t] = await Promise.all([
    supabaseClient
      .from("products")
      .select("*")
      .order("name"),

    supabaseClient
      .from("transactions")
      .select("*")
      .order("created_at", { ascending: false })
  ]);

  if (p.error) throw p.error;
  if (t.error) throw t.error;

  products = p.data || [];
  transactions = t.data || [];

  renderProducts();
  renderTransactions();
  renderDashboard();
}

function renderDashboard() {
  $("totalProducts").textContent = products.length;

  $("totalStock").textContent = products.reduce(
    (sum, p) => sum + Number(p.stock || 0), 0
  );

  $("totalTransactions").textContent = transactions.length;

  const revenue = transactions.reduce(
    (sum, t) => sum + Number(t.total || 0), 0
  );

  $("totalRevenue").textContent = money(revenue);

  $("reportTransactions").textContent = transactions.length;
  $("reportRevenue").textContent = money(revenue);
}

function renderProducts() {
  $("productList").innerHTML = "";

  $("saleProduct").innerHTML =
    '<option value="">Pilih produk</option>';

  products.forEach(p => {
    const image = p.image_url || "";

    const card = document.createElement("article");
    card.className = "product-card";

    const img = document.createElement("img");
    img.src = image || "images/placeholder.png";
    img.alt = p.name;
    img.onerror = () => {
      img.src = "https://placehold.co/400x250?text=GameStore";
    };

    const title = document.createElement("h3");
    title.textContent = p.name;

    const price = document.createElement("p");
    price.textContent = money(p.price);

    const stock = document.createElement("p");
    stock.textContent = "Stok: " + p.stock;

    const edit = document.createElement("button");
    edit.textContent = "Edit";
    edit.onclick = () => editProduct(p.id);

    const remove = document.createElement("button");
    remove.textContent = "Hapus";
    remove.onclick = () => deleteProduct(p.id);

    card.append(img, title, price, stock, edit, remove);
    $("productList").appendChild(card);

    const option = document.createElement("option");
    option.value = p.id;
    option.textContent = `${p.name} - ${money(p.price)} (Stok ${p.stock})`;
    option.disabled = Number(p.stock) <= 0;
    $("saleProduct").appendChild(option);
  });
}

async function uploadImage(file) {
  if (!file) return null;

  if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) {
    throw new Error("Foto harus JPG, PNG, atau WebP.");
  }

  if (file.size > 3 * 1024 * 1024) {
    throw new Error("Ukuran foto maksimal 3 MB.");
  }

  const extension = file.name.split(".").pop().toLowerCase();
  const path = `${crypto.randomUUID()}.${extension}`;

  const { error } = await supabaseClient.storage
    .from("product-images")
    .upload(path, file);

  if (error) throw error;

  const { data } = supabaseClient.storage
    .from("product-images")
    .getPublicUrl(path);

  return data.publicUrl;
}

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
      description: $("productDescription").value.trim()
    };

    if (!product.name || product.price < 0 || product.stock < 0) {
      throw new Error("Data barang tidak valid.");
    }

    if (file) {
      product.image_url = await uploadImage(file);
    }

    const query = id
      ? supabaseClient.from("products").update(product).eq("id", id)
      : supabaseClient.from("products").insert(product);

    const { error } = await query;

    if (error) throw error;

    $("productForm").reset();
    $("productId").value = "";

    await loadAllData();
    alert("Barang berhasil disimpan.");

  } catch (error) {
    alert("Gagal menyimpan barang: " + error.message);
  }
}

function editProduct(id) {
  const p = products.find(item => String(item.id) === String(id));
  if (!p) return;

  $("productId").value = p.id;
  $("productName").value = p.name;
  $("productCategory").value = p.category || "PlayStation";
  $("productPrice").value = p.price;
  $("productStock").value = p.stock;
  $("productDescription").value = p.description || "";

  $("productImage").value = "";
  showPage("products");
  $("productForm").scrollIntoView({ behavior: "smooth" });
}

async function deleteProduct(id) {
  if (!confirm("Yakin ingin menghapus barang ini?")) return;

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

function renderTransactions() {
  const rows = transactions.map(t => `
    <tr>
      <td>${escapeHtml(t.id)}</td>
      <td>${escapeHtml(t.customer_name)}</td>
      <td>${new Date(t.created_at).toLocaleString("id-ID")}</td>
      <td>${escapeHtml(t.payment_method)}</td>
      <td>${money(t.total)}</td>
    </tr>
  `).join("");

  $("historyList").innerHTML =
    rows || '<tr><td colspan="5">Belum ada transaksi.</td></tr>';

  $("reportList").innerHTML =
    rows || '<tr><td colspan="5">Belum ada laporan.</td></tr>';

  $("dashboardTransactions").innerHTML =
    transactions.slice(0, 5).map(t => `
      <tr>
        <td>${escapeHtml(t.id)}</td>
        <td>${escapeHtml(t.customer_name)}</td>
        <td>${new Date(t.created_at).toLocaleDateString("id-ID")}</td>
        <td>${money(t.total)}</td>
      </tr>
    `).join("") ||
    '<tr><td colspan="4">Belum ada transaksi.</td></tr>';
}

function escapeHtml(value) {
  return String(value ?? "").replace(/[&<>"']/g, char => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;"
  })[char]);
}

async function saveSale(event) {
  event.preventDefault();

  try {
    const productId = $("saleProduct").value;
    const quantity = Number($("saleQuantity").value);
    const customer = $("customerName").value.trim();
    const payment = $("paymentMethod").value;

    if (!customer || !productId || !Number.isInteger(quantity) || quantity < 1) {
      throw new Error("Lengkapi data transaksi.");
    }

    const { data, error } = await supabaseClient.rpc(
      "create_game_sale",
      {
        p_customer_name: customer,
        p_payment_method: payment,
        p_product_id: productId,
        p_quantity: quantity
      }
    );

    if (error) throw error;

    $("salesForm").reset();

    await loadAllData();
    showPage("history");

    alert("Transaksi berhasil disimpan.");

  } catch (error) {
    alert("Transaksi gagal: " + error.message);
  }
}

async function initialize() {
  $("authForm").addEventListener("submit", login);
  $("logoutButton").addEventListener("click", logout);
  $("productForm").addEventListener("submit", saveProduct);
  $("salesForm").addEventListener("submit", saveSale);

  $("cancelEdit").addEventListener("click", () => {
    $("productForm").reset();
    $("productId").value = "";
  });

  $("printReport").addEventListener("click", () => window.print());

  document.querySelectorAll("[data-page]").forEach(button => {
    button.addEventListener("click", () => {
      showPage(button.dataset.page);
    });
  });

  showLogin();

  const { data, error } = await supabaseClient.auth.getSession();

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
