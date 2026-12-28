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

const handler = wrap(async (b, admin, who) => {
  const uid = String(b.uid || ''), pw = String(b.password || '');
  if (!/^[A-Za-z0-9]{10,128}$/.test(uid)) throw fail(400, 'مستخدم غير صحيح');
  if (pw.length < 6 || pw.length > 128) throw fail(400, 'كلمة المرور من 6 إلى 128 حرف');
  try { await admin.auth().updateUser(uid, { password: pw }); await admin.auth().revokeRefreshTokens(uid); }
  catch (e) { throw fail(e.code === 'auth/user-not-found' ? 404 : 400, 'تعذر تغيير كلمة المرور'); }
  console.info('password-reset', JSON.stringify({ by: who.uid, uid }));
  return { ok: true };
});
module.exports = handler;
module.exports.__set = a => { _admin = a; hits.clear(); };
