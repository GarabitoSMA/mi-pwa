const DB_NAME = 'FinanceDB';
const DB_VERSION = 1;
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
  render();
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

document.querySelectorAll('.tab').forEach(tab => {
  tab.addEventListener('click', () => {
    document.querySelectorAll('.tab').forEach(t => t.classList.remove('active'));
    tab.classList.add('active');
    currentFilter = tab.dataset.filter;
    render();
  });
});

document.querySelectorAll('.nav-btn').forEach(btn => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('.nav-btn').forEach(b => b.classList.remove('active'));
    btn.classList.add('active');
  });
});

async function render() {
  const products = await getAll('products');
  const filtered = currentFilter === 'all' ? products : products.filter(p => p.type === currentFilter);

  const total = products.reduce((s, p) => s + Number(p.balance || 0), 0);
  document.getElementById('total-balance').textContent = formatMoney(total);

  const txs = await getAll('transactions');
  const month = new Date().toISOString().slice(0, 7);
  const income = txs.filter(t => t.type === 'income' && t.date && t.date.startsWith(month))
                    .reduce((s, t) => s + Number(t.amount || 0), 0);
  document.getElementById('monthly-income').textContent = formatMoney(income);

  const list = document.getElementById('products-list');
  if (!filtered.length) {
    list.innerHTML = '<div class="empty">No hay productos</div>';
    return;
  }

  list.innerHTML = filtered.map(p => `
    <div class="product" data-id="${p.id}">
      <div class="product-icon">${iconFor(p.type)}</div>
      <div class="product-info">
        <div class="product-name">${p.name || 'Sin nombre'}</div>
        <div class="product-number">**** ${p.number || '0000'}</div>
      </div>
      <div class="product-right">
        <div class="product-balance">${formatMoney(p.balance)}</div>
        <div class="product-badge">${badgeFor(p.type)}</div>
      </div>
      <div class="chevron">›</div>
    </div>
  `).join('');
}

function iconFor(type) {
  if (type === 'account') return '<svg viewBox="0 0 24 24"><path d="M20 4H4c-1.1 0-2 .9-2 2v12c0 1.1.9 2 2 2h16c1.1 0 2-.9 2-2V6c0-1.1-.9-2-2-2zm0 14H4V6h16v12z"/></svg>';
  if (type === 'card') return '<svg viewBox="0 0 24 24"><path d="M20 4H4c-1.11 0-1.99.89-1.99 2L2 18c0 1.11.89 2 2 2h16c1.11 0 2-.89 2-2V6c0-1.11-.89-2-2-2zm0 14H4v-6h16v6zm0-10H4V6h16v2z"/></svg>';
  return '<svg viewBox="0 0 24 24"><path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm1 15h-2v-2h2v2zm0-4h-2V7h2v6z"/></svg>';
}

function badgeFor(type) {
  if (type === 'account') return 'Disponible';
  if (type === 'card') return 'Tarjeta';
  return 'Préstamo';
}

function formatMoney(n) {
  return '$' + Number(n || 0).toFixed(2);
}

document.getElementById('btn-add').addEventListener('click', () => {
  document.getElementById('modal-title').textContent = 'Nuevo producto';
  document.getElementById('form-product').reset();
  document.getElementById('prod-id').value = '';
  document.getElementById('modal').classList.remove('hidden');
});

document.getElementById('btn-cancel').addEventListener('click', () => {
  document.getElementById('modal').classList.add('hidden');
});

document.getElementById('form-product').addEventListener('submit', async (e) => {
  e.preventDefault();
  const product = {
    type: document.getElementById('prod-type').value,
    name: document.getElementById('prod-name').value.trim(),
    number: document.getElementById('prod-number').value.trim(),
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
  document.getElementById('modal').classList.add('hidden');
  render();
});

init();
