
"use strict";

/* =====================================================
   FIN. MANAGEMENT — KHAYALAN GRUP
   APP.JS V2 — BAGIAN 1/6
   Fondasi, pengaturan, tanggal, transaksi cepat
   ===================================================== */

const $ = selector => document.querySelector(selector);
const $$ = selector => [...document.querySelectorAll(selector)];

const FIN_STORAGE = {
  theme: "finmanagement_theme_v1",
  cycle: "finmanagement_cycle_day_v1",
  language: "finmanagement_language_v1",
  currency: "finmanagement_currency_v1",
  budgets: "finmanagement_budgets_v2",
  reminders: "finmanagement_reminders_v2",
  notes: "finmanagement_notes_v2"
};

let transactions = [];
let logs = [];
let periodOffset = 0;
let activeFilter = "all";
let searchText = "";
let cycleDay = Number(localStorage.getItem(FIN_STORAGE.cycle) || 1);
let currency = localStorage.getItem(FIN_STORAGE.currency) || "IDR";
let theme = localStorage.getItem(FIN_STORAGE.theme) || "dark";
let currentLanguage = localStorage.getItem(FIN_STORAGE.language) || "id";
let currentWallet = null;
let currentUser = null;
let ocrImage = null;

const FIN_CURRENCY = {
  IDR: { symbol: "Rp", locale: "id-ID", digits: 0 },
  JPY: { symbol: "¥", locale: "ja-JP", digits: 0 },
  USD: { symbol: "$", locale: "en-US", digits: 2 },
  EUR: { symbol: "€", locale: "de-DE", digits: 2 }
};

const FIN_COLORS = [
  "#7c8cff", "#36d6a0", "#ff7189", "#f5c66b",
  "#bd82ed", "#45c6d9", "#f28e55", "#8b9bad"
];

const FIN_CATEGORIES = [
  "Makanan", "Transportasi", "Belanja", "Tempat Tinggal",
  "Tagihan", "Kesehatan", "Pendidikan", "Hiburan",
  "Gaji", "Usaha", "Lainnya"
];

/* ---------- UTILITAS DASAR ---------- */

function escapeHTML(value) {
  return String(value ?? "").replace(/[&<>"']/g, char => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#039;"
  })[char]);
}

function money(value, currencyCode = currency) {
  const code = String(currencyCode || "IDR").toUpperCase();
  const amount = Number(value || 0);

  try {
    const locale = currentLanguage === "id"
      ? "id-ID"
      : currentLanguage;

    return new Intl.NumberFormat(locale, {
      style: "currency",
      currency: code
    }).format(amount);

  } catch (error) {
    return new Intl.NumberFormat("id-ID", {
      style: "currency",
      currency: "IDR"
    }).format(amount);
  }
}

function todayISO() {
  const date = new Date();

  return [
    date.getFullYear(),
    String(date.getMonth() + 1).padStart(2, "0"),
    String(date.getDate()).padStart(2, "0")
  ].join("-");
}

function formatDate(value) {
  if (!value) return "-";

  const date = new Date(String(value).slice(0, 10) + "T00:00:00");

  if (Number.isNaN(date.getTime())) return "-";

  return date.toLocaleDateString(
    currentLanguage === "id" ? "id-ID" : currentLanguage,
    { day: "2-digit", month: "short", year: "numeric" }
  );
}

function loadLocal(key, fallback = []) {
  try {
    const value = JSON.parse(localStorage.getItem(key));
    return value ?? fallback;
  } catch {
    return fallback;
  }
}

function saveLocal(key, value) {
  localStorage.setItem(key, JSON.stringify(value));
}

function toast(message) {
  const element = $("#toast");
  if (!element) {
    console.log(message);
    return;
  }

  element.textContent = message;
  element.classList.add("show");

  clearTimeout(window.finToastTimer);
  window.finToastTimer = setTimeout(() => {
    element.classList.remove("show");
  }, 3000);
}

function setTheme(value) {
  theme = value === "light" ? "light" : "dark";

  document.documentElement.dataset.theme = theme;
  localStorage.setItem(FIN_STORAGE.theme, theme);

  const button = $("#themeToggle");
  if (button) {
    button.textContent = theme === "dark" ? "☼" : "☾";
  }
}

function getTransactionDate(item) {
  return String(
    item.transaction_date ||
    item.date ||
    todayISO()
  ).slice(0, 10);
}

function getTransactionType(item) {
  return item.type === "income" ? "income" : "expense";
}

function getTransactionDescription(item) {
  return item.description || item.category || "Transaksi";
}

function getTransactionAmount(item) {
  return Number(item.amount || 0);
}

function getTransactionCategory(item) {
  return item.category || "Lainnya";
}

/* ---------- PERIODE LAPORAN ---------- */

function dateString(date) {
  return [
    date.getFullYear(),
    String(date.getMonth() + 1).padStart(2, "0"),
    String(date.getDate()).padStart(2, "0")
  ].join("-");
}

function getPeriodBounds(offset = 0) {
  const now = new Date();

  if (cycleDay <= 1) {
    const start = new Date(
      now.getFullYear(),
      now.getMonth() + offset,
      1
    );

    const end = new Date(
      start.getFullYear(),
      start.getMonth() + 1,
      0
    );

    return { start, end };
  }

  const currentStart = now.getDate() >= cycleDay
    ? new Date(now.getFullYear(), now.getMonth(), cycleDay)
    : new Date(now.getFullYear(), now.getMonth() - 1, cycleDay);

  const start = new Date(
    currentStart.getFullYear(),
    currentStart.getMonth() + offset,
    cycleDay
  );

  const end = new Date(
    start.getFullYear(),
    start.getMonth() + 1,
    cycleDay - 1
  );

  return { start, end };
}

