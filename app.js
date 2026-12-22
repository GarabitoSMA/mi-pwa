// Datos
let transactions = JSON.parse(localStorage.getItem('transactions')) || [];

// Elementos del DOM
const form = document.getElementById('transaction-form');
const balanceEl = document.getElementById('balance');
const listEl = document.getElementById('transaction-list');
const dateInput = document.getElementById('date');

// Fecha de hoy por defecto
dateInput.valueAsDate = new Date();

// Guardar en localStorage
function saveTransactions() {
  localStorage.setItem('transactions', JSON.stringify(transactions));
}

// Calcular y mostrar balance
function updateBalance() {
  const total = transactions.reduce((sum, t) => {
    return t.type === 'income' ? sum + t.amount : sum - t.amount;
  }, 0);

  balanceEl.textContent = `$${total.toFixed(2)}`;
  balanceEl.className = 'balance-amount ' + (total >= 0 ? 'positive' : 'negative');
}

// Renderizar lista
function renderTransactions() {
  if (transactions.length === 0) {
    listEl.innerHTML = '<div class="empty-state">No hay transacciones registradas</div>';
    return;
  }

  // Ordenar por fecha descendente
  const sorted = [...transactions].sort((a, b) => new Date(b.date) - new Date(a.date));

  listEl.innerHTML = sorted.map(t => `
    <div class="transaction-item">
      <div class="transaction-info">
        <div class="transaction-category">${t.category}${t.description ? ' · ' + t.description : ''}</div>
        <div class="transaction-date">${new Date(t.date).toLocaleDateString('es-ES')}</div>
      </div>
      <div class="transaction-amount ${t.type}">
        ${t.type === 'income' ? '+' : '-'}$${t.amount.toFixed(2)}
      </div>
      <button class="delete-btn" data-id="${t.id}" title="Eliminar">✕</button>
    </div>
  `).join('');

  // Eventos de eliminar
  document.querySelectorAll('.delete-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      const id = Number(btn.dataset.id);
      transactions = transactions.filter(t => t.id !== id);
      saveTransactions();
      updateBalance();
      renderTransactions();
    });
  });
}

// Agregar transacción
form.addEventListener('submit', e => {
  e.preventDefault();

  const transaction = {
    id: Date.now(),
    type: document.getElementById('type').value,
    amount: parseFloat(document.getElementById('amount').value),
    category: document.getElementById('category').value,
    description: document.getElementById('description').value.trim(),
    date: document.getElementById('date').value
  };

  transactions.push(transaction);
  saveTransactions();
  updateBalance();
  renderTransactions();
  form.reset();
  dateInput.valueAsDate = new Date();
});

// Inicializar
updateBalance();
renderTransactions();

// Registrar Service Worker
if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./service-worker.js')
      .then(reg => console.log('Service Worker registrado'))
      .catch(err => console.log('Error al registrar SW:', err));
  });
}