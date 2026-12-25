/* Moaz Osman — الواجهة الرئيسية (Vanilla JS + Supabase Auth) */
(() => {
'use strict';
const cfg = window.APP_CONFIG || {};
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const safeUrl = u => { try { const x = new URL(u, location.href); return ['http:', 'https:'].includes(x.protocol) ? x.href : '#'; } catch { return '#'; } };
const DEFAULT_OWNER = 'assets/images/owner.jpg';

const configured = cfg.SUPABASE_URL && cfg.SUPABASE_ANON_KEY && !/YOUR_/.test(cfg.SUPABASE_URL + cfg.SUPABASE_ANON_KEY);
const sb = configured && window.supabase ? window.supabase.createClient(cfg.SUPABASE_URL, cfg.SUPABASE_ANON_KEY,
  { auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true } }) : null;

// النسخة المنشورة أو المعاينة: بيانات ثابتة (لا تتغير تلقائياً عند تعديل لوحة الإدارة)
let snapshot = cfg.MODE === 'published' && !window.supabase ? window.SITE_DATA : null;
if (new URLSearchParams(location.search).get('preview') === '1') {
  try { snapshot = JSON.parse(localStorage.getItem('moaz_preview')); } catch { /* تجاهل */ }
}
const state = { user: null, profile: null, settings: {}, cats: [], lessons: [], notifs: [], sub: false, cat: 'all', q: '', manualOut: false, entering: false, prevSeen: 0,
  likes: new Set(), cm: {}, open: new Set(), pend: new Set(), ch: null, poll: null };

window.MOAZ = { sb, state };

/* ---------- أدوات واجهة ---------- */
function toast(msg, type = 'info') {
  const t = document.createElement('div'); t.className = 'toast ' + type; t.textContent = msg;
  $('#toasts').append(t); setTimeout(() => t.remove(), 4500);
}
async function busy(btn, fn) {
  if (btn && btn.disabled) return;
  if (btn) { btn.disabled = true; btn.classList.add('busy'); }
  try { return await fn(); } finally { if (btn) { btn.disabled = false; btn.classList.remove('busy'); } }
}
function show(name) { $$('.view').forEach(v => v.classList.toggle('active', v.id === 'view-' + name)); window.scrollTo(0, 0); }
function arError(e) {
  const m = (e && e.message || '').toLowerCase();
  if (!navigator.onLine || m.includes('failed to fetch') || m.includes('network')) return 'تعذّر الاتصال بالإنترنت. تحقق من اتصالك وحاول مجدداً.';
  if (m.includes('invalid login')) return 'البريد الإلكتروني أو كلمة المرور غير صحيحة.';
  if (m.includes('email not confirmed')) return 'تأكيد البريد ما زال مفعّلاً في Supabase. عطّله من Authentication ← Sign In / Providers ← Email.';
  if (m.includes('already registered') || m.includes('already been registered')) return 'هذا البريد مسجّل مسبقاً.';
  if (m.includes('slow_down')) return 'انتظر ثوانٍ قبل التعليق مجدداً.';
  if (m.includes('lesson_likes') || m.includes('lesson_comments') || m.includes('like_count') || m.includes('schema cache')) return 'الإعجابات والتعليقات تحتاج تشغيل ملف schema.sql المحدّث في Supabase.';
  if (m.includes('rate limit') || m.includes('too many')) return 'محاولات كثيرة. انتظر قليلاً ثم حاول مجدداً.';
  if (m.includes('password')) return 'كلمة المرور غير مقبولة. اختر كلمة أقوى.';
  return 'حدث خطأ غير متوقع. حاول مرة أخرى.';
}
const needSb = () => { if (!sb) { toast('لم يتم ضبط Supabase بعد. راجع ملف README.', 'error'); return false; } return true; };
function ago(d) {
  const s = Math.max(0, (Date.now() - new Date(d).getTime()) / 1000), rtf = new Intl.RelativeTimeFormat('ar', { numeric: 'auto' });
  if (s < 3600) return rtf.format(-Math.max(1, Math.round(s / 60)), 'minute');
  if (s < 86400) return rtf.format(-Math.round(s / 3600), 'hour');
  return rtf.format(-Math.round(s / 86400), 'day');
}

/* ---------- إعدادات المنصة والهوية ---------- */
function applySettings() {
  const s = state.settings || {};
  const name = s.platform_name || 'Moaz Osman', owner = s.owner_image_url || DEFAULT_OWNER;
  document.title = name + ' | منصة تعليمية';
  $$('[data-name]').forEach(e => e.textContent = name);
  $$('[data-owner]').forEach(e => { e.src = owner; e.onerror = () => { e.onerror = null; e.src = DEFAULT_OWNER; }; });
  $$('[data-logo]').forEach(e => { if (s.logo_url) { e.src = s.logo_url; e.hidden = false; } else e.hidden = true; });
  $$('[data-desc]').forEach(e => e.textContent = s.description || 'مرحباً بك في المنصة التعليمية.');
  $$('[data-footer]').forEach(e => e.textContent = s.footer_text || '');
  $$('[data-sign]').forEach(e => {            // التوقيع: صورة إن وُجدت، وإلا نص بخط يدوي
    e.textContent = '';
    if (s.signature_url) { const i = new Image(); i.src = s.signature_url; i.alt = 'التوقيع'; i.className = 'sign-img'; e.append(i); }
    else e.textContent = s.signature_text || name;
  });
  if (/^#[0-9a-f]{6}$/i.test(s.primary_color || '')) {
    document.documentElement.style.setProperty('--primary', s.primary_color);
    $('meta[name=theme-color]').content = s.primary_color;
  }
  const labels = { whatsapp: 'واتساب', telegram: 'تيليجرام', facebook: 'فيسبوك', instagram: 'إنستغرام', youtube: 'يوتيوب', x: 'X', email: 'البريد' };
  $('#socials').innerHTML = Object.entries(s.social || {}).filter(([, v]) => v)
    .map(([k, v]) => `<a class="btn small" target="_blank" rel="noopener" href="${k === 'email' ? 'mailto:' + esc(v) : esc(safeUrl(v))}">${esc(labels[k] || k)}</a>`).join('');
  const subOn = s.free_sub_enabled !== false;
  $$('[data-subbtn]').forEach(b => b.hidden = !subOn); $$('[data-freepill]').forEach(e => e.hidden = !subOn);
  $('#subTitle').textContent = s.free_sub_title || 'اشتراك مجاني';
  $('#subText').textContent = s.free_sub_text || 'كن صديقاً لمعاذ: اشترك مجاناً لتصلك إشعارات الدروس الجديدة.';
  const l = $('#subLink'); if (s.free_sub_url && safeUrl(s.free_sub_url) !== '#') { l.href = safeUrl(s.free_sub_url); l.hidden = false; } else l.hidden = true;
  renderSub();
}
async function loadPublicSettings() {
  if (snapshot) state.settings = snapshot.settings || {};
  else if (sb) { const { data } = await sb.from('platform_settings').select('*').eq('id', 1).maybeSingle(); if (data) state.settings = data; }
  applySettings();
}

/* ---------- الدروس ---------- */
async function loadLessons(silent) {
  if (!silent) $('#lessons').innerHTML = '<div class="skel"></div>'.repeat(3);
  if (snapshot) { state.cats = snapshot.categories || []; state.lessons = snapshot.lessons || []; }
  else {
    const [c, l] = await Promise.all([
      sb.from('categories').select('*').order('sort_order'),
      sb.from('lessons').select('*').eq('is_published', true).order('sort_order')]);
    if (c.error || l.error) throw (c.error || l.error);
    state.cats = c.data; state.lessons = l.data;
  }
  renderLessons();
  loadLikes().catch(() => {});
  if (snapshot) refreshCounts().catch(() => {});
}

/* ---------- بطاقات الدروس + الإعجابات والتعليقات ---------- */
const IC = n => `<svg class="icon"><use href="#i-${n}"/></svg>`;
const num = n => { n = Number(n) || 0; return n >= 1000 ? (n / 1000).toFixed(1).replace(/\.0$/, '') + 'k' : String(n); };
const lesson = id => state.lessons.find(l => l.id === id);
const cardEl = id => $$('.lcard').find(c => c.dataset.id === id);

function lessonCard(l, names) {
  const liked = state.likes.has(l.id), open = state.open.has(l.id);
  return `<article class="lcard" data-id="${esc(l.id)}">
    ${l.image_url ? `<div class="lcard-img"><img loading="lazy" alt="" src="${esc(l.image_url)}" onerror="this.parentNode.remove()"></div>` : ''}
    <div class="lcard-body">${names[l.category_id] ? `<span class="tag">${esc(names[l.category_id])}</span>` : ''}
    <h3>${esc(l.title)}</h3>${l.description ? `<p>${esc(l.description)}</p>` : ''}
    <a class="btn primary" href="${esc(safeUrl(l.lesson_url))}" target="_blank" rel="noopener">دخول الدرس</a></div>
    <div class="lcard-actions">
      <button type="button" class="act like ${liked ? 'on' : ''}" data-like aria-pressed="${liked}">${IC('heart')}<span class="n">${num(l.like_count)}</span><span class="lbl">إعجاب</span></button>
      <button type="button" class="act" data-cmt aria-expanded="${open}">${IC('chat')}<span class="n">${num(l.comment_count)}</span><span class="lbl">تعليق</span></button>
    </div>
    <div class="cmts" ${open ? '' : 'hidden'}><div class="cmt-list"></div>
      <form class="cmt-form" novalidate><input maxlength="500" placeholder="اكتب تعليقاً…" aria-label="اكتب تعليقاً" autocomplete="off"><button class="btn primary" type="submit" aria-label="إرسال">${IC('send')}</button></form></div>
  </article>`;
}
function renderLessons() {
  const used = new Set(state.lessons.map(l => l.category_id));
  const cats = state.cats.filter(c => used.has(c.id));
  if (state.cat !== 'all' && !used.has(state.cat)) state.cat = 'all';
  $('#chips').innerHTML = cats.length ? [{ id: 'all', name: 'الكل' }, ...cats]
    .map(c => `<button class="chip ${c.id === state.cat ? 'on' : ''}" data-cat="${esc(c.id)}">${esc(c.name)}</button>`).join('') : '';
  const q = state.q.trim().toLowerCase(), names = Object.fromEntries(state.cats.map(c => [c.id, c.name]));
  const list = state.lessons.filter(l => (state.cat === 'all' || l.category_id === state.cat) && l.title.toLowerCase().includes(q))
    .sort((a, b) => a.sort_order - b.sort_order);
  $('#lessons').innerHTML = list.length ? list.map(l => lessonCard(l, names)).join('')
    : `<div class="empty">${state.lessons.length ? 'لا توجد دروس مطابقة لبحثك.' : 'لا توجد دروس منشورة حالياً. عُد قريباً.'}</div>`;
  state.open.forEach(id => { paintComments(id); if (!state.cm[id]) loadComments(id, true); });
}
function patchCard(id, pop) {
  const l = lesson(id), card = cardEl(id); if (!l || !card) return;
  const lk = $('[data-like]', card), liked = state.likes.has(id);
  lk.classList.toggle('on', liked); lk.setAttribute('aria-pressed', liked); $('.n', lk).textContent = num(l.like_count);
  $('.n', $('[data-cmt]', card)).textContent = num(l.comment_count);
  if (pop) { const s = $('svg', lk); s.classList.remove('pop'); void s.getBoundingClientRect(); s.classList.add('pop'); }
}

/* الإعجاب */
async function loadLikes() {
  if (!sb || !state.user) return;
  const { data, error } = await sb.from('lesson_likes').select('lesson_id').eq('user_id', state.user.id);
  state.likes = new Set(error ? [] : data.map(r => r.lesson_id));
  state.lessons.forEach(l => patchCard(l.id));
}
async function toggleLike(id) {
  if (!needSb() || !state.user || state.pend.has(id)) return;
  const l = lesson(id); if (!l) return;
  state.pend.add(id);
  const was = state.likes.has(id);
  was ? state.likes.delete(id) : state.likes.add(id);
  l.like_count = Math.max(0, (l.like_count || 0) + (was ? -1 : 1)); patchCard(id, !was);
  if (navigator.vibrate && !was) navigator.vibrate(12);
  const { error } = was ? await sb.from('lesson_likes').delete().eq('lesson_id', id).eq('user_id', state.user.id)
    : await sb.from('lesson_likes').insert({ lesson_id: id });
  state.pend.delete(id);
  if (!error) return;
  if (error.code === '23505') { state.likes.add(id); l.like_count = Math.max(0, l.like_count - 1); patchCard(id); return; }   // معجب به مسبقاً
  was ? state.likes.add(id) : state.likes.delete(id);
  l.like_count = Math.max(0, l.like_count + (was ? 1 : -1)); patchCard(id);
  toast(arError(error), 'error');
}
async function refreshCounts() {
  if (!sb || !state.user || !state.lessons.length) return;
  const { data, error } = await sb.from('lessons').select('id,like_count,comment_count').eq('is_published', true);
  if (error || !data) return;
  data.forEach(r => { const l = lesson(r.id); if (l && (l.like_count !== r.like_count || l.comment_count !== r.comment_count)) { l.like_count = r.like_count; l.comment_count = r.comment_count; patchCard(r.id); } });
}

/* التعليقات */
const CMT_COLS = 'id,lesson_id,user_id,author_name,author_is_admin,body,created_at,parent_id';
function cmtHtml(c) {
  const can = c.user_id === state.user?.id || state.profile?.role === 'admin';
  const av = c.author_is_admin ? `<img alt="" src="${esc(state.settings.owner_image_url || DEFAULT_OWNER)}">` : esc((String(c.author_name || '').trim()[0] || '؟'));
  return `<div class="cmt ${c.parent_id ? 'reply' : ''}" data-cid="${esc(c.id)}"><div class="cmt-av">${av}</div>
    <div class="cmt-main"><div class="cmt-top"><b>${esc(c.author_name || 'طالب')}</b>${c.author_is_admin ? '<span class="badge-admin">المدرّس</span>' : ''}<small>${esc(ago(c.created_at))}</small></div><p>${esc(c.body)}</p><button type="button" class="link rbtn" data-reply="${esc(c.parent_id || c.id)}" data-to="${esc(c.author_name)}">رد</button></div>
    ${can ? `<button type="button" class="btn small danger cmt-del" data-delc aria-label="حذف التعليق">${IC('trash')}</button>` : ''}</div>`;
}
function paintComments(id) {
  const card = cardEl(id); if (!card) return;
  const box = $('.cmt-list', card), list = state.cm[id], stick = box.scrollTop + box.clientHeight >= box.scrollHeight - 40;
  box.innerHTML = !list ? '<div class="cmt-empty">جارٍ التحميل…</div>' : list.length ? list.filter(c => !c.parent_id).flatMap(c => [c, ...list.filter(r => r.parent_id === c.id)]).map(cmtHtml).join('') : '<div class="cmt-empty">لا توجد تعليقات بعد. كن أول من يعلّق 👇</div>';
  if (stick) box.scrollTop = box.scrollHeight;
}
async function loadComments(id, quiet) {
  if (!sb) return;
  const { data, error } = await sb.from('lesson_comments').select(CMT_COLS).eq('lesson_id', id).order('created_at', { ascending: false }).limit(100);
  if (error) { if (!state.cm[id]) { state.cm[id] = []; paintComments(id); } if (!quiet) toast(arError(error), 'error'); return; }
  state.cm[id] = data.reverse(); paintComments(id);
}
function toggleComments(id) {
  const card = cardEl(id); if (!card) return;
  const open = !state.open.has(id); open ? state.open.add(id) : state.open.delete(id);
  $('.cmts', card).hidden = !open; $('[data-cmt]', card).setAttribute('aria-expanded', open);
  if (open) { paintComments(id); loadComments(id); }
}
function addComment(c, mine) {
  let list = state.cm[c.lesson_id];
  if (!list) { if (!mine) return; list = state.cm[c.lesson_id] = []; }
  if (list.some(x => x.id === c.id)) return;
  list.push(c); paintComments(c.lesson_id);
  const l = lesson(c.lesson_id); if (l && mine) { l.comment_count = (l.comment_count || 0) + 1; patchCard(l.id); setTimeout(() => refreshCounts().catch(() => {}), 800); }
}
function dropComment(cid, mine) {
  for (const [lid, list] of Object.entries(state.cm)) {
    const i = list.findIndex(c => c.id === cid); if (i < 0) continue;
    list.splice(i, 1); paintComments(lid);
    const l = lesson(lid); if (l && mine) { l.comment_count = Math.max(0, (l.comment_count || 0) - 1); patchCard(lid); setTimeout(() => refreshCounts().catch(() => {}), 800); }
  }
}
async function sendComment(form) {
  const id = form.closest('.lcard').dataset.id, inp = $('input', form), body = inp.value.trim();
  if (!body || !needSb() || !state.user) return;
  await busy($('button', form), async () => {
    const { data, error } = await sb.from('lesson_comments').insert({ lesson_id: id, body, parent_id: form.dataset.reply || null }).select(CMT_COLS).single();
    if (error) return toast(arError(error), 'error');
    inp.value = ''; delete form.dataset.reply; inp.placeholder = 'اكتب تعليقاً…'; addComment(data, true);
  });
}
async function delComment(cid, btn) {
  if (!confirm('حذف هذا التعليق؟')) return;
  await busy(btn, async () => {
    const { error } = await sb.from('lesson_comments').delete().eq('id', cid);
    if (error) return toast(arError(error), 'error');
    dropComment(cid, true);
  });
}

/* التحديث اللحظي (Realtime) + استطلاع احتياطي كل 30 ثانية */
let relT;
const reloadLater = () => { clearTimeout(relT); relT = setTimeout(() => loadLessons(true).catch(() => {}), 400); };
function onLessonEvt(p) {
  if (p.eventType === 'DELETE') { if (!snapshot && p.old && lesson(p.old.id)) reloadLater(); return; }
  const r = p.new, l = lesson(r.id);
  if (!l) { if (!snapshot && r.is_published) reloadLater(); return; }
  if (!snapshot && ['title', 'description', 'image_url', 'category_id', 'lesson_url', 'sort_order', 'is_published'].some(k => l[k] !== r[k])) return reloadLater();
  l.like_count = r.like_count; l.comment_count = r.comment_count; patchCard(l.id);
}
function onNotifEvt(p) {
  if (snapshot) return;
  if (p.eventType === 'INSERT' && p.new.is_active) toast('🔔 ' + p.new.title);
  loadNotifs(false).catch(() => {});
}
function poll() {
  if (document.hidden || !state.user) return;
  refreshCounts().catch(() => {}); if (!snapshot) loadNotifs(false).catch(() => {});
  state.open.forEach(id => loadComments(id, true));
}
function startLive() {
  stopLive(); if (!sb || !state.user) return;
  state.ch = sb.channel('moaz-live')
    .on('postgres_changes', { event: '*', schema: 'public', table: 'lessons' }, onLessonEvt)
    .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'lesson_comments' }, p => addComment(p.new, false))
    .on('postgres_changes', { event: 'DELETE', schema: 'public', table: 'lesson_comments' }, p => dropComment(p.old.id, false))
    .on('postgres_changes', { event: '*', schema: 'public', table: 'notifications' }, onNotifEvt)
    .subscribe();
  state.poll = setInterval(poll, 30000);
}
function stopLive() { if (state.ch && sb) { sb.removeChannel(state.ch); } state.ch = null; clearInterval(state.poll); }
document.addEventListener('visibilitychange', () => { if (!document.hidden && state.user) poll(); });

