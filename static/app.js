"use strict";

const STORAGE_KEY = "hamroh-html-js-v1";
const WEEKDAYS = ["Yakshanba", "Dushanba", "Seshanba", "Chorshanba", "Payshanba", "Juma", "Shanba"];
const MONTHS = ["yanvar", "fevral", "mart", "aprel", "may", "iyun", "iyul", "avgust", "sentabr", "oktabr", "noyabr", "dekabr"];
const seedState = createSeedState();
let state = loadState();
let page = location.hash.slice(1) || "home";
let notice = null;
let pendingLoginUserId = null;

function createSeedState() {
  const now = new Date();
  const at = (days, hour, minute) => {
    const date = new Date(now);
    date.setDate(date.getDate() + days);
    date.setHours(hour, minute, 0, 0);
    if (date <= now) date.setDate(date.getDate() + 1);
    return date.toISOString();
  };
  const routes = [
    ["Chirchiq", 1, 9, 0, 45000], ["Angren", 1, 10, 30, 60000],
    ["Nurafshon", 2, 9, 30, 35000], ["Yangiyo‘l", 2, 11, 0, 30000],
    ["Chinoz", 3, 8, 30, 40000], ["Olmaliq", 3, 10, 0, 55000],
    ["Bekobod", 4, 9, 0, 65000], ["Parkent", 4, 10, 30, 50000]
  ];
  return {
    users: [
      { id: "dispatcher", name: "Dispetcher", role: "dispetcher", gender: "erkak", blocked: false, demo: true },
      { id: "driver", name: "Namuna haydovchisi", role: "haydovchi", gender: "erkak", blocked: false, demo: true },
      { id: "passenger", name: "Malika", role: "yolovchi", gender: "ayol", blocked: false, demo: true }
    ],
    vehicles: [{ id: "car-demo", ownerId: "driver", brand: "Chevrolet", model: "Cobalt", plate: "DEMO-001", color: "Oq" }],
    trips: routes.map(([to, days, hour, minute, price], index) => ({
      id: `trip-${index + 1}`, driverId: "driver", vehicleId: "car-demo",
      from: "Toshkent", to, departure: at(days, hour, minute), seats: 3,
      remaining: 3, price, womenOnly: false, status: "ochiq", sample: true
    })),
    bookings: [], templates: [], ratings: [], complaints: [], activeUserId: null
  };
}

function loadState() {
  const saved = localStorage.getItem(STORAGE_KEY);
  if (!saved) return structuredClone(seedState);
  const parsed = JSON.parse(saved);
  if (!parsed || !Array.isArray(parsed.users) || !Array.isArray(parsed.trips)) {
    throw new Error("Brauzerda saqlangan Hamroh ma’lumotlari noto‘g‘ri formatda.");
  }
  for (const user of parsed.users) {
    if (!user.passwordHash || !user.pinHash) {
      user.demo = true;
      delete user.password;
      delete user.passwordHash;
      delete user.passwordSalt;
      delete user.pinHash;
      delete user.pinSalt;
    }
  }
  if (parsed.users.find((user) => user.id === parsed.activeUserId)?.demo) {
    parsed.activeUserId = null;
  }
  localStorage.setItem(STORAGE_KEY, JSON.stringify(parsed));
  return parsed;
}

function saveState() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
}

function escapeHtml(value) {
  return String(value ?? "").replace(/[&<>"']/g, (character) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
  })[character]);
}

function currentUser() {
  return state.users.find((user) => user.id === state.activeUserId) || null;
}

function dateLabel(value) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "Sana ko‘rsatilmagan";
  return `${WEEKDAYS[date.getDay()]}, ${date.getDate()}-${MONTHS[date.getMonth()]} ${date.getFullYear()} · ${date.toLocaleTimeString("uz-UZ", { hour: "2-digit", minute: "2-digit" })}`;
}

function dateKey(value) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${date.getFullYear()}-${month}-${day}`;
}

function money(value) {
  return `${new Intl.NumberFormat("uz-UZ").format(Number(value) || 0)} so‘m`;
}

function notify(message, type = "success") {
  notice = { message, type };
  render();
}

function navigate(nextPage) {
  page = nextPage;
  notice = null;
  if (location.hash !== `#${nextPage}`) location.hash = nextPage;
  render();
  window.scrollTo({ top: 0, behavior: "smooth" });
}

function userName(userId) {
  return state.users.find((user) => user.id === userId)?.name || "Noma’lum";
}

function vehicleFor(trip) {
  return state.vehicles.find((vehicle) => vehicle.id === trip.vehicleId);
}

