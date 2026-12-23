const DB_NAME = 'FinanceDB';
const DB_VERSION = 2;
let db;
let currentFilter = 'all';
let currentView = 'home';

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
      if (!database.objectStoreNames.contains('budgets')) {
        database.createObjectStore('budgets', { keyPath: 'id', autoIncrement: true });
      }
    };
  });
}

async function init() {
  db = await openDB();
  renderHome();
  checkNotifications();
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

// Navigation
document.querySelectorAll('.nav-btn').forEach(btn => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('.nav-btn').forEach(b => b.classList.remove('active'));
    document.querySelectorAll('.view').forEach(v => v.classList.remove('active'));
    btn.classList.add('active');
    currentView = btn.dataset.view;
    document.getElementById('view-' + currentView).classList.add('active');
    if (currentView === 'home') renderHome();
    if (currentView === 'transactions') renderTransactions();
    if (currentView === 'budget') renderBudget();
  });
});

// Tabs
document.querySelectorAll('.tab').forEach(tab => {
  tab.addEventListener('click', () => {
    document.querySelectorAll('.tab').forEach(t => t.classList.remove('active'));
    tab.classList.add('active');
    currentFilter = tab.dataset.filter;
    renderHome();
  });
});

async function renderHome() {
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

  list.querySelectorAll('.product').forEach(el => {
    el.addEventListener('click', () => openProduct(Number(el.dataset.id)));
  });
}

