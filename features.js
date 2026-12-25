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
