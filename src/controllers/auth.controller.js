const crypto = require('crypto');
const nodemailer = require('nodemailer');
function createAuthController({ pool, readJson, normalizeEmail, validEmail, verifyPassword, hashPassword, createSessionCookie, sessionTtl, currentSession, audit, send }) {
  async function mailSettings() { const [rows] = await pool.query("SELECT setting_key,setting_value FROM app_settings WHERE setting_key IN ('smtpHost','smtpPort','smtpUser','smtpPassword','smtpFromEmail','smtpSecure','businessName')"); return Object.fromEntries(rows.map(row => [row.setting_key, row.setting_value])); }
  function publicBaseUrl() { const configured=process.env.PUBLIC_BASE_URL||process.env.PUBLIC_HOST; if(!configured){if(process.env.NODE_ENV==='production')throw new Error('PUBLIC_BASE_URL must be configured in production');return 'http://localhost:4173'} const value=/^https?:\/\//i.test(configured)?configured:`${process.env.NODE_ENV==='production'?'https':'http'}://${configured}`; const parsed=new URL(value); if(process.env.NODE_ENV==='production'&&parsed.protocol!=='https:')throw new Error('PUBLIC_BASE_URL must use HTTPS in production'); return parsed.origin; }
  async function sendResetEmail(email, token) { const s=await mailSettings(); if(!s.smtpHost||!s.smtpFromEmail) throw new Error('Password reset email is not configured.'); const transporter=nodemailer.createTransport({host:s.smtpHost,port:Number(s.smtpPort||587),secure:String(s.smtpSecure||'tls').toLowerCase()==='ssl',auth:s.smtpUser?{user:s.smtpUser,pass:s.smtpPassword||''}:undefined}); const link=`${publicBaseUrl()}/login?reset=${encodeURIComponent(token)}`; await transporter.sendMail({from:s.smtpFromEmail,to:email,subject:`Reset your ${s.businessName||'XPDesk'} password`,text:`Use this link to reset your password. It expires in 30 minutes: ${link}`,html:`<p>Use the button below to reset your password. This link expires in 30 minutes.</p><p><a href="${link}">Reset password</a></p>`}); }
  return {
    async session(req, res) {
      const [[count]] = await pool.query('SELECT COUNT(*) AS total FROM admins');
      send(res, 200, JSON.stringify({ authenticated: Boolean(currentSession(req)), setupRequired: Number(count.total) === 0, access: 'admin' }));
    },
    async login(req, res) {
      try {
        const payload = await readJson(req), email = normalizeEmail(payload.email);
        if (!validEmail(email)) return send(res, 400, JSON.stringify({ message: 'Enter a valid email address' }));
        const [[admin]] = await pool.query('SELECT id,name,email,phone,role,password_hash FROM admins WHERE email=? AND active=1 LIMIT 1', [email]);
        if (!admin || !await verifyPassword(String(payload.password || ''), admin.password_hash)) {
          await pool.query('INSERT INTO audit_logs (admin_id,action,details) VALUES (NULL,?,?)', ['login_failed', JSON.stringify({ email })]);
          return send(res, 401, JSON.stringify({ message: 'Invalid email or password' }));
        }
        const rememberMe = String(payload.rememberMe || '') === '1';
        const loginTtl = rememberMe ? 24 * 60 * 60 * 1000 : sessionTtl;
        const token = createSessionCookie({ adminId: admin.id, role: admin.role }, loginTtl);
        await pool.query('INSERT INTO audit_logs (admin_id,action,details) VALUES (?,?,?)', [admin.id, 'login', JSON.stringify({ email })]);
        res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8', 'Set-Cookie': `rc_session=${token}; HttpOnly; SameSite=Strict; Path=/; Max-Age=${loginTtl / 1000}` });
        res.end(JSON.stringify({ authenticated: true, access: admin.role, name: admin.name }));
      } catch { send(res, 400, JSON.stringify({ message: 'Invalid login request' })); }
    },
    async requestReset(req, res) { try { const payload=await readJson(req),email=normalizeEmail(payload.email); if(!validEmail(email)) return send(res,400,JSON.stringify({message:'Enter a valid email address'})); const [[admin]]=await pool.query('SELECT id,email FROM admins WHERE email=? AND active=1 LIMIT 1',[email]); if(admin){const raw=crypto.randomBytes(32).toString('hex'),hash=crypto.createHash('sha256').update(raw).digest('hex'); await pool.query('DELETE FROM password_reset_tokens WHERE admin_id=? OR expires_at<NOW()',[admin.id]); await pool.query('INSERT INTO password_reset_tokens(admin_id,token_hash,expires_at) VALUES(?,?,DATE_ADD(NOW(),INTERVAL 30 MINUTE))',[admin.id,hash]); try{await sendResetEmail(email,raw)}catch(error){await pool.query('DELETE FROM password_reset_tokens WHERE token_hash=?',[hash]);console.error('Password reset email delivery failed:',error.message);}} send(res,200,JSON.stringify({message:'If that email belongs to an active account, a reset link has been sent.'})); } catch(error){send(res,500,JSON.stringify({message:'Unable to process password reset request.'}));} },
    async resetPassword(req, res) { try { const payload=await readJson(req),token=String(payload.token||''),password=String(payload.password||''); if(!/^[a-f0-9]{64}$/.test(token)||password.length<8)return send(res,400,JSON.stringify({message:'Use a valid reset link and a password of at least 8 characters.'})); const hash=crypto.createHash('sha256').update(token).digest('hex'),[[row]]=await pool.query('SELECT admin_id FROM password_reset_tokens WHERE token_hash=? AND expires_at>NOW() LIMIT 1',[hash]); if(!row)return send(res,400,JSON.stringify({message:'This reset link is invalid or expired. Request a new one.'})); await pool.query('UPDATE admins SET password_hash=? WHERE id=? AND active=1',[await hashPassword(password),row.admin_id]); await pool.query('DELETE FROM password_reset_tokens WHERE admin_id=?',[row.admin_id]); await audit(req,'password_reset',null,{adminId:row.admin_id}); send(res,200,JSON.stringify({updated:true})); } catch(error){send(res,400,JSON.stringify({message:error.message}));} },
    async logout(req, res) {
      const session = currentSession(req);
      if (session) await pool.query('INSERT INTO audit_logs (admin_id,action) VALUES (?,?)', [session.adminId, 'logout']);
      res.writeHead(200, { 'Set-Cookie': 'rc_session=; HttpOnly; SameSite=Strict; Path=/; Max-Age=0', 'Content-Type': 'application/json; charset=utf-8' });
      res.end(JSON.stringify({ authenticated: false }));
    }
  };
}

module.exports = { createAuthController };