/* ---------- الإشعارات ---------- */
const seenKey = () => 'moaz_seen_' + (state.user?.id || 'x');
async function loadNotifs(first) {
  if (snapshot) state.notifs = snapshot.notifications || [];
  else {
    const { data, error } = await sb.from('notifications').select('*').eq('is_active', true).order('created_at', { ascending: false }).limit(30);
    state.notifs = error ? [] : data;
  }
  state.prevSeen = Number(localStorage.getItem(seenKey()) || 0);
  renderNotifs(first);
}
function unreadCount() { return state.notifs.filter(n => new Date(n.created_at).getTime() > state.prevSeen).length; }
function renderNotifs(first) {
  const un = unreadCount(), badge = $('#bellBadge'), pill = $('#notifCount');
  badge.hidden = !un; badge.textContent = un > 9 ? '9+' : un; $('#bellBtn').classList.toggle('ring', un > 0);
  pill.hidden = !un; pill.textContent = un + ' جديد';
  const owner = state.settings.owner_image_url || DEFAULT_OWNER, byUrl = new Map(state.lessons.map(l => [l.lesson_url, l]));
  $('#notifList').innerHTML = state.notifs.length ? state.notifs.map(n => {
    const isNew = new Date(n.created_at).getTime() > state.prevSeen, link = n.link_url ? safeUrl(n.link_url) : '', ok = link && link !== '#';
    const ls = byUrl.get(n.link_url), pic = ls && ls.image_url ? ls.image_url : '';
    const av = pic ? `<div class="nav"><img loading="lazy" alt="" src="${esc(pic)}" onerror="this.remove()"></div>` : `<div class="nav round"><img alt="" src="${esc(owner)}"></div>`;
    return `<div class="nitem ${isNew ? 'new' : ''}">${av}<div class="nbody"><b>${esc(n.title)}</b>${n.body ? `<p>${esc(n.body)}</p>` : ''}
      <div class="nmeta"><small>${esc(ago(n.created_at))}</small>${ok ? `<a class="btn small primary" href="${esc(link)}" target="_blank" rel="noopener">${ls ? 'فتح الدرس' : 'فتح الرابط'}</a>` : ''}</div></div></div>`;
  }).join('') : '<div class="nempty">' + IC('bell') + '<p>لا توجد إشعارات حالياً</p></div>';
  if (first && un) toast(`لديك ${un} إشعار جديد 🔔`);
}
function toggleNotifs(open) {
  const p = $('#notifPanel'), willOpen = open ?? p.hidden;
  if (willOpen) $('#toasts').innerHTML = '';
  p.hidden = !willOpen; $('#notifScrim').hidden = !willOpen; $('#bellBtn').setAttribute('aria-expanded', willOpen);
  document.body.classList.toggle('lock', willOpen && matchMedia('(max-width:640px)').matches);
  if (willOpen && state.notifs.length) {           // نعتبرها مقروءة بعد الفتح، مع إبقاء تمييز الجديد أثناء العرض
    localStorage.setItem(seenKey(), String(Math.max(...state.notifs.map(n => new Date(n.created_at).getTime()))));
    $('#bellBadge').hidden = true; $('#bellBtn').classList.remove('ring');
  }
}

