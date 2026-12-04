// بيانات الربط مع Supabase (المفتاح العام فقط — آمن للنشر مع RLS). لا تضع service_role أو secret key هنا أبداً.
window.APP_CONFIG = {
  SUPABASE_URL: "https://hblzeuyaxmsheagrckrk.supabase.co",
  SUPABASE_ANON_KEY: "sb_publishable_N3iIE9JAKIMjoeOo3Ylruw_HzpEMX-4",
  MODE: "admin"   // admin = يقرأ من Supabase مباشرة | published = يقرأ من data/site-data.js (النسخة المصدّرة)
};
