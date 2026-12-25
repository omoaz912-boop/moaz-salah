/* Moaz Osman — لوحة الإدارة. الصلاحيات الفعلية تفرضها RLS في Supabase، والفحص هنا لتجربة الاستخدام فقط. */
(() => {
'use strict';
const cfg = window.APP_CONFIG || {};
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const safeUrl = u => { try { const x = new URL(u, location.href); return ['http:', 'https:'].includes(x.protocol) ? x.href : ''; } catch { return ''; } };
const BUCKET = 'media', OK_TYPES = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' }, MAX_SIZE = 3 * 1024 * 1024;
const SOCIAL = { whatsapp: 'واتساب (رابط)', telegram: 'تيليجرام', facebook: 'فيسبوك', instagram: 'إنستغرام', youtube: 'يوتيوب', x: 'X', email: 'البريد الإلكتروني' };
const sb = window.supabase && cfg.SUPABASE_URL && !/YOUR_/.test(cfg.SUPABASE_URL) ? window.supabase.createClient(cfg.SUPABASE_URL, cfg.SUPABASE_ANON_KEY) : null;
window.MOAZ_SB = sb;
const S = { cats: [], lessons: [], notifs: [], settings: {}, users: [], editing: null, previewImg: '', authBound: false };

function toast(m, t = 'info') { const e = document.createElement('div'); e.className = 'toast ' + t; e.textContent = m; $('#toasts').append(e); setTimeout(() => e.remove(), 4500); }
const fail = e => { console.error(e); toast(!navigator.onLine ? 'لا يوجد اتصال بالإنترنت.' : (e.message || 'حدث خطأ غير متوقع.'), 'error'); };
async function act(btn, fn) { if (btn && btn.disabled) return; if (btn) { btn.disabled = true; btn.classList.add('busy'); } try { return await fn(); } catch (e) { fail(e); } finally { if (btn) { btn.disabled = false; btn.classList.remove('busy'); } } }
function confirmBox(msg) { return new Promise(res => { const d = $('#confirmDlg'); $('#confirmMsg').textContent = msg; d.returnValue = 'no'; d.onclose = () => res(d.returnValue === 'yes'); d.showModal(); }); }
function askText(title, val = '') { return new Promise(res => { const d = $('#textDlg'); $('#textTitle').textContent = title; $('#textVal').value = val; let done = false;
  $('#textForm').onsubmit = e => { e.preventDefault(); const v = $('#textVal').value.trim(); if (!v) return; done = true; d.close(); res(v); }; d.onclose = () => { if (!done) res(null); }; d.showModal(); }); }
const fmtDate = d => d ? new Date(d).toLocaleString('ar-EG', { dateStyle: 'medium', timeStyle: 'short' }) : '—';
const q = async p => { const { data, error } = await p; if (error) throw new Error(error.message); return data; };

/* ---------- الدخول والحماية ---------- */
function deny(msg) { $('#loading').hidden = true; $('#panel').hidden = true; $('#denyMsg').textContent = msg; $('#deny').hidden = false; }
async function guard() {
  if (!sb) return deny('لم يتم ضبط Supabase. عدّل config/supabase-config.js.');
  const { data: { session } } = await sb.auth.getSession();
  if (!session) return deny('سجّل دخولك بحساب الأدمن.');
  const { data: p } = await sb.from('profiles').select('role').eq('id', session.user.id).maybeSingle();
  if (p?.role !== 'admin') return deny('هذا الحساب لا يملك صلاحيات الإدارة. سجّل بحساب الأدمن.');
  if (!S.authBound) { S.authBound = true; sb.auth.onAuthStateChange(ev => { if (ev === 'SIGNED_OUT') deny('انتهت الجلسة. سجّل الدخول مجدداً.'); }); }
  $('#deny').hidden = true; $('#loading').hidden = true; $('#panel').hidden = false;
  await loadAll();
}
$('#adLogin').onsubmit = e => { e.preventDefault(); act(e.submitter, async () => {
  if (!sb) throw new Error('لم يتم ضبط Supabase.');
  const email = $('#ad_e').value.trim(), password = $('#ad_p').value;
  if (!email || !password) throw new Error('أدخل البريد وكلمة المرور.');
  const { error } = await sb.auth.signInWithPassword({ email, password });
  if (error) throw new Error(/invalid login/i.test(error.message) ? 'البريد أو كلمة المرور غير صحيحة.' : error.message);
  $('#ad_p').value = ''; await guard();
}); };
async function loadAll() {
  [S.cats, S.lessons, S.settings] = await Promise.all([
    q(sb.from('categories').select('*').order('sort_order')), q(sb.from('lessons').select('*').order('sort_order')),
    q(sb.from('platform_settings').select('*').eq('id', 1).single())]);
  S.notifs = await q(sb.from('notifications').select('*').order('created_at', { ascending: false }).limit(50)).catch(() => []);
  renderAll();
}
function renderAll() { renderLessons(); renderCats(); renderNotifs(); fillSettings(); renderExport(); }

/* ---------- رفع الصور ---------- */
async function shrink(f) {
  if (f.type === 'image/gif') return f;
  try {
    const im = await createImageBitmap(f), k = Math.min(1, 1600 / Math.max(im.width, im.height)), c = document.createElement('canvas');
    c.width = Math.round(im.width * k); c.height = Math.round(im.height * k); c.getContext('2d').drawImage(im, 0, 0, c.width, c.height);
    const b = await new Promise(r => c.toBlob(r, 'image/webp', .85));
    return b && b.type === 'image/webp' && b.size < f.size ? new File([b], 'i.webp', { type: b.type }) : f;
  } catch { return f; }
}
window.moazUpload = upload;
async function upload(file, folder) {
  file = await shrink(file);
  if (!OK_TYPES[file.type]) throw new Error('نوع الصورة غير مدعوم. استخدم JPG أو PNG أو WebP (صور HEIC غير مدعومة).');
  if (file.size > MAX_SIZE) throw new Error('حجم الصورة أكبر من 3MB.');
  const path = `${folder}/${crypto.randomUUID()}.${OK_TYPES[file.type]}`;
  const { error } = await sb.storage.from(BUCKET).upload(path, file, { contentType: file.type, cacheControl: '3600' });
  if (error) throw new Error('فشل رفع الصورة: ' + error.message);
  return sb.storage.from(BUCKET).getPublicUrl(path).data.publicUrl;
}
async function removeImage(url) { const m = url && url.split(`/${BUCKET}/`)[1]; if (m) await sb.storage.from(BUCKET).remove([decodeURIComponent(m)]).catch(() => {}); }

/* ---------- الدروس ---------- */
const catName = id => S.cats.find(c => c.id === id)?.name || 'بدون تصنيف';
function renderLessons() {
  $('#lessonList').innerHTML = S.lessons.length ? S.lessons.map((l, i) => `<div class="item" data-id="${l.id}">
    ${l.image_url ? `<img class="thumb" src="${esc(l.image_url)}" alt="">` : '<div class="thumb"></div>'}
    <div class="info"><b>${esc(l.title)}</b><small>${esc(catName(l.category_id))} · ترتيب ${l.sort_order}</small></div>
    <span class="badge ${l.is_published ? 'on' : ''}">${l.is_published ? 'منشور' : 'مخفي'}</span>
    <div class="acts"><button class="btn small" data-a="up" ${i === 0 ? 'disabled' : ''}>▲</button><button class="btn small" data-a="down" ${i === S.lessons.length - 1 ? 'disabled' : ''}>▼</button>
    <button class="btn small" data-a="pub">${l.is_published ? 'إخفاء' : 'نشر'}</button><button class="btn small" data-a="edit">تعديل</button><button class="btn small danger" data-a="del">حذف</button></div></div>`).join('')
    : '<div class="empty">لا توجد دروس بعد. أضف أول درس.</div>';
}
async function move(list, table, i, d) {
  const j = i + d; if (j < 0 || j >= list.length) return;
  [list[i], list[j]] = [list[j], list[i]];
  await Promise.all(list.map((x, k) => x.sort_order === k + 1 ? null : q(sb.from(table).update({ sort_order: k + 1 }).eq('id', x.id))));
  list.forEach((x, k) => x.sort_order = k + 1);
}
$('#lessonList').onclick = e => { const b = e.target.closest('[data-a]'); if (!b) return; const id = b.closest('.item').dataset.id, i = S.lessons.findIndex(l => l.id === id), l = S.lessons[i];
  act(b, async () => {
    if (b.dataset.a === 'up' || b.dataset.a === 'down') { await move(S.lessons, 'lessons', i, b.dataset.a === 'up' ? -1 : 1); }
    else if (b.dataset.a === 'pub') { await q(sb.from('lessons').update({ is_published: !l.is_published }).eq('id', id)); l.is_published = !l.is_published; toast(l.is_published ? 'تم نشر الدرس.' : 'تم إخفاء الدرس.', 'success'); }
    else if (b.dataset.a === 'edit') return openLesson(l);
    else if (b.dataset.a === 'del') { if (!await confirmBox(`حذف الدرس «${l.title}» نهائياً؟`)) return; await q(sb.from('lessons').delete().eq('id', id)); await removeImage(l.image_url); S.lessons.splice(i, 1); toast('تم حذف الدرس.', 'success'); }
    renderLessons();
  }); };
$('#addLesson').onclick = () => openLesson(null);
function openLesson(l) {
  S.editing = l; $('#lessonTitle').textContent = l ? 'تعديل درس' : 'درس جديد';
  $('#l_title').value = l?.title || ''; $('#l_desc').value = l?.description || ''; $('#l_img').value = ''; $('#l_url').value = l?.lesson_url || '';
  $('#l_order').value = l ? l.sort_order : (S.lessons.length + 1); $('#l_pub').checked = !!l?.is_published; $('#l_notify').checked = false;
  $('#l_cat').innerHTML = '<option value="">بدون تصنيف</option>' + S.cats.map(c => `<option value="${c.id}">${esc(c.name)}</option>`).join(''); $('#l_cat').value = l?.category_id || '';
  S.previewImg = l?.image_url || ''; previewCard(); $('#lessonDlg').showModal();
}
function previewCard() {
  const t = $('#l_title').value || 'اسم الدرس', cn = $('#l_cat').value ? catName($('#l_cat').value) : '';
  $('#l_preview').innerHTML = `<article class="lcard"><div class="lcard-img">${S.previewImg ? `<img alt="" src="${esc(S.previewImg)}">` : ''}</div><div class="lcard-body">${cn ? `<span class="tag">${esc(cn)}</span>` : ''}<h3>${esc(t)}</h3><p>${esc($('#l_desc').value)}</p><span class="btn primary">دخول الدرس</span></div></article>`;
}
['l_title', 'l_desc', 'l_cat'].forEach(id => $('#' + id).addEventListener('input', previewCard));
$('#l_img').onchange = e => { const f = e.target.files[0]; if (!f) return; if (!f.type.startsWith('image/') || f.size > 20 * 1024 * 1024) { toast('اختر صورة حتى 20MB.', 'error'); e.target.value = ''; return; } S.previewImg = URL.createObjectURL(f); previewCard(); };
$('#lessonForm').onsubmit = e => { e.preventDefault(); act(e.submitter, async () => {
  const v = { title: $('#l_title').value.trim(), description: $('#l_desc').value.trim(), category_id: $('#l_cat').value || null, lesson_url: $('#l_url').value.trim(), sort_order: parseInt($('#l_order').value, 10) || 0, is_published: $('#l_pub').checked };
  if (!v.title) throw new Error('اسم الدرس مطلوب.');
  if (!v.lesson_url || !safeUrl(v.lesson_url)) throw new Error('رابط الدرس غير صالح (يجب أن يبدأ بـ https://).');
  const f = $('#l_img').files[0], old = S.editing?.image_url, notify = $('#l_notify').checked && v.is_published;
  if (f) v.image_url = await upload(f, 'lessons');
  if (S.editing) { const d = await q(sb.from('lessons').update(v).eq('id', S.editing.id).select().single()); Object.assign(S.editing, d); if (f) removeImage(old); }
  else S.lessons.push(await q(sb.from('lessons').insert(v).select().single()));
  if (notify) { S.notifs.unshift(await q(sb.from('notifications').insert({ title: 'درس جديد: ' + v.title, body: v.description.slice(0, 140), link_url: v.lesson_url }).select().single())); renderNotifs(); }
  S.lessons.sort((a, b) => a.sort_order - b.sort_order); renderLessons(); $('#lessonDlg').close(); toast('تم حفظ الدرس.', 'success');
}); };

/* ---------- التصنيفات ---------- */
function renderCats() {
  $('#catList').innerHTML = S.cats.length ? S.cats.map((c, i) => `<div class="item" data-id="${c.id}"><div class="info"><b>${esc(c.name)}</b><small>${S.lessons.filter(l => l.category_id === c.id).length} درس</small></div>
  <div class="acts"><button class="btn small" data-a="up" ${i === 0 ? 'disabled' : ''}>▲</button><button class="btn small" data-a="down" ${i === S.cats.length - 1 ? 'disabled' : ''}>▼</button><button class="btn small" data-a="edit">تعديل</button><button class="btn small danger" data-a="del">حذف</button></div></div>`).join('')
  : '<div class="empty">لا توجد تصنيفات بعد.</div>';
}
$('#addCat').onclick = async () => { const n = await askText('اسم التصنيف'); if (!n) return; act(null, async () => { S.cats.push(await q(sb.from('categories').insert({ name: n, sort_order: S.cats.length + 1 }).select().single())); renderCats(); toast('تمت إضافة التصنيف.', 'success'); }); };
$('#catList').onclick = e => { const b = e.target.closest('[data-a]'); if (!b) return; const id = b.closest('.item').dataset.id, i = S.cats.findIndex(c => c.id === id), c = S.cats[i];
  act(b, async () => {
    if (b.dataset.a === 'up' || b.dataset.a === 'down') await move(S.cats, 'categories', i, b.dataset.a === 'up' ? -1 : 1);
    else if (b.dataset.a === 'edit') { const n = await askText('تعديل التصنيف', c.name); if (!n) return; await q(sb.from('categories').update({ name: n }).eq('id', id)); c.name = n; }
    else if (b.dataset.a === 'del') { if (!await confirmBox(`حذف التصنيف «${c.name}»؟ ستبقى دروسه بدون تصنيف.`)) return; await q(sb.from('categories').delete().eq('id', id)); S.cats.splice(i, 1); S.lessons.forEach(l => { if (l.category_id === id) l.category_id = null; }); renderLessons(); }
    renderCats();
  }); };

/* ---------- الإشعارات ---------- */
function renderNotifs() {
  $('#n_lesson').innerHTML = '<option value="">بدون</option>' + S.lessons.map(l => `<option value="${l.id}">${esc(l.title)}</option>`).join('');
  $('#notifList').innerHTML = S.notifs.length ? S.notifs.map(n => `<div class="item" data-id="${n.id}"><div class="info"><b>${esc(n.title)}</b><small>${esc(n.body || '')} · ${fmtDate(n.created_at)}</small></div>
    <span class="badge ${n.is_active ? 'on' : ''}">${n.is_active ? 'ظاهر' : 'متوقف'}</span>
    <div class="acts"><button class="btn small" data-a="tog">${n.is_active ? 'إيقاف' : 'تفعيل'}</button><button class="btn small danger" data-a="del">حذف</button></div></div>`).join('')
    : '<div class="empty">لا توجد إشعارات بعد.</div>';
}
$('#n_lesson').onchange = e => { const l = S.lessons.find(x => x.id === e.target.value); if (!l) return; $('#n_url').value = l.lesson_url; if (!$('#n_title').value) $('#n_title').value = 'درس جديد: ' + l.title; };
$('#notifForm').onsubmit = e => { e.preventDefault(); act(e.submitter, async () => {
  const v = { title: $('#n_title').value.trim(), body: $('#n_body').value.trim(), link_url: $('#n_url').value.trim() || null };
  if (!v.title) throw new Error('عنوان الإشعار مطلوب.');
  if (v.link_url && !safeUrl(v.link_url)) throw new Error('رابط الإشعار غير صالح.');
  S.notifs.unshift(await q(sb.from('notifications').insert(v).select().single())); e.target.reset(); renderNotifs(); toast('تم إرسال الإشعار للجميع.', 'success');
}); };
$('#notifList').onclick = e => { const b = e.target.closest('[data-a]'); if (!b) return; const id = b.closest('.item').dataset.id, i = S.notifs.findIndex(n => n.id === id), n = S.notifs[i];
  act(b, async () => {
    if (b.dataset.a === 'tog') { await q(sb.from('notifications').update({ is_active: !n.is_active }).eq('id', id)); n.is_active = !n.is_active; }
    else { if (!await confirmBox('حذف هذا الإشعار؟')) return; await q(sb.from('notifications').delete().eq('id', id)); S.notifs.splice(i, 1); }
    renderNotifs();
  }); };

/* ---------- إعدادات المنصة + ربط Supabase ---------- */
$('#socialFields').innerHTML = Object.entries(SOCIAL).map(([k, l]) => `<div class="field"><label>${l}</label><input id="soc_${k}" dir="ltr" placeholder="${k === 'email' ? 'name@example.com' : 'https://'}"></div>`).join('');
const connSaved = () => { try { return JSON.parse(localStorage.getItem('moaz_conn')) || {}; } catch { return {}; } };
function checkConn(url, key) {   // يمنع المفاتيح السرية ويتحقق من صيغة الرابط
  if (!/^https:\/\/[a-z0-9-]+\.supabase\.co\/?$/i.test(url)) throw new Error('رابط Supabase غير صحيح. مثال: https://xxxx.supabase.co');
  if (!key || key.length < 20) throw new Error('مفتاح Supabase العام مطلوب.');
  if (/^sb_secret_/i.test(key)) throw new Error('هذا مفتاح سري! استخدم المفتاح العام (publishable / anon) فقط.');
  try { const p = JSON.parse(atob(key.split('.')[1].replace(/-/g, '+').replace(/_/g, '/'))); if (p.role === 'service_role') throw new Error('هذا مفتاح service_role السري! ممنوع استخدامه. استخدم anon / publishable فقط.'); }
  catch (e) { if (/service_role/.test(e.message)) throw e; }
  return { url: url.replace(/\/$/, ''), key };
}
function fillSettings() {
  const s = S.settings, c = connSaved();
  $('#s_name').value = s.platform_name || ''; $('#s_desc').value = s.description || ''; $('#s_footer').value = s.footer_text || ''; $('#s_color').value = s.primary_color || '#1f6f5c';
  $('#s_sign').value = s.signature_text ?? 'Moaz Osman'; $('#s_sub_on').checked = s.free_sub_enabled !== false; $('#s_sub_title').value = s.free_sub_title || ''; $('#s_sub_text').value = s.free_sub_text || ''; $('#s_sub_url').value = s.free_sub_url || '';
  Object.keys(SOCIAL).forEach(k => $('#soc_' + k).value = (s.social || {})[k] || '');
  $('#c_url').value = c.url || cfg.SUPABASE_URL || ''; $('#c_key').value = c.key || cfg.SUPABASE_ANON_KEY || '';
  $('#s_owner_h').textContent = s.owner_image_url ? 'توجد صورة مرفوعة. اختر ملفاً لاستبدالها.' : 'تُستخدم الصورة الافتراضية assets/images/owner.jpg';
  $('#s_logo_h').textContent = s.logo_url ? 'يوجد شعار مرفوع.' : ''; $('#s_sign_h').textContent = s.signature_url ? 'توجد صورة توقيع (تظهر بدل النص).' : 'بدون صورة: يظهر النص بخط يدوي.';
}
async function saveSettings() {
  const conn = checkConn($('#c_url').value.trim(), $('#c_key').value.trim());
  const social = {}; for (const k of Object.keys(SOCIAL)) { const v = $('#soc_' + k).value.trim(); if (!v) continue; if (k !== 'email' && !safeUrl(v)) throw new Error('رابط غير صالح في: ' + SOCIAL[k]); social[k] = v; }
  const subUrl = $('#s_sub_url').value.trim(); if (subUrl && !safeUrl(subUrl)) throw new Error('رابط الاشتراك غير صالح.');
  const v = { platform_name: $('#s_name').value.trim(), description: $('#s_desc').value.trim(), footer_text: $('#s_footer').value.trim(), primary_color: $('#s_color').value, social,
    signature_text: $('#s_sign').value.trim() || 'Moaz Osman', free_sub_enabled: $('#s_sub_on').checked, free_sub_title: $('#s_sub_title').value.trim() || 'اشتراك مجاني', free_sub_text: $('#s_sub_text').value.trim(), free_sub_url: subUrl || null };
  if (!v.platform_name) throw new Error('اسم المنصة مطلوب.');
  const o = $('#s_owner').files[0], lg = $('#s_logo').files[0], sg = $('#s_sign_img').files[0];
  if (o) v.owner_image_url = await upload(o, 'platform'); if (lg) v.logo_url = await upload(lg, 'platform'); if (sg) v.signature_url = await upload(sg, 'platform');
  S.settings = await q(sb.from('platform_settings').update(v).eq('id', 1).select().single());
  localStorage.setItem('moaz_conn', JSON.stringify(conn));
  ['s_owner', 's_logo', 's_sign_img'].forEach(id => $('#' + id).value = ''); fillSettings();
}
$('#settingsForm').onsubmit = e => { e.preventDefault(); act(e.submitter, async () => { await saveSettings(); toast('تم حفظ الإعدادات.', 'success'); }); };

/* ---------- الحسابات ---------- */
async function loadUsers() {
  const [users, subs] = await Promise.all([q(sb.from('profiles').select('id,first_name,last_name,email,phone,role,created_at').order('created_at', { ascending: false })),
    q(sb.from('subscriptions').select('user_id')).catch(() => [])]);
  const subSet = new Set(subs.map(s => s.user_id)); S.users = users;
  $('#userStats').textContent = `إجمالي الحسابات: ${users.length} · المشتركون مجاناً: ${subs.length}`;
  $('#userList').innerHTML = users.map(u => `<div class="item"><div class="info"><b>${esc([u.first_name, u.last_name].filter(Boolean).join(' ') || '—')}</b><small dir="ltr">${esc(u.email || '')} · ${esc(u.phone || '')}</small></div>
  <small>${fmtDate(u.created_at)}</small>${subSet.has(u.id) ? '<span class="badge on">مشترك</span>' : ''}<span class="badge ${u.role === 'admin' ? 'on' : ''}">${u.role === 'admin' ? 'أدمن' : 'طالب'}</span></div>`).join('') || '<div class="empty">لا توجد حسابات.</div>';
}

/* ---------- النسخة المنشورة والتصدير ---------- */
function renderExport() { $('#exVer').textContent = S.settings.export_version || 0; $('#exDate').textContent = fmtDate(S.settings.last_export_at); }
async function snapshotData() {   // لقطة نظيفة: دروس منشورة + تصنيفات + إشعارات فعالة + إعدادات عامة (لا بيانات مستخدمين)
  const [categories, lessons, settings, notifications] = await Promise.all([q(sb.from('categories').select('id,name,sort_order').order('sort_order')),
    q(sb.from('lessons').select('id,title,description,image_url,category_id,lesson_url,sort_order').eq('is_published', true).order('sort_order')),
    q(sb.from('platform_settings').select('platform_name,description,owner_image_url,logo_url,footer_text,primary_color,social,signature_text,signature_url,free_sub_enabled,free_sub_title,free_sub_text,free_sub_url').eq('id', 1).single()),
    q(sb.from('notifications').select('id,title,body,link_url,created_at').eq('is_active', true).order('created_at', { ascending: false }).limit(30))]);
  return { categories, lessons, settings, notifications };
}
$('#saveAll').onclick = e => act(e.currentTarget, async () => { await saveSettings(); toast('تم حفظ التعديلات.', 'success'); });
$('#previewBtn').onclick = e => act(e.currentTarget, async () => {
  const d = await snapshotData(); localStorage.setItem('moaz_preview', JSON.stringify(d));
  if (!window.open('../index.html?preview=1', '_blank')) toast('اسمح بالنوافذ المنبثقة لعرض المعاينة.', 'error');
});
const toDataURL = b => new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(r.result); r.onerror = () => rej(new Error('فشل قراءة صورة')); r.readAsDataURL(b); });
const getText = async p => { const r = await fetch(p); if (!r.ok) throw new Error('ملف مفقود أثناء التصدير: ' + p + ' (شغّل الموقع عبر خادم http وليس file://)'); return r.text(); };
const getBlob = async p => { const r = await fetch(p); if (!r.ok) throw new Error('تعذّر تحميل: ' + p); return r.blob(); };
function download(blob, name) { const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 8000); }