/* ---------- الاشتراك المجاني ---------- */
async function loadSub() {
  if (!sb || !state.user) return;
  const { data, error } = await sb.from('subscriptions').select('user_id').eq('user_id', state.user.id).maybeSingle();
  state.sub = !error && !!data; renderSub();
}
function renderSub() {
  $$('[data-subbtn]').forEach(b => { b.innerHTML = IC('heart') + '<span>' + (state.sub ? 'مشترك' : 'اشتراك مجاني') + '</span>'; b.classList.toggle('on', state.sub); });
  $('#subAction').textContent = state.sub ? 'إلغاء الاشتراك' : 'اشترك مجاناً';
}

/* ---------- الدخول للتطبيق ---------- */
async function enterApp(user) {
  if (state.entering) return; state.entering = true;
  try {
    state.user = user;
    show('app'); showPage('home'); $('#lessons').innerHTML = '<div class="skel"></div>'.repeat(3);
    const { data: p } = await sb.from('profiles').select('*').eq('id', user.id).maybeSingle();
    state.profile = p || {};
    const full = [p?.first_name, p?.last_name].filter(Boolean).join(' ') || user.email;
    $('#userName').textContent = full; $('#welcomeName').textContent = p?.first_name || full;
    await loadPublicSettings();
    await loadLessons();
    loadNotifs(true).catch(() => {}); loadSub().catch(() => {}); startLive();
  } catch (e) { console.error(e); toast(arError(e), 'error'); show('app'); $('#lessons').innerHTML = '<div class="empty">تعذّر تحميل الدروس. حدّث الصفحة وحاول مجدداً.</div>'; }
  finally { state.entering = false; }
}
function showPage(p) { $('#page-home').hidden = p !== 'home'; $('#page-about').hidden = p !== 'about'; window.scrollTo(0, 0); }