function getPeriodTransactions() {
  const { start, end } = getPeriodBounds(periodOffset);
  const from = dateString(start);
  const to = dateString(end);

  return transactions.filter(item => {
    const date = getTransactionDate(item);
    return date >= from && date <= to;
  });
}

function calculateTransactions(items) {
  let income = 0;
  let expense = 0;
  let incomeCount = 0;
  let expenseCount = 0;

  items.forEach(item => {
    const amount = getTransactionAmount(item);

    if (getTransactionType(item) === "income") {
      income += amount;
      incomeCount++;
    } else {
      expense += amount;
      expenseCount++;
    }
  });

  return {
    income,
    expense,
    balance: income - expense,
    incomeCount,
    expenseCount
  };
}

/* ---------- DETEKSI TRANSAKSI CEPAT ---------- */

function parseAmount(text) {
  const match = String(text).match(
    /(?:rp\.?|¥|\$)?\s*(\d+(?:[.,]\d+)?)\s*(juta|jt|ribu|rb|k)?/i
  );

  if (!match) return 0;

  let amount = Number(match[1].replace(",", "."));
  const unit = (match[2] || "").toLowerCase();

  if (unit === "juta" || unit === "jt") {
    amount *= 1000000;
  } else if (unit === "ribu" || unit === "rb" || unit === "k") {
    amount *= 1000;
  }

  return Math.round(amount);
}

function detectTransactionType(text) {
  const value = text.toLowerCase();

  const incomeWords = [
    "gaji", "salary", "bonus", "pendapatan",
    "pemasukan", "jualan", "hasil usaha",
    "income", "給与", "給料", "売上"
  ];

  return incomeWords.some(word => value.includes(word))
    ? "income"
    : "expense";
}

function detectTransactionCategory(text, type) {
  const value = text.toLowerCase();

  const rules = [
    ["Makanan", [
      "makan", "minum", "restoran", "food",
      "ラーメン", "弁当"
    ]],
    ["Transportasi", [
      "bensin", "bbm", "kereta", "bus",
      "transport", "taxi", "ガソリン"
    ]],
    ["Belanja", [
      "belanja", "supermarket", "shopping",
      "toko", "コンビニ"
    ]],
    ["Tempat Tinggal", [
      "sewa", "kontrakan", "rumah",
      "apartemen", "家賃"
    ]],
    ["Tagihan", [
      "listrik", "air", "internet",
      "telepon", "tagihan", "電気"
    ]],
    ["Kesehatan", [
      "obat", "dokter", "rumah sakit",
      "kesehatan", "病院"
    ]],
    ["Pendidikan", [
      "sekolah", "kuliah", "kursus", "pendidikan"
    ]],
    ["Hiburan", [
      "game", "bioskop", "liburan", "hiburan"
    ]],
    ["Gaji", [
      "gaji", "salary", "bonus", "給与"
    ]],
    ["Usaha", [
      "usaha", "bisnis", "jualan", "sales", "売上"
    ]]
  ];

  for (const [category, words] of rules) {
    if (words.some(word => value.includes(word))) {
      return category;
    }
  }

  return type === "income" ? "Gaji" : "Lainnya";
}

function parseQuickTransaction(text) {
  const amount = parseAmount(text);

  if (!amount || amount <= 0) return null;

  const type = detectTransactionType(text);
  const category = detectTransactionCategory(text, type);

  const description = String(text)
    .replace(/rp\.?\s*/gi, "")
    .replace(/[¥$]\s*/g, "")
    .replace(/\d+(?:[.,]\d+)?\s*(?:juta|jt|ribu|rb|k)?/gi, "")
    .replace(/\s+/g, " ")
    .trim();

  return {
    description: description || category,
    amount,
    type,
    category,
    date: todayISO(),
    transaction_date: todayISO(),
    note: ""
  };
}

/* ---------- HUBUNGAN DENGAN DATABASE ---------- */

async function loadTransactions() {
  if (!window.FinDB ||
      typeof window.FinDB.getTransactions !== "function") {
    throw new Error(
      "Fungsi getTransactions() tidak ditemukan di database.js."
    );
  }

  const result = await window.FinDB.getTransactions();

  transactions = Array.isArray(result) ? result : [];

  return transactions;
}

async function saveTransactionToDatabase(data) {
  if (!window.FinDB ||
      typeof window.FinDB.addTransaction !== "function") {
    throw new Error(
      "Fungsi addTransaction() tidak ditemukan di database.js."
    );
  }

  const payload = {
    description: data.description,
    amount: Number(data.amount),
    type: data.type,
    category: data.category,
    date: data.date || data.transaction_date || todayISO(),
    note: data.note || ""
  };

  return await window.FinDB.addTransaction(payload);
}

async function addQuick(text) {
  const transaction = parseQuickTransaction(text);

  if (!transaction) {
    toast("Nominal transaksi belum terbaca.");
    return false;
  }

  try {
    await saveTransactionToDatabase(transaction);
    await loadTransactions();

    if (typeof renderDashboard === "function") {
      renderDashboard();
    }

    if (typeof renderTransactionHistory === "function") {
      renderTransactionHistory();
    }

    toast("Transaksi berhasil disimpan.");
    return true;
  } catch (error) {
    console.error("Gagal menyimpan transaksi:", error);
    toast("Gagal menyimpan transaksi: " + (error.message || "Periksa koneksi."));
    return false;
  }
}
/* =====================================================
   BAGIAN 2/6 — DASHBOARD, GRAFIK, RIWAYAT
   ===================================================== */

function renderPeriod() {
  const { start, end } = getPeriodBounds(periodOffset);

  const title = start.toLocaleDateString("id-ID", {
    month: "long",
    year: "numeric"
  });

  if ($("#periodTitle")) {
    $("#periodTitle").textContent = title;
  }

  if ($("#periodRange")) {
    $("#periodRange").textContent =
      formatDate(dateString(start)) + " – " +
      formatDate(dateString(end));
  }
}

