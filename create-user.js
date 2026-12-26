/* مستقل بذاته: مفيش ملفات تانية مطلوبة. (دالة سيرفر على Vercel) */
const ROLES = ['admin', 'supervisor', 'tech', 'viewer'];
let _admin = null;                 // للاختبارات فقط
const hits = new Map();            // rate limit بسيط (best-effort داخل نفس instance)

function getAdmin() {
  if (_admin) return _admin;
  const raw = process.env.FIREBASE_SERVICE_ACCOUNT;
  if (!raw) return null;
  const admin = require('firebase-admin');
  if (!admin.apps.length) admin.initializeApp({ credential: admin.credential.cert(JSON.parse(raw)) });
  return (_admin = admin);
}
function fail(status, error) { const e = new Error(error); e.status = status; return e; }
const send = (res, status, body) => { res.statusCode = status; res.setHeader('Content-Type', 'application/json; charset=utf-8'); res.setHeader('Cache-Control', 'no-store'); res.end(JSON.stringify(body)); };
function limit(req, max = 20, windowMs = 60000) {
  const ip = String(req.headers['x-forwarded-for'] || (req.socket && req.socket.remoteAddress) || 'x').split(',')[0].trim();
  const now = Date.now(), a = (hits.get(ip) || []).filter(t => now - t < windowMs);
  if (a.length >= max) throw fail(429, 'محاولات كتير، جرّب بعد دقيقة');
  a.push(now); hits.set(ip, a);
}
/* يتأكد إن الطلب جاي من نفس الموقع، وبتوكن أدمن مفعّل */
async function requireAdmin(req, admin) {
  const origin = req.headers.origin;
  if (origin && req.headers.host && new URL(origin).host !== req.headers.host) throw fail(403, 'مصدر الطلب غير مسموح');
  const m = (req.headers.authorization || '').match(/^Bearer (.+)$/);
  if (!m) throw fail(401, 'غير مصرح');
  let dec;
  try { dec = await admin.auth().verifyIdToken(m[1], true); } catch (e) { throw fail(401, 'الجلسة منتهية، سجّل دخول تاني'); }
  const snap = await admin.firestore().doc('users/' + dec.uid).get();
  const d = snap.exists ? snap.data() : null;
  if (!d || d.role !== 'admin' || d.active === false) throw fail(403, 'للأدمن فقط');
  return dec;
}
const wrap = fn => async (req, res) => {
  try {
    if (req.method !== 'POST') { res.setHeader('Allow', 'POST'); return send(res, 405, { error: 'POST only' }); }
    limit(req);
    const admin = getAdmin();
    if (!admin) return send(res, 503, { error: 'السيرفر غير مفعّل (FIREBASE_SERVICE_ACCOUNT)' });
    const who = await requireAdmin(req, admin);
    const body = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : (req.body || {});
    return send(res, 200, await fn(body, admin, who));
  } catch (e) {
    const st = e.status || 500;
    console.warn('api-error', JSON.stringify({ path: req.url, status: st, msg: st < 500 ? e.message : 'internal' }));
    return send(res, st, { error: st < 500 ? e.message : 'خطأ في السيرفر' });
  }
};

const DOM = '@homyat.local';
const handler = wrap(async (b, admin, who) => {
  const name = String(b.name || '').trim(), un = String(b.username || '').trim().toLowerCase(), em = String(b.email || '').trim().toLowerCase();
  const pw = String(b.password || ''), role = String(b.role || '');
  if (!name || name.length > 80) throw fail(400, 'الاسم مطلوب (80 حرف كحد أقصى)');
  if (!ROLES.includes(role)) throw fail(400, 'صلاحية غير معروفة');
  if (pw.length < 6 || pw.length > 128) throw fail(400, 'كلمة المرور من 6 إلى 128 حرف');
  if (un && !/^[a-z0-9._-]{3,30}$/.test(un)) throw fail(400, 'اسم المستخدم حروف إنجليزية وأرقام فقط، 3 على الأقل');
  if (em && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(em)) throw fail(400, 'البريد غير صحيح');
  if (!em && !un) throw fail(400, 'اكتب اسم مستخدم أو بريد إلكتروني');
  const email = em || un + DOM;
  let u;
  try { u = await admin.auth().createUser({ email, password: pw, displayName: name }); }
  catch (e) { throw fail(e.code === 'auth/email-already-exists' ? 409 : 400, e.code === 'auth/email-already-exists' ? 'اسم المستخدم أو البريد مستخدم قبل كده' : 'تعذر إنشاء الحساب'); }
  try { await admin.firestore().doc('users/' + u.uid).set({ name, email, username: un, role, active: true }); }
  catch (e) { await admin.auth().deleteUser(u.uid).catch(() => {}); throw fail(500, 'internal'); }
  console.info('user-created', JSON.stringify({ by: who.uid, uid: u.uid, role }));
  return { uid: u.uid, email };
});
module.exports = handler;
module.exports.__set = a => { _admin = a; hits.clear(); };
