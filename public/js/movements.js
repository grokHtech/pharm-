// movements.js — live AJAX filter for movements page
let MOV_DEBOUNCE = null;
async function fetchMovements(params) {
  const qs = new URLSearchParams(params || {}).toString();
  const res = await fetch('/api/inventory/movements' + (qs ? ('?' + qs) : ''));
  if (!res.ok) return null;
  return res.json();
}

function renderMovementsTable(movements, products) {
  const tbody = document.querySelector('#movementsTable tbody');
  if (!tbody) return;
  tbody.innerHTML = '';
  movements.forEach(m => {
    const prod = products.find(p => p.id === m.productId);
    const tr = document.createElement('tr');
    tr.innerHTML = `<td>${new Date(m.createdAt).toLocaleString()}</td><td>${prod? prod.name : m.productId}</td><td>${m.type}</td><td>${m.qty}</td><td>${m.reason||''}</td><td>${m.resultingQty}</td>`;
    tbody.appendChild(tr);
  });
}

function wireMovementsLive(products) {
  const form = document.getElementById('movementsFilterForm');
  if (!form) return;
  const inputs = Array.from(form.querySelectorAll('input,select'));
  inputs.forEach(i=> i.addEventListener('input', ()=>{
    if (MOV_DEBOUNCE) clearTimeout(MOV_DEBOUNCE);
    MOV_DEBOUNCE = setTimeout(async ()=>{
      const params = {};
      inputs.forEach(inp => { if (inp.value) params[inp.name] = inp.value; });
      const m = await fetchMovements(params);
      if (m) renderMovementsTable(m, products);
    }, 250);
  }));
}

window.wireMovementsLive = wireMovementsLive;