function renderSummary() {
  const current = calculateTransactions(getPeriodTransactions());
  const all = calculateTransactions(transactions);

  if ($("#totalIncome")) {
    $("#totalIncome").textContent = money(current.income);
  }

  if ($("#totalExpense")) {
    $("#totalExpense").textContent = money(current.expense);
  }

  if ($("#periodBalance")) {
    $("#periodBalance").textContent = money(current.balance);
  }

  if ($("#totalBalance")) {
    $("#totalBalance").textContent = money(all.balance);
  }

  if ($("#incomeCount")) {
    $("#incomeCount").textContent =
      current.incomeCount + " transaksi";
  }

  if ($("#expenseCount")) {
    $("#expenseCount").textContent =
      current.expenseCount + " transaksi";
  }
}

function renderCategoryChart() {
  const element = $("#categoryChart");
  const legend = $("#categoryLegend");

  if (!element || !legend) return;

  const expenses = getPeriodTransactions().filter(
    item => getTransactionType(item) === "expense"
  );

  const totals = {};

  expenses.forEach(item => {
    const category = getTransactionCategory(item);
    totals[category] = (totals[category] || 0) +
      getTransactionAmount(item);
  });

  const entries = Object.entries(totals)
    .sort((a, b) => b[1] - a[1]);

  const total = entries.reduce((sum, item) => sum + item[1], 0);

  if ($("#categoryTotal")) {
    $("#categoryTotal").textContent = money(total);
  }

  if (!total) {
    element.style.background =
      "conic-gradient(var(--surface-3) 0 100%)";

    legend.innerHTML =
      '<p class="muted">Belum ada pengeluaran pada periode ini.</p>';

    return;
  }

  let accumulated = 0;

  const segments = entries.map(([category, amount], index) => {
    const start = accumulated;
    accumulated += amount / total * 100;

    return `${FIN_COLORS[index % FIN_COLORS.length]} ${start}% ${accumulated}%`;
  });

  element.style.background =
    `conic-gradient(${segments.join(",")})`;

  legend.innerHTML = entries.map(([category, amount], index) => `
    <div class="legend-item">
      <span class="legend-color"
        style="background:${FIN_COLORS[index % FIN_COLORS.length]}"></span>
      <span>${escapeHTML(category)} · ${money(amount)}</span>
    </div>
  `).join("");
}

function renderTrendChart() {
  const element = $("#trendChart");
  if (!element) return;

  const now = new Date();
  const periods = [];

  for (let i = 5; i >= 0; i--) {
    const offset = periodOffset - i;
    const date = new Date(
      now.getFullYear(),
      now.getMonth() + offset,
      1
    );

    const bounds = getPeriodBounds(offset);

    const items = transactions.filter(item => {
      const value = getTransactionDate(item);
      return value >= dateString(bounds.start) &&
        value <= dateString(bounds.end);
    });

    const summary = calculateTransactions(items);

    periods.push({
      label: date.toLocaleDateString("id-ID", {
        month: "short"
      }),
      income: summary.income,
      expense: summary.expense
    });
  }

  const maximum = Math.max(
    1,
    ...periods.map(item => Math.max(item.income, item.expense))
  );

  element.innerHTML = periods.map(item => {
    const incomeHeight = Math.max(3, item.income / maximum * 130);
    const expenseHeight = Math.max(3, item.expense / maximum * 130);

    return `
      <div class="trend-column">
        <div class="trend-bars">
          <div class="trend-bar income"
            style="height:${incomeHeight}px"
            title="Masuk: ${money(item.income)}"></div>
          <div class="trend-bar expense"
            style="height:${expenseHeight}px"
            title="Keluar: ${money(item.expense)}"></div>
        </div>
        <small>${escapeHTML(item.label)}</small>
      </div>
    `;
  }).join("");
}

function transactionHTML(item) {
  const type = getTransactionType(item);
  const description = getTransactionDescription(item);
  const amount = getTransactionAmount(item);
  const category = getTransactionCategory(item);

  return `
    <article class="transaction-item">
      <div class="transaction-icon">
        ${type === "income" ? "↗" : "↘"}
      </div>
      <div class="transaction-info">
        <b>${escapeHTML(description)}</b>
        <small>
          ${escapeHTML(category)} · ${formatDate(getTransactionDate(item))}
        </small>
      </div>
      <div class="transaction-amount ${type}">
        ${type === "income" ? "+" : "−"}${money(amount)}
      </div>
    </article>
  `;
}

function renderRecentTransactions() {
  const element = $("#recentTransactions");
  const empty = $("#recentEmpty");

  if (!element) return;

  const items = [...getPeriodTransactions()]
    .sort((a, b) =>
      getTransactionDate(b).localeCompare(getTransactionDate(a))
    )
    .slice(0, 6);

  element.innerHTML = items.map(transactionHTML).join("");

  if (empty) {
    empty.hidden = items.length > 0;
  }
}

function renderTransactionHistory() {
  const element = $("#transactionList");
  const empty = $("#transactionEmpty");

  if (!element) return;

  const items = [...transactions]
    .filter(item => {
      const typeMatches =
        activeFilter === "all" ||
        getTransactionType(item) === activeFilter;

      const searchable = [
        getTransactionDescription(item),
        getTransactionCategory(item),
        item.note || ""
      ].join(" ").toLowerCase();

      return typeMatches &&
        searchable.includes(searchText.toLowerCase());
    })
    .sort((a, b) =>
      getTransactionDate(b).localeCompare(getTransactionDate(a))
    );

  element.innerHTML = items.map(transactionHTML).join("");

  if (empty) {
    empty.hidden = items.length > 0;
  }
}