/* ---------- التحقق ---------- */
const normPhone = v => v.replace(/[٠-٩]/g, d => '٠١٢٣٤٥٦٧٨٩'.indexOf(d)).replace(/\D/g, '').replace(/^(0020|20)(?=1)/, '0');
const loginId = v => v.includes('@') ? v.trim() : normPhone(v) ? normPhone(v) + '@phone.moazosman.app' : '';
const emailOk = v => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v);
const phoneOk = v => /^\+?[0-9\s-]{8,16}$/.test(v);
const passErr = v => v.length < 8 ? 'كلمة المرور يجب ألا تقل عن 8 أحرف.' : !/[A-Za-z\u0600-\u06FF]/.test(v) || !/[0-9]/.test(v) ? 'كلمة المرور يجب أن تحتوي حرفاً ورقماً.' : '';

function bindAuth() {
  $$('[data-go]').forEach(b => b.onclick = () => show(b.dataset.go));
  $$('[data-close]').forEach(b => b.onclick = () => b.closest('dialog').close());

  $('#loginForm').onsubmit = async e => {
    e.preventDefault(); if (!needSb()) return;
    const email = loginId($('#le').value), pw = $('#lp').value;
    if (!emailOk(email) || !pw) return toast('أدخل بريداً إلكترونياً صحيحاً وكلمة المرور.', 'error');
    await busy(e.submitter, async () => {
      const { data, error } = await sb.auth.signInWithPassword({ email, password: pw });
      if (error) return toast(arError(error), 'error');
      $('#lp').value = ''; setTimeout(() => { if (state.user?.id !== data.user.id) enterApp(data.user); }, 0);
    });
  };

  $('#registerForm').onsubmit = async e => {
    e.preventDefault(); if (!needSb()) return;
    const v = { first_name: $('#rf').value.trim(), last_name: $('#rl').value.trim(), phone: normPhone($('#rph').value), parent_phone: normPhone($('#rpp').value) };
    const email = loginId(v.phone), pw = $('#rp').value;
    const err = !v.first_name || !v.last_name ? 'أدخل الاسم الأول واسم العائلة.' 
      : !phoneOk(v.phone) ? 'رقم الهاتف غير صحيح.' : !phoneOk(v.parent_phone) ? 'رقم ولي الأمر غير صحيح.' : v.phone === v.parent_phone ? 'رقم ولي الأمر يجب أن يختلف عن رقمك.' : passErr(pw) || (pw !== $('#rp2').value ? 'كلمتا المرور غير متطابقتين.' : '')
      || (!$('#rt').checked ? 'يجب الموافقة على شروط الاستخدام.' : '');
    if (err) return toast(err, 'error');
    await busy(e.submitter, async () => {
      const { data, error } = await sb.auth.signUp({ email, password: pw, options: { data: v } });
      if (error) return toast(arError(error), 'error');
      e.target.reset();
      if (data.session) return toast('تم إنشاء حسابك بنجاح. أهلاً بك!', 'success');   // الدخول يتم تلقائياً
      const r = await sb.auth.signInWithPassword({ email, password: pw });           // محاولة دخول مباشر
      if (r.error) { toast(arError(r.error), 'error'); show('login'); } else toast('تم إنشاء حسابك بنجاح. أهلاً بك!', 'success');
    });
  };

  $('#forgotForm').onsubmit = async e => {
    e.preventDefault(); if (!needSb()) return;
    const email = $('#fe').value.trim(); if (!emailOk(email)) return toast('أدخل بريداً إلكترونياً صحيحاً.', 'error');
    await busy(e.submitter, async () => {
      const { error } = await sb.auth.resetPasswordForEmail(email, { redirectTo: location.origin + location.pathname });
      if (error) return toast(arError(error), 'error');
      toast('إن كان البريد مسجّلاً فستصلك رسالة بالرابط خلال دقائق.', 'success'); show('login');
    });
  };

  $('#resetForm').onsubmit = async e => {
    e.preventDefault();
    const pw = $('#np').value, err = passErr(pw) || (pw !== $('#np2').value ? 'كلمتا المرور غير متطابقتين.' : '');
    if (err) return toast(err, 'error');
    await busy(e.submitter, async () => {
      const { error } = await sb.auth.updateUser({ password: pw });
      if (error) return toast(arError(error), 'error');
      e.target.reset(); toast('تم تغيير كلمة المرور.', 'success'); history.replaceState(null, '', location.pathname);
      const { data } = await sb.auth.getSession(); if (data.session) enterApp(data.session.user); else show('login');
    });
  };
}

