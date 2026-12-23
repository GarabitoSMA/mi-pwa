// IndexedDB setup
const DB_NAME = 'FinanzasDB';
const DB_VERSION = 1;
let db;

function openDB() {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onerror = () => reject(request.error);
    request.onsuccess = () => resolve(request.result);
    request.onupgradeneeded = (e) => {
      const database = e.target.result;
      if (!database.objectStoreNames.contains('transactions')) {
        database.createObjectStore('transactions', { keyPath: 'id', autoIncrement: true });
      }
      if (!database.objectStoreNames.contains('categories')) {
        const store = database.createObjectStore('categories', { keyPath: 'id', autoIncrement: true });
        store.createIndex('type', 'type');
      }
    };
  });
}

async function initDB() {
  db = await openDB();
  const cats = await getAll('categories');
  if (cats.length === 0) {
    const defaults = [
      { name: 'Salario', type: 'income' },
      { name: 'Otros ingresos', type: 'income' },
      { name: 'Alimentación', type: 'expense' },
      { name: 'Transporte', type: 'expense' },
      { name: 'Vivienda', type: 'expense' },
      { name: 'Servicios', type: 'expense' },
      { name: 'Entretenimiento', type: 'expense' },
      { name: 'Salud', type: 'expense' },
      { name: 'Otros', type: 'expense' }
    ];
    for (const c of defaults) await add('categories', c);
  }
}

function getAll(storeName) {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, 'readonly');
    const store = tx.objectStore(storeName);
    const req = store.getAll();
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

function add(storeName, item) {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, 'readwrite');
    const store = tx.objectStore(storeName);
    const req = store.add(item);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

function update(storeName, item) {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, 'readwrite');
    const store = tx.objectStore(storeName);
    const req = store.put(item);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

function remove(storeName, id) {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, 'readwrite');
    const store = tx.objectStore(storeName);
    const req = store.delete(id);
    req.onsuccess = () => resolve();
    req.onerror = () => reject(req.error);
  });
}

// Navigation
document.querySelectorAll('.nav-btn').forEach(btn => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('.nav-btn').forEach(b => b.classList.remove('active'));
    document.querySelectorAll('.view').forEach(v => v.classList.remove('active'));
    btn.classList.add('active');
    document.getElementById('view-' + btn.dataset.view).classList.add('active');
    if (btn.dataset.view === 'dashboard') renderDashboard();
    if (btn.dataset.view === 'transactions') renderTransactions();
    if (btn.dataset.view === 'categories') renderCategories();
    if (btn.dataset.view === 'reports') renderReports();
  });
});

// Dashboard
async function renderDashboard() {
  const txs = await getAll('transactions');
  const total = txs.reduce((s, t) => s + (t.type === 'income' ? t.amount : -t.amount), 0);
  const balEl = document.getElementById('total-balance');
  balEl.textContent = formatMoney(total);
  balEl.className = 'big-amount ' + (total >= 0 ? 'positive' : 'negative');

  const now = new Date();
  const month = now.toISOString().slice(0, 7);
  const monthTxs = txs.filter(t => t.date.startsWith(month));
  const income = monthTxs.filter(t => t.type === 'income').reduce((s, t) => s + t.amount, 0);
  const expense = monthTxs.filter(t => t.type === 'expense').reduce((s, t) => s + t.amount, 0);
  document.getElementById('month-income').textContent = formatMoney(income);
  document.getElementById('month-expense').textContent = formatMoney(expense);
  document.getElementById('month-balance').textContent = formatMoney(income - expense);

  const recent = [...txs].sort((a, b) => new Date(b.date) - new Date(a.date)).slice(0, 5);
  const cont = document.getElementById('recent-transactions');
  cont.innerHTML = recent.length ? recent.map(t => `
    <div class="item">
      <div class="item-info">
        <div class="item-title">${t.category}</div>
        <div class="item-sub">${formatDate(t.date)}${t.description ? ' · ' + t.description : ''}</div>
      </div>
      <div class="item-amount ${t.type}">${t.type === 'income' ? '+' : '-'}${formatMoney(t.amount)}</div>
    </div>
  `).join('') : '<div class="empty">Sin transacciones</div>';
}

// Transactions
async function renderTransactions() {
  const txs = await getAll('transactions');
  const sorted = [...txs].sort((a, b) => new Date(b.date) - new Date(a.date));
  const list = document.getElementById('transaction-list');
  list.innerHTML = sorted.length ? sorted.map(t => `
    <div class="item">
      <div class="item-info">
        <div class="item-title">${t.category}</div>
        <div class="item-sub">${formatDate(t.date)}${t.description ? ' · ' + t.description : ''}</div>
      </div>
      <div class="item-amount ${t.type}">${t.type === 'income' ? '+' : '-'}${formatMoney(t.amount)}</div>
      <div class="item-actions">
        <button onclick="editTransaction(${t.id})">✎</button>
        <button onclick="deleteTransaction(${t.id})">✕</button>
      </div>
    </div>
  `).join('') : '<div class="empty">No hay transacciones</div>';
}

async function openTransactionModal(tx = null) {
  const cats = await getAll('categories');
  const select = document.getElementById('tx-category');
  select.innerHTML = cats.map(c => `<option value="${c.name}" data-type="${c.type}">${c.name}</option>`).join('');
  document.getElementById('modal-transaction-title').textContent = tx ? 'Editar transacción' : 'Nueva transacción';
  document.getElementById('tx-id').value = tx ? tx.id : '';
  document.getElementById('tx-type').value = tx ? tx.type : 'expense';
  document.getElementById('tx-amount').value = tx ? tx.amount : '';
  document.getElementById('tx-category').value = tx ? tx.category : '';
  document.getElementById('tx-description').value = tx ? (tx.description || '') : '';
  document.getElementById('tx-date').value = tx ? tx.date : new Date().toISOString().slice(0, 10);
  document.getElementById('modal-transaction').classList.remove('hidden');
}

