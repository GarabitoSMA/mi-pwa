const DB_NAME = 'FinanzasDB';
const DB_VERSION = 2;
let db;
let currentFilter = 'all';

function openDB() {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onerror = () => reject(req.error);
    req.onsuccess = () => resolve(req.result);
    req.onupgradeneeded = (e) => {
      const database = e.target.result;
      if (!database.objectStoreNames.contains('products')) {
        database.createObjectStore('products', { keyPath: 'id', autoIncrement: true });
      }
      if (!database.objectStoreNames.contains('transactions')) {
        const store = database.createObjectStore('transactions', { keyPath: 'id', autoIncrement: true });
        store.createIndex('productId', 'productId');
      }
    };
  });
}

async function init() {
  db = await openDB();
  renderDashboard();
  renderAdvice();
  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('./service-worker.js');
  }
}

function getAll(store) {
  return new Promise((res, rej) => {
    const tx = db.transaction(store, 'readonly');
    const r = tx.objectStore(store).getAll();
    r.onsuccess = () => res(r.result);
    r.onerror = () => rej(r.error);
  });
}
function addItem(store, item) {
  return new Promise((res, rej) => {
    const tx = db.transaction(store, 'readwrite');
    const r = tx.objectStore(store).add(item);
    r.onsuccess = () => res(r.result);
    r.onerror = () => rej(r.error);
  });
}
function updateItem(store, item) {
  return new Promise((res, rej) => {
    const tx = db.transaction(store, 'readwrite');
    const r = tx.objectStore(store).put(item);
    r.onsuccess = () => res();
    r.onerror = () => rej(r.error);
  });
}
function deleteItem(store, id) {
  return new Promise((res, rej) => {
    const tx = db.transaction(store, 'readwrite');
    const r = tx.objectStore(store).delete(id);
    r.onsuccess = () => res();
    r.onerror = () => rej(r.error);
  });
}

// Tabs
document.querySelectorAll('.tab').forEach(tab => {
  tab.addEventListener('click', () => {
    document.querySelectorAll('.tab').forEach(t => t.classList.remove('active'));
    tab.classList.add('active');
    currentFilter = tab.dataset.filter;
    renderDashboard();
  });
});

// Navigation
document.querySelectorAll('.nav-btn').forEach(btn => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('.nav-btn').forEach(b => b.classList.remove('active'));
    document.querySelectorAll('.view').forEach(v => v.classList.remove('active'));
    btn.classList.add('active');
    document.getElementById('view-' + btn.dataset.view).classList.add('active');
    if (btn.dataset.view === 'advice') renderAdvice();
  });
});

async function renderDashboard() {
  const products = await getAll('products');
  const filtered = currentFilter === 'all' ? products : products.filter(p => p.type === currentFilter);

  // Summary
  const accounts = products.filter(p => p.type === 'account');
  const cards = products.filter(p => p.type === 'card');
  const loans = products.filter(p => p.type === 'loan');
  const totalAccounts = accounts.reduce((s, p) => s + Number(p.balance), 0);
  const totalDebt = [...cards, ...loans].reduce((s, p) => s + Math.abs(Number(p.balance)), 0);

  document.getElementById('summary-cards').innerHTML = `
    <div class="summary-card"><span>Disponible</span><strong class="positive">${formatMoney(totalAccounts)}</strong></div>
    <div class="summary-card"><span>Deuda total</span><strong class="negative">${formatMoney(totalDebt)}</strong></div>
  `;

  const list = document.getElementById('products-list');
  if (!filtered.length) {
    list.innerHTML = '<div class="empty">No hay productos en esta categoría</div>';
    return;
  }
  list.innerHTML = filtered.map(p => `
    <div class="product-card">
      <div class="product-info">
        <div class="product-name">${p.name} <span class="badge ${p.type}">${typeLabel(p.type)}</span></div>
        <div class="product-meta">${p.paymentDate ? 'Pago: ' + formatDate(p.paymentDate) : 'Sin fecha de pago'}</div>
      </div>
      <div class="product-balance ${p.type === 'account' ? 'positive' : 'negative'}">${formatMoney(p.balance)}</div>
    </div>
  `).join('');
}

function typeLabel(t) {
  return t === 'account' ? 'Cuenta' : t === 'card' ? 'Tarjeta' : 'Préstamo';
}

// Add product
document.getElementById('btn-add-product').addEventListener('click', () => {
  document.getElementById('modal-product-title').textContent = 'Nuevo producto';
  document.getElementById('form-product').reset();
  document.getElementById('prod-id').value = '';
  document.getElementById('modal-product').classList.remove('hidden');
});
document.getElementById('btn-cancel-prod').addEventListener('click', () => document.getElementById('modal-product').classList.add('hidden'));

document.getElementById('form-product').addEventListener('submit', async (e) => {
  e.preventDefault();
  const product = {
    type: document.getElementById('prod-type').value,
    name: document.getElementById('prod-name').value.trim(),
    balance: parseFloat(document.getElementById('prod-balance').value),
    paymentDate: document.getElementById('prod-payment').value || null
  };
  const id = document.getElementById('prod-id').value;
  if (id) {
    product.id = Number(id);
    await updateItem('products', product);
  } else {
    await addItem('products', product);
  }
  document.getElementById('modal-product').classList.add('hidden');
  renderDashboard();
});

// Advice
async function renderAdvice() {
  const products = await getAll('products');
  const today = new Date();
  const upcoming = products.filter(p => {
    if (!p.paymentDate) return false;
    const d = new Date(p.paymentDate);
    const diff = (d - today) / (1000 * 60 * 60 * 24);
    return diff >= 0 && diff <= 7;
  });

  document.getElementById('alerts').innerHTML = upcoming.length
    ? upcoming.map(p => `<div class="product-meta">• ${p.name}: pago el ${formatDate(p.paymentDate)}</div>`).join('')
    : '<div class="empty">No hay pagos en los próximos 7 días</div>';

  const byInterest = [...products].filter(p => p.type !== 'account').sort((a, b) => Math.abs(b.balance) - Math.abs(a.balance));
  document.getElementById('comparisons').innerHTML = byInterest.length
    ? byInterest.slice(0, 3).map(p => `<div>• ${p.name}: ${formatMoney(Math.abs(p.balance))} de deuda</div>`).join('')
    : '<div class="empty">Sin productos para comparar</div>';

  const txs = await getAll('transactions');
  const month = new Date().toISOString().slice(0, 7);
  const monthTxs = txs.filter(t => t.date && t.date.startsWith(month));
  const income = monthTxs.filter(t => t.type === 'income').reduce((s, t) => s + t.amount, 0);
  const expense = monthTxs.filter(t => t.type === 'expense').reduce((s, t) => s + t.amount, 0);
  document.getElementById('monthly-summary').innerHTML = `
    <div>Ingresos: <strong class="positive">${formatMoney(income)}</strong></div>
    <div>Gastos: <strong class="negative">${formatMoney(expense)}</strong></div>
    <div>Balance: <strong>${formatMoney(income - expense)}</strong></div>
  `;
}

function formatMoney(n) {
  return '$' + Number(n || 0).toFixed(2);
}
function formatDate(d) {
  if (!d) return '';
  return new Date(d + 'T00:00:00').toLocaleDateString('es-ES');
}

init();