/* ---------- واجهة التطبيق ---------- */
function bindApp() {
  $('#logoutBtn').onclick = async () => { state.manualOut = true; toggleNotifs(false); await sb.auth.signOut(); toast('تم تسجيل الخروج.', 'success'); };
  $('#aboutBtn').onclick = () => showPage('about'); $('#aboutLink').onclick = () => showPage('about'); $('#backHome').onclick = () => showPage('home');
  $('#q').oninput = e => { state.q = e.target.value; renderLessons(); };
  $('#chips').onclick = e => { const c = e.target.closest('[data-cat]'); if (c) { state.cat = c.dataset.cat; renderLessons(); } };

  $('#bellBtn').onclick = e => { e.stopPropagation(); toggleNotifs(); };
  $('#notifClose').onclick = () => toggleNotifs(false); $('#notifScrim').onclick = () => toggleNotifs(false);
  document.addEventListener('click', e => { if (!e.target.closest('#notifPanel, #bellBtn')) toggleNotifs(false); });

  $('#lessons').addEventListener('click', e => {
    const card = e.target.closest('.lcard'); if (!card) return; const id = card.dataset.id;
    if (e.target.closest('[data-like]')) toggleLike(id);
    else if (e.target.closest('[data-reply]')) { const b = e.target.closest('[data-reply]'), fm = $('.cmt-form', card); fm.dataset.reply = b.dataset.reply; const i = $('input', fm); i.placeholder = 'رد على ' + b.dataset.to; i.focus(); }
    else if (e.target.closest('[data-cmt]')) toggleComments(id);
    else { const d = e.target.closest('[data-delc]'); if (d) delComment(d.closest('.cmt').dataset.cid, d); }
  });
  $('#lessons').addEventListener('submit', e => { const f = e.target.closest('.cmt-form'); if (f) { e.preventDefault(); sendComment(f); } });
  addEventListener('keydown', e => { if (e.key === 'Escape') toggleNotifs(false); });

  $$('[data-subbtn]').forEach(b => b.onclick = () => $('#subDlg').showModal());
  $('#subAction').onclick = e => busy(e.currentTarget, async () => {
    if (!needSb() || !state.user) return;
    const { error } = state.sub ? await sb.from('subscriptions').delete().eq('user_id', state.user.id)
      : await sb.from('subscriptions').insert({ user_id: state.user.id });
    if (error) return toast(arError(error), 'error');
    state.sub = !state.sub; renderSub(); toast(state.sub ? 'تم الاشتراك المجاني. أهلاً بك يا صديق معاذ! 🎉' : 'تم إلغاء الاشتراك.', 'success');
    if (state.sub) $('#subDlg').close();
  });

  $('#profileBtn').onclick = () => {
    const p = state.profile || {};
    $('#pe').value = state.user?.email || ''; $('#pf').value = p.first_name || ''; $('#pl').value = p.last_name || ''; $('#pph').value = p.phone || '';
    $('#pc').textContent = p.created_at ? 'تاريخ إنشاء الحساب: ' + new Date(p.created_at).toLocaleDateString('ar-EG', { year: 'numeric', month: 'long', day: 'numeric' }) : '';
    $('#profileDlg').showModal();
  };
  $('#profileForm').onsubmit = async e => {
    e.preventDefault();
    const v = { first_name: $('#pf').value.trim(), last_name: $('#pl').value.trim(), phone: $('#pph').value.trim() };
    if (!v.first_name || !v.last_name) return toast('الاسم مطلوب.', 'error');
    if (v.phone && !phoneOk(v.phone)) return toast('رقم الهاتف غير صحيح.', 'error');
    await busy(e.submitter, async () => {
      const { error } = await sb.from('profiles').update(v).eq('id', state.user.id);
      if (error) return toast(arError(error), 'error');
      Object.assign(state.profile, v); $('#userName').textContent = v.first_name + ' ' + v.last_name; $('#welcomeName').textContent = v.first_name;
      $('#profileDlg').close(); toast('تم حفظ الملف الشخصي.', 'success');
    });
  };
}