function normalizePlace(value) {
  return String(value || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[’‘ʻ`´']/g, "")
    .replace(/\s+/g, " ")
    .trim()
    .toLocaleLowerCase("uz");
}

function cityOptions() {
  const places = new Set();
  for (const trip of state.trips) {
    if (trip.status === "ochiq" && new Date(trip.departure).getTime() > Date.now()) {
      places.add(trip.from.trim());
      places.add(trip.to.trim());
    }
  }
  return [...places].filter(Boolean).sort((a, b) => a.localeCompare(b, "uz"));
}

function citySuggestions() {
  return cityOptions().map((place) => `<option value="${escapeHtml(place)}"></option>`).join("");
}

function availableTrips(filters = {}) {
  const now = Date.now();
  return state.trips.filter((trip) => {
    const from = normalizePlace(filters.from);
    const to = normalizePlace(filters.to);
    return trip.status === "ochiq" && trip.remaining > 0 &&
      new Date(trip.departure).getTime() > now &&
      !state.users.find((user) => user.id === trip.driverId)?.blocked &&
      (!from || normalizePlace(trip.from).includes(from)) &&
      (!to || normalizePlace(trip.to).includes(to)) &&
      (!filters.date || dateKey(trip.departure) === filters.date) &&
      (!filters.womenOnly || trip.womenOnly);
  }).sort((a, b) => a.departure.localeCompare(b.departure));
}

function routeCard(trip) {
  const count = state.trips.filter((candidate) =>
    candidate.from === trip.from && candidate.to === trip.to &&
    candidate.status === "ochiq" && candidate.remaining > 0 &&
    new Date(candidate.departure).getTime() > Date.now()
  ).length;
  return `<a class="route-card" href="#trips" data-route-from="${escapeHtml(trip.from)}" data-route-to="${escapeHtml(trip.to)}">
    <span class="route-tag">${count} ta qatnov</span>
    <strong>${escapeHtml(trip.from)} <span>→</span> ${escapeHtml(trip.to)}</strong>
    <span class="route-date"><span class="date-icon">◷</span>${escapeHtml(dateLabel(trip.departure))}</span>
    ${trip.sample ? '<span class="sample-tag">Namuna jadvali</span>' : ""}
  </a>`;
}

function homePage() {
  const routes = availableTrips().slice(0, 8);
  return `<section class="hero">
    <div class="hero-copy">
      <p class="eyebrow">Toshkent · viloyatlar</p>
      <h1>Manzilingizga <span>hamroh</span> toping</h1>
      <p>O‘zingizga mos yo‘nalishni tanlang. Qatnov sanasi, haftaning kuni va jo‘nash vaqti oldindan aniq ko‘rsatiladi.</p>
      <div class="hero-points"><span>● Ishonchli haydovchilar</span><span>● Qulay bron qilish</span></div>
      <form class="search-card" id="home-search">
        <div class="field-row">
          <label>Qayerdan<input name="from" value="Toshkent" list="home-city-options" placeholder="Shahar nomini yozing" autocomplete="off"></label>
          <label>Qayerga<input name="to" list="home-city-options" placeholder="Shahar nomini yozing" autocomplete="off"></label>
        </div>
        <datalist id="home-city-options">${citySuggestions()}</datalist>
        <label>Sana<input name="date" type="date"></label>
        <div class="search-actions"><button class="button primary">Qatnovlarni qidirish</button><a class="button browse-link" href="#trips" data-page="trips">Barcha safarlar</a></div>
      </form>
    </div>
    <div class="hero-visual">
      <div class="taxi-scene">
        <span class="scene-label">HAMROH · SAFARINGIZ TAYYOR</span>
        <img class="brand-logo-visual" src="static/hamroh-logo.svg" alt="Hamroh — birga boramiz logotipi">
        <span class="scene-orbit orbit-one"></span><span class="scene-orbit orbit-two"></span>
      </div>
      <div class="visual-caption"><span class="caption-icon">↗</span><span><b>Shaharlararo safar</b><small>Qulay · tez · hamyonbop</small></span></div>
    </div>
  </section>
  <section class="available-routes">
    <div class="section-heading"><div><p class="eyebrow">Yo‘nalish va jadval</p><h2>Qaysi shaharlarga safar bor?</h2><p>Jo‘nash sanasi, hafta kuni va vaqtini oldindan ko‘ring.</p></div><a class="button browse-link" href="#trips" data-page="trips">Barcha safarlar</a></div>
    ${routes.length ? `<div class="route-cards">${routes.map(routeCard).join("")}</div>` : '<div class="empty-routes"><b>Hozircha yangi safar e’lon qilinmagan</b><span>Haydovchi qatnov joylaganidan keyin yo‘nalish shu yerda ko‘rinadi.</span></div>'}
  </section>
  <section class="features"><article><b>01</b><h3>Oson e’lon</h3><p>Haydovchi avtomobil va yo‘nalishni tezda qo‘shadi.</p></article><article><b>02</b><h3>Qulay bandlash</h3><p>Bo‘sh joylar hisoblanadi va bron brauzerda saqlanadi.</p></article><article><b>03</b><h3>Qulay boshqaruv</h3><p>Safar, bron va e’lonlar bir joyda.</p></article></section>`;
}

function tripCard(trip, user) {
  const car = vehicleFor(trip);
  const ratingRows = state.ratings.filter((rating) => rating.driverId === trip.driverId);
  const rating = ratingRows.length ? (ratingRows.reduce((sum, item) => sum + item.score, 0) / ratingRows.length).toFixed(1) : "5.0";
  const booking = state.bookings.find((item) => item.tripId === trip.id && item.passengerId === user?.id && item.status === "band");
  let action = "";
  if (user?.role === "yolovchi" && !booking) {
    action = `<form class="book-form" data-form="book-trip" data-trip-id="${escapeHtml(trip.id)}"><label>Olib ketish manzili<input name="address" placeholder="Masalan, metro bekati" required></label><button class="button primary">Band qilish</button></form>`;
  } else if (booking) {
    action = '<span class="badge">Joy band qilingan</span>';
  } else if (!user) {
    action = '<button class="button primary" data-page="login">Kirish va band qilish</button>';
  }
  return `<article class="trip-card">
    <div class="trip-card-top"><span class="route-tag">${trip.remaining} ta bo‘sh joy</span>${trip.womenOnly ? '<span class="badge">Faqat ayollar uchun</span>' : ""}</div>
    <h3>${escapeHtml(trip.from)} <span>→</span> ${escapeHtml(trip.to)}</h3>
    <p class="trip-date">◷ ${escapeHtml(dateLabel(trip.departure))}</p>
    <div class="trip-facts"><span>Haydovchi <b>${escapeHtml(userName(trip.driverId))}</b></span><span>Avtomobil <b>${escapeHtml(car ? `${car.brand} ${car.model}` : "Ko‘rsatilmagan")}</b></span><span>Reyting <b>★ ${rating}</b></span></div>
    <div class="trip-bottom"><strong>${money(trip.price)}</strong>${action}</div>
  </article>`;
}

function tripsPage() {
  const filters = state.filters || {};
  const trips = availableTrips(filters);
  const user = currentUser();
  return `<section class="dashboard">
    <div class="dashboard-head"><div><p class="eyebrow">Kelgusi qatnovlar</p><h1>Safarlarni ko‘rish</h1><p>Yo‘nalish va jo‘nash sanasini tanlang.</p></div><span class="badge">${trips.length} ta safar</span></div>
    <form class="trip-filters panel" id="trip-search">
      <label>Qayerdan<input name="from" value="${escapeHtml(filters.from || "")}" list="trip-city-options" placeholder="Shahar nomini yozing" autocomplete="off"></label>
      <label>Qayerga<input name="to" value="${escapeHtml(filters.to || "")}" list="trip-city-options" placeholder="Shahar nomini yozing" autocomplete="off"></label>
      <label>Aniq sana<input name="date" type="date" value="${escapeHtml(filters.date || "")}"></label>
      <label class="checkbox-field"><input type="checkbox" name="womenOnly" ${filters.womenOnly ? "checked" : ""}> Faqat ayollar uchun</label>
      <div class="filter-actions"><button class="button primary">Safarlarni qidirish</button><button class="button browse-link" type="button" data-action="clear-filters">Filtrni tozalash</button></div>
      <datalist id="trip-city-options">${citySuggestions()}</datalist>
    </form>
    <div class="trip-list">${trips.length ? trips.map((trip) => tripCard(trip, user)).join("") : '<div class="panel notice">Tanlangan sana va yo‘nalishda ochiq safar topilmadi. Boshqa shahar yoki sanani tanlang.</div>'}</div>
  </section>`;
}

function authPage(mode) {
  if (mode === "login-pin") {
    const user = state.users.find((item) => item.id === pendingLoginUserId);
    if (!user) return authPage("login");
    return `<section class="auth-layout"><div class="auth-card">
      <p class="eyebrow">Ikkinchi bosqich</p><h1>PIN-kodni kiriting</h1>
      <p class="muted">${escapeHtml(user.name)} akkauntiga kirishni tasdiqlash uchun 6 xonali PIN-kodingizni yozing.</p>
      <form id="auth-form" data-mode="pin">
        <label>6 xonali PIN-kod<input name="pin" type="password" inputmode="numeric" pattern="[0-9]{6}" maxlength="6" autocomplete="one-time-code" required></label>
        <button class="button primary">Tasdiqlash</button>
        <button class="button browse-link" type="button" data-action="cancel-login">Bekor qilish</button>
      </form>
    </div></section>`;
  }
  const register = mode === "register";
  return `<section class="auth-layout"><div class="auth-card">
    <p class="eyebrow">${register ? "Yangi hisob yaratish" : "Tizimga kirish"}</p>
    <h1>${register ? "Ro‘yxatdan o‘tish" : "Xush kelibsiz"}</h1>
    <form id="auth-form" data-mode="${register ? "register" : "login"}">
      ${register ? '<label>Ism<input name="name" autocomplete="name" required></label>' : ""}
      <label>Telefon yoki login<input name="phone" autocomplete="username" required></label>
      <label>Parol<input name="password" type="password" minlength="8" autocomplete="${register ? "new-password" : "current-password"}" required></label>
      ${register ? '<label>Parolni qayta kiriting<input name="passwordConfirm" type="password" minlength="8" autocomplete="new-password" required></label><div class="field-row"><label>PIN-kod (6 raqam)<input name="pin" type="password" inputmode="numeric" pattern="[0-9]{6}" maxlength="6" autocomplete="new-password" required></label><label>PIN-kodni tasdiqlang<input name="pinConfirm" type="password" inputmode="numeric" pattern="[0-9]{6}" maxlength="6" autocomplete="new-password" required></label></div><div class="field-row"><label>Rol<select name="role"><option value="yolovchi">Yo‘lovchi</option><option value="haydovchi">Haydovchi</option></select></label><label>Jins<select name="gender"><option value="erkak">Erkak</option><option value="ayol">Ayol</option></select></label></div>' : ""}
      <button class="button primary">${register ? "Ro‘yxatdan o‘tish" : "Kirish"}</button>
    </form>
    ${register ? '<p class="demo-hint">Kirishda parolingizdan keyin PIN-kod ham so‘raladi. Har ikkisini eslab qoling.</p>' : ""}
  </div></section>`;
}

function vehicleOptions(user) {
  return state.vehicles.filter((vehicle) => vehicle.ownerId === user.id)
    .map((vehicle) => `<option value="${escapeHtml(vehicle.id)}">${escapeHtml(vehicle.brand)} ${escapeHtml(vehicle.model)} · ${escapeHtml(vehicle.plate)}</option>`).join("");
}

function driverPanel(user) {
  const cars = state.vehicles.filter((vehicle) => vehicle.ownerId === user.id);
  const trips = state.trips.filter((trip) => trip.driverId === user.id).sort((a, b) => a.departure.localeCompare(b.departure));
  const templates = state.templates.filter((template) => template.driverId === user.id);
  const passengerBookings = state.bookings.filter((booking) => trips.some((trip) => trip.id === booking.tripId) && booking.status === "band");
  return `<section class="dashboard"><div class="dashboard-head"><div><p class="eyebrow">Haydovchi kabineti</p><h1>Xush kelibsiz, ${escapeHtml(user.name)}</h1></div><span class="badge">${trips.length} ta e’lon</span></div>
    <div class="grid-2">
      <div class="panel"><h2>Avtomobil qo‘shish</h2><form class="compact-form" data-form="add-car"><label>Marka<input name="brand" required></label><label>Model<input name="model" required></label><label>Davlat raqami<input name="plate" required></label><label>Rang<input name="color" required></label><button class="button primary">Avtomobil qo‘shish</button></form><div class="vehicle-list">${cars.map((car) => `<span class="badge">${escapeHtml(car.brand)} ${escapeHtml(car.model)} · ${escapeHtml(car.plate)}</span>`).join(" ") || '<p class="muted">Hozircha avtomobil qo‘shilmagan.</p>'}</div></div>
      <div class="panel"><h2>Yangi qatnov e’loni</h2>${cars.length ? `<form class="compact-form" data-form="add-trip"><label>Avtomobil<select name="vehicleId">${vehicleOptions(user)}</select></label><label>Qayerdan<input name="from" required></label><label>Qayerga<input name="to" required></label><label>Jo‘nash sanasi va vaqti<input name="departure" type="datetime-local" required></label><label>Joylar soni<input name="seats" type="number" min="1" value="3" required></label><label>Narx (so‘m)<input name="price" type="number" min="0" step="1000" required></label><label class="checkbox-field"><input name="womenOnly" type="checkbox"> Faqat ayollar uchun</label><button class="button primary">E’lon chiqarish</button></form>` : '<div class="notice">Avval avtomobil qo‘shing.</div>'}</div>
    </div>
    <div class="grid-2 dashboard-extra">
      <div class="panel"><h2>Doimiy qatnov shabloni</h2>${cars.length ? `<form class="compact-form" data-form="add-template"><label>Avtomobil<select name="vehicleId">${vehicleOptions(user)}</select></label><label>Qayerdan<input name="from" required></label><label>Qayerga<input name="to" required></label><label>Joylar soni<input name="seats" type="number" min="1" value="3" required></label><label>Narx (so‘m)<input name="price" type="number" min="0" step="1000" required></label><label class="checkbox-field"><input name="womenOnly" type="checkbox"> Faqat ayollar uchun</label><button class="button primary">Shablon saqlash</button></form>` : '<p class="muted">Shablon uchun avtomobil qo‘shing.</p>'}
        <div class="template-list">${templates.map((item) => `<div class="template-item"><b>${escapeHtml(item.from)} → ${escapeHtml(item.to)}</b><p>${item.seats} joy · ${money(item.price)}${item.womenOnly ? " · Faqat ayollar" : ""}</p><form data-form="publish-template" data-template-id="${escapeHtml(item.id)}"><label>Jo‘nash vaqti<input name="departure" type="datetime-local" required></label><button class="button primary">Shablondan e’lon berish</button></form></div>`).join("")}</div>
      </div>
      <div class="panel"><h2>Mening qatnovlarim</h2>${trips.length ? `<div class="driver-trip-list">${trips.map((trip) => `<div class="template-item"><b>${escapeHtml(trip.from)} → ${escapeHtml(trip.to)}</b><p>${escapeHtml(dateLabel(trip.departure))} · ${trip.remaining}/${trip.seats} joy · ${money(trip.price)}</p><span class="badge">${trip.status === "ochiq" ? "Ochiq" : escapeHtml(trip.status)}</span></div>`).join("")}</div>` : '<div class="notice">Hozircha qatnov yo‘q.</div>'}</div>
    </div>
    <div class="panel dashboard-extra"><h2>Yo‘lovchi bronlari</h2>${passengerBookings.length ? `<div class="table-wrap"><table class="trips"><thead><tr><th>Yo‘lovchi</th><th>Yo‘nalish</th><th>Jo‘nash vaqti</th><th>Olib ketish manzili</th></tr></thead><tbody>${passengerBookings.map((booking) => { const trip = trips.find((item) => item.id === booking.tripId); return `<tr><td>${escapeHtml(userName(booking.passengerId))}</td><td>${escapeHtml(trip.from)} → ${escapeHtml(trip.to)}</td><td>${escapeHtml(dateLabel(trip.departure))}</td><td>${escapeHtml(booking.address)}</td></tr>`; }).join("")}</tbody></table></div>` : '<div class="notice">Hozircha bandlik yo‘q.</div>'}</div>
  </section>`;
}

function passengerPanel(user) {
  const bookings = state.bookings.filter((booking) => booking.passengerId === user.id);
  return `<section class="dashboard"><div class="dashboard-head"><div><p class="eyebrow">Yo‘lovchi kabineti</p><h1>Xush kelibsiz, ${escapeHtml(user.name)}</h1></div><span class="badge">${bookings.filter((item) => item.status === "band").length} ta faol bron</span></div>
    <div class="panel"><h2>Mening bronlarim</h2>${bookings.length ? `<div class="table-wrap"><table class="trips"><thead><tr><th>Yo‘nalish</th><th>Haydovchi</th><th>Jo‘nash vaqti</th><th>Olib ketish manzili</th><th>Holat</th><th>Amal</th></tr></thead><tbody>${bookings.map((booking) => {
      const trip = state.trips.find((item) => item.id === booking.tripId);
      if (!trip) return "";
      const canCancel = booking.status === "band" && new Date(trip.departure).getTime() - Date.now() > 2 * 60 * 60 * 1000;
      const canRate = new Date(trip.departure).getTime() <= Date.now() && !state.ratings.some((rating) => rating.tripId === trip.id && rating.passengerId === user.id);
      return `<tr><td>${escapeHtml(trip.from)} → ${escapeHtml(trip.to)}</td><td>${escapeHtml(userName(trip.driverId))}</td><td>${escapeHtml(dateLabel(trip.departure))}</td><td>${escapeHtml(booking.address)}</td><td><span class="badge">${escapeHtml(booking.status)}</span></td><td>${canCancel ? `<button class="button" data-action="cancel-booking" data-booking-id="${escapeHtml(booking.id)}">Bronni bekor qilish</button>` : ""}${canRate ? `<form class="inline-rate" data-form="rate-trip" data-trip-id="${escapeHtml(trip.id)}"><select name="score" aria-label="Haydovchi reytingi"><option value="5">5 — A’lo</option><option value="4">4</option><option value="3">3</option><option value="2">2</option><option value="1">1</option></select><button class="button primary">Baholash</button></form>` : ""}</td></tr>`;
    }).join("")}</tbody></table></div>` : '<div class="notice">Hozircha bron yo‘q.</div>'}</div>
    <div class="panel dashboard-extra"><h2>Haydovchiga shikoyat</h2>${bookings.length ? `<form class="compact-form" data-form="complaint"><label>Qatnov<select name="tripId">${bookings.map((booking) => { const trip = state.trips.find((item) => item.id === booking.tripId); return trip ? `<option value="${escapeHtml(trip.id)}">${escapeHtml(trip.from)} → ${escapeHtml(trip.to)} (${escapeHtml(dateLabel(trip.departure))})</option>` : ""; }).join("")}</select></label><label>Shikoyat matni<textarea name="text" required></textarea></label><button class="button primary">Shikoyat yuborish</button></form>` : '<p class="muted">Shikoyat yuborish uchun avval qatnovni band qiling.</p>'}</div>
  </section>`;
}

function dispatcherPanel(user) {
  return `<section class="dashboard"><div class="dashboard-head"><div><p class="eyebrow">Dispetcher kabineti</p><h1>Xush kelibsiz, ${escapeHtml(user.name)}</h1></div></div>
    <div class="panel"><h2>Barcha qatnovlar</h2><div class="table-wrap"><table class="trips"><thead><tr><th>Yo‘nalish</th><th>Haydovchi</th><th>Jo‘nash vaqti</th><th>Bo‘sh joy</th><th>Holat</th></tr></thead><tbody>${state.trips.map((trip) => `<tr><td>${escapeHtml(trip.from)} → ${escapeHtml(trip.to)}</td><td>${escapeHtml(userName(trip.driverId))}</td><td>${escapeHtml(dateLabel(trip.departure))}</td><td>${trip.remaining}/${trip.seats}</td><td>${escapeHtml(trip.status)}</td></tr>`).join("")}</tbody></table></div></div>
    <div class="panel dashboard-extra"><h2>Foydalanuvchilar</h2><div class="table-wrap"><table class="trips"><thead><tr><th>Ism</th><th>Login</th><th>Rol</th><th>Holat</th><th></th></tr></thead><tbody>${state.users.filter((item) => item.id !== user.id).map((item) => `<tr><td>${escapeHtml(item.name)}</td><td>${escapeHtml(item.phone)}</td><td>${escapeHtml(item.role)}</td><td>${item.blocked ? "Bloklangan" : "Faol"}</td><td><button class="button" data-action="toggle-user" data-user-id="${escapeHtml(item.id)}">${item.blocked ? "Blokdan chiqarish" : "Bloklash"}</button></td></tr>`).join("")}</tbody></table></div></div>
    <div class="panel dashboard-extra"><h2>Shikoyatlar</h2>${state.complaints.length ? `<div class="table-wrap"><table class="trips"><thead><tr><th>Yo‘lovchi</th><th>Haydovchi</th><th>Matn</th><th>Holat</th><th></th></tr></thead><tbody>${state.complaints.map((item) => `<tr><td>${escapeHtml(userName(item.passengerId))}</td><td>${escapeHtml(userName(item.driverId))}</td><td>${escapeHtml(item.text)}</td><td>${escapeHtml(item.status)}</td><td>${item.status === "yangi" ? `<button class="button primary" data-action="resolve-complaint" data-complaint-id="${escapeHtml(item.id)}">Ko‘rib chiqildi</button>` : ""}</td></tr>`).join("")}</tbody></table></div>` : '<div class="notice">Yangi shikoyat yo‘q.</div>'}</div>
  </section>`;
}

function dashboardPage() {
  const user = currentUser();
  if (!user) return `<section class="dashboard"><div class="panel notice"><h1>Kabinet uchun tizimga kiring</h1><button class="button primary" data-page="login">Kirish</button></div></section>`;
  if (user.role === "haydovchi") return driverPanel(user);
  if (user.role === "dispetcher") return dispatcherPanel(user);
  return passengerPanel(user);
}

function render() {
  const nav = document.getElementById("nav-actions");
  const app = document.getElementById("app");
  const messages = document.getElementById("app-messages");
  if (!nav || !app || !messages) return;
  const user = currentUser();
  nav.innerHTML = user
    ? `<span class="nav-user">${escapeHtml(user.name)} · ${escapeHtml(user.role)}</span><a href="#dashboard" data-page="dashboard">Kabinet</a><button type="button" data-action="logout">Chiqish</button>`
    : '<a href="#login" data-page="login">Kirish</a><a class="nav-primary" href="#register" data-page="register">Ro‘yxatdan o‘tish</a>';
  messages.innerHTML = notice ? `<div class="message ${notice.type}">${escapeHtml(notice.message)}</div>` : "";
  if (page === "trips") app.innerHTML = tripsPage();
  else if (page === "login" || page === "register" || page === "login-pin") app.innerHTML = authPage(page);
  else if (page === "dashboard") app.innerHTML = dashboardPage();
  else app.innerHTML = homePage();
}

function formValues(form) {
  return Object.fromEntries(new FormData(form).entries());
}

function createId(prefix) {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

function bytesToBase64(bytes) {
  return btoa(String.fromCharCode(...new Uint8Array(bytes)));
}

async function hashSecret(secret, salt) {
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(secret), "PBKDF2", false, ["deriveBits"]);
  const bits = await crypto.subtle.deriveBits(
    { name: "PBKDF2", salt, iterations: 120000, hash: "SHA-256" },
    key,
    256
  );
  return bytesToBase64(bits);
}

async function makeSecretRecord(secret) {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  return { salt: bytesToBase64(salt), hash: await hashSecret(secret, salt) };
}

async function verifySecret(secret, salt, expectedHash) {
  const saltBytes = Uint8Array.from(atob(salt), (character) => character.charCodeAt(0));
  return await hashSecret(secret, saltBytes) === expectedHash;
}

function addTrip(user, values, sample = false) {
  const departure = new Date(values.departure);
  const seats = Number(values.seats);
  const price = Number(values.price);
  const vehicle = state.vehicles.find((item) => item.id === values.vehicleId && item.ownerId === user.id);
  if (!vehicle || Number.isNaN(departure.getTime()) || departure <= new Date() || !values.from.trim() || !values.to.trim() || !Number.isInteger(seats) || seats < 1 || !Number.isFinite(price) || price < 0) {
    throw new Error("Avtomobil, kelajakdagi jo‘nash vaqti, yo‘nalish, joy va narxni tekshiring.");
  }
  state.trips.push({
    id: createId("trip"), driverId: user.id, vehicleId: vehicle.id,
    from: values.from.trim(), to: values.to.trim(), departure: departure.toISOString(),
    seats, remaining: seats, price, womenOnly: values.womenOnly === "on",
    status: "ochiq", sample
  });
}

document.addEventListener("click", (event) => {
  const target = event.target.closest("[data-page], [data-action], [data-route-from]");
  if (!target) return;
  if (target.dataset.routeFrom) {
    state.filters = { from: target.dataset.routeFrom, to: target.dataset.routeTo };
    saveState();
    navigate("trips");
    return;
  }
  if (target.dataset.page) {
    event.preventDefault();
    navigate(target.dataset.page);
    return;
  }
  const user = currentUser();
  const action = target.dataset.action;
  if (action === "logout") {
    state.activeUserId = null;
    saveState();
    navigate("home");
  } else if (action === "clear-filters") {
    state.filters = {};
    saveState();
    render();
  } else if (action === "cancel-login") {
    pendingLoginUserId = null;
    navigate("login");
  } else if (action === "cancel-booking") {
    const booking = state.bookings.find((item) => item.id === target.dataset.bookingId && item.passengerId === user?.id && item.status === "band");
    const trip = state.trips.find((item) => item.id === booking?.tripId);
    if (!booking || !trip) return notify("Bekor qilinadigan bron topilmadi.", "error");
    if (new Date(trip.departure).getTime() - Date.now() < 2 * 60 * 60 * 1000) return notify("Jo‘nashga 2 soatdan kam vaqt qolgan bronni bekor qilib bo‘lmaydi.", "error");
    booking.status = "bekor";
    trip.remaining += 1;
    trip.status = "ochiq";
    saveState();
    notify("Bron bekor qilindi.");
  } else if (action === "toggle-user" && user?.role === "dispetcher") {
    const targetUser = state.users.find((item) => item.id === target.dataset.userId);
    if (targetUser) {
      targetUser.blocked = !targetUser.blocked;
      saveState();
      notify(targetUser.blocked ? "Foydalanuvchi bloklandi." : "Foydalanuvchi blokdan chiqarildi.");
    }
  } else if (action === "resolve-complaint" && user?.role === "dispetcher") {
    const complaint = state.complaints.find((item) => item.id === target.dataset.complaintId);
    if (complaint) {
      complaint.status = "ko‘rib chiqildi";
      saveState();
      notify("Shikoyat holati yangilandi.");
    }
  }
});

document.addEventListener("submit", async (event) => {
  const form = event.target;
  if (!(form instanceof HTMLFormElement)) return;
  event.preventDefault();
  const values = formValues(form);
  const formId = form.id;
  const formType = form.dataset.form;
  const user = currentUser();
  try {
    if (formId === "home-search" || formId === "trip-search") {
      state.filters = { from: values.from || "", to: values.to || "", date: values.date || "", womenOnly: values.womenOnly === "on" };
      saveState();
      navigate("trips");
    } else if (formId === "auth-form") {
      if (form.dataset.mode === "register") {
        const phone = values.phone.trim();
        if (state.users.some((item) => !item.demo && item.phone?.toLocaleLowerCase("uz") === phone.toLocaleLowerCase("uz"))) throw new Error("Bu telefon yoki login avval ro‘yxatdan o‘tgan.");
        if (values.password.length < 8) throw new Error("Parol kamida 8 ta belgidan iborat bo‘lsin.");
        if (values.password !== values.passwordConfirm) throw new Error("Parol tasdiqlanishi mos kelmadi.");
        if (!/^\d{6}$/.test(values.pin)) throw new Error("PIN-kod 6 ta raqamdan iborat bo‘lsin.");
        if (values.pin !== values.pinConfirm) throw new Error("PIN-kod tasdiqlanishi mos kelmadi.");
        if (!crypto.subtle) throw new Error("Parolni xavfsiz saqlash uchun ilovani localhost yoki HTTPS orqali oching.");
        const passwordRecord = await makeSecretRecord(values.password);
        const pinRecord = await makeSecretRecord(values.pin);
        const created = { id: createId("user"), name: values.name.trim(), phone, passwordSalt: passwordRecord.salt, passwordHash: passwordRecord.hash, pinSalt: pinRecord.salt, pinHash: pinRecord.hash, role: values.role, gender: values.gender, blocked: false };
        if (!created.name) throw new Error("Ismingizni kiriting.");
        state.users.push(created);
        state.activeUserId = created.id;
        saveState();
        navigate("dashboard");
        return notify("Hisob yaratildi. Ma’lumotlar shu brauzerda saqlanadi.");
      }
      if (form.dataset.mode === "pin") {
        const found = state.users.find((item) => item.id === pendingLoginUserId && !item.demo);
        if (!found || !await verifySecret(values.pin, found.pinSalt, found.pinHash)) {
          pendingLoginUserId = null;
          page = "login";
          if (location.hash !== "#login") location.hash = "login";
          notice = { message: "PIN-kod noto‘g‘ri. Iltimos, qaytadan kiring.", type: "error" };
          render();
          return;
        }
        state.activeUserId = found.id;
        pendingLoginUserId = null;
        saveState();
        navigate("dashboard");
        return notify("Ikki bosqichli kirish muvaffaqiyatli.");
      }
      if (!crypto.subtle) throw new Error("Parolni tekshirish uchun ilovani localhost yoki HTTPS orqali oching.");
      const found = state.users.find((item) => !item.demo && item.phone === values.phone.trim());
      if (!found) throw new Error("Login yoki parol noto‘g‘ri.");
      if (found.blocked) throw new Error("Hisobingiz bloklangan.");
      if (!await verifySecret(values.password, found.passwordSalt, found.passwordHash)) throw new Error("Login yoki parol noto‘g‘ri.");
      pendingLoginUserId = found.id;
      navigate("login-pin");
      return;
    } else if (formType === "book-trip") {
      if (user?.role !== "yolovchi") return navigate("login");
      const trip = state.trips.find((item) => item.id === form.dataset.tripId);
      if (!trip || trip.status !== "ochiq" || trip.remaining < 1 || new Date(trip.departure) <= new Date()) throw new Error("Qatnov yopilgan yoki bo‘sh joy qolmagan.");
      if (trip.womenOnly && user.gender !== "ayol") throw new Error("Bu qatnov faqat ayol yo‘lovchilar uchun.");
      if (state.bookings.some((item) => item.tripId === trip.id && item.passengerId === user.id && item.status === "band")) throw new Error("Siz bu qatnovni oldin band qilgansiz.");
      if (!values.address.trim()) throw new Error("Olib ketish manzilini kiriting.");
      state.bookings.push({ id: createId("booking"), tripId: trip.id, passengerId: user.id, address: values.address.trim(), status: "band" });
      trip.remaining -= 1;
      if (trip.remaining === 0) trip.status = "to‘ldi";
      saveState();
      return notify("Joy muvaffaqiyatli band qilindi.");
    } else if (formType === "add-car" && user?.role === "haydovchi") {
      const plate = values.plate.trim().toUpperCase();
      if (state.vehicles.some((item) => item.plate === plate)) throw new Error("Bu davlat raqami avval qo‘shilgan.");
      state.vehicles.push({ id: createId("car"), ownerId: user.id, brand: values.brand.trim(), model: values.model.trim(), plate, color: values.color.trim() });
      saveState();
      return notify("Avtomobil qo‘shildi.");
    } else if (formType === "add-trip" && user?.role === "haydovchi") {
      addTrip(user, values);
      saveState();
      return notify("Qatnov e’loni chiqarildi.");
    } else if (formType === "add-template" && user?.role === "haydovchi") {
      const vehicle = state.vehicles.find((item) => item.id === values.vehicleId && item.ownerId === user.id);
      const seats = Number(values.seats);
      const price = Number(values.price);
      if (!vehicle || !values.from.trim() || !values.to.trim() || !Number.isInteger(seats) || seats < 1 || !Number.isFinite(price) || price < 0) throw new Error("Shablon ma’lumotlarini tekshiring.");
      state.templates.push({ id: createId("template"), driverId: user.id, vehicleId: vehicle.id, from: values.from.trim(), to: values.to.trim(), seats, price, womenOnly: values.womenOnly === "on" });
      saveState();
      return notify("Doimiy qatnov shablon sifatida saqlandi.");
    } else if (formType === "publish-template" && user?.role === "haydovchi") {
      const template = state.templates.find((item) => item.id === form.dataset.templateId && item.driverId === user.id);
      if (!template) throw new Error("Shablon topilmadi.");
      addTrip(user, { ...template, vehicleId: template.vehicleId, departure: values.departure });
      saveState();
      return notify("Shablondan qatnov e’loni chiqarildi.");
    } else if (formType === "rate-trip" && user?.role === "yolovchi") {
      const trip = state.trips.find((item) => item.id === form.dataset.tripId);
      const booking = state.bookings.find((item) => item.tripId === trip?.id && item.passengerId === user.id);
      if (!booking || new Date(trip.departure) > new Date()) throw new Error("Safar tugagandan keyin baho berish mumkin.");
      if (state.ratings.some((item) => item.tripId === trip.id && item.passengerId === user.id)) throw new Error("Bu haydovchini avval baholagansiz.");
      state.ratings.push({ id: createId("rating"), tripId: trip.id, passengerId: user.id, driverId: trip.driverId, score: Number(values.score) });
      saveState();
      return notify("Haydovchi baholandi.");
    } else if (formType === "complaint" && user?.role === "yolovchi") {
      const trip = state.trips.find((item) => item.id === values.tripId);
      const booking = state.bookings.find((item) => item.tripId === trip?.id && item.passengerId === user.id);
      if (!booking || !values.text.trim()) throw new Error("Qatnovni va shikoyat matnini kiriting.");
      state.complaints.push({ id: createId("complaint"), tripId: trip.id, passengerId: user.id, driverId: trip.driverId, text: values.text.trim(), status: "yangi" });
      saveState();
      return notify("Shikoyat yuborildi.");
    }
  } catch (error) {
    notify(error instanceof Error ? error.message : "Amalni bajarib bo‘lmadi.", "error");
  }
});

window.addEventListener("hashchange", () => {
  page = location.hash.slice(1) || "home";
  render();
});

render();
