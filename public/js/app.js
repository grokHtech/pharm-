async function refresh() {
  // simple reload to let server render with selected currency
  window.location.reload();
}

document.addEventListener('DOMContentLoaded', ()=>{
  const form = document.getElementById('addForm');
  if (form) {
    form.addEventListener('submit', async (ev)=>{
      ev.preventDefault();
      const fd = new FormData(form);
      const data = {
        name: fd.get('name'),
        price: Number(fd.get('price')),
        quantity: Number(fd.get('quantity'))
      };
      const res = await fetch('/api/products', { method: 'POST', headers: {'Content-Type':'application/json'}, body: JSON.stringify(data) });
      if (res.ok) {
        form.reset();
        refresh();
      } else {
        alert('Failed to add');
      }
    });
  }

  // modal handling
  const stockModalEl = document.getElementById('stockModal');
  let stockModal = null;
  if (stockModalEl && window.bootstrap) stockModal = new bootstrap.Modal(stockModalEl);

  // product edit modal
  const editModalEl = document.getElementById('productEditModal');
  let editModal = null;
  if (editModalEl && window.bootstrap) editModal = new bootstrap.Modal(editModalEl);

  const modalSubmit = document.getElementById('modalSubmit');
  if (modalSubmit) {
    modalSubmit.addEventListener('click', async ()=>{
      const form = document.getElementById('stockForm');
      const prodId = document.getElementById('modalProductId').value;
      const action = document.getElementById('modalActionType').value; // IN or OUT
      const qtyEl = document.getElementById('modalQty');
      const reason = document.getElementById('modalReason').value;
      const qty = Number(qtyEl.value);
      if (!qty || qty <= 0) { qtyEl.classList.add('is-invalid'); return; }
      // client-side check for OUT
      if (action === 'OUT') {
        const avail = Number(document.getElementById('modalAvailable').value || 0);
        if (qty > avail) { qtyEl.classList.add('is-invalid'); alert('Quantity exceeds available stock.'); return; }
      }
      qtyEl.classList.remove('is-invalid');
      const url = action === 'IN' ? '/api/inventory/in' : '/api/inventory/out';
      const res = await fetch(url, { method: 'POST', headers: {'Content-Type':'application/json'}, body: JSON.stringify({ id: prodId, qty, reason }) });
      if (res.ok) {
        if (stockModal) stockModal.hide();
        window.location.reload();
      } else {
        const body = await res.json().catch(()=>({ error: 'server error' }));
        alert(body.error || 'Failed to update stock');
      }
    });
  }
  const editSubmit = document.getElementById('editSubmit');
  if (editSubmit) {
    editSubmit.addEventListener('click', async ()=>{
      const id = document.getElementById('editProductId').value;
      const name = document.getElementById('editProductName').value;
      const price = Number(document.getElementById('editProductPrice').value);
      const qty = Number(document.getElementById('editProductQty').value);
      if (!name) { alert('Name required'); return; }
      if (Number.isNaN(price) || price < 0) { alert('Price must be >= 0'); return; }
      if (!Number.isInteger(qty) || qty < 0) { alert('Quantity must be integer >= 0'); return; }
      try {
        const res = await fetch('/api/products/' + encodeURIComponent(id), { method: 'PUT', headers: {'Content-Type':'application/json'}, body: JSON.stringify({ name, price, quantity: qty }) });
        if (res.ok) {
          if (editModal) editModal.hide();
          // update DOM where possible
          const row = document.querySelector(`[data-product-id="${id}"]`);
          if (row) {
            const nameTd = row.querySelector('.prd-name'); if (nameTd) nameTd.textContent = name;
            const priceTd = row.querySelector('.prd-price'); if (priceTd) priceTd.textContent = (price / (window.SERVER_RATES?.rates?.NGN || 1)).toFixed(2);
            const qtyTd = row.querySelector('.prd-qty'); if (qtyTd) qtyTd.textContent = qty;
          } else {
            // fallback reload
            window.location.reload();
          }
        } else {
          const b = await res.json().catch(()=>({ error: 'server error' }));
          alert(b.error || 'Failed to update product');
        }
      } catch (e) { alert('Network error'); }
    });
  }
});

async function deleteProduct(id) {
  if (!confirm('Delete product?')) return;
  const res = await fetch('/api/products/' + id, { method: 'DELETE' });
  if (res.ok) window.location.reload(); else alert('Failed');
}

function openEditModal(id, name, price, qty) {
  const idEl = document.getElementById('editProductId'); if (idEl) idEl.value = id;
  const nameEl = document.getElementById('editProductName'); if (nameEl) nameEl.value = name;
  const priceEl = document.getElementById('editProductPrice'); if (priceEl) priceEl.value = price;
  const qtyEl = document.getElementById('editProductQty'); if (qtyEl) qtyEl.value = qty;
  if (window.bootstrap) new bootstrap.Modal(document.getElementById('productEditModal')).show();
}

function openReceiveModal(id, name, available) {
  document.getElementById('modalProductId').value = id;
  document.getElementById('modalProductName').value = name;
  document.getElementById('modalActionType').value = 'IN';
  document.getElementById('modalQty').value = 1;
  document.getElementById('modalReason').value = '';
  const availEl = document.getElementById('modalAvailable');
  if (availEl) availEl.value = available || 0;
  if (window.bootstrap) new bootstrap.Modal(document.getElementById('stockModal')).show();
}

function openIssueModal(id, name, available) {
  document.getElementById('modalProductId').value = id;
  document.getElementById('modalProductName').value = name;
  document.getElementById('modalActionType').value = 'OUT';
  document.getElementById('modalQty').value = 1;
  document.getElementById('modalReason').value = '';
  const availEl = document.getElementById('modalAvailable');
  if (availEl) availEl.value = available || 0;
  // set max attribute to prevent overshoot
  const qtyEl = document.getElementById('modalQty');
  if (qtyEl) qtyEl.max = Number(available || 0);
  if (window.bootstrap) new bootstrap.Modal(document.getElementById('stockModal')).show();
}
