(() => {
const rights = document.createElement('div'); rights.className = 'moaz-rights'; rights.textContent = 'بجميع الحقوق محفوظة لدى moaz © 2026';
document.querySelectorAll('.view').forEach(v => v.append(rights.cloneNode(true)));
const M = window.MOAZ; if (!M || !M.sb) return;
const { sb, state } = M, $ = s => document.querySelector(s), root = document.documentElement;
sb.rpc('ui_config').then(({ data: c }) => {
  if (!c) return;
  const k = c.ui_scale / 100;
  root.style.fontSize = c.ui_scale + '%'; root.style.setProperty('--imgh', 1 / k);
  document.body.classList.toggle('show-cmt', c.show_comments); document.body.classList.toggle('show-top', c.show_contest);
  $('#emBtn').hidden = !c.show_emergency;
  $('#emBtn').onclick = async () => {
    const { data: n } = await sb.rpc('contact'); if (!n) return alert('رقم الواتساب لم يُضف بعد.');
    location.href = 'https://wa.me/' + n.replace(/\D/g, '') + '?text=' + encodeURIComponent('دخول طارئ: لا أستطيع دخول المنصة. رقمي: ' + $('#le').value);
  };
  if (c.wa_enabled && c.wa_number) {
    const w = document.createElement('a'); w.className = 'wa-fab'; w.target = '_blank'; w.rel = 'noopener'; w.setAttribute('aria-label', 'واتساب');
    w.href = 'https://wa.me/' + c.wa_number.replace(/\D/g, '') + '?text=' + encodeURIComponent(c.wa_message || '');
    w.style.cssText = `--wc:${c.wa_color};--ws:${c.wa_size}px`;
    w.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="1.7"><path d="M3.500 20.500 5 16a8.500 8.500 0 1 1 3.200 3.100z"/><path d="M8.500 8.500c0 4 3 7 7 7l1-1.800-2.300-1-1 1c-1.500-.500-2.500-1.600-3-3l1-1-1-2.300z" fill="#fff"/></svg>';
    document.body.append(w);
  }
  try { localStorage.setItem('moaz_secs', c.loader_seconds || 2); } catch {}
  try { c.loader_image ? localStorage.setItem('moaz_loader', c.loader_image) : localStorage.removeItem('moaz_loader'); } catch {}
});
let counts = {}, t;
const paint = () => document.querySelectorAll('.lcard').forEach(card => {
  let s = card.querySelector('.opens');
  if (!s) { s = document.createElement('span'); s.className = 'opens'; card.querySelector('.lcard-actions').append(s); }
  const text = '👁 ' + (counts[card.dataset.id] || 0) + ' دخول'; if (s.textContent !== text) s.textContent = text;
});
const load = async () => { if (!state.user) return; const { data } = await sb.from('lessons').select('id,open_count'); if (data) { data.forEach(r => counts[r.id] = r.open_count); paint(); } };
new MutationObserver(() => { paint(); clearTimeout(t); t = setTimeout(load, 500); }).observe($('#lessons'), { childList: true });
$('#lessons').addEventListener('click', e => { const a = e.target.closest('.lcard-body a'); if (a) { const id = a.closest('.lcard').dataset.id; counts[id] = (counts[id] || 0) + 1; paint(); } });
$('#profileBtn').addEventListener('click', () => { const own = state.user?.email?.endsWith('@phone.moazosman.app'); if (own) $('#pe').value = state.user.email.split('@')[0]; $('#pph').readOnly = own; });
})();
