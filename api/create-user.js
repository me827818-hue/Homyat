/* إنشاء مستخدم من السيرفر (Admin SDK): بيسمح بقفل التسجيل العام في Firebase بالكامل */
const { ROLES, wrap, fail } = require('./_lib');
const DOM = '@homyat.local';
module.exports = wrap(async (b, admin, who) => {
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
