(() => {
const M = window.MOAZ; if (!M || !M.sb) return;
const { sb, state } = M, $ = (s, r = document) => r.querySelector(s);
const el = (tag, cls, text) => { const e = document.createElement(tag); e.className = cls || ''; if (text != null) e.textContent = text; return e; };
let info = {}, phone = '';
const wa = msg => phone ? `https://wa.me/${phone.replace(/\D/g, '')}?text=${encodeURIComponent(msg)}` : '#';
const waBtn = (label, msg) => { const a = el('a', 'btn primary full', label); a.href = wa(msg); a.target = '_blank'; a.rel = 'noopener'; a.onclick = e => { if (!phone) { e.preventDefault(); alert('رقم الواتساب لم يُضف بعد.'); } else a.href = wa(msg); }; return a; };
/* نسيت كلمة المرور: واتساب بدل البريد */
const f = $('#forgotForm');
$('.field', f).remove(); $('[type=submit]', f).remove(); $('.sub', f).textContent = 'ابعت لمعاذ على واتساب وهيعمل لك كلمة مرور جديدة.';
$('.sub', f).after(waBtn('مراسلة معاذ على واتساب', 'السلام عليكم، نسيت كلمة المرور في المنصة. بريدي المسجل: '));
sb.rpc('contact').then(r => { phone = r.data || ''; f.querySelector('a.btn').href = wa('السلام عليكم، نسيت كلمة المرور في المنصة. بريدي المسجل: '); });

function dialog(title, ...nodes) { const d = el('dialog', 'xdlg'); d.append(el('h3', '', title), ...nodes); const c = el('button', 'btn full', 'إغلاق'); c.onclick = () => d.close(); d.append(c); d.onclose = () => d.remove(); document.body.append(d); d.showModal(); return d; }
const top = el('button', 'topstar'); top.hidden = true; $('.topbar').append(top);
top.onclick = () => dialog('🏆 مسابقة 50 جنيه فودافون كاش', el('p', '', info.contest), el('p', 'big', `المتصدر: ${info.top || '—'} (${info.top_points || 0} نقطة)`), el('p', '', `نقاطك: ${info.points || 0}`));
const mine = el('span', 'mystar'); $('#userName').after(mine);
let block;
function lock(title, text, msg) { if (!block) { block = el('div', 'xlock'); document.body.append(block); } const c = el('div', 'card'); const out = el('button', 'btn full', 'تسجيل الخروج'); out.onclick = () => sb.auth.signOut(); c.append(el('h1', '', title), el('p', 'sub', text), waBtn('تواصل مع معاذ', msg), out); block.replaceChildren(c); }
async function ping() {
  if (!state.user) { block?.remove(); block = null; top.hidden = true; return; }
  if (document.hidden) return;
  const { data } = await sb.rpc('ping'); if (!data) return;
  info = data; phone = data.whatsapp || phone;
  if (data.banned) return lock('⛔ تم حظرك من معاذ', data.reason || '', 'تم حظر حسابي، أرجو المراجعة. ' + state.user.email);
  if (data.maintenance) return lock('🛠️ صيانة', data.msg, 'استفسار عن صيانة المنصة');
  if (block) { block.remove(); block = null; location.reload(); }
  const stars = p => '★'.repeat(Math.min(5, 1 + Math.floor(p / 100)));
  mine.textContent = stars(data.points); mine.title = data.points + ' نقطة';
  top.hidden = !data.top; top.textContent = `👑 المتصدر: ${data.top} ${stars(data.top_points || 0)}`;
  if (data.warning && !$('.xwarn')) { const d = dialog('⚠️ تحذير', el('p', '', data.warning)); d.classList.add('xwarn'); d.addEventListener('close', () => sb.rpc('ack_warning').then()); }
}
setInterval(ping, 60000); document.addEventListener('visibilitychange', ping);
sb.auth.onAuthStateChange(() => setTimeout(ping, 1200));
$('#lessons').addEventListener('click', e => { const a = e.target.closest('.lcard-body a'); if (a) sb.rpc('log_open', { l: a.closest('.lcard').dataset.id }).then(); });

/* آخر تعليق على كل درس */
let last = {}, t;
const paint = () => document.querySelectorAll('.lcard').forEach(c => { const x = last[c.dataset.id]; let p = $('.lastc', c); if (!x || state.open.has(c.dataset.id)) return p?.remove(); if (!p) { p = el('button', 'lastc'); p.type = 'button'; p.onclick = () => $('[data-cmt]', c).click(); $('.lcard-actions', c).after(p); } const s = `💬 ${x.author_name}: ${x.body}`; if (p.textContent !== s) p.textContent = s; });
const load = async () => { if (!state.user) return; const { data } = await sb.from('lesson_comments').select('lesson_id,author_name,body').order('created_at', { ascending: false }).limit(200); last = {}; (data || []).forEach(x => last[x.lesson_id] ||= x); paint(); };
new MutationObserver(() => { clearTimeout(t); t = setTimeout(load, 500); }).observe($('#lessons'), { childList: true, subtree: true, attributeFilter: ['hidden'] });

/* باركود المشاركة */
const share = el('button', 'btn iconbtn', '▦'); share.title = 'باركود المشاركة'; $('#aboutBtn').before(share);
share.onclick = () => {
  if (!window.qrcode) return alert('تعذّر تحميل مكتبة الباركود.');
  const url = location.origin + location.pathname, q = qrcode(0, 'H'); q.addData(url); q.make();
  const n = q.getModuleCount(), k = 10, size = (n + 8) * k, cv = el('canvas', 'qr'), g = cv.getContext('2d'); cv.width = cv.height = size;
  g.fillStyle = '#fff'; g.fillRect(0, 0, size, size);
  const gr = g.createLinearGradient(0, 0, size, size); gr.addColorStop(0, '#0f6b57'); gr.addColorStop(.5, '#1d4ed8'); gr.addColorStop(1, '#9d174d'); g.fillStyle = gr;
  for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) if (q.isDark(r, c)) g.fillRect((c + 4) * k, (r + 4) * k, k, k);
  const w = size * .34, h = size * .13; g.fillStyle = '#fff'; g.fillRect((size - w) / 2, (size - h) / 2, w, h);
  g.fillStyle = gr; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = `700 ${h * .55}px 'Dancing Script', cursive`; g.fillText(state.settings.signature_text || 'Moaz Osman', size / 2, size / 2, w - 8);
  const dl = el('a', 'btn primary full', 'تحميل الباركود'); dl.download = 'moaz-qr.png'; dl.href = cv.toDataURL();
  dialog('شارك المنصة', cv, dl);
};
})();
