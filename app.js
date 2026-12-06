(() => {
  "use strict";
  const $ = id => document.getElementById(id);
  const money = value => new Intl.NumberFormat("id-ID",{style:"currency",currency:"IDR",maximumFractionDigits:0}).format(Number(value)||0);
  const dateTime = value => new Date(value).toLocaleString("id-ID",{dateStyle:"medium",timeStyle:"short"});
  const escapeHTML = value => String(value ?? "").replace(/[&<>"']/g, ch => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[ch]));
  const configReady = window.GAMESTORE_SUPABASE_URL && !window.GAMESTORE_SUPABASE_URL.includes("GANTI-") && window.GAMESTORE_SUPABASE_ANON_KEY && !window.GAMESTORE_SUPABASE_ANON_KEY.includes("GANTI-");
  let client = null, currentUser = null, products = [], transactions = [], cart = [], authMode = "login", toastTimer = null;

  function notify(text){const el=$("toast");el.textContent=text;el.classList.add("show");clearTimeout(toastTimer);toastTimer=setTimeout(()=>el.classList.remove("show"),3000);}
  function setMessage(id,text,success=false){const el=$(id);if(!el)return;el.textContent=text;el.className=success?"form-message success":"form-message";}
  function showAuth(){ $("authScreen").classList.remove("hidden");$("appScreen").classList.add("hidden"); }
  function showApp(user){currentUser=user;$("profileEmail").textContent=user.email||"";$("authScreen").classList.add("hidden");$("appScreen").classList.remove("hidden");$("todayLabel").textContent=new Date().toLocaleDateString("id-ID",{dateStyle:"full"});loadAll();}
  function setAuthMode(mode){authMode=mode;const signup=mode==="signup";$("authTitle").textContent=signup?"Buat akun administrator":"Selamat datang kembali";$("authSubtitle").textContent=signup?"Daftarkan akun untuk mengelola GameStore.":"Masuk untuk mengelola toko konsol game Anda.";$("authSubmit").textContent=signup?"Daftar akun":"Masuk ke aplikasi";$("authToggleText").textContent=signup?"Sudah memiliki akun?":"Belum memiliki akun?";$("authToggle").textContent=signup?"Masuk":"Daftar admin";$("authPassword").autocomplete=signup?"new-password":"current-password";setMessage("authMessage","");}
  function navigate(page){
    document.querySelectorAll(".page").forEach(el=>el.classList.toggle("active",el.id==="page-"+page));
    document.querySelectorAll(".nav-item").forEach(el=>el.classList.toggle("active",el.dataset.page===page));
    const titles={dashboard:"Dashboard",products:"Data Barang",sales:"Transaksi Baru",history:"Riwayat Transaksi",reports:"Laporan Penjualan"};
    $("pageHeading").textContent=titles[page]||"Dashboard";$("sidebar").classList.remove("open");
    if(page==="history")renderHistory();if(page==="reports")renderReports();if(page==="sales")renderCart();
  }
  async function loadAll(){
    if(!client||!currentUser)return;
    const [p,t]=await Promise.all([
      client.from("products").select("*").order("created_at",{ascending:false}),
      client.from("transactions").select("id,created_at,customer_name,payment_method,total").order("created_at",{ascending:false}).limit(500)
    ]);
    if(p.error){notify("Gagal memuat barang: "+p.error.message);console.error(p.error);return;}
    if(t.error){notify("Gagal memuat transaksi: "+t.error.message);console.error(t.error);return;}
    products=p.data||[];transactions=t.data||[];
    renderDashboard();renderProducts();renderSaleOptions();renderHistory();renderReports();
  }
  function renderDashboard(){
    $("statProducts").textContent=products.length;
    $("statStock").textContent=products.reduce((sum,p)=>sum+Number(p.stock),0).toLocaleString("id-ID");
    $("statTransactions").textContent=transactions.length.toLocaleString("id-ID");
    $("statRevenue").textContent=money(transactions.reduce((sum,t)=>sum+Number(t.total),0));
    $("dashboardTransactions").innerHTML=transactions.slice(0,6).map(t=>`<tr><td><strong>${escapeHTML(t.id.slice(0,8).toUpperCase())}</strong></td><td>${escapeHTML(t.customer_name)}</td><td>${dateTime(t.created_at)}</td><td><strong>${money(t.total)}</strong></td></tr>`).join("")||'<tr><td colspan="4" class="empty-cell">Belum ada transaksi.</td></tr>';
    const low=products.filter(p=>Number(p.stock)<=5).sort((a,b)=>a.stock-b.stock);
    $("lowStockList").innerHTML=low.slice(0,6).map(p=>`<div class="low-stock-item"><div><strong>${escapeHTML(p.name)}</strong><small>${escapeHTML(p.category)}</small></div><span class="stock-badge">${p.stock} unit</span></div>`).join("")||'<p class="empty-cell">Tidak ada stok menipis.</p>';
  }
  function renderProducts(filter=""){
    const rows=products.filter(p=>p.name.toLowerCase().includes(filter.toLowerCase())||p.category.toLowerCase().includes(filter.toLowerCase()));
    $("productCount").textContent=`${rows.length} dari ${products.length} produk`;
    $("productsTable").innerHTML=rows.map(p=>`<tr><td><strong>${escapeHTML(p.name)}</strong></td><td><span class="category-tag">${escapeHTML(p.category)}</span></td><td>${money(p.price)}</td><td class="${Number(p.stock)<=5?'stock-low':''}">${p.stock}</td><td>${escapeHTML(p.description||"-")}</td><td><button class="action-button" data-edit-product="${p.id}">Edit</button><button class="action-button danger" data-delete-product="${p.id}">Hapus</button></td></tr>`).join("")||'<tr><td colspan="6" class="empty-cell">Produk belum tersedia.</td></tr>';
    document.querySelectorAll("[data-edit-product]").forEach(b=>b.addEventListener("click",()=>editProduct(b.dataset.editProduct)));
    document.querySelectorAll("[data-delete-product]").forEach(b=>b.addEventListener("click",()=>deleteProduct(b.dataset.deleteProduct)));
  }
  function clearProductForm(){ $("productForm").reset();$("productId").value="";$("productFormTitle").textContent="Tambah barang baru";$("saveProductButton").textContent="Simpan barang";setMessage("productMessage","");}
  function editProduct(id){const p=products.find(x=>x.id===id);if(!p)return;$("productId").value=p.id;$("productName").value=p.name;$("productCategory").value=p.category;$("productPrice").value=p.price;$("productStock").value=p.stock;$("productDescription").value=p.description||"";$("productFormTitle").textContent="Edit barang";$("saveProductButton").textContent="Perbarui barang";$("productFormPanel").scrollIntoView({behavior:"smooth"});}
  async function deleteProduct(id){const p=products.find(x=>x.id===id);if(!p||!confirm(`Hapus barang "${p.name}"? Barang yang sudah tercatat pada transaksi tidak dapat dihapus.`))return;const {error}=await client.from("products").delete().eq("id",id);if(error){notify("Gagal menghapus: "+error.message);return;}notify("Barang berhasil dihapus.");await loadAll();}
  function renderSaleOptions(){
    const available=products.filter(p=>Number(p.stock)>0);
    $("saleProduct").innerHTML=available.map(p=>`<option value="${p.id}">${escapeHTML(p.name)} — ${money(p.price)} (stok ${p.stock})</option>`).join("")||'<option value="">Tidak ada stok tersedia</option>';
    $("addCartButton").disabled=!available.length;
  }
  function renderCart(){
    $("cartTable").innerHTML=cart.map((item,index)=>`<tr><td><strong>${escapeHTML(item.name)}</strong></td><td>${money(item.price)}</td><td>${item.quantity}</td><td>${money(item.price*item.quantity)}</td><td><button class="remove-cart" data-remove-cart="${index}" aria-label="Hapus item">×</button></td></tr>`).join("")||'<tr><td colspan="5" class="empty-cell">Keranjang masih kosong.</td></tr>';
    document.querySelectorAll("[data-remove-cart]").forEach(b=>b.addEventListener("click",()=>{cart.splice(Number(b.dataset.removeCart),1);renderCart();}));
    $("cartKinds").textContent=cart.length;$("cartUnits").textContent=cart.reduce((s,x)=>s+x.quantity,0);$("cartTotal").textContent=money(cart.reduce((s,x)=>s+x.price*x.quantity,0));
  }
  function addToCart(){
    const id=$("saleProduct").value,qty=Number($("saleQuantity").value),p=products.find(x=>x.id===id);
    if(!p||!Number.isInteger(qty)||qty<1){setMessage("saleMessage","Pilih barang dan masukkan jumlah minimal 1.");return;}
    const existing=cart.find(x=>x.product_id===id),newQty=(existing?.quantity||0)+qty;
    if(newQty>Number(p.stock)){setMessage("saleMessage",`Stok ${p.name} hanya ${p.stock} unit.`);return;}
    if(existing)existing.quantity=newQty;else cart.push({product_id:p.id,name:p.name,price:Number(p.price),quantity:qty});
    $("saleQuantity").value=1;setMessage("saleMessage","Barang ditambahkan ke keranjang.",true);renderCart();
  }
  async function checkout(){
    if(!cart.length){setMessage("saleMessage","Keranjang masih kosong.");return;}
    $("checkoutButton").disabled=true;$("checkoutButton").textContent="Menyimpan...";
    const args={p_customer_name:$("customerName").value.trim()||"Pelanggan umum",p_payment_method:$("paymentMethod").value,p_items:cart.map(x=>({product_id:x.product_id,quantity:x.quantity}))};
    const {data,error}=await client.rpc("create_sale",args);
    $("checkoutButton").disabled=false;$("checkoutButton").textContent="Simpan transaksi";
    if(error){setMessage("saleMessage","Transaksi gagal: "+error.message);return;}
    cart=[];$("customerName").value="";renderCart();setMessage("saleMessage","Transaksi berhasil disimpan.",true);notify("Transaksi berhasil dibuat.");await loadAll();navigate("history");
  }
  function filteredTransactions(){
    const term=($("historySearch")?.value||"").toLowerCase();
    return transactions.filter(t=>t.id.toLowerCase().includes(term)||String(t.customer_name).toLowerCase().includes(term));
  }
  function renderHistory(){
    const rows=filteredTransactions();
    $("historyTable").innerHTML=rows.map(t=>`<tr><td><strong>${escapeHTML(t.id.slice(0,8).toUpperCase())}</strong></td><td>${dateTime(t.created_at)}</td><td>${escapeHTML(t.customer_name)}</td><td>${escapeHTML(t.payment_method)}</td><td><strong>${money(t.total)}</strong></td><td><button class="action-button" data-detail="${t.id}">Lihat detail</button></td></tr>`).join("")||'<tr><td colspan="6" class="empty-cell">Transaksi belum tersedia.</td></tr>';
    document.querySelectorAll("[data-detail]").forEach(b=>b.addEventListener("click",()=>showTransactionDetail(b.dataset.detail)));
  }
  async function showTransactionDetail(id){
    const t=transactions.find(x=>x.id===id);if(!t)return;
    $("detailTransactionId").textContent="ID: "+id;
    $("detailTransactionContent").innerHTML='<p class="empty-cell">Memuat detail...</p>';$("transactionDetail").classList.remove("hidden");
    const {data,error}=await client.from("transaction_items").select("*").eq("transaction_id",id);
    if(error){$("detailTransactionContent").textContent="Gagal memuat detail: "+error.message;return;}
    $("detailTransactionContent").innerHTML=`<div class="detail-row"><span>Pelanggan</span><strong>${escapeHTML(t.customer_name)}</strong></div><div class="detail-row"><span>Tanggal</span><strong>${dateTime(t.created_at)}</strong></div><div class="detail-row"><span>Pembayaran</span><strong>${escapeHTML(t.payment_method)}</strong></div><div class="table-scroll"><table><thead><tr><th>Barang</th><th>Harga</th><th>Jumlah</th><th>Subtotal</th></tr></thead><tbody>${(data||[]).map(i=>`<tr><td>${escapeHTML(i.product_name)}</td><td>${money(i.price)}</td><td>${i.quantity}</td><td>${money(i.subtotal)}</td></tr>`).join("")}</tbody></table></div><div class="detail-row"><span>Total transaksi</span><strong>${money(t.total)}</strong></div>`;
  }
  function renderReports(){
    const total=transactions.reduce((s,t)=>s+Number(t.total),0);
    $("reportCount").textContent=transactions.length;$("reportRevenue").textContent=money(total);$("reportAverage").textContent=money(transactions.length?total/transactions.length:0);
    $("reportTable").innerHTML=transactions.map(t=>`<tr><td>${escapeHTML(t.id.slice(0,8).toUpperCase())}</td><td>${dateTime(t.created_at)}</td><td>${escapeHTML(t.customer_name)}</td><td>${escapeHTML(t.payment_method)}</td><td><strong>${money(t.total)}</strong></td></tr>`).join("")||'<tr><td colspan="5" class="empty-cell">Belum ada data penjualan.</td></tr>';
  }
  function bindEvents(){
    $("authForm").addEventListener("submit",async e=>{
      e.preventDefault();if(!client){setMessage("authMessage","Isi URL dan anon/public key Supabase terlebih dahulu.");return;}
      const email=$("authEmail").value.trim(),password=$("authPassword").value;
      $("authSubmit").disabled=true;setMessage("authMessage",authMode==="login"?"Sedang masuk...":"Sedang membuat akun...");
      const result=authMode==="login"?await client.auth.signInWithPassword({email,password}):await client.auth.signUp({email,password});
      $("authSubmit").disabled=false;
      if(result.error){setMessage("authMessage",result.error.message);return;}
      if(authMode==="signup"&&!result.data.session){setMessage("authMessage","Pendaftaran berhasil. Periksa email untuk verifikasi, lalu login.",true);setAuthMode("login");return;}
      if(authMode==="signup"){setMessage("authMessage","Akun berhasil dibuat. Anda dapat masuk.",true);setAuthMode("login");return;}
      setMessage("authMessage","Login berhasil.",true);
    });
    $("authToggle").addEventListener("click",()=>setAuthMode(authMode==="login"?"signup":"login"));
    $("logoutButton").addEventListener("click",async()=>{await client.auth.signOut();cart=[];currentUser=null;showAuth();});
    document.querySelectorAll(".nav-item").forEach(b=>b.addEventListener("click",()=>navigate(b.dataset.page)));
    document.querySelectorAll("[data-open-page]").forEach(b=>b.addEventListener("click",()=>navigate(b.dataset.openPage)));
    $("menuButton").addEventListener("click",()=>$("sidebar").classList.toggle("open"));
    $("newProductButton").addEventListener("click",()=>{clearProductForm();$("productFormPanel").scrollIntoView({behavior:"smooth"});});
    $("cancelProductButton").addEventListener("click",clearProductForm);
    $("productForm").addEventListener("submit",async e=>{
      e.preventDefault();const id=$("productId").value;
      const payload={name:$("productName").value.trim(),category:$("productCategory").value,price:Number($("productPrice").value),stock:Number($("productStock").value),description:$("productDescription").value.trim()};
      const result=id?await client.from("products").update(payload).eq("id",id):await client.from("products").insert(payload);
      if(result.error){setMessage("productMessage","Gagal menyimpan: "+result.error.message);return;}
      setMessage("productMessage",id?"Barang berhasil diperbarui.":"Barang berhasil ditambahkan.",true);notify("Data barang tersimpan.");clearProductForm();await loadAll();
    });
    $("productSearch").addEventListener("input",e=>renderProducts(e.target.value));
    $("addCartButton").addEventListener("click",addToCart);$("checkoutButton").addEventListener("click",checkout);
    $("historySearch").addEventListener("input",renderHistory);$("refreshHistoryButton").addEventListener("click",loadAll);
    $("closeDetailButton").addEventListener("click",()=>$("transactionDetail").classList.add("hidden"));
    $("transactionDetail").addEventListener("click",e=>{if(e.target.id==="transactionDetail")$("transactionDetail").classList.add("hidden");});
    $("printReportButton").addEventListener("click",()=>window.print());
  }
  async function start(){
    bindEvents();
    if(!configReady){showAuth();setMessage("authMessage","Konfigurasi belum diisi. Buka config.js dan masukkan Project URL serta anon/public key Supabase.");return;}
    if(!window.supabase?.createClient){showAuth();setMessage("authMessage","Library Supabase gagal dimuat. Periksa koneksi internet.");return;}
    client=window.supabase.createClient(window.GAMESTORE_SUPABASE_URL,window.GAMESTORE_SUPABASE_ANON_KEY);
    client.auth.onAuthStateChange((_event,session)=>{if(session?.user)showApp(session.user);else showAuth();});
    const {data,error}=await client.auth.getSession();if(error){console.error(error);showAuth();return;}
    if(data.session?.user)showApp(data.session.user);else showAuth();
  }
  start();
})();
