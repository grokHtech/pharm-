document.addEventListener('DOMContentLoaded', ()=>{
  const form = document.querySelector('form[action="/admin/settings"]');
  if (!form) return;
  form.addEventListener('submit', async (ev)=>{
    // allow default POST to work; optionally you could submit via AJAX
  });
});