document.getElementById('btn-new-transaction').addEventListener('click', () => openTransactionModal());
document.getElementById('btn-cancel-tx').addEventListener('click', () => document.getElementById('modal-transaction').classList.add('hidden'));

document.getElementById('form-transaction').addEventListener('submit', async (e) => {
  e.preventDefault();
  const id = document.getElementById('tx-id').value;
  const tx = {
    type: document.getElementById('tx-type').value,
    amount: parseFloat(document.getElementById('tx-amount').value),
    category: document.getElementById('tx-category').value,
    description: document.getElementById('tx-description').value.trim(),
    date: document.getElementById('tx-date').value
  };
  if (id) {
    tx.id = Number(id);
    await update('transactions', tx);
  } else {
    await add('transactions', tx);
  }
  document.getElementById('modal-transaction').classList.add('hidden');
  renderTransactions();
  renderDashboard();
});

async function editTransaction(id) {
  const txs = await getAll('transactions');
  const tx = txs.find(t => t.id === id);
  if (tx) openTransactionModal(tx);
}

async function deleteTransaction(id) {
  if (confirm('¿Eliminar esta transacción?')) {
    await remove('transactions', id);
    renderTransactions();
    renderDashboard();
  }
}

// Categories
async function renderCategories() {
  const cats = await getAll('categories');
  const list = document.getElementById('category-list');
  list.innerHTML = cats.map(c => `
    <div class="item">
      <div class="item-info">
        <div class="item-title">${c.name}</div>
        <div class="item-sub">${c.type === 'income' ? 'Ingreso' : 'Gasto'}</div>
      </div>
      <div class="item-actions">
        <button onclick="deleteCategory(${c.id})">✕</button>
      </div>
    </div>
  `).join('');
}

document.getElementById('btn-new-category').addEventListener('click', () => document.getElementById('modal-category').classList.remove('hidden'));
document.getElementById('btn-cancel-cat').addEventListener('click', () => document.getElementById('modal-category').classList.add('hidden'));

document.getElementById('form-category').addEventListener('submit', async (e) => {
  e.preventDefault();
  await add('categories', {
    name: document.getElementById('cat-name').value.trim(),
    type: document.getElementById('cat-type').value
  });
  document.getElementById('modal-category').classList.add('hidden');
  document.getElementById('form-category').reset();
  renderCategories();
});

async function deleteCategory(id) {
  if (confirm('¿Eliminar esta categoría?')) {
    await remove('categories', id);
    renderCategories();
  }
}

// Reports
document.getElementById('report-month').value = new Date().toISOString().slice(0, 7);
document.getElementById('report-month').addEventListener('change', renderReports);

async function renderReports() {
  const month = document.getElementById('report-month').value;
  const txs = await getAll('transactions');
  const monthTxs = txs.filter(t => t.date.startsWith(month));
  const income = monthTxs.filter(t => t.type === 'income').reduce((s, t) => s + t.amount, 0);
  const expense = monthTxs.filter(t => t.type === 'expense').reduce((s, t) => s + t.amount, 0);
  document.getElementById('report-summary').innerHTML = `
    <div class="stats">
      <div><span>Ingresos</span><strong class="positive">${formatMoney(income)}</strong></div>
      <div><span>Gastos</span><strong class="negative">${formatMoney(expense)}</strong></div>
      <div><span>Balance</span><strong>${formatMoney(income - expense)}</strong></div>
    </div>
  `;
  const byCat = {};
  monthTxs.forEach(t => {
    if (!byCat[t.category]) byCat[t.category] = 0;
    byCat[t.category] += t.type === 'income' ? t.amount : -t.amount;
  });
  const cont = document.getElementById('report-categories');
  cont.innerHTML = Object.keys(byCat).length ? Object.entries(byCat).map(([cat, amt]) => `
    <div class="item">
      <div class="item-title">${cat}</div>
      <div class="item-amount ${amt >= 0 ? 'positive' : 'negative'}">${formatMoney(amt)}</div>
    </div>
  `).join('') : '<div class="empty">Sin datos en este mes</div>';
}

// Settings - Export / Import
document.getElementById('btn-export').addEventListener('click', async () => {
  const data = {
    transactions: await getAll('transactions'),
    categories: await getAll('categories'),
    exportedAt: new Date().toISOString()
  };
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `finanzas-${new Date().toISOString().slice(0,10)}.json`;
  a.click();
});

document.getElementById('btn-import').addEventListener('click', () => document.getElementById('import-file').click());
document.getElementById('import-file').addEventListener('change', async (e) => {
  const file = e.target.files[0];
  if (!file) return;
  const text = await file.text();
  try {
    const data = JSON.parse(text);
    if (confirm('Esto reemplazará todos los datos actuales. ¿Continuar?')) {
      // Clear and re-add (simple approach)
      const txStore = db.transaction(['transactions', 'categories'], 'readwrite');
      txStore.objectStore('transactions').clear();
      txStore.objectStore('categories').clear();
      for (const t of data.transactions || []) await add('transactions', t);
      for (const c of data.categories || []) await add('categories', c);
      alert('Datos importados correctamente');
      location.reload();
    }
  } catch (err) {
    alert('Archivo inválido');
  }
});

// Helpers
function formatMoney(n) {
  return '$' + Number(n).toFixed(2);
}
function formatDate(d) {
  return new Date(d + 'T00:00:00').toLocaleDateString('es-ES');
}

// Init
initDB().then(() => {
  renderDashboard();
  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('./service-worker.js');
  }
});