/* ---------- بوابة الأدمن: عدة طرق لإظهار النافذة، والحماية الحقيقية في Supabase Auth + RLS ---------- */
// 1) ضغط مطوّل 11 ثانية على الصورة  2) 7 نقرات سريعة على الصورة  3) اختصار Alt+Shift+A  4) رابط #admin  5) صفحة admin/admin.html مباشرة
function openAdminDlg() { const d = $('#adminDlg'); if (!d.open) d.showModal(); }
function bindAdminGate() {
  let timer = null, clicks = [];
  $$('[data-gate]').forEach(g => {
    g.addEventListener('pointerdown', e => { if (e.button > 0) return; clearTimeout(timer); timer = setTimeout(openAdminDlg, 11000); });
    ['pointerup', 'pointerleave', 'pointercancel'].forEach(ev => g.addEventListener(ev, () => clearTimeout(timer)));
    g.addEventListener('contextmenu', e => e.preventDefault());
    g.addEventListener('dragstart', e => e.preventDefault());
    g.addEventListener('click', () => {
      const now = Date.now(); clicks = clicks.filter(t => now - t < 5000); clicks.push(now);
      if (clicks.length >= 7) { clicks = []; openAdminDlg(); }
    });
  });
  addEventListener('keydown', e => { if (e.altKey && e.shiftKey && e.code === 'KeyA') { e.preventDefault(); openAdminDlg(); } });
  const hashCheck = () => { if (location.hash.toLowerCase() === '#admin') { history.replaceState(null, '', location.pathname + location.search); openAdminDlg(); } };
  addEventListener('hashchange', hashCheck); hashCheck();

  $('#adminForm').onsubmit = async e => {
    e.preventDefault(); if (!needSb()) return;
    const email = $('#ae').value.trim(), pw = $('#ap').value;
    if (!emailOk(email) || !pw) return toast('أدخل بيانات الأدمن.', 'error');
    await busy(e.submitter, async () => {
      const { data, error } = await sb.auth.signInWithPassword({ email, password: pw });
      if (error) return toast(arError(error), 'error');
      $('#ap').value = '';
      const { data: p } = await sb.from('profiles').select('role').eq('id', data.user.id).maybeSingle();
      if (p?.role !== 'admin') { toast('هذا الحساب لا يملك صلاحيات الإدارة.', 'error'); state.manualOut = true; await sb.auth.signOut(); return; }
      const ok = await fetch('admin/admin.html', { method: 'HEAD' }).then(r => r.ok).catch(() => false);
      if (!ok) return toast('ملفات لوحة الإدارة غير موجودة على هذا الموقع. ارفع مجلد admin و config أو استخدم نسخة ZIP الكاملة.', 'error');
      location.href = 'admin/admin.html';
    });
  };
}

