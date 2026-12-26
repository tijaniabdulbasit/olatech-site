/* Olatech Design Expert: shared site code */
(function () {
  "use strict";
  var C = window.OLATECH || {};
  var W = window;

  /* ---------- helpers ---------- */
  W.esc = function (s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  };
  W.money = function (n) {
    var v = Number(n || 0);
    return "$" + v.toLocaleString("en-US", { minimumFractionDigits: v % 1 ? 2 : 0, maximumFractionDigits: 2 });
  };
  W.fmtDate = function (d) {
    if (!d) return "";
    try { return new Date(d).toLocaleString("en-GB", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" }); } catch (e) { return ""; }
  };
  W.safeUrl = function (u) { return /^https?:\/\//i.test(u || "") ? u : ""; };
  W.qs = function (k) { return new URLSearchParams(location.search).get(k); };
  W.$ = function (s, r) { return (r || document).querySelector(s); };
  W.$$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
  W.toast = function (msg, err) {
    var t = document.createElement("div");
    t.className = "toast" + (err ? " err" : "");
    t.setAttribute("role", "status");
    t.textContent = msg;
    document.body.appendChild(t);
    setTimeout(function () { t.remove(); }, 4200);
  };

  var ICONS = {
    tag: '<path d="M20.6 13.4 13.4 20.6a2 2 0 0 1-2.8 0L3 13V3h10l7.6 7.6a2 2 0 0 1 0 2.8z"/><circle cx="7.5" cy="7.5" r="1.3"/>',
    lock: '<rect x="4" y="10" width="16" height="11" rx="2"/><path d="M8 10V7a4 4 0 0 1 8 0v3"/>',
    shield: '<path d="M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z"/><path d="m9 12 2 2 4-4"/>',
    chart: '<path d="M4 20V4"/><path d="M4 20h16"/><path d="m8 15 3-4 3 2 5-7"/>',
    check: '<circle cx="12" cy="12" r="9"/><path d="m8 12 3 3 5-6"/>',
    chat: '<path d="M21 12a8 8 0 0 1-11.6 7.1L4 20l1-4.6A8 8 0 1 1 21 12z"/>',
    store: '<path d="M4 9l1.5-5h13L20 9"/><path d="M4 9a2.7 2.7 0 0 0 5.3 0 2.7 2.7 0 0 0 5.4 0A2.7 2.7 0 0 0 20 9"/><path d="M5 12v8h14v-8"/>',
    search: '<circle cx="11" cy="11" r="7"/><path d="m21 21-4.3-4.3"/>',
    pin: '<path d="M12 21s7-6.2 7-11.5A7 7 0 0 0 5 9.5C5 14.8 12 21 12 21z"/><circle cx="12" cy="9.5" r="2.5"/>',
    cart: '<circle cx="9" cy="20" r="1.4"/><circle cx="18" cy="20" r="1.4"/><path d="M3 4h2.5l2.4 11h10.2l2-8H7"/>',
    brush: '<path d="M18 3 9 12l3 3 9-9z"/><path d="M9 12c-3 0-5 2-5 5 0 2-1 3-1 3 4 1 8 0 8-4"/>',
    truck: '<path d="M2 6h12v10H2z"/><path d="M14 9h4l3 3v4h-7"/><circle cx="6.5" cy="18" r="1.8"/><circle cx="17.5" cy="18" r="1.8"/>',
    megaphone: '<path d="M3 11v2a1 1 0 0 0 1 1h3l8 4V6L7 10H4a1 1 0 0 0-1 1z"/><path d="M18 9a4 4 0 0 1 0 6"/>',
    globe: '<circle cx="12" cy="12" r="9"/><path d="M3 12h18"/><path d="M12 3a14 14 0 0 1 0 18 14 14 0 0 1 0-18z"/>',
    image: '<rect x="3" y="4" width="18" height="16" rx="2"/><circle cx="9" cy="10" r="1.8"/><path d="m21 16-5-5-9 9"/>',
    star: '<path d="m12 3 2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1-4.4-4.3 6.1-.9z"/>'
  };
  W.icon = function (name) {
    return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + (ICONS[name] || ICONS.store) + "</svg>";
  };
  W.ICON_NAMES = Object.keys(ICONS);
  W.$$("[data-icon]").forEach(function (el) { el.innerHTML = icon(el.getAttribute("data-icon")); });

  /* ---------- supabase ---------- */
  W.sb = null;
  try {
    if (W.supabase && C.SUPABASE_URL) {
      W.sb = W.supabase.createClient(C.SUPABASE_URL, C.SUPABASE_KEY, {
        auth: { persistSession: true, autoRefreshSession: true, detectSessionInUrl: true }
      });
    }
  } catch (e) { console.error(e); }

  W.getSession = async function () {
    if (!sb) return null;
    var r = await sb.auth.getSession();
    return r.data && r.data.session;
  };
  W.getProfile = async function () {
    var s = await getSession();
    if (!s) return null;
    var r = await sb.from("profiles").select("id,email,full_name,role").eq("id", s.user.id).maybeSingle();
    return r.data || { id: s.user.id, email: s.user.email, role: "client" };
  };
  W.callFn = async function (name, body) {
    var s = await getSession();
    var res = await fetch(C.FUNCTIONS_URL + "/" + name, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        apikey: C.SUPABASE_KEY,
        Authorization: "Bearer " + (s ? s.access_token : C.SUPABASE_KEY)
      },
      body: JSON.stringify(body || {})
    });
    var data = null;
    try { data = await res.json(); } catch (e) {}
    if (!res.ok) {
      var err = new Error((data && (data.error || data.message)) || "Something went wrong. Please try again.");
      err.status = res.status;
      throw err;
    }
    return data;
  };

  /* ---------- nav ---------- */
  var toggle = $("#navToggle"), links = $("#navLinks");
  if (toggle && links) {
    toggle.addEventListener("click", function () {
      var open = links.classList.toggle("open");
      toggle.setAttribute("aria-expanded", open ? "true" : "false");
      toggle.setAttribute("aria-label", open ? "Close menu" : "Open menu");
    });
    $$("a", links).forEach(function (a) { a.addEventListener("click", function () { links.classList.remove("open"); toggle.setAttribute("aria-expanded", "false"); }); });
  }
  (async function navAccount() {
    var el = $("#accountLink");
    if (!el || !sb) return;
    try {
      var s = await getSession();
      if (s) { el.textContent = "My account"; el.href = "dashboard.html"; }
    } catch (e) {}
  })();

  /* ---------- services ---------- */
  W.loadServices = async function () {
    if (!sb) throw new Error("Site is not connected.");
    var r = await sb.from("services").select("*, service_categories(name,sort_order)").eq("active", true).order("sort_order", { ascending: true });
    if (r.error) throw r.error;
    return r.data || [];
  };
  var svcIcons = { "shop-app-integration-daily-posting": "megaphone", "google-merchant-center-setup": "cart", "google-business-profile-setup": "pin", "google-search-console-integration": "search", "store-seo-product-seo": "chart", "shopify-order-tracking-page": "truck" };
  W.serviceCard = function (s) {
    var cat = s.service_categories && s.service_categories.name;
    var ic = s.icon || svcIcons[s.slug] || "brush";
    var thumb = s.image_url ? '<img src="' + esc(safeUrl(s.image_url)) + '" alt="" loading="lazy">' : icon(ic);
    var monthly = s.billing === "monthly";
    var warn = s.requires_acknowledgment ? '<p class="muted" style="font-size:.82rem;color:var(--warn)">Premium theme cost not included</p>' : "";
    return '<article class="card svc-card hover">' +
      '<div class="thumb">' + thumb + "</div>" +
      '<div class="row-between" style="align-items:center">' + (cat ? '<span class="badge blue">' + esc(cat) + "</span>" : "<span></span>") + (monthly ? '<span class="badge">Monthly</span>' : "") + "</div>" +
      "<h3>" + esc(s.title) + "</h3>" +
      '<p class="desc">' + esc(s.short_description) + "</p>" + warn +
      '<div class="foot"><div class="price">' + money(s.price) + "<small>" + (monthly ? " USD / month" : " USD") + "</small></div>" +
      '<div class="actions"><a class="btn btn-ghost btn-sm" href="service.html?s=' + encodeURIComponent(s.slug) + '">View Details</a>' +
      '<a class="btn btn-primary btn-sm" href="checkout.html?service=' + encodeURIComponent(s.slug) + '">Order Now</a></div></div></article>';
  };
  W.errorBox = function (msg) {
    return '<div class="empty" style="grid-column:1/-1"><h3>Could not load this section</h3><p>' + esc(msg || "Please refresh the page or try again shortly.") + "</p></div>";
  };

  /* ---------- page logic ---------- */
  var page = document.body.getAttribute("data-page");

  async function footerServices() {
    var ul = $("#footServices");
    if (!ul || !sb) return;
    try {
      var list = await loadServices();
      ul.innerHTML = list.slice(0, 6).map(function (s) { return '<li><a href="service.html?s=' + encodeURIComponent(s.slug) + '">' + esc(s.title.replace(/^Shopify /, "")) + "</a></li>"; }).join("") + '<li><a href="services.html">All services</a></li>';
    } catch (e) {}
  }

  async function renderPortfolioCards(target, limit, filter) {
    var q = sb.from("portfolio_items").select("*").eq("published", true).order("sort_order", { ascending: true });
    var r = await q;
    if (r.error) throw r.error;
    var items = r.data || [];
    return items;
  }
  function pfCard(p) {
    var img = p.image_url ? '<img src="' + esc(safeUrl(p.image_url)) + '" alt="' + esc(p.title) + '" loading="lazy">' : icon("image");
    var link = safeUrl(p.project_url);
    return '<article class="card pf-card"><div class="pf-img">' + img + '</div><div class="pf-body"><span class="badge blue">' + esc(p.category) + "</span><h3>" + esc(p.title) + "</h3><p>" + esc(p.description || "") + "</p>" +
      (link ? '<a class="btn btn-ghost btn-sm" href="' + esc(link) + '" target="_blank" rel="noopener noreferrer">View project</a>' : "") + "</article>";
  }
  var PF_CATS = ["Shopify Store Design", "Shopify Store Redesign", "SEO & Google Integration", "E-commerce Optimisation", "Digital Solutions"];
  W.PF_CATS = PF_CATS;
  var emptyPf = '<div class="empty" style="grid-column:1/-1"><h3>Portfolio coming soon</h3><p>We add real projects here as they are completed and approved for publishing. Until then, <a href="contact.html">get in touch</a> to talk about your project.</p></div>';

  var pages = {
    index: async function () {
      var g = $("#homeServices");
      try {
        var all = await loadServices();
        var list = all.filter(function (s) { return s.featured; });
        if (!list.length) list = all;
        g.innerHTML = list.slice(0, 6).map(serviceCard).join("") || errorBox("No services are available right now.");
      } catch (e) { g.innerHTML = errorBox(); }
      var pg = $("#homePortfolio");
      try {
        var items = await renderPortfolioCards();
        pg.innerHTML = items.length ? items.slice(0, 3).map(pfCard).join("") : emptyPf;
      } catch (e) { pg.innerHTML = emptyPf; }
      try {
        var t = await sb.from("testimonials").select("*").eq("published", true).order("sort_order");
        if (t.data && t.data.length) {
          $("#homeTestimonialsSec").hidden = false;
          $("#homeTestimonials").innerHTML = t.data.slice(0, 3).map(function (x) {
            return '<figure class="card"><blockquote style="margin:0 0 14px;color:#e6edf8">&ldquo;' + esc(x.quote) + '&rdquo;</blockquote><figcaption class="muted"><strong style="color:#fff">' + esc(x.author_name) + "</strong>" + (x.author_role ? " &middot; " + esc(x.author_role) : "") + "</figcaption></figure>";
          }).join("");
        }
      } catch (e) {}
    },
    services: async function () {
      var g = $("#serviceGrid"), chips = $("#catChips");
      try {
        var list = await loadServices();
        var cats = [];
        list.forEach(function (s) { var n = s.service_categories && s.service_categories.name; if (n && cats.indexOf(n) < 0) cats.push(n); });
        var cur = "All";
        function draw() {
          chips.innerHTML = ["All"].concat(cats).map(function (c) { return '<button type="button" class="chip" aria-pressed="' + (c === cur) + '" data-c="' + esc(c) + '">' + esc(c) + "</button>"; }).join("");
          var shown = list.filter(function (s) { return cur === "All" || (s.service_categories && s.service_categories.name === cur); });
          g.innerHTML = shown.map(serviceCard).join("") || '<div class="empty" style="grid-column:1/-1"><h3>No services in this category yet</h3></div>';
        }
        chips.addEventListener("click", function (e) { var b = e.target.closest("button[data-c]"); if (b) { cur = b.getAttribute("data-c"); draw(); } });
        draw();
      } catch (e) { g.innerHTML = errorBox(); }
    },
    service: async function () {
      var root = $("#serviceRoot"), slug = qs("s");
      try {
        var list = await loadServices();
        var s = list.filter(function (x) { return x.slug === slug; })[0];
        if (!s) { root.innerHTML = '<div class="empty"><h3>Service not found</h3><p>It may have been removed. <a href="services.html">See all services</a>.</p></div>'; return; }
        document.title = s.title + " | Olatech Design Expert";
        $("#crumb").textContent = s.title;
        var monthly = s.billing === "monthly";
        var list2 = function (a) { return (a || []).map(function (i) { return "<li>" + esc(i) + "</li>"; }).join(""); };
        var cat = s.service_categories && s.service_categories.name;
        root.innerHTML = '<div class="detail-grid"><div class="prose">' +
          (cat ? '<span class="badge blue">' + esc(cat) + "</span>" : "") +
          '<h1 style="font-size:clamp(1.8rem,4vw,2.6rem);margin:12px 0 16px">' + esc(s.title) + "</h1>" +
          "<p>" + esc(s.description || s.short_description) + "</p>" +
          (s.deliverables && s.deliverables.length ? "<h2>What you get</h2><ul class=\"check-list\">" + list2(s.deliverables) + "</ul>" : "") +
          (s.requirements && s.requirements.length ? "<h2>What we need from you</h2><ul class=\"check-list\">" + list2(s.requirements) + "</ul>" : "") +
          (s.special_conditions ? '<div class="callout ' + (s.requires_acknowledgment ? "bad" : "info") + '" style="margin-top:24px"><strong>Important:</strong> ' + esc(s.special_conditions) + "</div>" : "") +
          (s.requires_store_access ? "<h2>Store access</h2><p>This service needs access to your Shopify store. You choose a staff invitation or a collaborator request at checkout. We never ask for your password or two-factor codes.</p>" : "") +
          '</div><aside class="card sticky-card"><div class="price" style="font-size:2rem">' + money(s.price) + "<small>" + (monthly ? " USD / month" : " USD, one time") + "</small></div>" +
          (s.requires_acknowledgment ? '<p class="muted" style="margin:10px 0;color:var(--warn);font-size:.9rem">The cost of the premium Shopify theme is not included.</p>' : "") +
          '<div class="actions" style="margin-top:18px"><a class="btn btn-primary btn-block" href="checkout.html?service=' + encodeURIComponent(s.slug) + '">Order Now</a><a class="btn btn-ghost btn-block" href="contact.html">Ask a question</a></div>' +
          '<p class="muted" style="margin-top:16px;font-size:.85rem">Secure card payment through Bachs. Prices are in US dollars.</p></aside></div>';
      } catch (e) { root.innerHTML = errorBox(); }
    },
    portfolio: async function () {
      var g = $("#pfGrid"), chips = $("#pfChips");
      try {
        var items = await renderPortfolioCards();
        if (!items.length) { chips.innerHTML = ""; g.innerHTML = emptyPf; return; }
        var cur = "All";
        function draw() {
          var cats = ["All"].concat(PF_CATS.filter(function (c) { return items.some(function (i) { return i.category === c; }); }));
          chips.innerHTML = cats.map(function (c) { return '<button type="button" class="chip" aria-pressed="' + (c === cur) + '" data-c="' + esc(c) + '">' + esc(c) + "</button>"; }).join("");
          g.innerHTML = items.filter(function (i) { return cur === "All" || i.category === cur; }).map(pfCard).join("");
        }
        chips.addEventListener("click", function (e) { var b = e.target.closest("button[data-c]"); if (b) { cur = b.getAttribute("data-c"); draw(); } });
        draw();
      } catch (e) { g.innerHTML = errorBox(); }
    },
    contact: function () {
      var f = $("#contactForm"), msg = $("#contactMsg"), btn = $("#contactBtn");
      f.addEventListener("submit", async function (e) {
        e.preventDefault();
        msg.className = "form-msg"; msg.textContent = "";
        if ($("#cWebsite").value) { msg.className = "form-msg ok"; msg.textContent = "Thank you. Your message has been sent."; return; }
        var d = { name: $("#cName").value.trim(), email: $("#cEmail").value.trim(), subject: $("#cSubject").value.trim(), message: $("#cMessage").value.trim() };
        if (!d.name || !/^\S+@\S+\.\S+$/.test(d.email) || !d.subject || d.message.length < 5) { msg.className = "form-msg err"; msg.textContent = "Please fill in every field with a valid email address."; return; }
        btn.disabled = true; btn.classList.add("is-busy");
        try {
          var r = await sb.from("contact_messages").insert(d);
          if (r.error) throw r.error;
          f.reset();
          msg.className = "form-msg ok"; msg.textContent = "Thank you. Your message has been sent. We will reply by email.";
        } catch (err) {
          msg.className = "form-msg err"; msg.innerHTML = "We could not send your message. Please email us at <a href=\"mailto:" + esc(C.EMAIL) + "\">" + esc(C.EMAIL) + "</a>.";
        } finally { btn.disabled = false; btn.classList.remove("is-busy"); }
      });
    }
  };
  if (sb) {
    footerServices();
    if (pages[page]) pages[page]();
  } else if (pages[page]) {
    var any = $("#homeServices") || $("#serviceGrid") || $("#serviceRoot") || $("#pfGrid");
    if (any) any.innerHTML = errorBox("The site could not connect. Please check your internet connection and refresh.");
  }
})();
