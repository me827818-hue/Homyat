/* الأدمن يعيّن كلمة مرور جديدة لأي مستخدم (من غير ما نعرف القديمة) */
const { wrap, fail } = require('./_lib');
module.exports = wrap(async (b, admin, who) => {
  const uid = String(b.uid || ''), pw = String(b.password || '');
  if (!/^[A-Za-z0-9]{10,128}$/.test(uid)) throw fail(400, 'مستخدم غير صحيح');
  if (pw.length < 6 || pw.length > 128) throw fail(400, 'كلمة المرور من 6 إلى 128 حرف');
  try { await admin.auth().updateUser(uid, { password: pw }); await admin.auth().revokeRefreshTokens(uid); }
  catch (e) { throw fail(e.code === 'auth/user-not-found' ? 404 : 400, 'تعذر تغيير كلمة المرور'); }
  console.info('password-reset', JSON.stringify({ by: who.uid, uid }));
  return { ok: true };
});
