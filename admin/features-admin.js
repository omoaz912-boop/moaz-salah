(() => {
const sb = window.MOAZ_SB; if (!sb) return;
const box = document.createElement('div'); box.className = 'card';
document.querySelector('#tab-control').prepend(box);
const el = (tag, text) => { const e = document.createElement(tag); if (text) e.textContent = text; return e; };
async function load() {
  const { data: c, error } = await sb.from('app_control').select('*').eq('id', 1).single();
  if (error) return box.replaceChildren(el('p', 'شغّل ملف update-v4.sql أولاً.'));
  const inputs = {}, rows = [el('h3', 'المظهر والتحكم')];
  const add = (key, label, type) => { const w = el('label', label), i = el('input'); w.className = 'field'; i.type = type; inputs[key] = i; w.append(i); rows.push(w); return i; };
  const s = add('ui_scale', '', 'range'); s.min = 60; s.max = 110; s.step = 5; s.value = c.ui_scale;
  const out = el('b'), tell = () => out.textContent = `حجم العناصر ${s.value}% (كلما صغر، كبرت الصورة)`; s.oninput = tell; tell(); s.before(out);
  for (const [k, t] of [['show_emergency', 'إظهار زر الدخول الطارئ'], ['show_comments', 'إظهار التعليقات'], ['show_contest', 'إظهار مسابقة المتصدر']]) add(k, t, 'checkbox').checked = c[k];
  const file = add('loader', 'صورة شاشة التحميل (اختياري)', 'file'); file.accept = 'image/*';
  const clear = add('clear', 'حذف صورة التحميل', 'checkbox');
  const save = el('button', 'حفظ المظهر'); save.type = 'button'; save.className = 'btn small primary';
  save.onclick = async () => {
    save.disabled = true;
    try {
      const v = { ui_scale: +s.value };
      for (const k of ['show_emergency', 'show_comments', 'show_contest']) v[k] = inputs[k].checked;
      if (file.files[0]) v.loader_image = await upload(file.files[0], 'platform'); else if (clear.checked) v.loader_image = null;
      const r = await sb.from('app_control').update(v).eq('id', 1); if (r.error) throw r.error;
      alert('تم الحفظ'); load();
    } catch (e) { alert(e.message); } finally { save.disabled = false; }
  };
  box.replaceChildren(...rows, save);
}
document.querySelector('[data-tab="control"]').addEventListener('click', load);
})();
