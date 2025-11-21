// Dashboard JavaScript

document.addEventListener('DOMContentLoaded', function() {
  console.log('Dashboard loaded');
  
  // Add interactivity to cards
  const cards = document.querySelectorAll('.card');
  cards.forEach(card => {
    card.addEventListener('mouseenter', function() {
      this.style.boxShadow = '0 4px 8px rgba(0, 0, 0, 0.15)';
    });
    card.addEventListener('mouseleave', function() {
      this.style.boxShadow = '0 2px 4px rgba(0, 0, 0, 0.1)';
    });
  });
  
  // Auto-refresh dashboard every 30 seconds (optional)
  // setInterval(function() {
  //   location.reload();
  // }, 30000);
});

// Format currency
function formatCurrency(value, currency) {
  const symbols = {
    NGN: '₦',
    USD: '$',
    EUR: '€',
    GBP: '£'
  };
  return (symbols[currency] || currency) + ' ' + value.toFixed(2);
}

// Get dashboard stats via API
async function refreshDashboardStats() {
  try {
    const productsRes = await fetch('/api/products');
    const invoicesRes = await fetch('/api/invoices');
    
    const products = await productsRes.json();
    const invoices = await invoicesRes.json();
    
    // Update stats cards
    document.querySelector('[data-stat="totalProducts"]').innerText = products.length;
    document.querySelector('[data-stat="totalInvoices"]').innerText = invoices.length;
    
    const totalStock = products.reduce((sum, p) => sum + (p.quantity || 0), 0);
    document.querySelector('[data-stat="totalStock"]').innerText = totalStock;
    
    console.log('Dashboard stats refreshed');
  } catch (err) {
    console.error('Failed to refresh dashboard stats:', err);
  }
}

// Export dashboard data as PDF or CSV (stub for future implementation)
function exportDashboard(format) {
  if (format === 'pdf') {
    window.print();
  } else if (format === 'csv') {
    alert('CSV export coming soon');
  }
}
