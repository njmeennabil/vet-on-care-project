(function () {
  "use strict";

  var C = window.CLINIC || {};
  var doc = document.documentElement;
  doc.classList.add("js");

  /* ---------- Fill clinic details from config.js ---------- */
  var links = {
    tel: C.phoneDial ? "tel:" + C.phoneDial : null,
    mailto: C.email ? "mailto:" + C.email : null,
    whatsapp: C.whatsapp ? "https://wa.me/" + C.whatsapp : null,
    maps: C.mapQuery ? "https://www.google.com/maps/search/?api=1&query=" + encodeURIComponent(C.mapQuery) : null
  };

  document.querySelectorAll("[data-cfg]").forEach(function (el) {
    var v = C[el.getAttribute("data-cfg")];
    if (typeof v === "string") el.textContent = v;
  });
  document.querySelectorAll("[data-cfg-href]").forEach(function (el) {
    var v = links[el.getAttribute("data-cfg-href")];
    if (v) el.setAttribute("href", v);
  });

  var tbody = document.querySelector("#hours-table tbody");
  if (tbody && Array.isArray(C.hours)) {
    var today = new Date().getDay();
    C.hours.forEach(function (h) {
      var tr = document.createElement("tr");
      if (h.day === today) { tr.className = "is-today"; tr.setAttribute("aria-current", "date"); }
      var th = document.createElement("th"); th.scope = "row"; th.textContent = h.label + (h.day === today ? " (today)" : "");
      var td = document.createElement("td"); td.textContent = h.time;
      tr.appendChild(th); tr.appendChild(td); tbody.appendChild(tr);
    });
  }

  var map = document.getElementById("map-frame");
  if (map && C.mapQuery) map.src = "https://www.google.com/maps?q=" + encodeURIComponent(C.mapQuery) + "&output=embed";

  var year = document.getElementById("year");
  if (year) year.textContent = new Date().getFullYear();

  /* ---------- Header shadow on scroll ---------- */
  var header = document.querySelector(".site-header");
  var onScroll = function () { header.classList.toggle("is-scrolled", window.scrollY > 8); };
  window.addEventListener("scroll", onScroll, { passive: true });
  onScroll();

  /* ---------- Mobile nav ---------- */
  var toggle = document.querySelector(".nav-toggle");
  var nav = document.getElementById("main-nav");
  function setNav(open) {
    toggle.setAttribute("aria-expanded", String(open));
    toggle.setAttribute("aria-label", open ? "Close menu" : "Open menu");
    nav.classList.toggle("is-open", open);
  }
  toggle.addEventListener("click", function () { setNav(toggle.getAttribute("aria-expanded") !== "true"); });
  nav.addEventListener("click", function (e) { if (e.target.closest("a")) setNav(false); });
  document.addEventListener("keydown", function (e) {
    if (e.key === "Escape" && nav.classList.contains("is-open")) { setNav(false); toggle.focus(); }
  });
  window.matchMedia("(min-width: 901px)").addEventListener("change", function (m) { if (m.matches) setNav(false); });

  /* ---------- Scroll reveal ----------
     Purpose: orientation as sections arrive. Plays once per element,
     small stagger only within a group, and none for reduced motion. */
  var reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  var items = document.querySelectorAll(".reveal");
  if (reduce || !("IntersectionObserver" in window)) {
    items.forEach(function (el) { el.classList.add("is-visible"); });
  } else {
    // Stagger siblings that share a parent: 60ms steps, capped so long grids don't drag.
    var groups = new Map();
    items.forEach(function (el) {
      var p = el.parentElement, i = groups.get(p) || 0;
      el.style.setProperty("--reveal-delay", Math.min(i, 4) * 60 + "ms");
      groups.set(p, i + 1);
    });
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        if (entry.isIntersecting) { entry.target.classList.add("is-visible"); io.unobserve(entry.target); }
      });
    }, { rootMargin: "0px 0px -8% 0px", threshold: 0.12 });
    items.forEach(function (el) { io.observe(el); });
  }

  /* ---------- Booking form → WhatsApp ---------- */
  var form = document.getElementById("book-form");
  var dateInput = document.getElementById("f-date");
  if (dateInput) dateInput.min = new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 10);

  function check(input, errId) {
    var ok = input.value.trim().length > 1;
    input.setAttribute("aria-invalid", String(!ok));
    var err = document.getElementById(errId);
    err.hidden = ok;
    if (!ok) input.setAttribute("aria-describedby", errId); else input.removeAttribute("aria-describedby");
    return ok;
  }

  if (form) {
    form.addEventListener("submit", function (e) {
      e.preventDefault();
      var name = form.elements.name, phone = form.elements.phone;
      var okName = check(name, "f-name-err"), okPhone = check(phone, "f-phone-err");
      if (!okName || !okPhone) { (okName ? phone : name).focus(); return; }

      var f = form.elements;
      var lines = [
        "Hello " + (C.name || "Vet On Care") + ", I'd like to book an appointment.",
        "",
        "Name: " + f.name.value.trim(),
        "Phone: " + f.phone.value.trim(),
        "Pet: " + (f.pet.value.trim() || "-") + " (" + f.species.value + ")",
        "Reason: " + f.service.value,
        "Preferred date: " + (f.date.value || "Flexible")
      ];
      if (f.notes.value.trim()) lines.push("Notes: " + f.notes.value.trim());

      var url = "https://wa.me/" + (C.whatsapp || "") + "?text=" + encodeURIComponent(lines.join("\n"));
      window.open(url, "_blank", "noopener");
    });
    ["name", "phone"].forEach(function (n) {
      form.elements[n].addEventListener("input", function () {
        if (this.getAttribute("aria-invalid") === "true") check(this, "f-" + n + "-err");
      });
    });
  }
})();
