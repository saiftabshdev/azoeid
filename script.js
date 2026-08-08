/**
 * script.js — كل منطق منصة "طعامي" في ملف واحد
 * يتضمن: طبقة تخزين (localStorage)، دوال واجهة مساعدة،
 * موجّه صفحة واحدة (SPA hash router)، ومعالجات كل شاشة.
 */
(function () {
  "use strict";

  /* ============================================================
     1) طبقة التخزين — FP (Food Platform)
  ============================================================ */
  var KEYS = {
    RESTAURANTS: "fp_restaurants",
    MENUS: "fp_menus",
    ORDERS: "fp_orders",
    SESSION: "fp_session",
    CART: "fp_cart"
  };

  function uid(prefix) {
    return (prefix || "id") + "_" + Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
  }

  function read(key, fallback) {
    try {
      var raw = localStorage.getItem(key);
      return raw ? JSON.parse(raw) : fallback;
    } catch (e) {
      return fallback;
    }
  }

  function write(key, value) {
    localStorage.setItem(key, JSON.stringify(value));
  }

  function getRestaurants() { return read(KEYS.RESTAURANTS, []); }
  function saveRestaurants(list) { write(KEYS.RESTAURANTS, list); }
  function getRestaurant(id) { return getRestaurants().find(function (r) { return r.id === id; }) || null; }

  function emailExists(email) {
    email = (email || "").trim().toLowerCase();
    return getRestaurants().some(function (r) { return r.email.toLowerCase() === email; });
  }

  function pickIcon(category) {
    var map = {
      "مشاوي": "bi-fire", "بيتزا": "bi-circle-half", "حلويات": "bi-cake2",
      "مأكولات بحرية": "bi-water", "وجبات سريعة": "bi-egg-fried",
      "مشروبات": "bi-cup-straw", "شرقي": "bi-basket3", "عام": "bi-shop"
    };
    return map[category] || "bi-shop";
  }

  function pickAccent() {
    var accents = [
      "linear-gradient(155deg,#F6C567,#D64545)",
      "linear-gradient(155deg,#F6C567,#7C9473)",
      "linear-gradient(155deg,#E8A83C,#8a5a2a)",
      "linear-gradient(155deg,#c98f3a,#5b3a2a)"
    ];
    return accents[Math.floor(Math.random() * accents.length)];
  }

  function registerRestaurant(data) {
    if (emailExists(data.email)) {
      return { ok: false, error: "هذا البريد الإلكتروني مسجّل مسبقًا لمطعم آخر." };
    }
    var restaurants = getRestaurants();
    var restaurant = {
      id: uid("resto"),
      name: data.name.trim(),
      email: data.email.trim().toLowerCase(),
      password: data.password,
      phone: data.phone || "",
      category: data.category || "عام",
      description: data.description || "",
      icon: data.icon || pickIcon(data.category),
      accent: pickAccent(),
      createdAt: Date.now()
    };
    restaurants.push(restaurant);
    saveRestaurants(restaurants);
    var menus = read(KEYS.MENUS, {});
    menus[restaurant.id] = [];
    write(KEYS.MENUS, menus);
    return { ok: true, restaurant: restaurant };
  }

  function loginRestaurant(email, password) {
    var found = getRestaurants().find(function (r) {
      return r.email.toLowerCase() === (email || "").trim().toLowerCase() && r.password === password;
    });
    if (!found) return { ok: false, error: "البريد الإلكتروني أو كلمة المرور غير صحيحة." };
    sessionStorage.setItem(KEYS.SESSION, found.id);
    return { ok: true, restaurant: found };
  }

  function logout() { sessionStorage.removeItem(KEYS.SESSION); }

  function currentSession() {
    var id = sessionStorage.getItem(KEYS.SESSION);
    return id ? getRestaurant(id) : null;
  }

  function getAllMenus() { return read(KEYS.MENUS, {}); }
  function getMenu(restaurantId) { return getAllMenus()[restaurantId] || []; }
  function saveMenu(restaurantId, items) {
    var menus = getAllMenus();
    menus[restaurantId] = items;
    write(KEYS.MENUS, menus);
  }

  function upsertMenuItem(restaurantId, item) {
    var items = getMenu(restaurantId);
    if (item.id) {
      items = items.map(function (it) { return it.id === item.id ? Object.assign({}, it, item) : it; });
    } else {
      item.id = uid("item");
      item.available = item.available !== false;
      item.createdAt = Date.now();
      items.push(item);
    }
    saveMenu(restaurantId, items);
    return item;
  }

  function deleteMenuItem(restaurantId, itemId) {
    saveMenu(restaurantId, getMenu(restaurantId).filter(function (it) { return it.id !== itemId; }));
  }

  function toggleAvailability(restaurantId, itemId) {
    var items = getMenu(restaurantId).map(function (it) {
      if (it.id === itemId) it.available = !it.available;
      return it;
    });
    saveMenu(restaurantId, items);
  }

  function getOrders(restaurantId) {
    var all = read(KEYS.ORDERS, []);
    return restaurantId ? all.filter(function (o) { return o.restaurantId === restaurantId; }) : all;
  }

  function placeOrder(order) {
    var all = read(KEYS.ORDERS, []);
    order.id = uid("order");
    order.status = "pending";
    order.createdAt = Date.now();
    all.unshift(order);
    write(KEYS.ORDERS, all);
    return order;
  }

  function updateOrderStatus(orderId, status) {
    var all = read(KEYS.ORDERS, []).map(function (o) {
      return o.id === orderId ? Object.assign({}, o, { status: status }) : o;
    });
    write(KEYS.ORDERS, all);
  }

  function getCart() { return read(KEYS.CART, { restaurantId: null, items: [] }); }
  function setCart(cart) { write(KEYS.CART, cart); }
  function clearCart() { localStorage.removeItem(KEYS.CART); }

  function seedIfEmpty() {
    if (getRestaurants().length > 0) return;
    var demo = [
      { name: "بيت المشاوي", email: "info@baitmashawi.demo", password: "123456", phone: "0599000001",
        category: "مشاوي", description: "مشاوي على الفحم ووجبات شرقية أصيلة تُحضّر طازجة يوميًا.",
        items: [
          { name: "مشاوي مشكل", price: 42, description: "دجاج ولحم مشوي مع أرز وسلطات", category: "أطباق رئيسية" },
          { name: "شاورما لحم", price: 18, description: "لفة شاورما لحم مع ثومية وبطاطا", category: "ساندويشات" },
          { name: "حمص بالطحينة", price: 9, description: "طبق حمص مع زيت زيتون وصنوبر", category: "مقبلات" }
        ] },
      { name: "روما بيتزا", email: "hello@romapizza.demo", password: "123456", phone: "0599000002",
        category: "بيتزا", description: "بيتزا إيطالية أصلية بعجينة رقيقة مقرمشة وجبنة موزاريلا فاخرة.",
        items: [
          { name: "بيتزا مارغريتا", price: 28, description: "طماطم، موزاريلا، ريحان طازج", category: "بيتزا" },
          { name: "بيتزا خضار", price: 26, description: "تشكيلة خضار طازجة وجبنة", category: "بيتزا" },
          { name: "بيتزا ببروني", price: 32, description: "ببروني مدخّن وجبنة موزاريلا", category: "بيتزا" }
        ] },
      { name: "حلا الشام", email: "sweet@halaalsham.demo", password: "123456", phone: "0599000003",
        category: "حلويات", description: "حلويات شرقية وكنافة طازجة تُحضّر على أصولها التقليدية.",
        items: [
          { name: "كنافة نابلسية", price: 14, description: "كنافة بالجبن مع قطر", category: "حلويات" },
          { name: "بقلاوة مشكلة", price: 16, description: "تشكيلة بقلاوة بالفستق واللوز", category: "حلويات" },
          { name: "مهلبية", price: 8, description: "مهلبية بالفستق وماء الورد", category: "حلويات" }
        ] }
    ];
    demo.forEach(function (d) {
      var res = registerRestaurant(d);
      if (res.ok) {
        d.items.forEach(function (it) {
          upsertMenuItem(res.restaurant.id, {
            name: it.name, price: it.price, description: it.description,
            category: it.category, available: true
          });
        });
      }
    });
  }

  var FP = {
    getRestaurants: getRestaurants, getRestaurant: getRestaurant,
    registerRestaurant: registerRestaurant, loginRestaurant: loginRestaurant,
    logout: logout, currentSession: currentSession,
    getMenu: getMenu, upsertMenuItem: upsertMenuItem, deleteMenuItem: deleteMenuItem,
    toggleAvailability: toggleAvailability,
    getOrders: getOrders, placeOrder: placeOrder, updateOrderStatus: updateOrderStatus,
    getCart: getCart, setCart: setCart, clearCart: clearCart
  };

  /* ============================================================
     2) دوال واجهة مساعدة
  ============================================================ */
  function escapeHtml(str) {
    return String(str == null ? "" : str).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }

  function formatPrice(n) {
    var num = Number(n) || 0;
    return num.toLocaleString("ar-EG", { minimumFractionDigits: 0, maximumFractionDigits: 2 }) + " ₪";
  }

  function formatDate(ts) {
    try { return new Date(ts).toLocaleString("ar-EG", { dateStyle: "medium", timeStyle: "short" }); }
    catch (e) { return ""; }
  }

  function toast(message, variant) {
    variant = variant || "saffron";
    var holder = document.getElementById("toastHolder");
    if (!holder) {
      holder = document.createElement("div");
      holder.id = "toastHolder";
      holder.className = "toast-container position-fixed top-0 start-50 translate-middle-x p-3";
      holder.style.zIndex = 1080;
      document.body.appendChild(holder);
    }
    var el = document.createElement("div");
    el.className = "toast align-items-center border-0 text-bg-dark";
    el.style.borderInlineStart = "4px solid var(--" + variant + ")";
    el.setAttribute("role", "alert");
    el.innerHTML =
      '<div class="d-flex">' +
        '<div class="toast-body fw-semibold">' + escapeHtml(message) + "</div>" +
        '<button type="button" class="btn-close btn-close-white me-2 m-auto" data-bs-dismiss="toast"></button>' +
      "</div>";
    holder.appendChild(el);
    var t = new bootstrap.Toast(el, { delay: 2600 });
    t.show();
    el.addEventListener("hidden.bs.toast", function () { el.remove(); });
  }

  function updateCartBadge() {
    var badge = document.querySelector("[data-cart-count]");
    if (!badge) return;
    var cart = getCart();
    var count = cart.items.reduce(function (sum, it) { return sum + it.qty; }, 0);
    badge.textContent = count;
    badge.classList.toggle("d-none", count === 0);
  }

  function updateNavAuthState() {
    var area = document.getElementById("navAuthArea");
    if (!area) return;
    var session = currentSession();
    area.innerHTML = session
      ? '<button class="btn btn-outline-paper btn-sm px-3" id="logoutBtn"><i class="bi bi-box-arrow-left me-1"></i> تسجيل الخروج</button>'
      : '<a class="btn btn-saffron btn-sm px-3" href="#auth"><i class="bi bi-shop me-1"></i> سجّل مطعمك</a>';
  }

  /* ============================================================
     3) موجّه الصفحة الواحدة (Hash Router)
  ============================================================ */
  var VALID_VIEWS = ["home", "restaurants", "auth", "dashboard", "order"];
  var dashSession = null;      // جلسة المطعم النشطة في لوحة التحكم
  var orderRestaurant = null;  // المطعم المعروض في صفحة الطلب
  var orderMenu = [];          // منيو المطعم المعروض (المتاح منه فقط)
  var pendingDeleteId = null;  // معرّف الصنف المطلوب حذفه من لوحة التحكم

  function parseHash() {
    var raw = (window.location.hash || "").replace(/^#\/?/, "");
    var parts = raw.split("?");
    var view = parts[0] || "home";
    if (VALID_VIEWS.indexOf(view) === -1) view = "home";
    var query = new URLSearchParams(parts[1] || "");
    return { view: view, query: query };
  }

  function renderRoute() {
    var route = parseHash();

    document.querySelectorAll(".view").forEach(function (v) { v.classList.add("d-none"); });
    document.getElementById("view-" + route.view).classList.remove("d-none");

    document.querySelectorAll("[data-nav]").forEach(function (link) {
      link.classList.toggle("active", link.getAttribute("data-nav") === route.view);
    });

    document.getElementById("cartFabBtn").classList.toggle("d-none", route.view !== "order");

    if (route.view === "home") initHome();
    else if (route.view === "restaurants") initRestaurantsList();
    else if (route.view === "auth") initAuth();
    else if (route.view === "dashboard") initDashboard();
    else if (route.view === "order") initOrder(route.query.get("rid"));

    updateNavAuthState();
    updateCartBadge();
    window.scrollTo(0, 0);
  }

  window.addEventListener("hashchange", renderRoute);

  /* ============================================================
     4) الصفحة الرئيسية
  ============================================================ */
  function initHome() {
    var restaurants = getRestaurants();
    var totalItems = restaurants.reduce(function (sum, r) { return sum + getMenu(r.id).length; }, 0);

    document.getElementById("homeStatRestos").textContent = restaurants.length;
    document.getElementById("homeStatItems").textContent = totalItems;
    document.getElementById("homeStatOrders").textContent = getOrders().length;

    var wrap = document.getElementById("homeFeaturedRestos");
    var featured = restaurants.slice(-3).reverse();

    if (featured.length === 0) {
      wrap.innerHTML = '<div class="col-12"><div class="empty-state">لا توجد مطاعم مشتركة بعد. كن أول من ينضم!</div></div>';
      return;
    }

    wrap.innerHTML = featured.map(restoCardTemplate).join("");
  }

  function restoCardTemplate(r) {
    var items = getMenu(r.id);
    return (
      '<div class="col-sm-6 col-lg-4">' +
        '<a href="#order?rid=' + encodeURIComponent(r.id) + '" class="resto-card d-block text-decoration-none">' +
          '<div class="resto-cover" style="background:' + r.accent + '">' +
            '<i class="bi ' + r.icon + ' text-white"></i>' +
            '<span class="resto-badge">' + escapeHtml(r.category) + '</span>' +
          '</div>' +
          '<div class="p-3 flex-grow-1 d-flex flex-column">' +
            '<h3 class="h6 mb-1 text-white">' + escapeHtml(r.name) + '</h3>' +
            '<p class="text-dim small mb-2 flex-grow-1">' + escapeHtml(r.description || "بدون وصف") + '</p>' +
            '<span class="badge-soft badge rounded-pill align-self-start"><i class="bi bi-journal-text me-1"></i>' + items.length + ' صنف</span>' +
          '</div>' +
        '</a>' +
      '</div>'
    );
  }

  /* ============================================================
     5) صفحة تصفّح المطاعم
  ============================================================ */
  function initRestaurantsList() {
    var categoryFilter = document.getElementById("listCategoryFilter");
    var restaurants = getRestaurants().slice().reverse();
    var categories = Array.from(new Set(restaurants.map(function (r) { return r.category; })));

    categoryFilter.innerHTML = '<option value="">كل التصنيفات</option>' +
      categories.map(function (c) { return '<option>' + escapeHtml(c) + '</option>'; }).join("");

    document.getElementById("listSearchInput").value = "";
    renderRestaurantsList(restaurants);
  }

  function restoListCardTemplate(r) {
    var items = getMenu(r.id);
    var available = items.filter(function (it) { return it.available; }).length;
    return (
      '<div class="col-sm-6 col-lg-4">' +
        '<a href="#order?rid=' + encodeURIComponent(r.id) + '" class="resto-card d-block text-decoration-none">' +
          '<div class="resto-cover" style="background:' + r.accent + '">' +
            '<i class="bi ' + r.icon + ' text-white"></i>' +
            '<span class="resto-badge">' + escapeHtml(r.category) + '</span>' +
          '</div>' +
          '<div class="p-3 flex-grow-1 d-flex flex-column">' +
            '<h3 class="h6 mb-1 text-white">' + escapeHtml(r.name) + '</h3>' +
            '<p class="text-dim small mb-2 flex-grow-1">' + escapeHtml(r.description || "بدون وصف") + '</p>' +
            '<div class="d-flex justify-content-between align-items-center">' +
              '<span class="badge-soft badge rounded-pill"><i class="bi bi-journal-text me-1"></i>' + available + ' صنف متاح</span>' +
              '<span class="fw-bold" style="color:var(--saffron-2)">اطلب الآن <i class="bi bi-arrow-left"></i></span>' +
            '</div>' +
          '</div>' +
        '</a>' +
      '</div>'
    );
  }

  function renderRestaurantsList() {
    var grid = document.getElementById("listRestoGrid");
    var resultsCount = document.getElementById("listResultsCount");
    var q = document.getElementById("listSearchInput").value.trim().toLowerCase();
    var cat = document.getElementById("listCategoryFilter").value;

    var restaurants = getRestaurants().slice().reverse();
    var filtered = restaurants.filter(function (r) {
      var matchesQuery = !q || r.name.toLowerCase().indexOf(q) !== -1 || (r.description || "").toLowerCase().indexOf(q) !== -1;
      var matchesCat = !cat || r.category === cat;
      return matchesQuery && matchesCat;
    });

    resultsCount.textContent = filtered.length + " مطعم" + (filtered.length >= 2 && filtered.length <= 10 ? "ات" : "");

    if (filtered.length === 0) {
      grid.innerHTML = '<div class="col-12"><div class="empty-state"><i class="bi bi-emoji-frown fs-2 d-block mb-2"></i>لم يتم العثور على مطاعم مطابقة لبحثك.</div></div>';
      return;
    }
    grid.innerHTML = filtered.map(restoListCardTemplate).join("");
  }

  /* ============================================================
     6) صفحة تسجيل / اشتراك المطاعم
  ============================================================ */
  function initAuth() {
    var registerForm = document.getElementById("registerForm");
    var loginForm = document.getElementById("loginForm");
    registerForm.reset();
    loginForm.reset();
    registerForm.classList.remove("was-validated");
    loginForm.classList.remove("was-validated");

    if (currentSession()) {
      window.location.hash = "#dashboard";
    }
  }

  function handleRegisterSubmit(e) {
    e.preventDefault();
    var form = e.target;
    if (!form.checkValidity()) { form.classList.add("was-validated"); return; }

    var data = {
      name: document.getElementById("regName").value,
      email: document.getElementById("regEmail").value,
      phone: document.getElementById("regPhone").value,
      category: document.getElementById("regCategory").value,
      password: document.getElementById("regPassword").value,
      description: document.getElementById("regDescription").value
    };

    var result = registerRestaurant(data);
    if (!result.ok) { toast(result.error, "sumac"); return; }

    loginRestaurant(data.email, data.password);
    toast("تم إنشاء الحساب بنجاح! جارٍ تحويلك إلى لوحة التحكم...", "zaatar");
    setTimeout(function () { window.location.hash = "#dashboard"; }, 700);
  }

  function handleLoginSubmit(e) {
    e.preventDefault();
    var form = e.target;
    if (!form.checkValidity()) { form.classList.add("was-validated"); return; }

    var email = document.getElementById("loginEmail").value;
    var password = document.getElementById("loginPassword").value;
    var result = loginRestaurant(email, password);

    if (!result.ok) { toast(result.error, "sumac"); return; }
    toast("تم تسجيل الدخول بنجاح!", "zaatar");
    setTimeout(function () { window.location.hash = "#dashboard"; }, 500);
  }

  /* ============================================================
     7) لوحة تحكم المطعم
  ============================================================ */
  function initDashboard() {
    dashSession = currentSession();

    if (!dashSession) {
      document.getElementById("dashboardApp").classList.add("d-none");
      document.getElementById("dashNotLoggedIn").classList.remove("d-none");
      return;
    }

    document.getElementById("dashboardApp").classList.remove("d-none");
    document.getElementById("dashNotLoggedIn").classList.add("d-none");

    document.getElementById("dashRestoName").textContent = dashSession.name;
    document.getElementById("dashRestoCategory").textContent = dashSession.category;
    document.getElementById("dashRestoIcon").innerHTML = '<i class="bi ' + dashSession.icon + '"></i>';
    document.getElementById("dashRestoIcon").style.background = dashSession.accent;

    renderDashboardMenu();
    renderDashboardOrders();
  }

  function renderDashboardStats() {
    var items = getMenu(dashSession.id);
    var orders = getOrders(dashSession.id);
    document.getElementById("dashStatTotalItems").textContent = items.length;
    document.getElementById("dashStatAvailItems").textContent = items.filter(function (i) { return i.available; }).length;
    var pending = orders.filter(function (o) { return o.status === "pending"; }).length;
    document.getElementById("dashStatPendingOrders").textContent = pending;

    var badge = document.getElementById("dashOrdersBadge");
    if (pending > 0) { badge.textContent = pending; badge.classList.remove("d-none"); }
    else { badge.classList.add("d-none"); }
  }

  function menuItemTemplate(it) {
    return (
      '<div class="menu-item ' + (it.available ? "" : "is-unavailable") + '" data-id="' + it.id + '">' +
        '<div class="item-icon"><i class="bi bi-egg-fried"></i></div>' +
        '<div class="flex-grow-1">' +
          '<div class="d-flex justify-content-between align-items-start flex-wrap gap-2">' +
            '<div>' +
              '<h3 class="h6 mb-1 text-white">' + escapeHtml(it.name) +
                (it.category ? ' <span class="badge-soft badge rounded-pill fw-normal ms-1">' + escapeHtml(it.category) + '</span>' : "") +
              '</h3>' +
              '<p class="text-dim small mb-0">' + escapeHtml(it.description || "بدون وصف") + '</p>' +
            '</div>' +
            '<div class="price-tag fs-5">' + formatPrice(it.price) + '</div>' +
          '</div>' +
          '<div class="d-flex align-items-center gap-2 mt-3 flex-wrap">' +
            '<div class="form-check form-switch mb-0">' +
              '<input class="form-check-input toggle-avail" type="checkbox" ' + (it.available ? "checked" : "") + ' id="avail-' + it.id + '">' +
              '<label class="form-check-label small text-dim" for="avail-' + it.id + '">متاح للطلب</label>' +
            '</div>' +
            '<button class="btn btn-sm btn-outline-paper edit-item ms-auto"><i class="bi bi-pencil"></i> تعديل</button>' +
            '<button class="btn btn-sm btn-sumac delete-item"><i class="bi bi-trash"></i> حذف</button>' +
          '</div>' +
        '</div>' +
      '</div>'
    );
  }

  function renderDashboardMenu() {
    var items = getMenu(dashSession.id);
    var list = document.getElementById("dashMenuList");

    if (items.length === 0) {
      list.innerHTML = '<div class="empty-state"><i class="bi bi-journal-plus fs-2 d-block mb-2"></i>لا توجد أصناف بعد. أضف أول صنف إلى منيو مطعمك.</div>';
    } else {
      list.innerHTML = items.map(menuItemTemplate).join("");
    }
    renderDashboardStats();
  }

  function statusLabel(status) {
    return { pending: "قيد الانتظار", preparing: "قيد التحضير", done: "تم التسليم", rejected: "مرفوض" }[status] || status;
  }

  function dashOrderTemplate(o) {
    var itemsHtml = o.items.map(function (it) {
      return '<div class="ticket-row"><span>' + escapeHtml(it.name) + ' × ' + it.qty + '</span><span>' + formatPrice(it.price * it.qty) + '</span></div>';
    }).join("");

    return (
      '<div class="surface p-3 p-lg-4">' +
        '<div class="d-flex justify-content-between align-items-start flex-wrap gap-2 mb-2">' +
          '<div>' +
            '<h3 class="h6 mb-1 text-white"><i class="bi bi-person-circle me-1"></i>' + escapeHtml(o.customerName) + '</h3>' +
            '<p class="text-dim small mb-0"><i class="bi bi-telephone me-1"></i>' + escapeHtml(o.customerPhone) + ' &middot; <i class="bi bi-clock me-1"></i>' + formatDate(o.createdAt) + '</p>' +
            (o.note ? '<p class="text-dim small mb-0"><i class="bi bi-chat-left-text me-1"></i>' + escapeHtml(o.note) + '</p>' : "") +
          '</div>' +
          '<span class="status-pill status-' + o.status + '">' + statusLabel(o.status) + '</span>' +
        '</div>' +
        '<div class="divider-dash my-3"></div>' +
        itemsHtml +
        '<div class="ticket-total"><span>الإجمالي</span><span>' + formatPrice(o.total) + '</span></div>' +
        '<div class="d-flex gap-2 mt-3 flex-wrap">' +
          '<button class="btn btn-sm btn-zaatar set-status" data-status="preparing" data-id="' + o.id + '" ' + (o.status !== "pending" ? "disabled" : "") + '><i class="bi bi-fire"></i> قبول وبدء التحضير</button>' +
          '<button class="btn btn-sm btn-outline-paper set-status" data-status="done" data-id="' + o.id + '" ' + (o.status !== "preparing" ? "disabled" : "") + '><i class="bi bi-check2-all"></i> تم التسليم</button>' +
          '<button class="btn btn-sm btn-sumac set-status" data-status="rejected" data-id="' + o.id + '" ' + (o.status !== "pending" ? "disabled" : "") + '><i class="bi bi-x-circle"></i> رفض الطلب</button>' +
        '</div>' +
      '</div>'
    );
  }

  function renderDashboardOrders() {
    var orders = getOrders(dashSession.id);
    var list = document.getElementById("dashOrdersList");
    list.innerHTML = orders.length === 0
      ? '<div class="empty-state"><i class="bi bi-bag fs-2 d-block mb-2"></i>لا توجد طلبات واردة حتى الآن.</div>'
      : orders.map(dashOrderTemplate).join("");
  }

  function resetItemForm() {
    var form = document.getElementById("itemForm");
    form.reset();
    form.classList.remove("was-validated");
    document.getElementById("itemId").value = "";
    document.getElementById("itemAvailable").checked = true;
    document.getElementById("itemModalTitle").textContent = "إضافة صنف جديد";
  }

  function openEditItem(itemId) {
    var item = getMenu(dashSession.id).find(function (i) { return i.id === itemId; });
    if (!item) return;
    document.getElementById("itemId").value = item.id;
    document.getElementById("itemName").value = item.name;
    document.getElementById("itemPrice").value = item.price;
    document.getElementById("itemCategory").value = item.category || "";
    document.getElementById("itemDescription").value = item.description || "";
    document.getElementById("itemAvailable").checked = item.available;
    document.getElementById("itemModalTitle").textContent = "تعديل الصنف";
    document.getElementById("itemForm").classList.remove("was-validated");
    bootstrap.Modal.getOrCreateInstance(document.getElementById("itemModal")).show();
  }

  function handleItemFormSubmit(e) {
    e.preventDefault();
    var form = e.target;
    if (!form.checkValidity()) { form.classList.add("was-validated"); return; }

    var id = document.getElementById("itemId").value;
    var payload = {
      id: id || undefined,
      name: document.getElementById("itemName").value.trim(),
      price: parseFloat(document.getElementById("itemPrice").value),
      category: document.getElementById("itemCategory").value.trim(),
      description: document.getElementById("itemDescription").value.trim(),
      available: document.getElementById("itemAvailable").checked
    };

    upsertMenuItem(dashSession.id, payload);
    toast(id ? "تم تحديث بيانات الصنف." : "تمت إضافة الصنف إلى المنيو.", "zaatar");
    bootstrap.Modal.getOrCreateInstance(document.getElementById("itemModal")).hide();
    renderDashboardMenu();
  }

  /* ============================================================
     8) صفحة المنيو والطلب (الزبائن)
  ============================================================ */
  function initOrder(rid) {
    orderRestaurant = rid ? getRestaurant(rid) : null;

    if (!orderRestaurant) {
      document.getElementById("ordApp").classList.add("d-none");
      document.getElementById("ordNotFound").classList.remove("d-none");
      return;
    }

    document.getElementById("ordApp").classList.remove("d-none");
    document.getElementById("ordNotFound").classList.add("d-none");

    document.getElementById("ordRestoName").textContent = orderRestaurant.name;
    document.getElementById("ordRestoDescription").textContent = orderRestaurant.description || "بدون وصف";
    document.getElementById("ordRestoCategory").textContent = orderRestaurant.category;
    document.getElementById("ordRestoIcon").innerHTML = '<i class="bi ' + orderRestaurant.icon + '"></i>';
    document.getElementById("ordRestoIcon").style.background = orderRestaurant.accent;

    orderMenu = getMenu(orderRestaurant.id).filter(function (it) { return it.available; });

    var cart = getCart();
    if (cart.restaurantId && cart.restaurantId !== orderRestaurant.id) {
      cart = { restaurantId: orderRestaurant.id, items: [] };
      setCart(cart);
    }
    if (!cart.restaurantId) { cart.restaurantId = orderRestaurant.id; setCart(cart); }

    document.getElementById("ordMenuSearch").value = "";
    renderOrderMenu();
    renderCart();
  }

  function qtyInCart(itemId) {
    var found = getCart().items.find(function (i) { return i.itemId === itemId; });
    return found ? found.qty : 0;
  }

  function orderItemTemplate(it) {
    var qty = qtyInCart(it.id);
    return (
      '<div class="menu-item" data-id="' + it.id + '">' +
        '<div class="item-icon"><i class="bi bi-egg-fried"></i></div>' +
        '<div class="flex-grow-1">' +
          '<div class="d-flex justify-content-between align-items-start flex-wrap gap-2">' +
            '<div>' +
              '<h3 class="h6 mb-1 text-white">' + escapeHtml(it.name) + '</h3>' +
              '<p class="text-dim small mb-0">' + escapeHtml(it.description || "بدون وصف") + '</p>' +
            '</div>' +
            '<div class="price-tag fs-6">' + formatPrice(it.price) + '</div>' +
          '</div>' +
          '<div class="d-flex align-items-center gap-2 mt-3">' +
            '<div class="btn-group qty-group ' + (qty === 0 ? "d-none" : "") + '" role="group">' +
              '<button class="btn btn-sm btn-outline-paper qty-minus" type="button"><i class="bi bi-dash"></i></button>' +
              '<span class="btn btn-sm border-0 qty-value" style="min-width:2.2rem;pointer-events:none;">' + qty + '</span>' +
              '<button class="btn btn-sm btn-outline-paper qty-plus" type="button"><i class="bi bi-plus"></i></button>' +
            '</div>' +
            '<button class="btn btn-sm btn-saffron add-btn ' + (qty > 0 ? "d-none" : "") + '" type="button">' +
              '<i class="bi bi-plus-lg me-1"></i> أضف إلى السلة' +
            '</button>' +
          '</div>' +
        '</div>' +
      '</div>'
    );
  }

  function renderOrderMenu(filterText) {
    var wrap = document.getElementById("ordMenuByCategory");
    filterText = (filterText || "").trim().toLowerCase();

    var filtered = orderMenu.filter(function (it) {
      return !filterText || it.name.toLowerCase().indexOf(filterText) !== -1;
    });

    if (orderMenu.length === 0) {
      wrap.innerHTML = '<div class="empty-state"><i class="bi bi-journal-x fs-2 d-block mb-2"></i>لا توجد أصناف متاحة حاليًا في هذا المطعم.</div>';
      return;
    }
    if (filtered.length === 0) {
      wrap.innerHTML = '<div class="empty-state"><i class="bi bi-search fs-2 d-block mb-2"></i>لا توجد أصناف مطابقة لبحثك.</div>';
      return;
    }

    var groups = {};
    filtered.forEach(function (it) {
      var cat = it.category || "أصناف أخرى";
      (groups[cat] = groups[cat] || []).push(it);
    });

    wrap.innerHTML = Object.keys(groups).map(function (cat) {
      return (
        '<div class="mb-4">' +
          '<h2 class="h5 mb-3"><i class="bi bi-tag me-1" style="color:var(--saffron-2)"></i>' + escapeHtml(cat) + '</h2>' +
          '<div class="d-flex flex-column gap-3">' + groups[cat].map(orderItemTemplate).join("") + '</div>' +
        '</div>'
      );
    }).join("");
  }

  function changeCartQty(itemId, delta) {
    var item = orderMenu.find(function (m) { return m.id === itemId; });
    if (!item) return;

    var c = getCart();
    var existing = c.items.find(function (i) { return i.itemId === itemId; });
    if (existing) {
      existing.qty += delta;
      if (existing.qty <= 0) c.items = c.items.filter(function (i) { return i.itemId !== itemId; });
    } else if (delta > 0) {
      c.items.push({ itemId: itemId, name: item.name, price: item.price, qty: 1 });
    }
    setCart(c);
    updateCartBadge();
    renderOrderMenu(document.getElementById("ordMenuSearch").value);
    renderCart();
  }

  function renderCart() {
    var c = getCart();
    var itemsWrap = document.getElementById("cartItems");
    var checkoutWrap = document.getElementById("cartCheckout");

    if (c.items.length === 0) {
      itemsWrap.innerHTML = '<div class="empty-state"><i class="bi bi-bag-x fs-2 d-block mb-2"></i>سلتك فارغة حاليًا. أضف أصنافًا من المنيو.</div>';
      checkoutWrap.classList.add("d-none");
      return;
    }

    checkoutWrap.classList.remove("d-none");
    itemsWrap.innerHTML = c.items.map(function (it) {
      return (
        '<div class="d-flex justify-content-between align-items-center gap-2 border-bottom pb-2" style="border-color:var(--ink-3)!important;">' +
          '<div>' +
            '<div class="fw-bold text-white">' + escapeHtml(it.name) + '</div>' +
            '<div class="text-dim small">' + formatPrice(it.price) + ' × ' + it.qty + '</div>' +
          '</div>' +
          '<div class="btn-group btn-group-sm" role="group">' +
            '<button class="btn btn-outline-paper cart-qty-minus" data-id="' + it.itemId + '" type="button"><i class="bi bi-dash"></i></button>' +
            '<span class="btn border-0" style="pointer-events:none;">' + it.qty + '</span>' +
            '<button class="btn btn-outline-paper cart-qty-plus" data-id="' + it.itemId + '" type="button"><i class="bi bi-plus"></i></button>' +
          '</div>' +
        '</div>'
      );
    }).join("");

    var total = c.items.reduce(function (sum, it) { return sum + it.price * it.qty; }, 0);
    document.getElementById("cartTotal").textContent = formatPrice(total);
  }

  function handleCheckoutSubmit(e) {
    e.preventDefault();
    var form = e.target;
    if (!form.checkValidity()) { form.classList.add("was-validated"); return; }

    var c = getCart();
    if (c.items.length === 0) return;

    var total = c.items.reduce(function (sum, it) { return sum + it.price * it.qty; }, 0);
    var order = {
      restaurantId: orderRestaurant.id,
      customerName: document.getElementById("custName").value.trim(),
      customerPhone: document.getElementById("custPhone").value.trim(),
      address: document.getElementById("custAddress").value.trim(),
      note: document.getElementById("custNote").value.trim(),
      items: c.items,
      total: total
    };
    placeOrder(order);

    document.getElementById("successItems").innerHTML = c.items.map(function (it) {
      return '<div class="ticket-row"><span>' + escapeHtml(it.name) + ' × ' + it.qty + '</span><span>' + formatPrice(it.price * it.qty) + '</span></div>';
    }).join("");
    document.getElementById("successTotal").textContent = formatPrice(total);

    clearCart();
    updateCartBadge();
    renderOrderMenu(document.getElementById("ordMenuSearch").value);
    renderCart();
    form.reset();
    form.classList.remove("was-validated");

    bootstrap.Offcanvas.getOrCreateInstance(document.getElementById("cartOffcanvas")).hide();
    bootstrap.Modal.getOrCreateInstance(document.getElementById("successModal")).show();
  }

  /* ============================================================
     9) معالجات الأحداث المفوَّضة (تعمل بغض النظر عن الشاشة الظاهرة)
  ============================================================ */
  document.addEventListener("submit", function (e) {
    if (e.target.id === "registerForm") handleRegisterSubmit(e);
    else if (e.target.id === "loginForm") handleLoginSubmit(e);
    else if (e.target.id === "itemForm") handleItemFormSubmit(e);
    else if (e.target.id === "checkoutForm") handleCheckoutSubmit(e);
  });

  document.addEventListener("click", function (e) {
    if (e.target.closest("#logoutBtn")) {
      logout();
      updateNavAuthState();
      window.location.hash = "#home";
      toast("تم تسجيل الخروج.");
      return;
    }

    if (e.target.closest("#dashAddItemBtn")) { resetItemForm(); return; }

    var dashCard = e.target.closest("#dashMenuList .menu-item");
    if (dashCard) {
      var itemId = dashCard.getAttribute("data-id");
      if (e.target.closest(".edit-item")) openEditItem(itemId);
      if (e.target.closest(".delete-item")) {
        pendingDeleteId = itemId;
        bootstrap.Modal.getOrCreateInstance(document.getElementById("deleteModal")).show();
      }
      return;
    }

    if (e.target.closest("#confirmDeleteBtn")) {
      if (pendingDeleteId) {
        deleteMenuItem(dashSession.id, pendingDeleteId);
        toast("تم حذف الصنف من المنيو.", "sumac");
        pendingDeleteId = null;
        renderDashboardMenu();
      }
      bootstrap.Modal.getOrCreateInstance(document.getElementById("deleteModal")).hide();
      return;
    }

    var statusBtn = e.target.closest("#dashOrdersList .set-status");
    if (statusBtn) {
      updateOrderStatus(statusBtn.getAttribute("data-id"), statusBtn.getAttribute("data-status"));
      toast("تم تحديث حالة الطلب.", "zaatar");
      renderDashboardOrders();
      renderDashboardStats();
      return;
    }

    if (e.target.closest("#listResetFilters")) {
      document.getElementById("listSearchInput").value = "";
      document.getElementById("listCategoryFilter").value = "";
      renderRestaurantsList();
      return;
    }

    var ordCard = e.target.closest("#ordMenuByCategory .menu-item");
    if (ordCard) {
      var id = ordCard.getAttribute("data-id");
      if (e.target.closest(".add-btn") || e.target.closest(".qty-plus")) changeCartQty(id, 1);
      if (e.target.closest(".qty-minus")) changeCartQty(id, -1);
      return;
    }

    var cartMinus = e.target.closest(".cart-qty-minus");
    var cartPlus = e.target.closest(".cart-qty-plus");
    if (cartMinus) changeCartQty(cartMinus.getAttribute("data-id"), -1);
    if (cartPlus) changeCartQty(cartPlus.getAttribute("data-id"), 1);
  });

  document.addEventListener("change", function (e) {
    if (e.target.id === "listCategoryFilter") renderRestaurantsList();

    if (e.target.classList.contains("toggle-avail")) {
      var card = e.target.closest(".menu-item");
      toggleAvailability(dashSession.id, card.getAttribute("data-id"));
      renderDashboardMenu();
      toast("تم تحديث حالة توفر الصنف.");
    }
  });

  document.addEventListener("input", function (e) {
    if (e.target.id === "listSearchInput") renderRestaurantsList();
    if (e.target.id === "ordMenuSearch") renderOrderMenu(e.target.value);
  });

  /* ============================================================
     10) بدء التشغيل
  ============================================================ */
  document.addEventListener("DOMContentLoaded", function () {
    seedIfEmpty();
    document.querySelectorAll(".year").forEach(function (el) { el.textContent = new Date().getFullYear(); });
    renderRoute();
  });
})();