function renderDashboard() {
  renderPeriod();
  renderSummary();
  renderCategoryChart();
  renderTrendChart();
  renderRecentTransactions();
}

/* AKHIR BAGIAN 2/6 */
/* =====================================================
   BAGIAN 3/6 — ANGGARAN, PENGINGAT, CATATAN
   ===================================================== */

/* ---------- ANGGARAN ---------- */

function getBudgets() {
  return loadLocal(FIN_STORAGE.budgets, []);
}

function renderBudgets() {
  const element = $("#budgetList");
  if (!element) return;

  const budgets = getBudgets();
  const expenses = getPeriodTransactions().filter(
    item => getTransactionType(item) === "expense"
  );

  if (!budgets.length) {
    element.innerHTML =
      '<div class="empty-state">Belum ada anggaran. Tambahkan anggaran pertama lo.</div>';
    return;
  }

  element.innerHTML = budgets.map((budget, index) => {
    const used = expenses
      .filter(item =>
        getTransactionCategory(item).toLowerCase() ===
        String(budget.category).toLowerCase()
      )
      .reduce((sum, item) => sum + getTransactionAmount(item), 0);

    const limit = Number(budget.amount) || 0;
    const percent = limit > 0
      ? Math.min(100, used / limit * 100)
      : 0;

    const status = percent >= 100
      ? "danger"
      : percent >= 80
        ? "warning"
        : "";

    const message = percent >= 100
      ? "Anggaran terlampaui!"
      : percent >= 80
        ? "Hampir mencapai batas anggaran."
        : "Pengeluaran masih terkendali.";

    return `
      <div class="stack-item">
        <div style="flex:1;min-width:0">
          <b>${escapeHTML(budget.category)}</b>
          <small>${money(used)} dari ${money(limit)}</small>
          <div class="progress-track">
            <div class="progress-fill ${status}"
              style="width:${percent}%"></div>
          </div>
          <small>${Math.round(percent)}% · ${message}</small>
        </div>
        <button type="button" data-delete-budget="${index}"
          aria-label="Hapus anggaran">Hapus</button>
      </div>
    `;
  }).join("");
}

function addBudget(category, amount) {
  category = String(category || "").trim();
  amount = Number(amount);

  if (!category || !Number.isFinite(amount) || amount <= 0) {
    toast("Kategori dan nominal anggaran harus diisi.");
    return false;
  }

  const budgets = getBudgets();

  const existing = budgets.find(item =>
    item.category.toLowerCase() === category.toLowerCase()
  );

  if (existing) {
    existing.amount = amount;
  } else {
    budgets.push({ category, amount });
  }

  saveLocal(FIN_STORAGE.budgets, budgets);
  renderBudgets();
  toast("Anggaran berhasil disimpan.");

  return true;
}

function deleteBudget(index) {
  const budgets = getBudgets();

  if (index < 0 || index >= budgets.length) return;

  budgets.splice(index, 1);
  saveLocal(FIN_STORAGE.budgets, budgets);
  renderBudgets();

  toast("Anggaran dihapus.");
}

/* ---------- PENGINGAT TAGIHAN ---------- */

function getReminders() {
  return loadLocal(FIN_STORAGE.reminders, []);
}

function renderReminders() {
  const element = $("#reminderList");
  if (!element) return;

  const reminders = getReminders()
    .sort((a, b) => String(a.date).localeCompare(String(b.date)));

  if (!reminders.length) {
    element.innerHTML =
      '<div class="empty-state">Belum ada pengingat tagihan.</div>';
    return;
  }

  const today = todayISO();

  element.innerHTML = reminders.map((item, index) => {
    const overdue = item.date < today;

    return `
      <div class="stack-item">
        <div>
          <b>${escapeHTML(item.name)}</b>
          <small>${formatDate(item.date)}</small>
          <small>${money(item.amount || 0)}</small>
          ${overdue
            ? '<small style="color:var(--red)">Sudah melewati tanggal</small>'
            : ""}
        </div>
        <button type="button" data-delete-reminder="${index}">
          Hapus
        </button>
      </div>
    `;
  }).join("");
}

function addReminder(name, amount, date) {
  name = String(name || "").trim();
  amount = Number(amount) || 0;

  if (!name || !date) {
    toast("Nama tagihan dan tanggal wajib diisi.");
    return false;
  }

  const reminders = getReminders();

  reminders.push({
    id: crypto.randomUUID
      ? crypto.randomUUID()
      : String(Date.now()),
    name,
    amount,
    date
  });

  saveLocal(FIN_STORAGE.reminders, reminders);
  renderReminders();

  toast("Pengingat tagihan berhasil ditambahkan.");

  return true;
}

function deleteReminder(index) {
  const reminders = getReminders();

  if (index < 0 || index >= reminders.length) return;

  reminders.splice(index, 1);
  saveLocal(FIN_STORAGE.reminders, reminders);
  renderReminders();

  toast("Pengingat dihapus.");
}

/* ---------- CATATAN KEUANGAN ---------- */

function getNotes() {
  return loadLocal(FIN_STORAGE.notes, []);
}

function renderNotes() {
  const element = $("#noteList");
  if (!element) return;

  const notes = getNotes();

  if (!notes.length) {
    element.innerHTML =
      '<div class="empty-state">Belum ada catatan keuangan.</div>';
    return;
  }

  element.innerHTML = notes.map((note, index) => `
    <article class="stack-item">
      <div style="flex:1;min-width:0">
        <b>${escapeHTML(note.title)}</b>
        <small>${escapeHTML(note.body)}</small>
        <small>${formatDate(note.date)}</small>
        ${note.photo
          ? `<small><a href="${escapeHTML(note.photo)}" target="_blank" rel="noopener">Lihat foto bukti</a></small>`
          : ""}
      </div>
      <button type="button" data-delete-note="${index}">
        Hapus
      </button>
    </article>
  `).join("");
}

