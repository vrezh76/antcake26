// AntCake: загрузка меню из Google Таблицы (или prices.csv) и контакты.
// Обычно этот файл менять не нужно: цены правятся в таблице, контакты в config.js.
(function () {
  "use strict";
  var C = window.ANTCAKE || {};

  // ---------- Контакты ----------
  var waUrl = C.whatsapp ? "https://wa.me/" + C.whatsapp + "?text=" + encodeURIComponent(C.orderText || "") : "";
  document.querySelectorAll("[data-wa-link]").forEach(function (a) {
    if (waUrl) { a.href = waUrl; a.target = "_blank"; a.rel = "noopener"; }
    else { a.href = "tel:" + C.phone; a.textContent = "Позвонить"; }
  });
  if (!waUrl) document.querySelectorAll("[data-wa-item]").forEach(function (el) { el.hidden = true; });
  document.querySelectorAll("[data-phone-link]").forEach(function (a) {
    a.href = "tel:" + (C.phone || "");
    if (a.textContent.trim().charAt(0) === "+") a.textContent = C.phoneDisplay || C.phone;
  });
  if (C.telegram) {
    document.querySelectorAll("[data-tg-item]").forEach(function (el) { el.hidden = false; });
    document.querySelectorAll("[data-tg-link]").forEach(function (a) {
      a.href = "https://t.me/" + C.telegram; a.target = "_blank"; a.rel = "noopener";
    });
  }
  if (C.max) {
    document.querySelectorAll("[data-max-item]").forEach(function (el) { el.hidden = false; });
    document.querySelectorAll("[data-max-link]").forEach(function (a) {
      a.href = C.max; a.target = "_blank"; a.rel = "noopener";
      // Max не умеет подставлять текст по ссылке, поэтому копируем его в буфер обмена
      a.addEventListener("click", function () {
        var txt = C.orderText || "";
        if (!txt || !navigator.clipboard) return;
        navigator.clipboard.writeText(txt).then(function () {
          var n = document.getElementById("copy-note");
          if (n && a.closest(".order")) { n.hidden = false; setTimeout(function () { n.hidden = true; }, 8000); }
        }).catch(function () {});
      });
    });
  }
  document.querySelectorAll("[data-ig-link]").forEach(function (a) {
    if (C.instagram) { a.href = "https://instagram.com/" + C.instagram; a.textContent = "Instagram @" + C.instagram; }
  });
  document.querySelectorAll("[data-ig-works]").forEach(function (a) {
    if (C.instagram) a.href = "https://instagram.com/" + C.instagram; else a.hidden = true;
  });
  if (C.area) document.querySelectorAll("[data-area]").forEach(function (el) { el.textContent = C.area; });
  document.getElementById("year").textContent = new Date().getFullYear();

  // ---------- CSV ----------
  function parseCSV(text) {
    var rows = [], row = [], field = "", q = false;
    text = text.replace(/^﻿/, "");
    for (var i = 0; i < text.length; i++) {
      var c = text[i];
      if (q) {
        if (c === '"') { if (text[i + 1] === '"') { field += '"'; i++; } else q = false; }
        else field += c;
      } else if (c === '"') q = true;
      else if (c === ",") { row.push(field); field = ""; }
      else if (c === "\n" || c === "\r") {
        if (c === "\r" && text[i + 1] === "\n") i++;
        row.push(field); rows.push(row); row = []; field = "";
      } else field += c;
    }
    if (field !== "" || row.length) { row.push(field); rows.push(row); }
    return rows.filter(function (r) { return r.some(function (v) { return v.trim() !== ""; }); });
  }

  function toItems(rows) {
    var head = rows.shift().map(function (h) { return h.trim().toLowerCase(); });
    function col(name) { return head.indexOf(name); }
    var idx = {
      section: col("раздел"), name: col("название"), desc: col("описание"), price: col("цена"),
      from: col("от"), unit: col("единица"), note: col("примечание"), photo: col("фото"), show: col("показывать")
    };
    if (idx.section < 0 || idx.name < 0) throw new Error("В таблице нет столбцов «Раздел» и «Название»");
    return rows.map(function (r) {
      function g(k) { return idx[k] >= 0 && r[idx[k]] != null ? String(r[idx[k]]).trim() : ""; }
      return {
        section: g("section"), name: g("name"), desc: g("desc"),
        price: parseInt(g("price").replace(/[^\d]/g, ""), 10),
        from: /^(да|yes|\+|1|от)$/i.test(g("from")),
        unit: g("unit"), note: g("note"), photo: g("photo"),
        show: !/^(нет|no|0|-)$/i.test(g("show"))
      };
    }).filter(function (it) { return it.show && it.name && it.section; });
  }

  function load(url) {
    var sep = url.indexOf("?") >= 0 ? "&" : "?";
    return fetch(url + sep + "_=" + Date.now(), { cache: "no-store" }).then(function (r) {
      if (!r.ok) throw new Error("HTTP " + r.status);
      return r.text();
    }).then(function (t) {
      if (/^\s*</.test(t)) throw new Error("Это не CSV, проверьте ссылку на таблицу");
      var items = toItems(parseCSV(t));
      if (!items.length) throw new Error("В таблице нет позиций");
      return items;
    });
  }

  // ---------- Отрисовка ----------
  function rub(n) { return n.toLocaleString("ru-RU").replace(/ /g, " ") + " ₽"; }
  function el(tag, cls, text) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text != null) e.textContent = text;
    return e;
  }
  function slug(s, i) { return "s" + i + "-" + s.toLowerCase().replace(/[^a-zа-яё0-9]+/gi, "-").replace(/^-|-$/g, ""); }

  // Несколько фото у позиции: в столбце «Фото» через запятую. Первое — на обложке.
  var dialog = document.getElementById("photo");
  var gal = { list: [], i: 0, name: "" };
  function showPhoto() {
    var img = document.getElementById("photo-img");
    img.src = gal.list[gal.i]; img.alt = gal.name;
    document.getElementById("photo-cap").textContent =
      gal.name + (gal.list.length > 1 ? "  ·  " + (gal.i + 1) + " из " + gal.list.length : "");
    dialog.classList.toggle("multi", gal.list.length > 1);
  }
  function step(d) { if (gal.list.length < 2) return; gal.i = (gal.i + d + gal.list.length) % gal.list.length; showPhoto(); }
  function openPhoto(list, name) {
    gal = { list: list, i: 0, name: name }; showPhoto();
    if (dialog.showModal) dialog.showModal(); else window.open(list[0], "_blank");
  }
  dialog.addEventListener("click", function (e) { if (e.target === dialog) dialog.close(); });
  document.getElementById("photo-prev").addEventListener("click", function () { step(-1); });
  document.getElementById("photo-next").addEventListener("click", function () { step(1); });
  dialog.addEventListener("keydown", function (e) {
    if (e.key === "ArrowLeft") step(-1); if (e.key === "ArrowRight") step(1);
  });
  var x0 = null;
  dialog.addEventListener("touchstart", function (e) { x0 = e.touches[0].clientX; }, { passive: true });
  dialog.addEventListener("touchend", function (e) {
    if (x0 === null) return; var dx = e.changedTouches[0].clientX - x0; x0 = null;
    if (Math.abs(dx) > 40) step(dx < 0 ? 1 : -1);
  });

  function render(items) {
    var list = document.getElementById("menu-list");
    var tabs = document.getElementById("tabs");
    list.textContent = ""; tabs.textContent = "";

    var order = [], groups = {};
    items.forEach(function (it) {
      if (!groups[it.section]) { groups[it.section] = []; order.push(it.section); }
      groups[it.section].push(it);
    });

    order.forEach(function (name, i) {
      var id = slug(name, i);
      var tab = el("a", "tab", name); tab.href = "#" + id; tab.dataset.target = id;
      tabs.appendChild(tab);

      var sec = el("section", "menu-section"); sec.id = id;
      sec.appendChild(el("h3", null, name));

      var rackPics = (C.sectionRacks || {})[name];
      if (rackPics && rackPics.length) {
        var rack = el("div", "rack section-rack"); rack.setAttribute("aria-hidden", "true");
        rackPics.slice(0, 3).forEach(function (src, k) {
          var im = el("img", "rack-img r" + (k + 1)); im.src = src; im.alt = ""; im.loading = "lazy";
          rack.appendChild(im);
        });
        sec.appendChild(rack);
      }

      var perKg = groups[name].filter(function (it) { return it.price && /кг/i.test(it.unit); });
      if (perKg.length >= 3) {
        sec.appendChild(el("p", "section-hint", "Цена за 1 кг. Вес и итоговую сумму назову, когда обсудим оформление."));
        var skip = C.calcExclude || [];
        sec.appendChild(calc(perKg.filter(function (it) { return skip.indexOf(it.name) < 0; })));
      }

      groups[name].forEach(function (it) {
        var row = el("article", "item");
        var ph;
        var photos = (it.photo || "").split(/\s*[,;\n]\s*/).filter(Boolean);
        if (photos.length) {
          ph = el("button", "item-photo"); ph.type = "button";
          ph.setAttribute("aria-label", "Фото: " + it.name + (photos.length > 1 ? ", " + photos.length + " шт." : ""));
          var img = el("img"); img.src = photos[0]; img.alt = ""; img.loading = "lazy";
          img.onerror = function () { ph.classList.add("empty"); img.remove(); ph.disabled = true; };
          ph.appendChild(img);
          if (photos.length > 1) ph.appendChild(el("span", "item-photo-count", "+" + (photos.length - 1)));
          row.classList.add("has-photo");
          row.addEventListener("click", function () { if (!ph.disabled) openPhoto(photos, it.name); });
        } else {
          ph = el("div", "item-photo empty"); ph.setAttribute("aria-hidden", "true");
        }
        row.appendChild(ph);
        var nm = el("h4", "item-name", it.name);
        if (photos.length) {
          nm.classList.add("has-photo"); nm.tabIndex = 0; nm.setAttribute("role", "button");
          nm.addEventListener("keydown", function (e) { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); nm.click(); } });
        }
        row.appendChild(nm);

        var price = el("div", "item-price");
        if (it.price) {
          price.appendChild(el("b", null, (it.from ? "от " : "") + rub(it.price)));
          if (it.unit) price.appendChild(el("small", null, it.unit));
        } else {
          price.appendChild(el("span", "price-ask", "цена по запросу"));
        }
        row.appendChild(price);

        if (it.desc || it.note) {
          var d = el("p", "item-desc", it.desc || "");
          if (it.note) { if (it.desc) d.appendChild(document.createElement("br")); d.appendChild(el("span", "item-note", it.note)); }
          row.appendChild(d);
        }
        sec.appendChild(row);
      });
      list.appendChild(sec);
    });

    watchTabs();
  }

  // Подсказка: сколько весит торт на N гостей и сколько примерно стоит
  function calc(perKg) {
    var g = Number(C.gramsPerGuest) || 200;
    var prices = perKg.map(function (it) { return it.price; });
    var min = Math.min.apply(null, prices), max = Math.max.apply(null, prices);
    var box = el("div", "calc");
    var lab = el("label", null, "Гостей:"); lab.htmlFor = "guests";
    var inp = el("input"); inp.id = "guests"; inp.type = "number"; inp.min = "1"; inp.max = "200"; inp.value = "10"; inp.inputMode = "numeric";
    var out = el("output"); out.htmlFor = "guests";
    function upd() {
      var n = Math.max(1, Math.min(200, parseInt(inp.value, 10) || 0));
      var kg = Math.max(1, Math.round(n * g / 100) / 10);
      out.textContent = "";
      out.appendChild(document.createTextNode("примерно " + String(kg).replace(".", ",") + " кг, это "));
      var b = el("b", null, min === max ? rub(Math.round(kg * min / 50) * 50) : rub(Math.round(kg * min / 50) * 50) + " – " + rub(Math.round(kg * max / 50) * 50));
      out.appendChild(b);
      out.appendChild(document.createTextNode(" без учёта оформления"));
    }
    inp.addEventListener("input", upd); upd();
    box.appendChild(lab); box.appendChild(inp); box.appendChild(out);
    return box;
  }

  function watchTabs() {
    if (!("IntersectionObserver" in window)) return;
    var tabs = Array.prototype.slice.call(document.querySelectorAll(".tab"));
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (e) {
        if (!e.isIntersecting) return;
        tabs.forEach(function (t) {
          var on = t.dataset.target === e.target.id;
          t.setAttribute("aria-current", on ? "true" : "false");
        });
      });
    }, { rootMargin: "-45% 0px -50% 0px" });
    document.querySelectorAll(".menu-section").forEach(function (s) { io.observe(s); });
  }

  function fail(err) {
    var list = document.getElementById("menu-list");
    list.textContent = "";
    var p = el("p", "menu-error", "Меню сейчас не загрузилось. Цены можно уточнить по телефону " + (C.phoneDisplay || C.phone) + ".");
    list.appendChild(p);
    if (window.console) console.error("AntCake: меню не загрузилось:", err);
  }

  var primary = C.sheetCsvUrl ? load(C.sheetCsvUrl) : Promise.reject(new Error("нет ссылки на таблицу"));
  primary.catch(function (err) {
    if (C.sheetCsvUrl && window.console) console.warn("AntCake: таблица недоступна, беру prices.csv:", err);
    return load("prices.csv");
  }).then(render).catch(fail);
})();
