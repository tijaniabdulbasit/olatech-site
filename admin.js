/* Olatech Design Expert: admin dashboard (access is enforced by database policies, not by this file) */
(function () {
  "use strict";
  var root = $("#adminRoot");
  var C = window.OLATECH || {};
  var SECTIONS = [["overview", "Overview"], ["orders", "Orders"], ["services", "Services"], ["customers", "Customers"], ["portfolio", "Portfolio"], ["testimonials", "Testimonials"], ["messages", "Messages"]];
  var state = { section: "overview", me: null, cats: [], filter: { status: "", pay: "", q: "" } };

  function gate(html) { root.innerHTML = '<div class="center-box">' + html + "</div>"; }
  function busy(b, on) { b.disabled = on; b.classList.toggle("is-busy", on); }
  function fail(e) { console.error(e); toast((e && e.message) || "Something went wrong", true); }
  async function must(p) { var r = await p; if (r.error) throw r.error; return r.data; }

  async function init() {
    if (!window.sb) return gate("<h1>Could not connect</h1><p class=\"muted\">Please refresh the page.</p>");
    var s = await getSession();
    if (!s) { location.replace("login.html?next=admin.html"); return; }
    var p = await getProfile();
    if (!p || p.role !== "admin") return gate('<h1>Admins only</h1><p class="muted">This area is for Olatech Design Expert administrators.</p><a class="btn btn-primary" href="dashboard.html">Go to my dashboard</a>');
    state.me = s.user;
    shell();
    show((location.hash || "#overview").slice(1));
  }

  function shell() {
    root.innerHTML = '<div class="app"><nav class="sidebar" aria-label="Admin sections">' + SECTIONS.map(function (x) { return '<button type="button" data-s="' + x[0] + '">' + x[1] + "</button>"; }).join("") +
      '<button type="button" id="adSignOut" style="margin-top:12px;color:var(--dim)">Sign out</button></nav><section id="adMain" aria-live="polite"></section></div>';
    $$(".sidebar button[data-s]").forEach(function (b) { b.onclick = function () { show(b.getAttribute("data-s")); }; });
    $("#adSignOut").onclick = async function () { await sb.auth.signOut(); location.replace("index.html"); };
    window.addEventListener("hashchange", function () { var h = location.hash.slice(1); if (h && h !== state.section) show(h); });
  }

  var views = { overview: vOverview, orders: vOrders, services: vServices, customers: vCustomers, portfolio: vPortfolio, testimonials: vTestimonials, messages: vMessages };
  async function show(name) {
    if (!views[name]) name = "overview";
    state.section = name;
    if (location.hash !== "#" + name) history.replaceState(null, "", "#" + name);
    $$(".sidebar button[data-s]").forEach(function (b) { b.setAttribute("aria-current", b.getAttribute("data-s") === name ? "true" : "false"); });
    var main = $("#adMain");
    main.innerHTML = '<div class="center-box"><span class="spinner"></span></div>';
    try { await views[name](main); } catch (e) { console.error(e); main.innerHTML = errorBox(e.message); }
  }
  function title(t, right) { return '<div class="row-between" style="margin-bottom:20px"><h1 style="font-size:1.7rem">' + t + "</h1>" + (right || "") + "</div>"; }

  /* ---------- drawer ---------- */
  function drawer(titleText, html) {
    closeDrawer();
    var bg = document.createElement("div");
    bg.className = "drawer-bg"; bg.id = "drawerBg";
    bg.innerHTML = '<div class="drawer" role="dialog" aria-modal="true" aria-label="' + esc(titleText) + '"><div class="drawer-head"><h2 style="font-size:1.3rem">' + esc(titleText) + '</h2><button class="btn btn-ghost btn-sm" type="button" id="drawerClose">Close</button></div><div id="drawerBody">' + html + "</div></div>";
    document.body.appendChild(bg);
    bg.addEventListener("mousedown", function (e) { if (e.target === bg) closeDrawer(); });
    $("#drawerClose").onclick = closeDrawer;
    document.addEventListener("keydown", escKey);
    return $("#drawerBody");
  }
  function escKey(e) { if (e.key === "Escape") closeDrawer(); }
  function closeDrawer() { var d = $("#drawerBg"); if (d) d.remove(); document.removeEventListener("keydown", escKey); }

  /* ---------- upload ---------- */
  async function uploadImage(file, folder) {
    if (!file) return null;
    if (!/^image\/(png|jpe?g|webp|gif)$/.test(file.type)) throw new Error("Choose a PNG, JPG, WebP or GIF image.");
    if (file.size > 5 * 1024 * 1024) throw new Error("The image must be smaller than 5 MB.");
    var ext = file.type.split("/")[1].replace("jpeg", "jpg");
    var path = folder + "/" + Date.now() + "-" + Math.random().toString(36).slice(2, 8) + "." + ext;
    var up = await sb.storage.from("site-media").upload(path, file, { contentType: file.type, upsert: false });
    if (up.error) throw up.error;
    return sb.storage.from("site-media").getPublicUrl(path).data.publicUrl;
  }

  /* ================= OVERVIEW ================= */
  async function vOverview(main) {
    var orders = await must(sb.from("orders").select("id,order_number,service_title,amount,payment_status,project_status,customer_name,created_at").order("created_at", { ascending: false }));
    var paid = orders.filter(function (o) { return o.payment_status === "paid"; });
    var rev = paid.reduce(function (a, o) { return a + Number(o.amount); }, 0);
    var pending = orders.filter(function (o) { return o.payment_status === "pending"; }).length;
    var done = paid.filter(function (o) { return o.project_status === "completed"; }).length;
    var active = paid.length - done;
    function st(n, l) { return '<div class="stat"><div class="n">' + n + '</div><div class="l">' + l + "</div></div>"; }
    main.innerHTML = title("Overview") + '<div class="stats">' + st(orders.length, "Total orders") + st(money(rev), "Revenue (confirmed payments)") + st(pending, "Pending payments") + st(active, "Active projects") + st(done, "Completed projects") + "</div>" +
      '<h2 style="font-size:1.2rem;margin-bottom:12px">Recent orders</h2>' + (orders.length ? orderTable(orders.slice(0, 8)) : '<div class="empty"><h3>No orders yet</h3><p>Orders appear here as customers check out.</p></div>');
    bindRows(main);
  }
  function orderTable(list) {
    return '<div class="table-wrap"><table><thead><tr><th>Order</th><th>Customer</th><th>Service</th><th>Amount</th><th>Payment</th><th>Project</th><th>Date</th></tr></thead><tbody>' +
      list.map(function (o) {
        return '<tr class="click" tabindex="0" data-order="' + esc(o.id) + '"><td>' + esc(o.order_number) + "</td><td>" + esc(o.customer_name) + "</td><td>" + esc(o.service_title) + "</td><td>" + money(o.amount) + "</td><td>" + payBadge(o.payment_status) + "</td><td>" + (o.payment_status === "paid" ? esc(stageLabel(o.project_status)) : "-") + "</td><td>" + esc(fmtDate(o.created_at)) + "</td></tr>";
      }).join("") + "</tbody></table></div>";
  }
  function bindRows(scope) {
    $$("tr[data-order]", scope).forEach(function (tr) {
      var open = function () { openOrder(tr.getAttribute("data-order")); };
      tr.onclick = open; tr.onkeydown = function (e) { if (e.key === "Enter") open(); };
    });
  }

  /* ================= ORDERS ================= */
  async function vOrders(main) {
    var all = await must(sb.from("orders").select("*").order("created_at", { ascending: false }));
    function draw() {
      var f = state.filter, q = f.q.toLowerCase();
      var list = all.filter(function (o) {
        return (!f.status || o.project_status === f.status) && (!f.pay || o.payment_status === f.pay) &&
          (!q || [o.order_number, o.customer_name, o.customer_email, o.service_title, o.business_name, o.store_url].join(" ").toLowerCase().indexOf(q) >= 0);
      });
      $("#ordList").innerHTML = list.length ? orderTable(list) : '<div class="empty"><h3>No matching orders</h3></div>';
      bindRows($("#ordList"));
    }
    main.innerHTML = title("Orders") + '<div class="tools"><input id="oq" type="search" placeholder="Search name, email, order, store" value="' + esc(state.filter.q) + '" aria-label="Search orders">' +
      '<select id="os" aria-label="Project status"><option value="">All project statuses</option>' + STAGES.map(function (s) { return '<option value="' + s[0] + '"' + (state.filter.status === s[0] ? " selected" : "") + ">" + s[1] + "</option>"; }).join("") + "</select>" +
      '<select id="op" aria-label="Payment status"><option value="">All payments</option>' + ["paid", "pending", "failed", "expired"].map(function (s) { return '<option value="' + s + '"' + (state.filter.pay === s ? " selected" : "") + ">" + s + "</option>"; }).join("") + '</select></div><div id="ordList"></div>';
    $("#oq").oninput = function () { state.filter.q = this.value; draw(); };
    $("#os").onchange = function () { state.filter.status = this.value; draw(); };
    $("#op").onchange = function () { state.filter.pay = this.value; draw(); };
    draw();
  }

  async function openOrder(id) {
    var body = drawer("Order", '<div class="center-box"><span class="spinner"></span></div>');
    try {
      var res = await Promise.all([
        must(sb.from("orders").select("*").eq("id", id).single()),
        must(sb.from("order_messages").select("*").eq("order_id", id).order("created_at")),
        must(sb.from("order_notes").select("*").eq("order_id", id).order("created_at")),
        must(sb.from("payments").select("*").eq("order_id", id).order("created_at"))
      ]);
      var o = res[0], msgs = res[1], notes = res[2], pays = res[3];
      function kv(k, v) { return v ? "<dt>" + k + "</dt><dd>" + esc(v) + "</dd>" : ""; }
      var storeLink = safeUrl(o.store_url);
      body.innerHTML = '<div class="row-between"><div><h3>' + esc(o.service_title) + '</h3><p class="muted">' + esc(o.order_number) + " &middot; " + esc(fmtDate(o.created_at)) + '</p></div><div style="text-align:right"><div class="price">' + money(o.amount) + " <small>" + esc(o.currency) + "</small></div>" + payBadge(o.payment_status) + "</div></div>" +
        '<h4 style="margin:20px 0 10px">Customer</h4><dl class="kv">' + kv("Name", o.customer_name) + kv("Email", o.customer_email) + kv("Business", o.business_name) + kv("Country", o.country) +
        (storeLink ? '<dt>Store / website</dt><dd><a href="' + esc(storeLink) + '" target="_blank" rel="noopener noreferrer">' + esc(o.store_url) + "</a></dd>" : "") +
        kv("Store access", o.access_method === "staff_invite" ? "Staff invitation" : o.access_method === "collaborator_request" ? "Collaborator request" : (o.requires_store_access ? "" : "Not needed")) +
        kv("Collaborator code", o.collaborator_code) + kv("Project", o.project_description) + kv("Requirements", o.requirements) + kv("Billing", o.billing === "monthly" ? "Monthly" : "One time") +
        (o.acknowledged_conditions ? "<dt>Premium theme</dt><dd>Customer acknowledged the theme cost is not included</dd>" : "") + "</dl>" +
        '<h4 style="margin:20px 0 10px">Payment</h4><dl class="kv">' + kv("Status", o.payment_status) + kv("Paid at", o.paid_at ? fmtDate(o.paid_at) : "") + kv("Bachs checkout", o.bachs_checkout_id) + "</dl>" +
        (pays.length ? '<div class="table-wrap" style="margin-top:10px"><table><thead><tr><th>Amount</th><th>Status</th><th>Source</th><th>Bachs payment</th><th>Date</th></tr></thead><tbody>' + pays.map(function (p) { return "<tr><td>" + money(p.amount) + " " + esc(p.currency) + "</td><td>" + esc(p.status) + "</td><td>" + esc(p.source) + "</td><td>" + esc(p.bachs_payment_id || "-") + "</td><td>" + esc(fmtDate(p.created_at)) + "</td></tr>"; }).join("") + "</tbody></table></div>" : '<p class="muted" style="margin-top:8px">No confirmed payment recorded.</p>') +
        '<h4 style="margin:20px 0 10px">Project status</h4><div class="tools"><select id="stSel" aria-label="Project status">' + STAGES.map(function (s) { return '<option value="' + s[0] + '"' + (o.project_status === s[0] ? " selected" : "") + ">" + s[1] + "</option>"; }).join("") + '</select><button class="btn btn-primary btn-sm" id="stSave">Update status</button></div>' +
        (o.payment_status !== "paid" ? '<p class="muted" style="font-size:.85rem">Status changes are meant for paid orders. The customer sees them only after payment is confirmed.</p>' : "") +
        '<h4 style="margin:20px 0 10px">Messages to the customer</h4><div class="thread">' + (msgs.length ? msgs.map(function (m) { return '<div class="msg ' + (m.author_role === "admin" ? "admin" : "") + '"><div class="meta"><strong>' + (m.author_role === "admin" ? "Olatech" : "Customer") + "</strong>" + (m.kind === "request" ? '<span class="badge warn">Request</span>' : "") + "<span>" + esc(fmtDate(m.created_at)) + "</span></div><p>" + esc(m.body) + "</p></div>"; }).join("") : '<p class="muted">No messages.</p>') + "</div>" +
        '<form class="form" id="msgForm"><div class="field"><label for="msgBody">New message</label><textarea id="msgBody" maxlength="4000"></textarea></div><div class="actions"><button class="btn btn-primary btn-sm" data-kind="update" type="submit">Send update</button><button class="btn btn-ghost btn-sm" data-kind="request" type="submit">Request information</button></div></form>' +
        '<h4 style="margin:24px 0 10px">Internal notes <span class="muted" style="font-weight:400;font-size:.85rem">(never shown to the customer)</span></h4><div class="thread">' + (notes.length ? notes.map(function (n) { return '<div class="msg"><div class="meta"><span>' + esc(fmtDate(n.created_at)) + "</span></div><p>" + esc(n.body) + "</p></div>"; }).join("") : '<p class="muted">No notes.</p>') + "</div>" +
        '<form class="form" id="noteForm"><div class="field"><label for="noteBody">Add internal note</label><textarea id="noteBody" maxlength="4000"></textarea></div><div class="actions"><button class="btn btn-ghost btn-sm" type="submit">Save note</button></div></form>';
      $("#stSave").onclick = async function () {
        var b = this; busy(b, true);
        try { await must(sb.from("orders").update({ project_status: $("#stSel").value }).eq("id", id)); toast("Status updated"); await openOrder(id); if (state.section !== "overview") show(state.section); } catch (e) { fail(e); busy(b, false); }
      };
      var lastKind = "update";
      $$("#msgForm button").forEach(function (b) { b.addEventListener("click", function () { lastKind = b.getAttribute("data-kind"); }); });
      $("#msgForm").onsubmit = async function (e) {
        e.preventDefault();
        var t = $("#msgBody").value.trim(); if (!t) return;
        try { await must(sb.from("order_messages").insert({ order_id: id, author_id: state.me.id, author_role: "admin", kind: lastKind, body: t })); toast("Sent"); openOrder(id); } catch (er) { fail(er); }
      };
      $("#noteForm").onsubmit = async function (e) {
        e.preventDefault();
        var t = $("#noteBody").value.trim(); if (!t) return;
        try { await must(sb.from("order_notes").insert({ order_id: id, author_id: state.me.id, body: t })); toast("Note saved"); openOrder(id); } catch (er) { fail(er); }
      };
    } catch (e) { body.innerHTML = errorBox(e.message); }
  }

  /* ================= SERVICES ================= */
  async function loadCats() { state.cats = await must(sb.from("service_categories").select("*").order("sort_order")); }
  async function vServices(main) {
    await loadCats();
    var list = await must(sb.from("services").select("*").order("sort_order"));
    main.innerHTML = title("Services", '<button class="btn btn-primary btn-sm" id="addSvc">Add service</button>') +
      '<p class="muted" style="margin-bottom:16px">Changes appear on the public site immediately. Inactive services are hidden from customers.</p>' +
      '<div class="table-wrap"><table><thead><tr><th>Order</th><th></th><th>Service</th><th>Price</th><th>Status</th><th></th></tr></thead><tbody>' + list.map(function (s, i) {
        return "<tr><td style=\"white-space:nowrap\"><button class=\"btn btn-ghost btn-sm\" data-mv=\"-1\" data-i=\"" + i + "\" aria-label=\"Move up\"" + (i === 0 ? " disabled" : "") + ">&uarr;</button> <button class=\"btn btn-ghost btn-sm\" data-mv=\"1\" data-i=\"" + i + "\" aria-label=\"Move down\"" + (i === list.length - 1 ? " disabled" : "") + ">&darr;</button></td>" +
          "<td>" + (s.image_url ? '<img class="thumb-sm" alt="" src="' + esc(safeUrl(s.image_url)) + '">' : "") + "</td><td><strong>" + esc(s.title) + '</strong><br><span class="muted" style="font-size:.82rem">' + esc((state.cats.filter(function (c) { return c.id === s.category_id; })[0] || {}).name || "No category") + "</span></td><td>" + money(s.price) + (s.billing === "monthly" ? "/mo" : "") + "</td><td>" + (s.active ? '<span class="badge ok">Active</span>' : '<span class="badge">Hidden</span>') + (s.featured ? ' <span class="badge blue">Featured</span>' : "") + '</td><td><button class="btn btn-ghost btn-sm" data-edit="' + esc(s.id) + '">Edit</button></td></tr>';
      }).join("") + "</tbody></table></div>";
    $("#addSvc").onclick = function () { editService(null, list); };
    $$("[data-edit]", main).forEach(function (b) { b.onclick = function () { editService(list.filter(function (s) { return s.id === b.getAttribute("data-edit"); })[0], list); }; });
    $$("[data-mv]", main).forEach(function (b) {
      b.onclick = async function () {
        var i = +b.getAttribute("data-i"), j = i + +b.getAttribute("data-mv");
        if (j < 0 || j >= list.length) return;
        var a = list[i], c = list[j];
        try {
          // renumber the whole list so ties never matter
          var order = list.map(function (s) { return s.id; }); order.splice(i, 1); order.splice(j, 0, a.id);
          for (var k = 0; k < order.length; k++) await must(sb.from("services").update({ sort_order: (k + 1) * 10 }).eq("id", order[k]));
          show("services");
        } catch (e) { fail(e); }
      };
    });
  }
  function lines(v) { return (v || "").split("\n").map(function (x) { return x.trim(); }).filter(Boolean); }
  function editService(s, list) {
    var isNew = !s;
    s = s || { title: "", price: "", billing: "one_time", short_description: "", description: "", deliverables: [], requirements: [], special_conditions: "", requires_acknowledgment: false, requires_store_access: true, image_url: "", icon: "", featured: false, active: true, category_id: null };
    var body = drawer(isNew ? "Add service" : "Edit service",
      '<form class="form" id="svcForm" novalidate>' +
      '<div class="field"><label for="s_title">Service name</label><input id="s_title" maxlength="200" value="' + esc(s.title) + '"></div>' +
      '<div class="form-2"><div class="field"><label for="s_price">Price (USD)</label><input id="s_price" type="number" min="0" step="0.01" value="' + esc(s.price) + '"></div>' +
      '<div class="field"><label for="s_bill">Billing</label><select id="s_bill"><option value="one_time"' + (s.billing === "one_time" ? " selected" : "") + '>One-time</option><option value="monthly"' + (s.billing === "monthly" ? " selected" : "") + ">Monthly</option></select></div></div>" +
      '<div class="field"><label for="s_cat">Category</label><select id="s_cat"><option value="">No category</option>' + state.cats.map(function (c) { return '<option value="' + c.id + '"' + (s.category_id === c.id ? " selected" : "") + ">" + esc(c.name) + "</option>"; }).join("") + '</select><div class="tools" style="margin:8px 0 0"><input id="s_newcat" placeholder="New category name" maxlength="80"><button type="button" class="btn btn-ghost btn-sm" id="s_addcat">Create category</button></div></div>' +
      '<div class="field"><label for="s_short">Short description (shown on the card)</label><textarea id="s_short" style="min-height:80px" maxlength="400">' + esc(s.short_description) + "</textarea></div>" +
      '<div class="field"><label for="s_desc">Full description</label><textarea id="s_desc" style="min-height:160px">' + esc(s.description) + "</textarea></div>" +
      '<div class="field"><label for="s_del">Deliverables (one per line)</label><textarea id="s_del" style="min-height:110px">' + esc((s.deliverables || []).join("\n")) + "</textarea></div>" +
      '<div class="field"><label for="s_req">What the customer must provide (one per line)</label><textarea id="s_req" style="min-height:90px">' + esc((s.requirements || []).join("\n")) + "</textarea></div>" +
      '<div class="field"><label for="s_cond">Special conditions (shown before checkout)</label><textarea id="s_cond" style="min-height:80px">' + esc(s.special_conditions || "") + "</textarea></div>" +
      '<label class="check"><input type="checkbox" id="s_ack"' + (s.requires_acknowledgment ? " checked" : "") + "><span>Customer must tick a box acknowledging the special conditions (use for premium theme services)</span></label>" +
      '<label class="check"><input type="checkbox" id="s_acc"' + (s.requires_store_access ? " checked" : "") + "><span>Needs Shopify store access (shows the store access step at checkout)</span></label>" +
      '<label class="check"><input type="checkbox" id="s_feat"' + (s.featured ? " checked" : "") + "><span>Featured on the home page</span></label>" +
      '<label class="check"><input type="checkbox" id="s_act"' + (s.active ? " checked" : "") + "><span>Active (visible and orderable)</span></label>" +
      '<div class="field"><label for="s_icon">Icon (used when there is no image)</label><select id="s_icon"><option value="">Automatic</option>' + ICON_NAMES.map(function (n) { return '<option value="' + n + '"' + (s.icon === n ? " selected" : "") + ">" + n + "</option>"; }).join("") + "</select></div>" +
      '<div class="field"><label for="s_img">Service image</label>' + (s.image_url ? '<img class="thumb-sm" style="width:120px;height:80px" alt="" src="' + esc(safeUrl(s.image_url)) + '"> <label class="check"><input type="checkbox" id="s_rmimg"><span>Remove current image</span></label>' : "") + '<input id="s_img" type="file" accept="image/png,image/jpeg,image/webp,image/gif"></div>' +
      '<p class="form-msg err" id="s_msg" role="alert"></p><div class="actions"><button class="btn btn-primary" type="submit" id="s_save">Save service</button>' + (isNew ? "" : '<button class="btn btn-danger" type="button" id="s_del_btn">Delete</button>') + "</div></form>");
    $("#s_addcat").onclick = async function () {
      var n = $("#s_newcat").value.trim(); if (!n) return;
      try {
        var c = await must(sb.from("service_categories").insert({ name: n, sort_order: (state.cats.length + 1) * 10 }).select().single());
        state.cats.push(c); var o = document.createElement("option"); o.value = c.id; o.textContent = c.name; $("#s_cat").appendChild(o); $("#s_cat").value = c.id; $("#s_newcat").value = ""; toast("Category created");
      } catch (e) { fail(e); }
    };
    $("#svcForm").onsubmit = async function (e) {
      e.preventDefault();
      var msg = $("#s_msg"), btn = $("#s_save"); msg.textContent = "";
      var title = $("#s_title").value.trim(), price = parseFloat($("#s_price").value);
      if (!title) { msg.textContent = "Enter a service name."; return; }
      if (!(price >= 0)) { msg.textContent = "Enter a valid price."; return; }
      if (!$("#s_short").value.trim()) { msg.textContent = "Enter a short description."; return; }
      busy(btn, true);
      try {
        var img = s.image_url || null;
        if ($("#s_rmimg") && $("#s_rmimg").checked) img = null;
        var f = $("#s_img").files[0];
        if (f) img = await uploadImage(f, "services");
        var slugBase = title.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 70) || "service";
        var row = {
          title: title, price: price, billing: $("#s_bill").value, category_id: $("#s_cat").value || null,
          short_description: $("#s_short").value.trim(), description: $("#s_desc").value.trim(),
          deliverables: lines($("#s_del").value), requirements: lines($("#s_req").value), special_conditions: $("#s_cond").value.trim() || null,
          requires_acknowledgment: $("#s_ack").checked, requires_store_access: $("#s_acc").checked, featured: $("#s_feat").checked, active: $("#s_act").checked,
          icon: $("#s_icon").value || null, image_url: img
        };
        if (isNew) {
          row.slug = slugBase + "-" + Math.random().toString(36).slice(2, 6);
          row.sort_order = ((list.length ? Math.max.apply(null, list.map(function (x) { return x.sort_order || 0; })) : 0) + 10);
          await must(sb.from("services").insert(row));
        } else { await must(sb.from("services").update(row).eq("id", s.id)); }
        toast("Service saved"); closeDrawer(); show("services");
      } catch (er) { msg.textContent = er.message || "Could not save."; busy(btn, false); }
    };
    if (!isNew) $("#s_del_btn").onclick = function () {
      var b = this;
      if (b.getAttribute("data-sure") !== "1") { b.setAttribute("data-sure", "1"); b.textContent = "Click again to confirm delete"; return; }
      busy(b, true);
      sb.from("services").delete().eq("id", s.id).then(function (r) {
        if (r.error) { $("#s_msg").textContent = /foreign key|violates/i.test(r.error.message) ? "This service has orders, so it cannot be deleted. Set it to inactive instead." : r.error.message; busy(b, false); return; }
        toast("Service deleted"); closeDrawer(); show("services");
      });
    };
  }

  /* ================= CUSTOMERS ================= */
  async function vCustomers(main) {
    var res = await Promise.all([must(sb.from("profiles").select("*").order("created_at", { ascending: false })), must(sb.from("orders").select("*").order("created_at", { ascending: false }))]);
    var profiles = res[0].filter(function (p) { return p.role !== "admin"; }), orders = res[1];
    main.innerHTML = title("Customers") + (profiles.length ? '<div class="table-wrap"><table><thead><tr><th>Name</th><th>Email</th><th>Orders</th><th>Paid total</th><th>Joined</th></tr></thead><tbody>' + profiles.map(function (p) {
      var mine = orders.filter(function (o) { return o.user_id === p.id; });
      var tot = mine.filter(function (o) { return o.payment_status === "paid"; }).reduce(function (a, o) { return a + Number(o.amount); }, 0);
      return '<tr class="click" tabindex="0" data-cust="' + esc(p.id) + '"><td>' + esc(p.full_name || "-") + "</td><td>" + esc(p.email) + "</td><td>" + mine.length + "</td><td>" + money(tot) + "</td><td>" + esc(fmtDate(p.created_at)) + "</td></tr>";
    }).join("") + "</tbody></table></div>" : '<div class="empty"><h3>No customers yet</h3><p>Customers appear here after they create an account.</p></div>');
    $$("tr[data-cust]", main).forEach(function (tr) {
      var open = function () {
        var id = tr.getAttribute("data-cust"), p = profiles.filter(function (x) { return x.id === id; })[0], mine = orders.filter(function (o) { return o.user_id === id; });
        var b = drawer(p.full_name || p.email, '<dl class="kv"><dt>Email</dt><dd>' + esc(p.email) + "</dd><dt>Joined</dt><dd>" + esc(fmtDate(p.created_at)) + '</dd></dl><h4 style="margin:20px 0 10px">Order history</h4>' + (mine.length ? orderTable(mine) : '<p class="muted">No orders.</p>'));
        bindRows(b);
      };
      tr.onclick = open; tr.onkeydown = function (e) { if (e.key === "Enter") open(); };
    });
  }

  /* ================= PORTFOLIO ================= */
  async function vPortfolio(main) {
    var list = await must(sb.from("portfolio_items").select("*").order("sort_order"));
    main.innerHTML = title("Portfolio", '<button class="btn btn-primary btn-sm" id="addPf">Add project</button>') +
      '<p class="muted" style="margin-bottom:16px">Only add real projects. Published items appear on the Portfolio page and the home page.</p>' +
      (list.length ? '<div class="table-wrap"><table><thead><tr><th></th><th>Project</th><th>Category</th><th>Status</th><th></th></tr></thead><tbody>' + list.map(function (p) {
        return "<tr><td>" + (p.image_url ? '<img class="thumb-sm" alt="" src="' + esc(safeUrl(p.image_url)) + '">' : "") + "</td><td><strong>" + esc(p.title) + "</strong></td><td>" + esc(p.category) + "</td><td>" + (p.published ? '<span class="badge ok">Published</span>' : '<span class="badge">Hidden</span>') + '</td><td><button class="btn btn-ghost btn-sm" data-pf="' + esc(p.id) + '">Edit</button></td></tr>';
      }).join("") + "</tbody></table></div>" : '<div class="empty"><h3>No portfolio projects yet</h3><p>Add your first real project.</p></div>');
    $("#addPf").onclick = function () { editPf(null, list); };
    $$("[data-pf]", main).forEach(function (b) { b.onclick = function () { editPf(list.filter(function (x) { return x.id === b.getAttribute("data-pf"); })[0], list); }; });
  }
  function editPf(p, list) {
    var isNew = !p; p = p || { title: "", category: PF_CATS[0], description: "", image_url: "", project_url: "", published: true };
    drawer(isNew ? "Add project" : "Edit project",
      '<form class="form" id="pfForm" novalidate><div class="field"><label for="p_title">Project title</label><input id="p_title" maxlength="200" value="' + esc(p.title) + '"></div>' +
      '<div class="field"><label for="p_cat">Category</label><select id="p_cat">' + PF_CATS.map(function (c) { return '<option' + (p.category === c ? " selected" : "") + ">" + esc(c) + "</option>"; }).join("") + "</select></div>" +
      '<div class="field"><label for="p_desc">Description</label><textarea id="p_desc">' + esc(p.description || "") + "</textarea></div>" +
      '<div class="field"><label for="p_url">Project link (optional)</label><input id="p_url" inputmode="url" placeholder="https://" value="' + esc(p.project_url || "") + '"></div>' +
      '<div class="field"><label for="p_img">Screenshot</label>' + (p.image_url ? '<img class="thumb-sm" style="width:140px;height:90px" alt="" src="' + esc(safeUrl(p.image_url)) + '">' : "") + '<input id="p_img" type="file" accept="image/png,image/jpeg,image/webp,image/gif"></div>' +
      '<label class="check"><input type="checkbox" id="p_pub"' + (p.published ? " checked" : "") + "><span>Published</span></label>" +
      '<p class="form-msg err" id="p_msg" role="alert"></p><div class="actions"><button class="btn btn-primary" type="submit" id="p_save">Save project</button>' + (isNew ? "" : '<button class="btn btn-danger" type="button" id="p_del">Delete</button>') + "</div></form>");
    $("#pfForm").onsubmit = async function (e) {
      e.preventDefault();
      var msg = $("#p_msg"), btn = $("#p_save"); msg.textContent = "";
      var t = $("#p_title").value.trim(); if (!t) { msg.textContent = "Enter a title."; return; }
      var link = $("#p_url").value.trim(); if (link && !safeUrl(link)) { msg.textContent = "The link must start with http:// or https://"; return; }
      busy(btn, true);
      try {
        var img = p.image_url || null, f = $("#p_img").files[0];
        if (f) img = await uploadImage(f, "portfolio");
        var row = { title: t, category: $("#p_cat").value, description: $("#p_desc").value.trim() || null, project_url: link || null, image_url: img, published: $("#p_pub").checked };
        if (isNew) { row.sort_order = (list.length + 1) * 10; await must(sb.from("portfolio_items").insert(row)); } else await must(sb.from("portfolio_items").update(row).eq("id", p.id));
        toast("Project saved"); closeDrawer(); show("portfolio");
      } catch (er) { msg.textContent = er.message || "Could not save."; busy(btn, false); }
    };
    if (!isNew) $("#p_del").onclick = async function () {
      var b = this;
      if (b.getAttribute("data-sure") !== "1") { b.setAttribute("data-sure", "1"); b.textContent = "Click again to confirm delete"; return; }
      try { await must(sb.from("portfolio_items").delete().eq("id", p.id)); toast("Deleted"); closeDrawer(); show("portfolio"); } catch (er) { fail(er); }
    };
  }

  /* ================= TESTIMONIALS ================= */
  async function vTestimonials(main) {
    var list = await must(sb.from("testimonials").select("*").order("sort_order"));
    main.innerHTML = title("Testimonials", '<button class="btn btn-primary btn-sm" id="addT">Add testimonial</button>') +
      '<p class="muted" style="margin-bottom:16px">Only add feedback from real customers, with their permission.</p>' +
      (list.length ? '<div class="table-wrap"><table><thead><tr><th>Author</th><th>Quote</th><th>Status</th><th></th></tr></thead><tbody>' + list.map(function (t) {
        return "<tr><td><strong>" + esc(t.author_name) + '</strong><br><span class="muted" style="font-size:.82rem">' + esc(t.author_role || "") + "</span></td><td>" + esc(t.quote.length > 90 ? t.quote.slice(0, 90) + "..." : t.quote) + "</td><td>" + (t.published ? '<span class="badge ok">Published</span>' : '<span class="badge">Hidden</span>') + '</td><td><button class="btn btn-ghost btn-sm" data-t="' + esc(t.id) + '">Edit</button></td></tr>';
      }).join("") + "</tbody></table></div>" : '<div class="empty"><h3>No testimonials yet</h3><p>The testimonials section stays hidden on the site until you publish one.</p></div>');
    $("#addT").onclick = function () { editT(null, list); };
    $$("[data-t]", main).forEach(function (b) { b.onclick = function () { editT(list.filter(function (x) { return x.id === b.getAttribute("data-t"); })[0], list); }; });
  }
  function editT(t, list) {
    var isNew = !t; t = t || { author_name: "", author_role: "", quote: "", published: true };
    drawer(isNew ? "Add testimonial" : "Edit testimonial",
      '<form class="form" id="tForm" novalidate><div class="field"><label for="t_name">Customer name</label><input id="t_name" maxlength="120" value="' + esc(t.author_name) + '"></div>' +
      '<div class="field"><label for="t_role">Role or business (optional)</label><input id="t_role" maxlength="160" value="' + esc(t.author_role || "") + '"></div>' +
      '<div class="field"><label for="t_quote">Their words</label><textarea id="t_quote" maxlength="1000">' + esc(t.quote) + "</textarea></div>" +
      '<label class="check"><input type="checkbox" id="t_pub"' + (t.published ? " checked" : "") + "><span>Published</span></label>" +
      '<p class="form-msg err" id="t_msg" role="alert"></p><div class="actions"><button class="btn btn-primary" type="submit" id="t_save">Save</button>' + (isNew ? "" : '<button class="btn btn-danger" type="button" id="t_del">Delete</button>') + "</div></form>");
    $("#tForm").onsubmit = async function (e) {
      e.preventDefault();
      var n = $("#t_name").value.trim(), q = $("#t_quote").value.trim(), btn = $("#t_save");
      if (!n || q.length < 5) { $("#t_msg").textContent = "Enter the customer's name and their words."; return; }
      busy(btn, true);
      try {
        var row = { author_name: n, author_role: $("#t_role").value.trim() || null, quote: q, published: $("#t_pub").checked };
        if (isNew) { row.sort_order = (list.length + 1) * 10; await must(sb.from("testimonials").insert(row)); } else await must(sb.from("testimonials").update(row).eq("id", t.id));
        toast("Saved"); closeDrawer(); show("testimonials");
      } catch (er) { $("#t_msg").textContent = er.message; busy(btn, false); }
    };
    if (!isNew) $("#t_del").onclick = async function () {
      var b = this;
      if (b.getAttribute("data-sure") !== "1") { b.setAttribute("data-sure", "1"); b.textContent = "Click again to confirm delete"; return; }
      try { await must(sb.from("testimonials").delete().eq("id", t.id)); toast("Deleted"); closeDrawer(); show("testimonials"); } catch (er) { fail(er); }
    };
  }

  /* ================= MESSAGES ================= */
  async function vMessages(main) {
    var list = await must(sb.from("contact_messages").select("*").order("created_at", { ascending: false }).limit(200));
    main.innerHTML = title("Contact messages") + (list.length ? '<div class="grid" style="gap:14px">' + list.map(function (m) {
      return '<article class="card"><div class="row-between"><div><strong>' + esc(m.subject) + '</strong><p class="muted" style="font-size:.85rem">' + esc(m.name) + " &middot; <a href=\"mailto:" + esc(m.email) + '">' + esc(m.email) + "</a> &middot; " + esc(fmtDate(m.created_at)) + "</p></div>" + (m.handled ? '<span class="badge ok">Handled</span>' : '<button class="btn btn-ghost btn-sm" data-h="' + esc(m.id) + '">Mark handled</button>') + '</div><p style="margin-top:10px;white-space:pre-wrap;overflow-wrap:anywhere;color:#e6edf8">' + esc(m.message) + "</p></article>";
    }).join("") + "</div>" : '<div class="empty"><h3>No messages yet</h3></div>');
    $$("[data-h]", main).forEach(function (b) { b.onclick = async function () { try { await must(sb.from("contact_messages").update({ handled: true }).eq("id", b.getAttribute("data-h"))); show("messages"); } catch (e) { fail(e); } }; });
  }

  init().catch(function (e) { console.error(e); gate("<h1>Something went wrong</h1><p class=\"muted\">" + esc(e.message) + "</p>"); });
})();