/* ---------- الإقلاع ---------- */
async function init() {
  bindAuth(); bindApp(); bindAdminGate();
  const sync = () => $('#offline').classList.toggle('show', !navigator.onLine);
  addEventListener('online', sync); addEventListener('offline', sync); sync();
  if (!sb) { $$('[data-setup]').forEach(n => n.style.display = 'block'); applySettings(); show('login'); return; }
  loadPublicSettings();
  sb.auth.onAuthStateChange((ev, session) => {
    if (ev === 'PASSWORD_RECOVERY') return show('reset');
    if (ev === 'SIGNED_OUT') {
      const expired = state.user && !state.manualOut; state.user = null; state.manualOut = false; state.sub = false; stopLive(); toggleNotifs(false);
      state.likes = new Set(); state.cm = {}; state.open = new Set(); show('login');
      if (expired) toast('انتهت جلستك. يرجى تسجيل الدخول مجدداً.', 'error'); return;
    }
    // لا نستدعي Supabase مباشرة داخل المستمع لتجنب التعليق
    if (session && (ev === 'SIGNED_IN' || ev === 'INITIAL_SESSION') && !(state.user && state.user.id === session.user.id)) setTimeout(() => enterApp(session.user), 0);
    else if (ev === 'INITIAL_SESSION' && !session) show('login');
  });
}
init();
})();