async function collect(mode) {   // mode: 'zip' (صور كملفات) | 'single' (صور داخل الملف)
  const conn = checkConn($('#c_url').value.trim(), $('#c_key').value.trim());
  const data = await snapshotData(), version = (S.settings.export_version || 0) + 1, cache = new Map(), files = {};
  const localize = async url => {
    if (!url) return url; if (cache.has(url)) return cache.get(url);
    const b = await getBlob(url); let out;
    if (mode === 'single') out = await toDataURL(b);
    else { out = `assets/images/exported/img-${cache.size + 1}.${OK_TYPES[b.type] || 'jpg'}`; files[out] = b; }
    cache.set(url, out); return out;
  };
  for (const l of data.lessons) l.image_url = await localize(l.image_url);
  for (const k of ['owner_image_url', 'logo_url', 'signature_url']) data.settings[k] = await localize(data.settings[k]);
  data.version = version; data.exported_at = new Date().toISOString();
  const config = `// المفتاح العام فقط (anon/publishable). النسخة المنشورة تعرض data/site-data.js ولا تتغير تلقائياً.\nwindow.APP_CONFIG = {\n  SUPABASE_URL: ${JSON.stringify(conn.url)},\n  SUPABASE_ANON_KEY: ${JSON.stringify(conn.key)},\n  MODE: "published"\n};\n`;
  return { data, version, files, config };
}
async function finishExport(version) {
  S.settings = await q(sb.from('platform_settings').update({ export_version: version, last_export_at: new Date().toISOString() }).eq('id', 1).select().single());
  localStorage.setItem('moaz_conn', JSON.stringify({ url: $('#c_url').value.trim(), key: $('#c_key').value.trim() }));
  renderExport(); toast(`تم تصدير النسخة رقم ${version}.`, 'success');
}
$('#exportBtn').onclick = e => act(e.currentTarget, async () => {
  if (!window.JSZip) throw new Error('تعذّر تحميل JSZip. تحقق من الإنترنت.');
  const { data, version, files, config } = await collect('zip'), zip = new JSZip();
  Object.entries(files).forEach(([p, b]) => zip.file(p, b));
  for (const f of ['index.html', 'style.css', 'script.js', 'README.md', 'database/schema.sql', 'database/update-v3.sql', 'extras.js', 'extras.css', 'admin/extras-admin.js', 'admin/admin.html', 'admin/admin.css', 'admin/admin.js']) zip.file(f, await getText('../' + f));
  zip.file('assets/images/owner.jpg', await getBlob('../assets/images/owner.jpg'));
  zip.file('assets/icons/.gitkeep', ''); zip.file('assets/fonts/.gitkeep', ''); zip.file('.nojekyll', '');   // .nojekyll لتوافق GitHub Pages
  zip.file('data/site-data.js', 'window.SITE_DATA = ' + JSON.stringify(data, null, 2) + ';\n'); zip.file('config/supabase-config.js', config);
  download(await zip.generateAsync({ type: 'blob', compression: 'DEFLATE' }), `moaz-osman-v${version}.zip`); await finishExport(version);
});
$('#exportSingleBtn').onclick = e => act(e.currentTarget, async () => {
  const { data, version, config } = await collect('single');
  let html = await getText('../index.html'); const css = await getText('../style.css'), js = await getText('../script.js');
  const owner = await toDataURL(await getBlob('../assets/images/owner.jpg')), safe = s => s.replace(/<\/script/gi, '<\\/script');
  const parts = [['<link rel="stylesheet" href="style.css">', `<style>\n${css}\n</style>`], ['<script src="config/supabase-config.js"></script>', `<script>\n${safe(config)}</script>`],
    ['<script src="data/site-data.js"></script>', `<script>\nwindow.SITE_DATA = ${safe(JSON.stringify(data))};\n</script>`], ['<script src="script.js"></script>', `<script>\n${safe(js)}\n</script>`]];
  for (const [from, to] of parts) { if (!html.includes(from)) throw new Error('تعذّر بناء الملف الواحد: index.html تغيّر. استخدم تصدير ZIP.'); html = html.replace(from, () => to); }
  const ex = await getText('../extras.js'), exc = await getText('../extras.css');
  html = html.replace('<link rel="stylesheet" href="extras.css">', () => `<style>${exc}</style>`).replace('<script src="extras.js"></script>', () => `<script>${safe(ex)}</script>`);
  html = html.split('assets/images/owner.jpg').join(owner);
  download(new Blob([html], { type: 'text/html;charset=utf-8' }), 'index.html'); await finishExport(version);
});

/* ---------- تبويبات ---------- */
$('#tabs').onclick = e => { const b = e.target.closest('[data-tab]'); if (!b) return; $$('#tabs .chip').forEach(c => c.classList.toggle('on', c === b));
  $$('section[id^=tab-]').forEach(s => s.hidden = s.id !== 'tab-' + b.dataset.tab); if (b.dataset.tab === 'users') act(null, loadUsers); };
$$('[data-close]').forEach(b => b.onclick = () => b.closest('dialog').close());
$('#logout').onclick = async () => { await sb.auth.signOut(); location.href = '../index.html'; };
const sync = () => $('#offline').classList.toggle('show', !navigator.onLine); addEventListener('online', sync); addEventListener('offline', sync); sync();
guard().catch(e => deny('تعذّر التحميل: ' + (e.message || 'خطأ غير معروف')));
})();
