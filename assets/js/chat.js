/* =========================================================
   Vet On Care: chat bubble
   - With CLINIC.chatServer set (config.js): talks to the AI assistant
     (POST {chatServer}/chat), which also handles emergencies and bookings.
   - Without it: answers hours / services / emergency instantly from
     config.js and hands everything else to WhatsApp, message pre-filled.
   Replaces the plain WhatsApp button, which stays as the no-JS fallback.
   ========================================================= */
(function () {
  "use strict";

  var C = window.CLINIC || {};
  var SERVER = (C.chatServer || "").replace(/\/+$/, "");
  var ONLINE = !!SERVER;
  var PHONE = C.phoneDisplay || "";
  var TEL = C.phoneDial ? "tel:" + C.phoneDial : null;
  var KEY = "voc_chat_v1";

  function wa(text) {
    return "https://wa.me/" + (C.whatsapp || "") + (text ? "?text=" + encodeURIComponent(text) : "");
  }

  /* ---------- State (kept in this browser only) ---------- */
  function newId() {
    return (window.crypto && crypto.randomUUID) ? crypto.randomUUID()
      : "s-" + Date.now().toString(36) + Math.random().toString(36).slice(2, 10);
  }
  var state;
  try { state = JSON.parse(localStorage.getItem(KEY)); } catch (e) { state = null; }
  if (!state || !state.sid || !Array.isArray(state.msgs)) state = { sid: newId(), msgs: [] };
  function save() {
    state.msgs = state.msgs.slice(-40);
    try { localStorage.setItem(KEY, JSON.stringify(state)); } catch (e) { /* private mode */ }
  }

  /* ---------- Build the widget ---------- */
  function icon(id) { return '<svg class="icon" aria-hidden="true"><use href="#' + id + '"/></svg>'; }

  var root = document.createElement("div");
  root.className = "chat";
  root.innerHTML =
    '<section class="chat-panel" id="chat-panel" role="dialog" aria-labelledby="chat-title">' +
      '<header class="chat-head">' +
        '<img src="assets/img/logo.png" alt="" width="40" height="40" />' +
        '<div class="chat-head-text">' +
          '<p class="chat-title" id="chat-title">Vet On Care</p>' +
          '<p class="chat-status"><span class="chat-dot" aria-hidden="true"></span>' +
            (ONLINE ? "Online assistant · replies in seconds" : "We reply on WhatsApp") + '</p>' +
        '</div>' +
        '<button class="chat-close" type="button" aria-label="Close chat">' + icon("i-x") + '</button>' +
      '</header>' +
      '<p class="chat-emergency">' + icon("i-activity") +
        '<span>Emergency? <a href="' + (TEL || "#") + '">Call ' + esc(PHONE) + ' now</a></span></p>' +
      '<div class="chat-log" role="log" aria-live="polite" aria-relevant="additions"></div>' +
      '<div class="chat-chips" role="group" aria-label="Quick questions">' +
        '<button type="button" data-chip="book">Book a visit</button>' +
        '<button type="button" data-chip="hours">Opening hours</button>' +
        '<button type="button" data-chip="services">Services</button>' +
        '<button type="button" data-chip="emergency">My pet is unwell</button>' +
      '</div>' +
      '<form class="chat-form">' +
        '<label class="sr-only" for="chat-input">Your message</label>' +
        '<textarea id="chat-input" rows="1" maxlength="1000" placeholder="Type your message…" autocomplete="off"></textarea>' +
        '<button class="chat-send" type="submit" aria-label="Send">' + icon("i-arrow") + '</button>' +
      '</form>' +
      '<a class="chat-wa" href="' + wa() + '" target="_blank" rel="noopener">' + icon("i-message") + 'Prefer WhatsApp? Chat with us there</a>' +
    '</section>' +
    '<button class="chat-fab" type="button" aria-expanded="false" aria-controls="chat-panel">' +
      icon("i-message") + '<span>Chat with us</span></button>';

  var old = document.querySelector(".wa-float");
  if (old) old.remove();
  document.body.appendChild(root);

  var panel = root.querySelector(".chat-panel");
  var fab = root.querySelector(".chat-fab");
  var log = root.querySelector(".chat-log");
  var form = root.querySelector(".chat-form");
  var input = root.querySelector("#chat-input");
  var sendBtn = root.querySelector(".chat-send");

  function esc(s) {
    return String(s).replace(/[&<>"]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]; });
  }

  /* ---------- Messages ---------- */
  function draw(m) {
    var d = document.createElement("div");
    d.className = "chat-msg chat-" + m.role;
    var p = document.createElement("p");
    p.textContent = m.text;
    d.appendChild(p);
    if (m.action && m.action.href) {
      var a = document.createElement("a");
      a.className = "chat-action";
      a.href = m.action.href;
      a.textContent = m.action.label;
      if (/^https?:/.test(m.action.href)) { a.target = "_blank"; a.rel = "noopener"; }
      if (m.action.href.charAt(0) === "#") a.addEventListener("click", function () { setOpen(false, true); });
      d.appendChild(a);
    }
    log.appendChild(d);
    log.scrollTop = log.scrollHeight;
  }
  function add(role, text, action) {
    var m = { role: role, text: text, action: action || null };
    state.msgs.push(m); save(); draw(m);
  }
  function greet() {
    draw({ role: "bot", text: "Hi! 👋 I'm the Vet On Care assistant. Ask about our services, opening hours or booking a visit. Boleh tanya dalam Bahasa Melayu juga." });
  }
  greet();
  state.msgs.forEach(draw);

  /* ---------- Local answers (always accurate: they come from config.js) ---------- */
  function hoursText() {
    if (!Array.isArray(C.hours)) return "Please call us for our opening hours.";
    return "Our opening hours:\n" + C.hours.map(function (h) { return h.label + ": " + h.time; }).join("\n") +
      (C.hoursNote ? "\n\n" + C.hoursNote : "");
  }
  function emergencyReply() {
    add("bot", "If your pet may be in danger (trouble breathing, collapse, seizures, heavy bleeding, " +
      "poisoning, can't pee), please CALL us now so the team can get ready, and bring your pet straight in. " +
      "Don't give human medicine.\n\nJika kecemasan, sila telefon kami sekarang dan bawa haiwan anda terus ke klinik.",
      TEL ? { label: "Call " + PHONE, href: TEL } : null);
  }

  // Offline mode only: the AI server runs its own, fuller emergency check.
  var URGENT = /tak bernafas|susah nafas|sesak nafas|not breathing|can'?t breathe|pengsan|collapse|unconscious|sawan|kejang|seizure|banyak darah|bleeding|langgar|hit by|accident|racun|poison|ubat tikus|chocolate|coklat|tak boleh kencing|can'?t pee|cannot pee|bersalin|emergency|kecemasan/i;

  /* ---------- Sending ---------- */
  var busy = false;
  function setBusy(on) {
    busy = on; sendBtn.disabled = on;
    var t = log.querySelector(".chat-typing");
    if (on && !t) {
      t = document.createElement("div");
      t.className = "chat-msg chat-bot chat-typing";
      t.setAttribute("aria-label", "Typing");
      t.innerHTML = "<span></span><span></span><span></span>";
      log.appendChild(t); log.scrollTop = log.scrollHeight;
    } else if (!on && t) t.remove();
  }

  function send(text) {
    text = String(text || "").trim().slice(0, 1000);
    if (!text || busy) return;
    add("user", text);

    if (!ONLINE) {
      if (URGENT.test(text)) { emergencyReply(); return; }
      add("bot", "Thanks! Tap below to send this to our team on WhatsApp, and we'll reply as soon as we can.",
        { label: "Send on WhatsApp", href: wa(text) });
      return;
    }

    setBusy(true);
    fetch(SERVER + "/chat", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ session_id: state.sid, text: text })
    })
      .then(function (r) { if (!r.ok) throw new Error(String(r.status)); return r.json(); })
      .then(function (d) {
        setBusy(false);
        add("bot", d.reply || "Thanks! Our team has your message and will reply soon. 🙏");
      })
      .catch(function () {
        setBusy(false);
        add("bot", "Sorry, I couldn't connect just now. Please try again, or send your message on WhatsApp.",
          { label: "Send on WhatsApp", href: wa(text) });
      });
  }

  form.addEventListener("submit", function (e) {
    e.preventDefault();
    if (busy || !input.value.trim()) return;   // keep the text while a reply is on its way
    var v = input.value; input.value = ""; grow(); send(v);
  });
  input.addEventListener("keydown", function (e) {
    if (e.key === "Enter" && !e.shiftKey && !e.isComposing) { e.preventDefault(); form.requestSubmit(); }
  });
  function grow() { input.style.height = ""; input.style.height = Math.min(input.scrollHeight, 120) + "px"; }
  input.addEventListener("input", grow);

  root.querySelector(".chat-chips").addEventListener("click", function (e) {
    var b = e.target.closest("button[data-chip]");
    if (!b || busy) return;
    var chip = b.getAttribute("data-chip");
    if (chip === "emergency") { add("user", b.textContent); emergencyReply(); return; }
    if (chip === "hours") { add("user", b.textContent); add("bot", hoursText()); return; }
    if (ONLINE) {
      send(chip === "book" ? "I'd like to book an appointment for my pet." : "What services do you offer?");
      return;
    }
    add("user", b.textContent);
    if (chip === "book") {
      add("bot", "You can request a visit with the booking form on this page. It sends your details to us on WhatsApp, and we'll confirm a time.",
        { label: "Open the booking form", href: "#book" });
    } else {
      add("bot", "We offer check-ups, vaccinations, surgery (including spay and neuter), dental care, lab tests, X-ray and ultrasound, inpatient care and microchipping, for dogs, cats, rabbits and small pets.",
        { label: "See all services", href: "#services" });
    }
  });

  /* ---------- Open / close ---------- */
  var fine = window.matchMedia("(pointer: fine)");
  function setOpen(open, keepFocus) {
    root.classList.toggle("is-open", open);
    fab.setAttribute("aria-expanded", String(open));
    fab.setAttribute("aria-label", open ? "Close chat" : "Open chat");
    document.documentElement.classList.toggle("chat-open", open);
    if (open) {
      log.scrollTop = log.scrollHeight;
      (fine.matches ? input : panel.querySelector(".chat-close")).focus({ preventScroll: true });
    } else if (!keepFocus) {
      fab.focus({ preventScroll: true });
    }
  }
  fab.addEventListener("click", function () { setOpen(!root.classList.contains("is-open")); });
  root.querySelector(".chat-close").addEventListener("click", function () { setOpen(false); });
  document.addEventListener("keydown", function (e) {
    if (e.key === "Escape" && root.classList.contains("is-open")) setOpen(false);
  });
})();
