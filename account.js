/* Olatech Design Expert: sign in, checkout, confirmation, client dashboard */
(function () {
  "use strict";
  var C = window.OLATECH || {};
  var page = document.body.getAttribute("data-page");
  var STAGES = [
    ["order_received", "Order Received"], ["awaiting_store_access", "Awaiting Store Access"], ["access_received", "Access Received"],
    ["in_progress", "In Progress"], ["under_review", "Under Review"], ["completed", "Completed"]
  ];
  window.STAGES = STAGES;
  function stageLabel(k) { var s = STAGES.filter(function (x) { return x[0] === k; })[0]; return s ? s[1] : k; }
  function payBadge(p) {
    var m = { paid: ["ok", "Paid"], pending: ["warn", "Payment pending"], failed: ["bad", "Payment failed"], expired: ["bad", "Payment expired"] }[p] || ["", p];
    return '<span class="badge ' + m[0] + '">' + esc(m[1]) + "</span>";
  }
  window.payBadge = payBadge; window.stageLabel = stageLabel;
  function stepper(cur, needsAccess) {
    var idx = 0;
    STAGES.forEach(function (s, i) { if (s[0] === cur) idx = i; });
    return '<ol class="stepper" aria-label="Project progress">' + STAGES.map(function (s, i) {
      return '<li class="' + (i < idx ? "done" : i === idx ? "current" : "") + '"' + (i === idx ? ' aria-current="step"' : "") + ">" + esc(s[1]) + "</li>";
    }).join("") + "</ol>";
  }
  window.stepperHtml = stepper;
  function busy(btn, on) { btn.disabled = on; btn.classList.toggle("is-busy", on); }
  function goBack() {
    var n = qs("next");
    return n && /^[a-z0-9\-]+\.html(\?[a-z0-9=&%_.\-]*)?$/i.test(n) ? n : "dashboard.html";
  }
  async function requireSession(nextUrl) {
    var s = await getSession();
    if (!s) { location.replace("login.html?next=" + encodeURIComponent(nextUrl)); return null; }
    return s;
  }

  /* ================= LOGIN ================= */
  function loginPage() {
    var mode = "in", f = $("#authForm"), msg = $("#authMsg"), btn = $("#authBtn");
    getSession().then(function (s) { if (s) location.replace(goBack()); });
    function setMode(m) {
      mode = m;
      $("#tabIn").setAttribute("aria-pressed", m === "in"); $("#tabUp").setAttribute("aria-pressed", m === "up");
      $("#nameField").hidden = m !== "up";
      $("#passField").hidden = m === "reset";
      $("#authTitle").textContent = m === "up" ? "Create your account" : m === "reset" ? "Reset password" : "Sign in";
      $("#authSub").textContent = m === "up" ? "Create an account to order and follow your project." : m === "reset" ? "We will email you a link to choose a new password." : "Access your orders and project updates.";
      btn.textContent = m === "up" ? "Create account" : m === "reset" ? "Send reset link" : "Sign in";
      $("#aPass").autocomplete = m === "up" ? "new-password" : "current-password";
      $("#forgotBtn").hidden = m !== "in";
      msg.textContent = ""; msg.className = "form-msg";
    }
    $("#tabIn").onclick = function () { setMode("in"); };
    $("#tabUp").onclick = function () { setMode("up"); };
    $("#forgotBtn").onclick = function () { setMode("reset"); };
    if (location.hash === "#signup") setMode("up");
    f.addEventListener("submit", async function (e) {
      e.preventDefault();
      msg.className = "form-msg"; msg.textContent = "";
      var email = $("#aEmail").value.trim(), pass = $("#aPass").value, name = $("#aName").value.trim();
      if (!/^\S+@\S+\.\S+$/.test(email)) { msg.className = "form-msg err"; msg.textContent = "Enter a valid email address."; return; }
      if (mode !== "reset" && pass.length < 8) { msg.className = "form-msg err"; msg.textContent = "Your password must be at least 8 characters."; return; }
      if (mode === "up" && name.length < 2) { msg.className = "form-msg err"; msg.textContent = "Enter your full name."; return; }
      busy(btn, true);
      try {
        if (mode === "in") {
          var r = await sb.auth.signInWithPassword({ email: email, password: pass });
          if (r.error) throw r.error;
          location.replace(goBack());
        } else if (mode === "up") {
          var r2 = await sb.auth.signUp({ email: email, password: pass, options: { data: { full_name: name }, emailRedirectTo: location.origin + location.pathname.replace(/[^/]*$/, "") + "login.html" } });
          if (r2.error) throw r2.error;
          if (r2.data.session) { location.replace(goBack()); }
          else { msg.className = "form-msg ok"; msg.textContent = "Account created. Check your email and click the confirmation link, then sign in."; setMode("in"); msg.className = "form-msg ok"; msg.textContent = "Account created. Check your email and click the confirmation link, then sign in."; }
        } else {
          var r3 = await sb.auth.resetPasswordForEmail(email, { redirectTo: location.origin + location.pathname.replace(/[^/]*$/, "") + "login.html#recovery" });
          if (r3.error) throw r3.error;
          msg.className = "form-msg ok"; msg.textContent = "If that email has an account, a reset link is on its way.";
        }
      } catch (err) {
        var t = String(err.message || err);
        if (/invalid login/i.test(t)) t = "Wrong email or password.";
        else if (/already registered|already been registered/i.test(t)) t = "This email already has an account. Sign in instead.";
        else if (/not confirmed/i.test(t)) t = "Please confirm your email first. Check your inbox for the link.";
        else if (/rate limit/i.test(t)) t = "Too many attempts. Please wait a few minutes and try again.";
        msg.className = "form-msg err"; msg.textContent = t;
      } finally { busy(btn, false); }
    });
    // password recovery link
    sb.auth.onAuthStateChange(function (ev) {
      if (ev === "PASSWORD_RECOVERY") {
        f.innerHTML = '<div class="field"><label for="np">New password</label><input id="np" type="password" minlength="8" autocomplete="new-password"></div><p class="form-msg" id="npMsg" role="status"></p><button class="btn btn-primary btn-block" id="npBtn" type="button">Save new password</button>';
        $("#authTitle").textContent = "Choose a new password";
        $("#npBtn").onclick = async function () {
          var v = $("#np").value, m = $("#npMsg");
          if (v.length < 8) { m.className = "form-msg err"; m.textContent = "Use at least 8 characters."; return; }
          var r = await sb.auth.updateUser({ password: v });
          if (r.error) { m.className = "form-msg err"; m.textContent = r.error.message; } else { location.replace("dashboard.html"); }
        };
      }
    });
  }

  /* ================= CHECKOUT ================= */
  async function checkoutPage() {
    var root = $("#checkoutRoot"), slug = qs("service");
    if (!slug) { root.innerHTML = '<div class="empty"><h3>No service selected</h3><p><a href="services.html">Choose a service</a> to start your order.</p></div>'; return; }
    var s = await requireSession("checkout.html?service=" + slug);
    if (!s) return;
    var svc, profile = await getProfile();
    try {
      var list = await loadServices();
      svc = list.filter(function (x) { return x.slug === slug; })[0];
    } catch (e) { root.innerHTML = errorBox(); return; }
    if (!svc) { root.innerHTML = '<div class="empty"><h3>This service is not available</h3><p><a href="services.html">See all services</a>.</p></div>'; return; }

    var step = 1, data = { name: (profile && profile.full_name) || "", email: (s.user && s.user.email) || "", business: "", store: "", country: "", desc: "", reqs: "", ack: false, method: "", code: "" };
    var monthly = svc.billing === "monthly";
    var needAccess = !!svc.requires_store_access;
    var steps = ["Review service", "Your details"].concat(needAccess ? ["Store access"] : []).concat(["Payment"]);
    var last = steps.length;

    function head() {
      return '<div class="wizard-steps">' + steps.map(function (t, i) {
        var n = i + 1; return '<div class="wz ' + (n === step ? "active" : n < step ? "done" : "") + '"><b>' + (n < step ? "&#10003;" : n) + "</b>" + esc(t) + "</div>";
      }).join("") + "</div>";
    }
    function summary() {
      return '<aside class="card sticky-card"><h3>Order summary</h3>' +
        '<div class="summary-row"><span>Service</span><strong>' + esc(svc.title) + "</strong></div>" +
        '<div class="summary-row"><span>Billing</span><strong>' + (monthly ? "Monthly (30 days)" : "One time") + "</strong></div>" +
        '<div class="summary-total"><span class="muted">Total today</span><span class="price" style="font-size:1.7rem">' + money(svc.price) + " <small>USD</small></span></div>" +
        (svc.requires_acknowledgment ? '<p class="muted" style="margin-top:12px;font-size:.85rem;color:var(--warn)">Premium theme cost is not included in this price.</p>' : "") + "</aside>";
    }
    function stepName() { return steps[step - 1]; }
    function render() {
      var body = "";
      var name = stepName();
      if (name === "Review service") {
        body = '<div class="card form"><h2 style="font-size:1.4rem">' + esc(svc.title) + "</h2><p class=\"muted\">" + esc(svc.description || svc.short_description) + "</p>" +
          (svc.deliverables && svc.deliverables.length ? "<h3 style=\"font-size:1.05rem;margin-top:8px\">What you get</h3><ul class=\"check-list\">" + svc.deliverables.map(function (d) { return "<li>" + esc(d) + "</li>"; }).join("") + "</ul>" : "") +
          (svc.requirements && svc.requirements.length ? "<h3 style=\"font-size:1.05rem;margin-top:8px\">What we need from you</h3><ul class=\"check-list\">" + svc.requirements.map(function (d) { return "<li>" + esc(d) + "</li>"; }).join("") + "</ul>" : "") +
          (svc.special_conditions ? '<div class="callout ' + (svc.requires_acknowledgment ? "bad" : "info") + '"><strong>Please note:</strong> ' + esc(svc.special_conditions) + "</div>" : "") +
          (svc.requires_acknowledgment ? '<label class="check"><input type="checkbox" id="ack"' + (data.ack ? " checked" : "") + '><span>I understand that the cost of the premium Shopify theme is <strong>not included</strong> in this price and that I must purchase the theme separately.</span></label>' : "") +
          '<p class="form-msg err" id="stepMsg" role="alert"></p><div class="actions"><button class="btn btn-primary" id="next">Continue</button><a class="btn btn-ghost" href="services.html">Back to services</a></div></div>';
      } else if (name === "Your details") {
        body = '<form class="card form" id="stepForm" novalidate><div class="form-2"><div class="field"><label for="f_name">Full name</label><input id="f_name" autocomplete="name" value="' + esc(data.name) + '" maxlength="200"></div>' +
          '<div class="field"><label for="f_email">Email</label><input id="f_email" type="email" autocomplete="email" value="' + esc(data.email) + '" maxlength="320"></div></div>' +
          '<div class="form-2"><div class="field"><label for="f_biz">Business name <span class="muted">(optional)</span></label><input id="f_biz" value="' + esc(data.business) + '" maxlength="200"></div>' +
          '<div class="field"><label for="f_country">Country</label><input id="f_country" autocomplete="country-name" value="' + esc(data.country) + '" maxlength="80"></div></div>' +
          '<div class="field"><label for="f_store">' + (needAccess ? "Shopify store URL" : "Website URL <span class=\"muted\">(optional)</span>") + '</label><input id="f_store" inputmode="url" placeholder="your-store.myshopify.com" value="' + esc(data.store) + '" maxlength="300"></div>' +
          '<div class="field"><label for="f_desc">Project description</label><textarea id="f_desc" maxlength="4000" placeholder="Tell us what you want us to do.">' + esc(data.desc) + "</textarea></div>" +
          '<div class="field"><label for="f_reqs">Specific requirements <span class="muted">(optional)</span></label><textarea id="f_reqs" maxlength="4000" placeholder="Anything we should know: products, colours, deadlines, examples.">' + esc(data.reqs) + "</textarea></div>" +
          '<p class="form-msg err" id="stepMsg" role="alert"></p><div class="actions"><button class="btn btn-primary" type="submit">Continue</button><button class="btn btn-ghost" type="button" id="back">Back</button></div></form>';
      } else if (name === "Store access") {
        body = '<form class="card form" id="stepForm" novalidate><div class="callout info"><strong>Your security comes first.</strong> We will <strong>never</strong> ask for your Shopify password, login details or two-factor codes. Do not send them to us.</div>' +
          '<p class="muted">Choose how you will give us access. You can complete this after payment, and your dashboard will show it as awaiting store access until we receive it.</p>' +
          '<label class="opt"><input type="radio" name="method" value="staff_invite"' + (data.method === "staff_invite" ? " checked" : "") + '><div><h4>Option A: Staff invitation</h4><p>Invite us as a staff member in your Shopify admin with only the permissions this service needs.</p><div class="copybox"><code>' + esc(C.EMAIL) + '</code><button type="button" class="btn btn-ghost btn-sm" data-copy="' + esc(C.EMAIL) + '">Copy email</button></div><ul><li>Shopify admin: Settings, Users</li><li>Add staff, enter the email above</li><li>Grant least permissions, then send the invite</li></ul></div></label>' +
          '<label class="opt"><input type="radio" name="method" value="collaborator_request"' + (data.method === "collaborator_request" ? " checked" : "") + '><div><h4>Option B: Collaborator request</h4><p>Send us your store URL (entered on the previous step) and your Shopify collaborator request code. You must approve the request when we send it.</p><div class="field" style="margin-top:10px"><label for="f_code">Collaborator request code</label><input id="f_code" value="' + esc(data.code) + '" maxlength="100" autocomplete="off"></div></div></label>' +
          '<p class="form-msg err" id="stepMsg" role="alert"></p><div class="actions"><button class="btn btn-primary" type="submit">Continue</button><button class="btn btn-ghost" type="button" id="back">Back</button></div></form>';
      } else {
        body = '<div class="card form"><h2 style="font-size:1.4rem">Review and pay</h2>' +
          '<div><div class="summary-row"><span>Service</span><strong>' + esc(svc.title) + "</strong></div>" +
          '<div class="summary-row"><span>Name</span><strong>' + esc(data.name) + "</strong></div>" +
          '<div class="summary-row"><span>Email</span><strong>' + esc(data.email) + "</strong></div>" +
          (data.store ? '<div class="summary-row"><span>Store / website</span><strong>' + esc(data.store) + "</strong></div>" : "") +
          (needAccess ? '<div class="summary-row"><span>Store access</span><strong>' + (data.method === "staff_invite" ? "Staff invitation" : "Collaborator request") + "</strong></div>" : "") +
          '<div class="summary-total"><span class="muted">Total</span><span class="price" style="font-size:1.7rem">' + money(svc.price) + " <small>USD</small></span></div></div>" +
          (monthly ? '<div class="callout info">This is a monthly service covering 30 days. You pay for one month now. It does not renew automatically.</div>' : "") +
          '<p class="muted" style="font-size:.9rem">You will be taken to our secure Bachs checkout to pay by card. Your order is marked as paid only after Bachs confirms the payment.</p>' +
          '<label class="check"><input type="checkbox" id="agree"><span>I agree to the <a href="terms.html" target="_blank" rel="noopener">Terms and Conditions</a> and <a href="privacy.html" target="_blank" rel="noopener">Privacy Policy</a>.</span></label>' +
          (qs("cancelled") ? '<div class="callout bad">Payment was cancelled. Nothing was charged. You can try again below.</div>' : "") +
          '<p class="form-msg err" id="stepMsg" role="alert"></p><div class="actions"><button class="btn btn-primary" id="pay">Pay ' + money(svc.price) + ' securely</button><button class="btn btn-ghost" type="button" id="back">Back</button></div></div>';
      }
      root.innerHTML = head() + '<div class="detail-grid">' + body + summary() + "</div>";
      wire();
      window.scrollTo({ top: 0, behavior: "smooth" });
    }
    function err(t) { var m = $("#stepMsg"); m.textContent = t; m.focus && 0; }
    function wire() {
      var name = stepName();
      var back = $("#back"); if (back) back.onclick = function () { step--; render(); };
      $$("[data-copy]").forEach(function (b) {
        b.onclick = function () {
          var t = b.getAttribute("data-copy");
          (navigator.clipboard ? navigator.clipboard.writeText(t) : Promise.reject()).then(function () { toast("Copied"); }, function () { toast("Select and copy the email manually", true); });
        };
      });
      if (name === "Review service") {
        $("#next").onclick = function () {
          var a = $("#ack");
          if (svc.requires_acknowledgment) { data.ack = a.checked; if (!a.checked) { err("Please confirm that you understand the premium theme cost is not included."); return; } }
          step++; render();
        };
      } else if (name === "Your details") {
        $("#stepForm").onsubmit = function (e) {
          e.preventDefault();
          data.name = $("#f_name").value.trim(); data.email = $("#f_email").value.trim(); data.business = $("#f_biz").value.trim();
          data.country = $("#f_country").value.trim(); data.store = $("#f_store").value.trim(); data.desc = $("#f_desc").value.trim(); data.reqs = $("#f_reqs").value.trim();
          if (data.name.length < 2) return err("Enter your full name.");
          if (!/^\S+@\S+\.\S+$/.test(data.email)) return err("Enter a valid email address.");
          if (!data.country) return err("Enter your country.");
          if (needAccess && !/\S+\.\S+/.test(data.store)) return err("Enter your Shopify store address, for example your-store.myshopify.com.");
          if (data.desc.length < 10) return err("Describe your project in a few words.");
          step++; render();
        };
      } else if (name === "Store access") {
        $("#stepForm").onsubmit = function (e) {
          e.preventDefault();
          var m = $("input[name=method]:checked"); data.method = m ? m.value : ""; data.code = $("#f_code").value.trim();
          if (!data.method) return err("Choose Option A or Option B.");
          if (data.method === "collaborator_request" && !data.code) return err("Enter your collaborator request code.");
          step++; render();
        };
      } else {
        $("#pay").onclick = async function () {
          if (!$("#agree").checked) return err("Please agree to the Terms and Privacy Policy to continue.");
          var b = $("#pay"); busy(b, true); $("#stepMsg").textContent = "";
          try {
            var res = await callFn("create-order", {
              service_id: svc.id, acknowledged: !!data.ack,
              customer: { full_name: data.name, email: data.email, business_name: data.business, store_url: data.store, country: data.country, project_description: data.desc, requirements: data.reqs },
              access: needAccess ? { method: data.method, collaborator_code: data.method === "collaborator_request" ? data.code : "" } : undefined,
              return_base: location.href.replace(/[?#].*$/, "").replace(/[^/]*$/, "")
            });
            if (!res || !/^https:\/\//.test(res.url || "")) throw new Error("Payment page could not be opened. Please try again.");
            location.href = res.url;
          } catch (e) {
            busy(b, false);
            if (e.status === 401) { location.replace("login.html?next=" + encodeURIComponent("checkout.html?service=" + slug)); return; }
            err(e.message);
          }
        };
      }
    }
    if (qs("cancelled")) step = last;
    render();
  }

  /* ================= CONFIRMATION ================= */
  async function confirmPage() {
    var root = $("#confirmRoot");
    var cid = qs("checkout_id"), on = qs("order") || "";
    if (!cid && !on) { root.innerHTML = '<div class="empty"><h3>No order to show</h3><p><a href="dashboard.html">Go to your dashboard</a>.</p></div>'; return; }
    var s = await requireSession("order-confirmation.html" + location.search);
    if (!s) return;
    var tries = 0;
    function show(o, finalState) {
      if (o.payment_status === "paid") {
        root.innerHTML = '<div class="center-box"><div class="result-icon ok">' + '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="m5 12 5 5 9-10"/></svg></div>' +
          "<h1>Payment confirmed</h1><p class=\"lead\">Thank you. We have received your order for <strong style=\"color:#fff\">" + esc(o.service_title) + "</strong>.</p></div>" +
          '<div class="card"><dl class="kv"><dt>Order number</dt><dd>' + esc(o.order_number) + "</dd><dt>Amount paid</dt><dd>" + money(o.amount) + " " + esc(o.currency) + "</dd><dt>Status</dt><dd>" + esc(stageLabel(o.project_status)) + "</dd></dl></div>" +
          (o.requires_store_access ? '<div class="callout info" style="margin-top:18px"><strong>Next step: give us store access.</strong> If you chose a staff invitation, invite <strong>' + esc(C.EMAIL) + "</strong> in your Shopify admin. If you chose a collaborator request, approve our request when it arrives. Never send passwords or two-factor codes.</div>" : '<div class="callout info" style="margin-top:18px">We will start work and post updates in your dashboard.</div>') +
          '<div class="actions" style="margin-top:22px;justify-content:center"><a class="btn btn-primary" href="dashboard.html">Go to my dashboard</a><a class="btn btn-ghost" href="services.html">Browse services</a></div>';
      } else if (finalState || o.payment_status === "failed" || o.payment_status === "expired") {
        var failed = o.payment_status !== "pending";
        root.innerHTML = '<div class="center-box"><div class="result-icon ' + (failed ? "bad" : "wait") + '"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><path d="' + (failed ? "M6 6l12 12M18 6 6 18" : "M12 7v5l3 2") + '"/></svg></div>' +
          "<h1>" + (failed ? "Payment not completed" : "We have not seen your payment yet") + "</h1><p class=\"lead\">" + (failed ? "Your payment did not go through and you were not charged for this order." : "Your bank may still be processing it. If you were charged, it will show here shortly.") + "</p>" +
          '<div class="actions" style="justify-content:center"><button class="btn btn-primary" id="recheck">Check again</button><a class="btn btn-ghost" href="dashboard.html">My dashboard</a></div><p class="muted">Order ' + esc(o.order_number) + "</p></div>";
        $("#recheck").onclick = function () { root.innerHTML = '<div class="center-box"><span class="spinner"></span></div>'; tries = 0; poll(); };
      }
    }
    async function poll() {
      try {
        var o = await callFn("verify-payment", cid ? { checkout_id: cid } : { order_number: on });
        if (o.payment_status === "pending" && tries < 6) { tries++; setTimeout(poll, 2500); return; }
        show(o, true);
      } catch (e) {
        root.innerHTML = '<div class="empty"><h3>We could not check your payment</h3><p>' + esc(e.message) + ' You can see your order in your <a href="dashboard.html">dashboard</a>, or email <a href="mailto:' + esc(C.EMAIL) + '">' + esc(C.EMAIL) + "</a>.</p></div>";
      }
    }
    poll();
  }

  /* ================= DASHBOARD ================= */
  async function dashboardPage() {
    var root = $("#dashRoot");
    var s = await requireSession("dashboard.html");
    if (!s) return;
    var profile = await getProfile();
    var openId = null;
    async function load() {
      var r = await sb.from("orders").select("*").order("created_at", { ascending: false });
      if (r.error) { root.innerHTML = errorBox(r.error.message); return; }
      var orders = r.data || [];
      var ids = orders.map(function (o) { return o.id; });
      var msgs = [];
      if (ids.length) { var m = await sb.from("order_messages").select("*").in("order_id", ids).order("created_at", { ascending: true }); msgs = m.data || []; }
      var top = '<div class="row-between" style="margin-bottom:22px"><p class="muted">Signed in as <strong style="color:#fff">' + esc(s.user.email) + "</strong></p>" +
        '<div class="actions">' + (profile && profile.role === "admin" ? '<a class="btn btn-ghost btn-sm" href="admin.html">Admin dashboard</a>' : "") + '<button class="btn btn-ghost btn-sm" id="refresh">Refresh</button><button class="btn btn-ghost btn-sm" id="signout">Sign out</button></div></div>';
      if (!orders.length) {
        root.innerHTML = top + '<div class="empty"><h3>No orders yet</h3><p>When you order a service, you can follow it here.</p><a class="btn btn-primary" href="services.html" style="margin-top:14px">Explore Our Services</a></div>';
      } else {
        root.innerHTML = top + '<div class="grid" style="gap:20px">' + orders.map(function (o) { return orderCard(o, msgs.filter(function (x) { return x.order_id === o.id; })); }).join("") + "</div>";
      }
      $("#signout").onclick = async function () { await sb.auth.signOut(); location.replace("index.html"); };
      $("#refresh").onclick = load;
      $$("[data-recheck]").forEach(function (b) {
        b.onclick = async function () {
          busy(b, true);
          try { await callFn("verify-payment", { order_number: b.getAttribute("data-recheck") }); await load(); toast("Order updated"); } catch (e) { toast(e.message, true); busy(b, false); }
        };
      });
      $$("[data-pay]").forEach(function (b) { b.onclick = function () { var u = b.getAttribute("data-pay"); if (/^https:\/\//.test(u)) location.href = u; }; });
      $$("form[data-reply]").forEach(function (f) {
        f.onsubmit = async function (e) {
          e.preventDefault();
          var ta = $("textarea", f), btn = $("button", f), text = ta.value.trim();
          if (!text) return;
          busy(btn, true);
          var ins = await sb.from("order_messages").insert({ order_id: f.getAttribute("data-reply"), author_id: s.user.id, author_role: "client", kind: f.getAttribute("data-kind") || "reply", body: text.slice(0, 4000) });
          if (ins.error) { toast("Could not send. Please try again.", true); busy(btn, false); return; }
          toast("Sent"); await load();
        };
      });
    }
    function orderCard(o, msgs) {
      var requested = msgs.some(function (m) { return m.kind === "request" && m.author_role === "admin"; });
      var canPay = o.payment_status === "pending" && /^https:\/\//.test(o.bachs_checkout_url || "");
      return '<article class="card order-card"><div class="order-head"><div><h3>' + esc(o.service_title) + '</h3><p class="muted">' + esc(o.order_number) + " &middot; " + esc(fmtDate(o.created_at)) + '</p></div><div style="text-align:right"><div class="price">' + money(o.amount) + "</div>" + payBadge(o.payment_status) + "</div></div>" +
        (o.payment_status === "paid" ? stepper(o.project_status, o.requires_store_access) : "") +
        (o.payment_status === "pending" ? '<div class="callout info">Payment has not been confirmed yet. If you already paid, press Check payment.</div><div class="actions"><button class="btn btn-ghost btn-sm" data-recheck="' + esc(o.order_number) + '">Check payment</button></div>' : "") +
        (o.payment_status === "paid" && o.project_status === "awaiting_store_access" && o.requires_store_access ? '<div class="callout info"><strong>We are waiting for store access.</strong> ' + (o.access_method === "collaborator_request" ? "Approve the collaborator request we send to your Shopify account, or message us if you have not received it." : "Invite <strong>" + esc(C.EMAIL) + "</strong> as staff in your Shopify admin with limited permissions.") + " Never send passwords or two-factor codes.</div>" : "") +
        '<details style="margin-top:8px"><summary style="cursor:pointer;color:var(--blue-hi)">Order details and messages' + (msgs.length ? " (" + msgs.length + ")" : "") + '</summary><dl class="kv" style="margin-top:14px"><dt>Name</dt><dd>' + esc(o.customer_name) + "</dd><dt>Email</dt><dd>" + esc(o.customer_email) + "</dd>" +
        (o.business_name ? "<dt>Business</dt><dd>" + esc(o.business_name) + "</dd>" : "") + (o.store_url ? "<dt>Store / website</dt><dd>" + esc(o.store_url) + "</dd>" : "") + "<dt>Country</dt><dd>" + esc(o.country) + "</dd>" +
        (o.access_method ? "<dt>Store access</dt><dd>" + (o.access_method === "staff_invite" ? "Staff invitation" : "Collaborator request") + "</dd>" : "") +
        "<dt>Project</dt><dd>" + esc(o.project_description) + "</dd>" + (o.requirements ? "<dt>Requirements</dt><dd>" + esc(o.requirements) + "</dd>" : "") + "</dl>" +
        '<h4 style="margin-top:18px">Updates and messages</h4><div class="thread">' + (msgs.length ? msgs.map(function (m) {
          return '<div class="msg ' + (m.author_role === "admin" ? "admin" : "") + '"><div class="meta"><strong>' + (m.author_role === "admin" ? "Olatech" : "You") + "</strong>" + (m.kind === "request" ? '<span class="badge warn">Information requested</span>' : "") + "<span>" + esc(fmtDate(m.created_at)) + "</span></div><p>" + esc(m.body) + "</p></div>";
        }).join("") : '<p class="muted">No messages yet.</p>') + "</div>" +
        '<form class="form" data-reply="' + esc(o.id) + '" data-kind="' + (requested ? "reply" : "reply") + '"><div class="field"><label for="r_' + esc(o.id) + '">' + (requested ? "Send the information we requested" : "Send us a message or extra information") + '</label><textarea id="r_' + esc(o.id) + '" maxlength="4000"></textarea></div><div class="actions"><button class="btn btn-primary btn-sm" type="submit">Send</button></div></form></details></article>';
    }
    await load();
  }

  if (!window.sb) { var r = $("#checkoutRoot,#confirmRoot,#dashRoot"); if (r) r.innerHTML = errorBox("The site could not connect. Please refresh the page."); return; }
  if (page === "login") loginPage();
  else if (page === "checkout") checkoutPage();
  else if (page === "order-confirmation") confirmPage();
  else if (page === "dashboard") dashboardPage();
})();