async function openProduct(id) {
  const products = await getAll('products');
  const p = products.find(x => x.id === id);
  if (!p) return;
  document.getElementById('modal-title').textContent = 'Editar producto';
  document.getElementById('prod-id').value = p.id;
  document.getElementById('prod-type').value = p.type;
  document.getElementById('prod-name').value = p.name || '';
  document.getElementById('prod-number').value = p.number || '';
  document.getElementById('prod-balance').value = p.balance || 0;
  document.getElementById('prod-payment').value = p.paymentDate || '';
  document.getElementById('btn-delete').style.display = 'block';
  document.getElementById('modal').classList.remove('hidden');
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

// Product modal
document.getElementById('btn-add').addEventListener('click', () => {
  document.getElementById('modal-title').textContent = 'Nuevo producto';
  document.getElementById('form-product').reset();
  document.getElementById('prod-id').value = '';
  document.getElementById('btn-delete').style.display = 'none';
  document.getElementById('modal').classList.remove('hidden');
});

document.getElementById('btn-cancel').addEventListener('click', () => {
  document.getElementById('modal').classList.add('hidden');
});

document.getElementById('btn-delete').addEventListener('click', async () => {
  const id = Number(document.getElementById('prod-id').value);
  if (id && confirm('¿Eliminar este producto?')) {
    await deleteItem('products', id);
    document.getElementById('modal').classList.add('hidden');
    renderHome();
  }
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
  renderHome();
});

// Transactions
async function renderTransactions() {
  const txs = await getAll('transactions');
  const products = await getAll('products');
  const list = document.getElementById('transactions-list');
  if (!txs.length) {
    list.innerHTML = '<div class="empty">No hay transacciones</div>';
    return;
  }
  list.innerHTML = txs.slice().reverse().map(t => {
    const prod = products.find(p => p.id === t.productId);
    return `
      <div class="product">
        <div class="product-info">
          <div class="product-name">${t.description || (t.type === 'income' ? 'Ingreso' : 'Gasto')}</div>
          <div class="product-number">${prod ? prod.name : 'Sin producto'} · ${t.date || ''}</div>
        </div>
        <div class="product-right">
          <div class="product-balance" style="color:${t.type === 'income' ? '#22c55e' : '#000'}">${t.type === 'income' ? '+' : '-'}${formatMoney(t.amount)}</div>
        </div>
      </div>
    `;
  }).join('');
}

document.getElementById('btn-add-tx').addEventListener('click', async () => {
  const products = await getAll('products');
  const sel = document.getElementById('tx-product');
  sel.innerHTML = products.map(p => `<option value="${p.id}">${p.name}</option>`).join('');
  document.getElementById('tx-date').value = new Date().toISOString().slice(0, 10);
  document.getElementById('modal-tx').classList.remove('hidden');
});

document.getElementById('btn-cancel-tx').addEventListener('click', () => {
  document.getElementById('modal-tx').classList.add('hidden');
});

document.getElementById('form-tx').addEventListener('submit', async (e) => {
  e.preventDefault();
  const tx = {
    productId: Number(document.getElementById('tx-product').value),
    type: document.getElementById('tx-type').value,
    amount: parseFloat(document.getElementById('tx-amount').value),
    description: document.getElementById('tx-desc').value.trim(),
    date: document.getElementById('tx-date').value
  };
  await addItem('transactions', tx);
  document.getElementById('modal-tx').classList.add('hidden');
  renderTransactions();
  renderHome();
});

// Budget
async function renderBudget() {
  const budgets = await getAll('budgets');
  const txs = await getAll('transactions');
  const list = document.getElementById('budget-list');
  if (!budgets.length) {
    list.innerHTML = '<div class="empty">No hay categorías de presupuesto</div>';
    return;
  }
  const year = new Date().getFullYear().toString();
  list.innerHTML = budgets.map(b => {
    const spent = txs.filter(t => t.type === 'expense' && t.date && t.date.startsWith(year) && (t.description || '').toLowerCase().includes((b.name || '').toLowerCase()))
                     .reduce((s, t) => s + Number(t.amount || 0), 0);
    return `
      <div class="product">
        <div class="product-info">
          <div class="product-name">${b.name}</div>
          <div class="product-number">Gastado: ${formatMoney(spent)} / ${formatMoney(b.limit)}</div>
        </div>
        <div class="product-right">
          <div class="product-balance" style="color:${spent > b.limit ? '#dc2626' : '#22c55e'}">${formatMoney(b.limit - spent)}</div>
        </div>
      </div>
    `;
  }).join('');
}

document.getElementById('btn-add-budget').addEventListener('click', () => {
  document.getElementById('modal-budget').classList.remove('hidden');
});

document.getElementById('btn-cancel-budget').addEventListener('click', () => {
  document.getElementById('modal-budget').classList.add('hidden');
});

document.getElementById('form-budget').addEventListener('submit', async (e) => {
  e.preventDefault();
  const budget = {
    name: document.getElementById('budget-name').value.trim(),
    limit: parseFloat(document.getElementById('budget-limit').value)
  };
  await addItem('budgets', budget);
  document.getElementById('modal-budget').classList.add('hidden');
  renderBudget();
});

// Notifications
async function checkNotifications() {
  if (!('Notification' in window)) return;
  const products = await getAll('products');
  const today = new Date();
  const upcoming = products.filter(p => {
    if (!p.paymentDate) return false;
    const d = new Date(p.paymentDate);
    const diff = (d - today) / (1000 * 60 * 60 * 24);
    return diff >= 0 && diff <= 7;
  });
  if (upcoming.length && Notification.permission === 'granted') {
    upcoming.forEach(p => {
      new Notification('Pago próximo', { body: `${p.name}: ${formatMoney(p.balance)} el ${p.paymentDate}` });
    });
  }
}

document.getElementById('btn-notify').addEventListener('click', async () => {
  if ('Notification' in window) {
    const perm = await Notification.requestPermission();
    if (perm === 'granted') {
      document.getElementById('btn-notify').textContent = 'Activadas';
      checkNotifications();
    }
  }
});

// Export
document.getElementById('btn-export').addEventListener('click', async () => {
  const data = {
    products: await getAll('products'),
    transactions: await getAll('transactions'),
    budgets: await getAll('budgets')
  };
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = 'finance-data.json';
  a.click();
});

init();
