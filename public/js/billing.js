let CART = [];

function getCurrency() {
  const selector = document.getElementById('currencySelect');
  if (selector) {
    return selector.value || 'NGN';
  }
  const url = new URL(window.location.href);
  return url.searchParams.get('currency') || 'NGN';
}

async function addToCart(id, priceNGN) {
  // fetch product name
  const resp = await fetch('/api/products');
  const products = await resp.json();
  const p = products.find(x=>x.id === id);
  const name = p ? p.name : id;
  const existing = CART.find(i=>i.id===id);
  if (existing) existing.qty += 1; else CART.push({ id, name, priceNGN: Number(priceNGN), qty: 1 });
  renderCart();
}

function renderCart() {
  const el = document.getElementById('cart');
  if (!el) return;
  
  if (CART.length === 0) {
    el.innerHTML = '<div class="alert alert-info"><i class="bi bi-info-circle"></i> No items in cart</div>';
    updateTotal();
    return;
  }
  
  const html = CART.map(it => `
    <div class="cart-item">
      <div class="cart-item-info">
        <h6>${it.name}</h6>
        <small>${(it.priceNGN / window.SERVER_RATES.rates[getCurrency()]).toFixed(2)} ${getCurrency()}</small>
      </div>
      <div class="cart-item-controls">
        <button class="btn btn-sm btn-outline-secondary" onclick="changeQty('${it.id}',-1)">−</button>
        <input type="text" value="${it.qty}" readonly style="width: 40px; text-align: center;">
        <button class="btn btn-sm btn-outline-secondary" onclick="changeQty('${it.id}',1)">+</button>
        <span style="min-width: 60px; text-align: right; font-weight: bold;">
          ${((it.priceNGN * it.qty) / window.SERVER_RATES.rates[getCurrency()]).toFixed(2)} ${getCurrency()}
        </span>
        <button class="remove-item-btn" onclick="removeFromCart('${it.id}')"><i class="bi bi-trash"></i></button>
      </div>
    </div>
  `).join('');
  
  el.innerHTML = html;
  updateTotal();
}

function changeQty(id, delta) {
  const it = CART.find(x=>x.id===id);
  if (!it) return;
  it.qty += delta;
  if (it.qty <= 0) CART = CART.filter(x=>x.id!==id);
  renderCart();
}

function removeFromCart(id) {
  CART = CART.filter(x=>x.id!==id);
  renderCart();
}

function clearCart() {
  if (confirm('Are you sure you want to clear the cart?')) {
    CART = [];
    renderCart();
  }
}

function updateTotal() {
  const currency = getCurrency();
  const rates = window.SERVER_RATES && window.SERVER_RATES.rates ? window.SERVER_RATES.rates : { NGN:1 };
  const totalNGN = CART.reduce((s,i)=> s + (i.priceNGN * i.qty), 0);
  const converted = (totalNGN / (rates[currency]||1)).toFixed(2);
  document.getElementById('total').innerText = converted;
  
  // Update subtotal if exists
  const subtotalEl = document.getElementById('subtotal');
  if (subtotalEl) subtotalEl.innerText = converted;
}

document.addEventListener('DOMContentLoaded', ()=>{
  // Currency selector change
  const currencySelect = document.getElementById('currencySelect');
  if (currencySelect) {
    currencySelect.addEventListener('change', () => {
      updateTotal();
      renderCart();
    });
  }
  
  const checkout = document.getElementById('checkout');
  if (checkout) {
    checkout.addEventListener('click', async ()=>{
      if (CART.length===0) return alert('Cart is empty');
      const totalNGN = CART.reduce((s,i)=> s + (i.priceNGN * i.qty), 0);
      const payload = {
        items: CART.map(i=>({ id: i.id, name: i.name, qty: i.qty, priceNGN: i.priceNGN })),
        currency: getCurrency(),
        totalNGN
      };
      
      try {
        const res = await fetch('/api/invoices', {
          method: 'POST',
          headers: {'Content-Type':'application/json'},
          body: JSON.stringify(payload)
        });
        
        if (res.ok) {
          const inv = await res.json();
          alert('✓ Invoice created successfully: ' + inv.id.substring(0, 8));
          CART = [];
          renderCart();
          // Redirect to invoice for printing
          setTimeout(() => {
            window.location.href = '/invoice/' + inv.id;
          }, 500);
        } else {
          const err = await res.json();
          alert('✗ Failed to create invoice: ' + (err.error || 'Unknown error'));
        }
      } catch (err) {
        console.error('Checkout error:', err);
        alert('✗ Checkout failed: ' + err.message);
      }
    });
  }
  
  renderCart();
});
