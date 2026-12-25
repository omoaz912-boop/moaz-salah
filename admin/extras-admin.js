(() => {
const sb = window.MOAZ_SB; if (!sb) return;
const $ = (s, r = document) => r.querySelector(s);
const el = (tag, cls, text) => { const e = document.createElement(tag); e.className = cls || ''; if (text != null) e.textContent = text; return e; };
const date = d => d ? new Date(d).toLocaleString('ar-EG') : '—';
const run = async p => { const { data, error } = await p; if (error) { alert(error.message); throw error; } return data; };
const btn = (text, fn, cls = '') => { const b = el('button', 'btn small ' + cls, text); b.type = 'button'; b.onclick = fn; return b; };
const tab = el('button', 'chip', '⚙️ التحكم'); tab.dataset.tab = 'control'; $('#tabs').prepend(tab);
const sec = el('section'); sec.id = 'tab-control'; sec.hidden = true; $('#tabs').after(sec);
const ctl = el('div', 'card'), feed = el('div', 'card'), find = el('input', 'xfind'), list = el('div', 'list'); find.placeholder = 'ابحث بالاسم أو البريد';
sec.append(el('h2', '', 'الصيانة والإعدادات'), ctl, el('h2', '', 'إشعارات اللايك والتعليقات'), feed, el('h2', '', 'تقرير المستخدمين'), find, list);
let users = [];
const labels = { maintenance: 'تفعيل وضع الصيانة', maintenance_msg: 'رسالة الصيانة', whatsapp: 'رقم الواتساب (مثال 2010xxxxxxxx)', contest: 'تفاصيل المسابقة', warn_text: 'نص تحذير الغياب', warn_days: 'أيام الغياب قبل التحذير' };
async function loadCtl() {
  const c = await run(sb.from('app_control').select('*').eq('id', 1).single()), inputs = {};
  ctl.replaceChildren(...Object.entries(labels).map(([k, t]) => { const w = el('label', 'field', t), i = el('input'); if (k === 'maintenance') { i.type = 'checkbox'; i.checked = c[k]; } else i.value = c[k]; inputs[k] = i; w.append(i); return w; }),
    btn('حفظ', async () => { const v = {}; for (const [k, i] of Object.entries(inputs)) v[k] = k === 'maintenance' ? i.checked : k === 'warn_days' ? Math.max(1, +i.value || 7) : i.value.trim(); await run(sb.from('app_control').update(v).eq('id', 1)); alert('تم الحفظ'); }, 'primary'),
    btn('بدء مسابقة جديدة (تصفير النقاط)', async () => { if (confirm('تصفير نقاط الجميع؟')) { await run(sb.rpc('admin_new_contest')); load(); } }, 'danger'));
}
const set = (u, ban, reason, warn) => run(sb.rpc('admin_user', { u: u.id, ban, reason, warn })).then(load);
function card(u) {
  const d = el('details', 'card'); d.append(el('summary', '', `${u.banned ? '⛔ ' : ''}${u.name || u.email} — آخر دخول: ${date(u.last_seen)}`));
  const report = [`الاسم: ${u.name}`, `البريد: ${u.email}`, `الهاتف: ${u.phone || '—'}`, `ولي الأمر: ${u.parent_phone || '—'}`, `أيام الدخول: ${u.visits || 0} | الدقائق: ${u.minutes || 0} | النقاط: ${u.points || 0}`, `لايكات: ${u.likes} | تعليقات: ${u.comments}`, 'الدروس المفتوحة:', ...(u.opens || []).map(o => `- ${o.title} (${date(o.at)})`), u.banned ? 'سبب الحظر: ' + u.ban_reason : '', u.warning ? 'التحذير: ' + u.warning : ''].filter(Boolean).join('\n');
  d.append(el('pre', 'xpre', report), btn('نسخ التقرير', () => navigator.clipboard.writeText(report)));
  if (u.role !== 'admin') d.append(
    btn(u.banned ? 'فك الحظر' : 'حظر', () => { if (u.banned) return set(u, false, null, u.warning); const r = prompt('اكتب سبب الحظر'); if (r?.trim()) set(u, true, r.trim(), u.warning); }, 'danger'),
    btn('تعديل التحذير', () => { const w = prompt('نص التحذير (اتركه فارغاً للمسح)', u.warning || ''); if (w !== null) set(u, !!u.banned, u.ban_reason, w.trim()); }),
    btn('كلمة مرور جديدة', async () => { if (!confirm('سيتم تغيير كلمة مرور ' + (u.name || u.email))) return; const pw = await run(sb.rpc('admin_reset_password', { u: u.id })); prompt('انسخ البيانات وأرسلها للطالب', `الاسم: ${u.name} | البريد: ${u.email} | كلمة المرور: ${pw}`); }));
  return d;
}
const show = () => { const q = find.value.trim().toLowerCase(); list.replaceChildren(...users.filter(u => `${u.name} ${u.email}`.toLowerCase().includes(q)).map(card)); };
find.oninput = show;
async function load() { users = await run(sb.rpc('admin_report')); const { data: pp } = await sb.rpc('admin_parents'); users.forEach(u => u.parent_phone = pp?.[u.id]); show(); }
let seen = +localStorage.getItem('moaz_feed_seen') || 0;
async function loadFeed() {
  if ($('#panel').hidden) return;
  if (!users.length) await load();
  const q = (t, c) => run(sb.from(t).select(c).order('created_at', { ascending: false }).limit(20));
  const [k, m, l] = await Promise.all([q('lesson_likes', 'user_id,lesson_id,created_at'), q('lesson_comments', 'user_id,lesson_id,created_at,body'), run(sb.from('lessons').select('id,title'))]);
  const all = [...k, ...m].sort((a, b) => b.created_at.localeCompare(a.created_at)).slice(0, 30), fresh = all.filter(x => Date.parse(x.created_at) > seen).length;
  tab.textContent = '⚙️ التحكم' + (fresh ? ` (${fresh} 🔔)` : '');
  feed.replaceChildren(...all.map(x => el('p', '', `${x.body ? '💬' : '❤️'} ${users.find(u => u.id === x.user_id)?.name || 'طالب'} — ${l.find(i => i.id === x.lesson_id)?.title || ''}${x.body ? ': ' + x.body : ''} (${date(x.created_at)})`)));
  if (!sec.hidden && all[0]) { seen = Date.parse(all[0].created_at); localStorage.setItem('moaz_feed_seen', seen); }
}
tab.addEventListener('click', () => { loadCtl(); load().then(loadFeed); });
setTimeout(loadFeed, 2500); setInterval(loadFeed, 30000);
})();