function addNote(title, body, photo = "") {
  title = String(title || "").trim();
  body = String(body || "").trim();

  if (!title || !body) {
    toast("Judul dan isi catatan wajib diisi.");
    return false;
  }

  const notes = getNotes();

  notes.unshift({
    id: crypto.randomUUID
      ? crypto.randomUUID()
      : String(Date.now()),
    title,
    body,
    photo,
    date: todayISO()
  });

  saveLocal(FIN_STORAGE.notes, notes);
  renderNotes();

  toast("Catatan berhasil disimpan.");

  return true;
}

function deleteNote(index) {
  const notes = getNotes();

  if (index < 0 || index >= notes.length) return;

  notes.splice(index, 1);
  saveLocal(FIN_STORAGE.notes, notes);
  renderNotes();

  toast("Catatan dihapus.");
}

/* ---------- AKHIR BAGIAN 3/6 ---------- */
/* =====================================================
   BAGIAN 4/6 — LAPORAN DAN EKSPOR
   ===================================================== */

function getReportData(offset = periodOffset) {
  const period = getPeriodBounds(offset);
  const items = getPeriodTransactions(offset);

  const income = items.filter(
    item => getTransactionType(item) === "income"
  );

  const expenses = items.filter(
    item => getTransactionType(item) === "expense"
  );

  const totalIncome = income.reduce(
    (sum, item) => sum + getTransactionAmount(item), 0
  );

  const totalExpense = expenses.reduce(
    (sum, item) => sum + getTransactionAmount(item), 0
  );

  const previousItems = getPeriodTransactions(offset + 1);

  const previousIncome = previousItems
    .filter(item => getTransactionType(item) === "income")
    .reduce((sum, item) => sum + getTransactionAmount(item), 0);

  const previousExpense = previousItems
    .filter(item => getTransactionType(item) === "expense")
    .reduce((sum, item) => sum + getTransactionAmount(item), 0);

  const previousNet = previousIncome - previousExpense;

  return {
    start: period.start,
    end: period.end,
    items,
    income,
    expenses,
    totalIncome,
    totalExpense,
    net: totalIncome - totalExpense,
    previousNet,
    comparison: (totalIncome - totalExpense) - previousNet
  };
}

function reportTransactionRow(item) {
  return `
    <tr>
      <td>${formatDate(getTransactionDate(item))}</td>
      <td>${escapeHTML(getTransactionDescription(item))}</td>
      <td>${escapeHTML(getTransactionCategory(item))}</td>
      <td>${money(getTransactionAmount(item))}</td>
    </tr>
  `;
}

function renderReport() {
  const element = $("#reportContent");
  if (!element) return;

  const report = getReportData();

  const incomeRows = report.income.length
    ? report.income.map(reportTransactionRow).join("")
    : '<tr><td colspan="4">Belum ada pemasukan.</td></tr>';

  const expenseRows = report.expenses.length
    ? report.expenses.map(reportTransactionRow).join("")
    : '<tr><td colspan="4">Belum ada pengeluaran.</td></tr>';

  const comparisonLabel = report.comparison > 0
    ? "Naik"
    : report.comparison < 0
      ? "Turun"
      : "Tidak berubah";

  element.innerHTML = `
    <section class="report-summary">
      <h3>Laporan ${formatDate(dateString(report.start))} – ${formatDate(dateString(report.end))}</h3>

      <div class="summary-grid">
        <div class="summary-card">
          <small>Total pemasukan</small>
          <strong>${money(report.totalIncome)}</strong>
        </div>
        <div class="summary-card">
          <small>Total pengeluaran</small>
          <strong>${money(report.totalExpense)}</strong>
        </div>
        <div class="summary-card">
          <small>Selisih periode</small>
          <strong>${money(report.net)}</strong>
        </div>
        <div class="summary-card">
          <small>Perbandingan periode sebelumnya</small>
          <strong>${comparisonLabel} ${money(Math.abs(report.comparison))}</strong>
        </div>
      </div>
    </section>

    <section class="report-section">
      <h3>Rincian pemasukan</h3>
      <div class="table-scroll">
        <table>
          <thead>
            <tr>
              <th>Tanggal</th>
              <th>Keterangan</th>
              <th>Kategori</th>
              <th>Nominal</th>
            </tr>
          </thead>
          <tbody>${incomeRows}</tbody>
          <tfoot>
            <tr>
              <th colspan="3">Total pemasukan</th>
              <th>${money(report.totalIncome)}</th>
            </tr>
          </tfoot>
        </table>
      </div>
    </section>

    <section class="report-section">
      <h3>Rincian pengeluaran</h3>
      <div class="table-scroll">
        <table>
          <thead>
            <tr>
              <th>Tanggal</th>
              <th>Keterangan</th>
              <th>Kategori</th>
              <th>Nominal</th>
            </tr>
          </thead>
          <tbody>${expenseRows}</tbody>
          <tfoot>
            <tr>
              <th colspan="3">Total pengeluaran</th>
              <th>${money(report.totalExpense)}</th>
            </tr>
          </tfoot>
        </table>
      </div>
    </section>
  `;
}

function csvEscape(value) {
  const text = String(value ?? "");
  return '"' + text.replace(/"/g, '""') + '"';
}

function exportReportCSV() {
  const report = getReportData();

  const rows = [
    ["Jenis", "Tanggal", "Keterangan", "Kategori", "Nominal"],
    ...report.items.map(item => [
      getTransactionType(item) === "income"
        ? "Pemasukan"
        : "Pengeluaran",
      getTransactionDate(item),
      getTransactionDescription(item),
      getTransactionCategory(item),
      getTransactionAmount(item)
    ])
  ];

  rows.push([]);
  rows.push(["Total pemasukan", "", "", "", report.totalIncome]);
  rows.push(["Total pengeluaran", "", "", "", report.totalExpense]);
  rows.push(["Selisih periode", "", "", "", report.net]);

  const csv = "\uFEFF" + rows
    .map(row => row.map(csvEscape).join(","))
    .join("\r\n");

  const blob = new Blob([csv], {
    type: "text/csv;charset=utf-8;"
  });

  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");

  link.href = url;
  link.download = "fin-management-laporan-" +
    dateString(report.start) + ".csv";

  document.body.appendChild(link);
  link.click();
  link.remove();

  URL.revokeObjectURL(url);

  toast("Laporan CSV berhasil dibuat.");
}

/* ---------- AKHIR BAGIAN 4/6 ---------- */
/* =====================================================
   BAGIAN 5/6 — SCAN STRUK MULTIBAHASA
   ===================================================== */


function setOCRStatus(message) {
  const status = $("#ocrProgress");
  if (status) status.textContent = message;
}

function openReceiptScanner() {
  const dialog = $("#scanDialog");

  if (!dialog) {
    toast("Jendela scan struk tidak ditemukan.");
    return;
  }

  if (!dialog.open) {
    dialog.showModal();
  }
}

async function scanReceipt(file) {
  if (!file || !file.type.startsWith("image/")) {
    toast("Pilih gambar struk yang valid.");
    return;
  }

  if (!window.Tesseract) {
    toast("Mesin OCR belum tersedia. Periksa koneksi internet.");
    return;
  }

  ocrImage = file;

  const preview = $("#receiptPreview");
  const editor = $("#ocrEditor");
  const textInput = $("#ocrText");
  const merchantInput = $("#ocrMerchant");
  const dateInput = $("#ocrDate");
  const currencyInput = $("#ocrCurrency");
  const totalInput = $("#ocrTotal");
  const languageInput = $("#ocrLanguages");

  if (preview) {
    if (preview.dataset.objectUrl) {
      URL.revokeObjectURL(preview.dataset.objectUrl);
    }

    const imageUrl = URL.createObjectURL(file);
    preview.src = imageUrl;
    preview.dataset.objectUrl = imageUrl;
    preview.hidden = false;
  }

  if (editor) editor.hidden = true;

  setOCRStatus("Menyiapkan mesin pembaca struk...");

  try {
    const languages = languageInput?.value || "jpn+ind+eng";

    const result = await Tesseract.recognize(file, languages, {
      logger: message => {
        if (message.status === "recognizing text") {
          const percent = Math.round(
            (message.progress || 0) * 100
          );

          setOCRStatus("Sedang membaca struk: " + percent + "%");
        }
      }
    });

    const text = result.data.text || "";

    if (!text.trim()) {
      setOCRStatus("Teks tidak terbaca. Coba foto lebih jelas.");
      return;
    }

    const amount = extractReceiptTotal(text);
    const date = extractReceiptDate(text);
    const merchant = extractReceiptMerchant(text);

    if (textInput) textInput.value = text;
    if (merchantInput) merchantInput.value = merchant;
    if (dateInput) dateInput.value = date;
    if (totalInput) totalInput.value = amount ?? "";

    if (currencyInput) {
      currencyInput.value =
        /[¥￥]/.test(text) ? "JPY" :
        /Rp/i.test(text) ? "IDR" :
        /\$/.test(text) ? "USD" :
        /€/.test(text) ? "EUR" : "";
    }

    if (editor) editor.hidden = false;

    setOCRStatus(
      "Pembacaan selesai. Periksa dan koreksi hasil sebelum menyimpan."
    );

  } catch (error) {
    console.error("OCR error:", error);
    setOCRStatus(
      "Gagal membaca struk. Periksa koneksi atau coba gambar lain."
    );
  }
}

function extractReceiptTotal(text) {
  const lines = text.split(/\r?\n/).map(line => line.trim());

  const patterns = [
    /(?:合計|総計|お会計|今回のお買上|お支払額|total|grand total|amount due)[^\d¥￥]*[¥￥]?\s*([\d,]+(?:\.\d{1,2})?)/i,
    /[¥￥]\s*([\d,]+)/
  ];

  for (const line of lines) {
    for (const pattern of patterns) {
      const match = line.match(pattern);

      if (match) {
        const value = Number(match[1].replace(/,/g, ""));

        if (Number.isFinite(value) && value > 0) {
          return value;
        }
      }
    }
  }

  return null;
}

function extractReceiptDate(text) {
  const patterns = [
    /(\d{4})[年/.-](\d{1,2})[月/.-](\d{1,2})日?/,
    /(\d{4})(\d{2})(\d{2})/
  ];

  for (const pattern of patterns) {
    const match = text.match(pattern);

    if (match) {
      const year = match[1];
      const month = String(match[2]).padStart(2, "0");
      const day = String(match[3]).padStart(2, "0");

      return `${year}-${month}-${day}`;
    }
  }

  return todayISO();
}

function extractReceiptMerchant(text) {
  const lines = text.split(/\r?\n/)
    .map(line => line.trim())
    .filter(line => line.length > 1);

  return lines[0] || "";
}

async function saveReceiptAsTransaction() {
  const merchant = $("#ocrMerchant")?.value.trim() || "Belanja";
  const receiptTotal = Number($("#ocrTotal")?.value || 0);
  const receiptDate = $("#ocrDate")?.value || todayISO();
  const receiptCurrency = $("#ocrCurrency")?.value || "JPY";
  const walletAmountInput = $("#ocrWalletAmount")?.value.trim();
  const receiptText = $("#ocrText")?.value.trim() || "";

  if (!receiptTotal || receiptTotal <= 0) {
    toast("Nominal struk belum benar.");
    return;
  }

  let amount = receiptTotal;
  const walletCurrency = currency || "IDR";

  if (receiptCurrency !== walletCurrency) {
    amount = Number(walletAmountInput);

    if (!amount || amount <= 0) {
      toast(
        "Mata uang struk berbeda. Isi nominal hasil konversi ke mata uang dompet."
      );
      return;
    }
  }

  const note = [
    "Scan struk",
    `Nominal asli: ${money(receiptTotal, receiptCurrency)}`,
    `Mata uang asli: ${receiptCurrency}`,
    receiptText ? `Teks struk: ${receiptText}` : ""
  ].filter(Boolean).join("\n");

  const saveButton = $("#saveOcrTransaction");
  if (saveButton) saveButton.disabled = true;

  try {
    await saveTransactionToDatabase({
      description: merchant,
      amount,
      type: "expense",
      category: detectTransactionCategory(merchant),
      date: receiptDate,
      note
    });

    await loadTransactions();

    renderDashboard();
    renderTransactionHistory();
    renderReport();

    const dialog = $("#scanDialog");
    if (dialog?.open) dialog.close();

    toast("Transaksi dari struk berhasil disimpan.");
  } catch (error) {
    console.error("Gagal menyimpan hasil scan:", error);
    toast("Gagal menyimpan: " + (error.message || "Periksa koneksi."));
  } finally {
    if (saveButton) saveButton.disabled = false;
  }
}

/* ---------- AKHIR BAGIAN 5/6 ---------- */
/* =====================================================
   BAGIAN 6/6 — EVENT, NAVIGASI, DAN INISIALISASI
   ===================================================== */

/* ---------- NAVIGASI HALAMAN ---------- */

function showView(viewName) {
  $$(".view").forEach(section => {
    section.hidden = section.id !== "view-" + viewName;
  });

  $$(".nav-item, [data-view]").forEach(button => {
    const target = button.dataset.view;
    if (target) {
      button.classList.toggle("active", target === viewName);
    }
  });

  const renderers = {
    dashboard: renderDashboard,
    transactions: renderTransactionHistory,
    budgets: renderBudgets,
    reports: renderReport,
    reminders: renderReminders,
    notes: renderNotes
  };

  if (renderers[viewName]) renderers[viewName]();

  const menu = $("#sidebar");
  if (menu) menu.classList.remove("open");

  window.scrollTo({ top: 0, behavior: "smooth" });
}

/* ---------- EVENT DELEGATION ---------- */

document.addEventListener("click", event => {
  const viewButton = event.target.closest("[data-view]");

  if (viewButton) {
    event.preventDefault();
    showView(viewButton.dataset.view);
    return;
  }

  const deleteBudgetButton =
    event.target.closest("[data-delete-budget]");

  if (deleteBudgetButton) {
    deleteBudget(Number(deleteBudgetButton.dataset.deleteBudget));
    return;
  }

  const deleteReminderButton =
    event.target.closest("[data-delete-reminder]");

  if (deleteReminderButton) {
    deleteReminder(Number(deleteReminderButton.dataset.deleteReminder));
    return;
  }

  const deleteNoteButton =
    event.target.closest("[data-delete-note]");

  if (deleteNoteButton) {
    deleteNote(Number(deleteNoteButton.dataset.deleteNote));
    return;
  }
});

/* ---------- TRANSAKSI CEPAT ---------- */

const quickForm = $("#quickForm");

if (quickForm) {
  quickForm.addEventListener("submit", async event => {
    event.preventDefault();

    const input = $("#quickInput");
    if (!input || !input.value.trim()) return;

    const success = await addQuick(input.value);

    if (success) input.value = "";
  });
}

/* ---------- PENCARIAN DAN FILTER ---------- */

const searchInput =
  $("#searchTransactions") || $("#transactionSearch");

if (searchInput) {
  searchInput.addEventListener("input", event => {
    searchText = event.target.value.trim().toLowerCase();
    renderTransactionHistory();
  });
}

const filterSelect = $("#transactionFilter");

if (filterSelect) {
  filterSelect.addEventListener("change", event => {
    activeFilter = event.target.value || "all";
    renderTransactionHistory();
  });
}

/* ---------- PERIODE LAPORAN ---------- */

const previousPeriod = $("#prevPeriod");
const nextPeriod = $("#nextPeriod");

if (previousPeriod) {
  previousPeriod.addEventListener("click", () => {
    periodOffset += 1;
    renderDashboard();
    renderReport();
  });
}

if (nextPeriod) {
  nextPeriod.addEventListener("click", () => {
    if (periodOffset > 0) {
      periodOffset -= 1;
      renderDashboard();
      renderReport();
    }
  });
}
const currentPeriodButton = $("#currentPeriod");

if (currentPeriodButton) {
  currentPeriodButton.addEventListener("click", () => {
    periodOffset = 0;
    renderDashboard();
    renderReport();
  });
}
/* ---------- TEMA ---------- */

const themeButton = $("#themeToggle");

if (themeButton) {
  themeButton.addEventListener("click", () => {
    setTheme(theme === "dark" ? "light" : "dark");
  });
}

/* ---------- ANGGARAN ---------- */

const budgetForm = $("#budgetForm");

if (budgetForm) {
  budgetForm.addEventListener("submit", event => {
    event.preventDefault();

    const category = $("#budgetCategory")?.value;
    const amount = $("#budgetAmount")?.value;

    if (addBudget(category, amount)) {
      budgetForm.reset();
    }
  });
}

/* ---------- PENGINGAT ---------- */

const reminderForm = $("#reminderForm");

if (reminderForm) {
  reminderForm.addEventListener("submit", event => {
    event.preventDefault();

    const name = $("#reminderName")?.value;
    const amount = $("#reminderAmount")?.value;
    const date = $("#reminderDate")?.value;

    if (addReminder(name, amount, date)) {
      reminderForm.reset();
    }
  });
}

/* ---------- CATATAN ---------- */

const noteForm = $("#noteForm");

if (noteForm) {
  noteForm.addEventListener("submit", event => {
    event.preventDefault();

    const title = $("#noteTitle")?.value;
    const body = $("#noteBody")?.value;

    if (addNote(title, body)) {
      noteForm.reset();
    }
  });
}

/* ---------- SCAN STRUK ---------- */

const receiptInput = $("#receiptFile");
const scanButton = $("#runOcr");

const scanOpenButton = $("#scanOpen");

if (scanOpenButton) {
  scanOpenButton.addEventListener("click", openReceiptScanner);
}
if (scanButton) {
  scanButton.addEventListener("click", async event => {
    event.preventDefault();

    const file = receiptInput?.files?.[0];

    if (!file) {
      toast("Ambil foto atau pilih gambar struk terlebih dahulu.");
      return;
    }

    scanButton.disabled = true;

    try {
      await scanReceipt(file);
    } finally {
      scanButton.disabled = false;
    }
  });
}
const saveOcrButton = $("#saveOcrTransaction");

if (saveOcrButton) {
  saveOcrButton.addEventListener("click", async event => {
    event.preventDefault();
    await saveReceiptAsTransaction();
  });
}
/* ---------- EKSPOR LAPORAN ---------- */
const transactionsCsvButton = $("#transactionsCsv");

if (transactionsCsvButton) {
  transactionsCsvButton.addEventListener("click", () => {
    const rows = [
      ["Tanggal", "Keterangan", "Jenis", "Kategori", "Nominal"],
      ...transactions.map(item => [
        item.date || item.transaction_date || "",
        item.description || "",
        item.type || "",
        item.category || "",
        item.amount || 0
      ])
    ];

    const csv = rows.map(row =>
      row.map(csvEscape).join(",")
    ).join("\n");

    const blob = new Blob(
      ["\uFEFF" + csv],
      { type: "text/csv;charset=utf-8;" }
    );

    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");

    link.href = url;
    link.download = "riwayat-transaksi.csv";
    link.click();

    URL.revokeObjectURL(url);
  });
}
const csvButton = $("#reportCsv");
const printButton = $("#printReport");

if (printButton) {
  printButton.addEventListener("click", () => {
    window.print();
  });
}
if (csvButton) {
  csvButton.addEventListener("click", exportReportCSV);
}

/* ---------- SIKLUS LAPORAN ---------- */

const cycleInput = $("#cycleDay");

if (cycleInput) {
  cycleInput.value = cycleDay;

  cycleInput.addEventListener("change", event => {
    const value = Math.min(
      28,
      Math.max(1, Number(event.target.value) || 1)
    );

    cycleDay = value;
    localStorage.setItem(FIN_STORAGE.cycle, String(value));

    renderDashboard();
    renderReport();

    toast("Siklus laporan berhasil diperbarui.");
  });
}

/* ---------- MATA UANG ---------- */

const currencySelect = $("#currencySelect");

if (currencySelect) {
  currencySelect.value = currency;

  currencySelect.addEventListener("change", event => {
    const value = event.target.value;

    if (!FIN_CURRENCY[value]) return;

    currency = value;
    localStorage.setItem(FIN_STORAGE.currency, value);

    renderDashboard();
    renderTransactionHistory();
    renderReport();
  });
}

/* ---------- BAHASA ---------- */

const languageSelect = $("#languageSelect");

if (languageSelect) {
  languageSelect.value = currentLanguage;

  languageSelect.addEventListener("change", event => {
    currentLanguage = event.target.value;
    localStorage.setItem(
      FIN_STORAGE.language,
      currentLanguage
    );

    if (window.FinLanguage &&
        typeof window.FinLanguage.setLanguage === "function") {
      window.FinLanguage.setLanguage(currentLanguage);
    }

    toast("Bahasa aplikasi diperbarui.");
  });
}

/* ---------- INISIALISASI ---------- */

async function initializeFinManagement() {
  setTheme(theme);

  try {
    if (!window.FinDB ||
        typeof window.FinDB.initialize !== "function") {
      throw new Error("Koneksi database belum tersedia.");
    }

    await window.FinDB.initialize();

    if (typeof window.FinDB.getCurrentUser === "function") {
      currentUser = await window.FinDB.getCurrentUser();
    }

    if (typeof window.FinDB.getCurrentWallet === "function") {
      currentWallet = await window.FinDB.getCurrentWallet();
    }

    await loadTransactions();

    if (typeof window.FinDB.getTransactionLogs === "function") {
      logs = await window.FinDB.getTransactionLogs();
    }

    renderDashboard();
    renderTransactionHistory();
    renderBudgets();
    renderReminders();
    renderNotes();
    renderReport();
$$("[data-filter]").forEach(button => {
  button.addEventListener("click", () => {
    activeFilter = button.dataset.filter;

    $$("[data-filter]").forEach(item => {
      item.classList.toggle("active", item === button);
    });

    renderTransactionHistory();
  });
});
    showView("dashboard");

    console.log("Fin.Management V2 berhasil diinisialisasi.");

  } catch (error) {
    console.error("Inisialisasi Fin.Management gagal:", error);

    toast(
      "Gagal memuat data: " +
      (error.message || "Periksa koneksi database.")
    );
  }
}

if (document.readyState === "loading") {
  document.addEventListener(
    "DOMContentLoaded",
    initializeFinManagement,
    { once: true }
  );
} else {
  initializeFinManagement();
}

/* ---------- AKHIR BAGIAN 6/6 ---------- */
