/**
 * @file auth.js
 * @description Authentication router para sa login, password recovery, at password change ng CareerPath platform.
 */

import express from 'express';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { pool, encrypt } from '../db.js';
import { mapUserFromDB } from '../mappers.js';
import { transporter } from './mailer.js';
import { authenticateToken } from './middleware.js';

import crypto from 'crypto';

const router = express.Router();
const JWT_SECRET = process.env.JWT_SECRET || 'bsc_careerpath_super_secret_key';

// In-memory record ng password reset codes. Naka-map ito mula email patungong {code, expires}
const resetCodes = new Map();

// In-memory record ng active MFA sessions: mfaSessionToken -> { userId, user, code, expires, attempts, lastResent }
const mfaSessions = new Map();

/**
 * Mask email address for secure public display: e.g., sheena@gmail.com -> s***a@gmail.com
 */
function maskEmail(email) {
  if (!email || !email.includes('@')) return 'your registered email';
  const [local, domain] = email.split('@');
  if (local.length <= 2) {
    return `${local.charAt(0)}*@${domain}`;
  }
  const maskedLocal = `${local.charAt(0)}${'*'.repeat(Math.min(local.length - 2, 4))}${local.charAt(local.length - 1)}`;
  return `${maskedLocal}@${domain}`;
}

//POST /api/login
//Endpoint para sa pag-log in ng mga user (awtomatikong nade-detect ang role mula sa database).
router.post('/login', async (req, res) => {
  try {
    const { userId, password } = req.body;
    if (!userId || !password) {
      return res.status(400).json({ error: 'Credentials are required' });
    }

    const cleanIdentifier = String(userId).trim().toLowerCase();

    // Hanapin ang user sa database gamit ang case-insensitive match sa user_id, o fallback sa email
    let [rows] = await pool.query('SELECT * FROM users WHERE LOWER(user_id) = ?', [cleanIdentifier]);
    if (rows.length === 0) {
      [rows] = await pool.query('SELECT * FROM users WHERE LOWER(email) = ?', [cleanIdentifier]);
    }

    // Pag walang nahanap na tugmang account, mag-return agad ng 401 Unauthorized error
    if (rows.length === 0) {
      return res.status(401).json({ error: 'Account not found' });
    }

    // Hanapin ang row na tugma ang password (sumusuporta rin kung may duplicate email records)
    let matchedRow = null;
    for (const row of rows) {
      const dbPassword = row.password;
      let isMatch = false;
      try {
        isMatch = await bcrypt.compare(password, dbPassword);
      } catch (err) { }
      if (isMatch || password === dbPassword) {
        matchedRow = row;
        break;
      }
    }

    // Kung match ang password, i-map ang database record at ituloy ang login
    if (matchedRow) {
      const user = mapUserFromDB(matchedRow);

      // Kung kailangang magpalit ng initial password, idirekta agad sa initial password setup
      if (user.isInitialPasswordNeeded) {
        return res.json({
          success: true,
          user: {
            id: user.id,
            userId: user.userId,
            name: user.name,
            email: user.email,
            role: user.role,
            isInitialPasswordNeeded: true,
            mfaEnabled: user.mfaEnabled,
            avatar: user.avatar,
            program: user.program,
            companyId: user.companyId
          }
        });
      }

      // Check kung may naka-enable na Email-based Two-Factor Authentication (MFA)
      if (user.mfaEnabled) {
        const code = Math.floor(100000 + Math.random() * 900000).toString();
        const mfaSessionToken = 'mfa_' + crypto.randomBytes(32).toString('hex');
        const expires = Date.now() + 10 * 60 * 1000; // 10 minutes duration

        mfaSessions.set(mfaSessionToken, {
          userId: user.userId,
          user,
          code,
          expires,
          attempts: 0,
          createdAt: Date.now()
        });

        const maskedEmail = maskEmail(user.email);
        const subject = 'Your Login Verification Code (MFA) | BSC CareerPath';
        const body = `Hello ${user.name},\n\nA login attempt was made to your Batanes State College CareerPath account.\n\nYour 6-digit One-Time Security PIN (OTP) is:\n\n   ${code}\n\nThis verification code will expire in 10 minutes.\nIf you did not initiate this login request, please change your account password immediately.\n\nRespectfully,\nOffice of Tracer Programs & Administrative Analytics\nBatanes State College`;

        // Send email via configured mail transporter
        if (transporter && user.email) {
          try {
            await transporter.sendMail({
              from: process.env.SMTP_FROM || `"BSC CareerPath" <${process.env.SMTP_USER}>`,
              to: user.email,
              subject: subject,
              text: body
            });
            console.log(`[MFA OTP Mail] Verification code emailed to ${user.name} (${user.email})`);
          } catch (mailErr) {
            console.error(`[MFA OTP Mail Error] Failed to email code to ${user.name}:`, mailErr.message);
          }
        } else {
          console.log(`[MFA OTP Console Log] Security verification code for ${user.name} (${user.email}): ${code}`);
        }

        // Mag-save rin ng notification record sa database para sa user
        try {
          const notifyId = `notify-${Date.now()}-${Math.floor(Math.random() * 1000)}`;
          await pool.query(
            `INSERT INTO notifications (id, title, text, date, \`read\`, user_id) 
             VALUES (?, ?, ?, CURRENT_TIMESTAMP, 0, ?)`,
            [notifyId, 'MFA Security Verification Code', `Your login OTP code is ${code}. Dispatched to ${maskedEmail}.`, user.id]
          );
        } catch (e) { }

        return res.json({
          success: true,
          requireMfa: true,
          mfaSessionToken,
          maskedEmail,
          user: {
            id: user.id,
            userId: user.userId,
            name: user.name,
            role: user.role
          },
          message: `A 6-digit verification code was sent to ${maskedEmail}.`
        });
      }

      // Kung walang MFA, mag-issue ng karaniwang 24h JWT token
      const token = jwt.sign(
        { id: user.id, userId: user.userId, role: user.role, email: user.email },
        JWT_SECRET,
        { expiresIn: '24h' }
      );

      // I-update ang has_logged_in at last_login sa database
      try {
        await pool.query('UPDATE users SET has_logged_in = 1, last_login = CURRENT_TIMESTAMP WHERE id = ?', [user.id]);
        await pool.query('UPDATE alumni_profiles SET has_logged_in = 1, last_login = CURRENT_TIMESTAMP WHERE student_id = ? OR student_id = ?', [user.id, user.userId]);
      } catch (e) { }

      // I-return ang token at mga kailangang user details sa frontend client
      return res.json({
        success: true,
        token,
        user: {
          id: user.id,
          userId: user.userId,
          name: user.name,
          email: user.email,
          role: user.role,
          isInitialPasswordNeeded: user.isInitialPasswordNeeded,
          hasLoggedIn: true,
          mfaEnabled: user.mfaEnabled,
          avatar: user.avatar,
          program: user.program,
          companyId: user.companyId
        }
      });
    }

    // Pag mali ang nilagay na password, ibalik ay 401 response code
    res.status(401).json({ error: 'Incorrect Password' });
  } catch (err) {
    console.error('Login error:', err);
    res.status(500).json({ error: 'Internal Server Error' });
  }
});

// POST /api/verify-mfa
// Endpoint para i-verify ang 6-digit MFA OTP code at mag-issue ng JWT access token
router.post('/verify-mfa', async (req, res) => {
  try {
    const { mfaSessionToken, code } = req.body;
    if (!mfaSessionToken || !code) {
      return res.status(400).json({ error: 'Session token and 6-digit verification code are required.' });
    }

    const session = mfaSessions.get(mfaSessionToken);
    if (!session) {
      return res.status(401).json({ error: 'Your MFA session has expired or is invalid. Please sign in again.' });
    }

    if (Date.now() > session.expires) {
      mfaSessions.delete(mfaSessionToken);
      return res.status(401).json({ error: 'Verification code has expired. Please request a new code.' });
    }

    if (session.attempts >= 5) {
      mfaSessions.delete(mfaSessionToken);
      return res.status(429).json({ error: 'Too many incorrect attempts. Please sign in again.' });
    }

    const cleanInputCode = String(code).trim().replace(/\s+/g, '');
    if (cleanInputCode !== session.code) {
      session.attempts += 1;
      const remainingAttempts = 5 - session.attempts;
      return res.status(401).json({ 
        error: `Incorrect verification code. ${remainingAttempts} attempt(s) remaining.` 
      });
    }

    // Validated! I-clear ang pansamantalang session
    mfaSessions.delete(mfaSessionToken);
    const user = session.user;

    const token = jwt.sign(
      { id: user.id, userId: user.userId, role: user.role, email: user.email },
      JWT_SECRET,
      { expiresIn: '24h' }
    );

    // Audit log
    try {
      const logId = `log-${Date.now()}`;
      await pool.query(
        'INSERT INTO activity_logs (id, timestamp, user_id, user_email, user_name, user_role, action, module, details) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
        [
          logId, 
          new Date().toISOString().slice(0, 19).replace('T', ' '), 
          user.id, 
          user.email, 
          user.name, 
          user.role, 
          'Two-Factor Authentication Completed', 
          'Security / Authentication', 
          `MFA OTP verified successfully for ${user.userId} (${user.email})`
        ]
      );
      await pool.query('UPDATE users SET has_logged_in = 1, last_login = CURRENT_TIMESTAMP WHERE id = ?', [user.id]);
      await pool.query('UPDATE alumni_profiles SET has_logged_in = 1, last_login = CURRENT_TIMESTAMP WHERE student_id = ? OR student_id = ?', [user.id, user.userId]);
    } catch (e) { }

    return res.json({
      success: true,
      token,
      user: {
        id: user.id,
        userId: user.userId,
        name: user.name,
        email: user.email,
        role: user.role,
        isInitialPasswordNeeded: user.isInitialPasswordNeeded,
        hasLoggedIn: true,
        mfaEnabled: user.mfaEnabled,
        avatar: user.avatar,
        program: user.program,
        companyId: user.companyId
      }
    });
  } catch (err) {
    console.error('Verify MFA error:', err);
    res.status(500).json({ error: 'Internal Server Error' });
  }
});

// POST /api/resend-mfa
// Endpoint para mag-resend ng panibagong 6-digit MFA OTP code
router.post('/resend-mfa', async (req, res) => {
  try {
    const { mfaSessionToken } = req.body;
    if (!mfaSessionToken) {
      return res.status(400).json({ error: 'MFA session token is required.' });
    }

    const session = mfaSessions.get(mfaSessionToken);
    if (!session) {
      return res.status(401).json({ error: 'MFA session has expired. Please sign in again.' });
    }

    // Cooldown para sa resend (30 seconds)
    if (session.lastResent && Date.now() - session.lastResent < 30000) {
      const waitSec = Math.ceil((30000 - (Date.now() - session.lastResent)) / 1000);
      return res.status(429).json({ error: `Please wait ${waitSec}s before requesting a new code.` });
    }

    const newCode = Math.floor(100000 + Math.random() * 900000).toString();
    session.code = newCode;
    session.expires = Date.now() + 10 * 60 * 1000;
    session.attempts = 0;
    session.lastResent = Date.now();

    const user = session.user;
    const maskedEmail = maskEmail(user.email);
    const subject = 'Your New Login Verification Code (MFA) | BSC CareerPath';
    const body = `Hello ${user.name},\n\nA new 6-digit One-Time Security PIN (OTP) was requested for your BSC CareerPath account:\n\n   ${newCode}\n\nThis verification code will expire in 10 minutes.\n\nRespectfully,\nOffice of Tracer Programs & Administrative Analytics\nBatanes State College`;

    if (transporter && user.email) {
      try {
        await transporter.sendMail({
          from: process.env.SMTP_FROM || `"BSC CareerPath" <${process.env.SMTP_USER}>`,
          to: user.email,
          subject: subject,
          text: body
        });
      } catch (e) {
        console.error('[Resend MFA Mail Error]', e);
      }
    } else {
      console.log(`[Resend MFA Console Log] New security code for ${user.name} (${user.email}): ${newCode}`);
    }

    return res.json({
      success: true,
      maskedEmail,
      message: `A fresh 6-digit verification code has been dispatched to ${maskedEmail}.`
    });
  } catch (err) {
    console.error('Resend MFA error:', err);
    res.status(500).json({ error: 'Internal Server Error' });
  }
});

// POST /api/toggle-mfa
// Endpoint para i-enable o i-disable ang MFA sa sariling account (nangangailangan ng authentication)
router.post('/toggle-mfa', authenticateToken, async (req, res) => {
  try {
    const { enabled } = req.body;
    const targetUserId = req.user.id;

    const mfaVal = enabled ? 1 : 0;
    await pool.query('UPDATE users SET mfa_enabled = ? WHERE id = ?', [mfaVal, targetUserId]);

    // Audit log
    try {
      const logId = `log-${Date.now()}`;
      await pool.query(
        'INSERT INTO activity_logs (id, timestamp, user_id, user_email, user_name, user_role, action, module, details) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
        [
          logId, 
          new Date().toISOString().slice(0, 19).replace('T', ' '), 
          req.user.id, 
          req.user.email, 
          req.user.userId, 
          req.user.role, 
          enabled ? 'Enabled Two-Factor Authentication' : 'Disabled Two-Factor Authentication', 
          'Security / Settings', 
          `Two-Factor Authentication setting updated to ${enabled ? 'ENABLED' : 'DISABLED'}`
        ]
      );
    } catch (e) { }

    return res.json({
      success: true,
      mfaEnabled: !!enabled,
      message: `Two-Factor Authentication is now ${enabled ? 'enabled' : 'disabled'}.`
    });
  } catch (err) {
    console.error('Toggle MFA error:', err);
    res.status(500).json({ error: 'Internal Server Error' });
  }
});

//POST /api/forgot-password
//Endpoint para sa pag-request ng password reset code kapag nakalimutan ng user ang kanilang password.

router.post('/forgot-password', async (req, res) => {
  try {
    const { email } = req.body;
    if (!email) {
      return res.status(400).json({ error: 'Email is required' });
    }

    // Siguraduhing may nakarehistrong account para sa binigay na email address
    const [rows] = await pool.query('SELECT * FROM users WHERE LOWER(email) = ?', [email.trim().toLowerCase()]);
    if (rows.length === 0) {
      return res.status(404).json({ error: 'No account registered with this email address' });
    }

    const user = mapUserFromDB(rows[0]);

    // Gumawa ng random 6-digit code at magtakda ng 10 minutes expiration duration
    const code = Math.floor(100000 + Math.random() * 900000).toString();
    const expires = Date.now() + 10 * 60 * 1000; // 10 minutes mula ngayon

    // I-store muna sa memory (resetCodes map) para ma-validate mamaya pag nilagay na ng user sa form
    resetCodes.set(email.trim().toLowerCase(), { code, expires });

    const subject = 'Password Recovery | Batanes State College CareerPath';
    const body = `Hello ${user.name},\n\nYour temporary password verification code is: ${code}\n\nThis code will expire in 10 minutes.\n\nRespectfully,\nOffice of Tracer Programs & Administrative Analytics\nBatanes State College`;

    let emailStatusDetail = `Verification code generated for ${user.name}`;

    // Ipadala ang verification code sa email ng user kung configured ang nodemailer transporter
    if (transporter && user.email) {
      try {
        await transporter.sendMail({
          from: process.env.SMTP_FROM || `"BSC CareerPath" <${process.env.SMTP_USER}>`,
          to: user.email,
          subject: subject,
          text: body
        });
        emailStatusDetail = `Reset code emailed to ${user.name} (${user.email})`;
      } catch (mailErr) {
        emailStatusDetail = `Failed to email reset code to ${user.name}: ${mailErr.message}`;
        console.error(`[Forgot Pass Mail Error]`, mailErr);
      }
    } else {
      // Fallback kung offline/testing at walang active mail settings, i-log na lang sa console
      console.log(`[Forgot Pass Code Log] Reset code for ${user.name} (${email}): ${code}`);
    }

    // I-audit ang recovery request na ito sa activity logs para sa trace history ng admin nang hindi inilalabas ang sikretong code
    const logId = `log-${Date.now()}`;
    await pool.query(
      'INSERT INTO activity_logs (id, timestamp, user_id, user_email, user_name, user_role, action, module, details) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
      [logId, new Date().toISOString().slice(0, 19).replace('T', ' '), user.id, user.email, user.name, user.role, 'Requested Password Recovery', 'Security / Authentication', `Password recovery verification code dispatched to registered contact for ${email}`]
    );

    res.json({ success: true, message: 'Verification code sent successfully.' });
  } catch (err) {
    console.error('Forgot password error:', err);
    res.status(500).json({ error: 'Internal Server Error' });
  }
});

//POST /api/reset-password
//Dito pina-process ang bagong password matapos ma-verify ang nilagay na 6-digit recovery code.
router.post('/reset-password', async (req, res) => {
  try {
    const { email, code, newPassword } = req.body;
    if (!email || !code || !newPassword) {
      return res.status(400).json({ error: 'All fields are required' });
    }

    // Kunin ang in-memory reset validation record para sa email na ito
    const record = resetCodes.get(email.trim().toLowerCase());
    if (!record) {
      return res.status(400).json({ error: 'No verification code request found for this email' });
    }

    // I-check kung tama ang nilagay na verification code ng user
    if (record.code !== code.trim()) {
      return res.status(400).json({ error: 'Invalid verification code' });
    }

    // I-check kung lumagpas na sa 10 minutes expiration threshold
    if (Date.now() > record.expires) {
      resetCodes.delete(email.trim().toLowerCase());
      return res.status(400).json({ error: 'Verification code has expired' });
    }

    const [rows] = await pool.query('SELECT * FROM users WHERE LOWER(email) = ?', [email.trim().toLowerCase()]);
    if (rows.length === 0) {
      return res.status(404).json({ error: 'User not found' });
    }
    const user = mapUserFromDB(rows[0]);

    // I-encrypt ang bagong password gamit ang bcrypt bago i-save sa db
    const hashedPassword = await bcrypt.hash(newPassword, 10);
    await pool.query('UPDATE users SET password = ?, is_initial_password_needed = 0 WHERE id = ?', [hashedPassword, user.id]);

    // Burahin na sa memory ang reset code dahil matagumpay na itong nagamit
    resetCodes.delete(email.trim().toLowerCase());

    // I-log ang matagumpay na pag-reset ng password sa activity logs
    const logId = `log-${Date.now()}`;
    await pool.query(
      'INSERT INTO activity_logs (id, timestamp, user_id, user_email, user_name, user_role, action, module, details) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
      [logId, new Date().toISOString().slice(0, 19).replace('T', ' '), user.id, user.email, user.name, user.role, 'Reset Password via Recovery', 'Security / Authentication', `Password successfully reset for account ${user.name}`]
    );

    res.json({ success: true, message: 'Password reset successful.' });
  } catch (err) {
    console.error('Reset password error:', err);
    res.status(500).json({ error: 'Internal Server Error' });
  }
});

//POST /api/change-password
//Endpoint para sa unang beses na pag-login ng bagong rehistrong user para palitan ang default password.
router.post('/change-password', async (req, res) => {
  try {
    const { userId, newPassword } = req.body;
    const [rows] = await pool.query('SELECT * FROM users WHERE LOWER(user_id) = ?', [userId.trim().toLowerCase()]);

    if (rows.length === 0) {
      return res.status(404).json({ error: 'User not found' });
    }

    const user = mapUserFromDB(rows[0]);

    // I-hash at palitan ang password sa database, at i-set ang is_initial_password_needed sa 0 (ibig sabihin pinalitan na ang default)
    const hashedPassword = await bcrypt.hash(newPassword, 10);
    await pool.query('UPDATE users SET password = ?, is_initial_password_needed = 0, has_logged_in = 1, last_login = CURRENT_TIMESTAMP WHERE id = ?', [hashedPassword, user.id]);
    await pool.query('UPDATE alumni_profiles SET has_logged_in = 1, last_login = CURRENT_TIMESTAMP WHERE student_id = ? OR student_id = ?', [user.id, user.userId]);

    // I-log ang security event na ito
    const newLog = {
      id: `log-${Date.now()}`,
      timestamp: new Date().toISOString().slice(0, 19).replace('T', ' '),
      userId: user.id,
      userEmail: user.email,
      userName: user.name,
      userRole: user.role,
      action: 'Changed Initial Password',
      module: 'Security / Authentication',
      details: `User successfully replaced credentials to private password, unlocking portal access.`
    };

    await pool.query(
      'INSERT INTO activity_logs (id, timestamp, user_id, user_email, user_name, user_role, action, module, details) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
      [newLog.id, newLog.timestamp, newLog.userId, newLog.userEmail, newLog.userName, newLog.userRole, newLog.action, newLog.module, newLog.details]
    );

    // Kuhanin ang pinakabagong updated data mula sa DB at gumawa ng bagong JWT token session
    const [updatedRows] = await pool.query('SELECT * FROM users WHERE id = ?', [user.id]);
    const updatedUser = mapUserFromDB(updatedRows[0]);
    const token = jwt.sign(
      { id: updatedUser.id, userId: updatedUser.userId, role: updatedUser.role, email: updatedUser.email },
      JWT_SECRET,
      { expiresIn: '24h' }
    );
    res.json({ success: true, token, user: updatedUser });
  } catch (err) {
    console.error('Change password error:', err);
    res.status(500).json({ error: 'Internal Server Error' });
  }
});

//POST /api/delete-user
//Endpoint para burahin ang isang user sa system. Super Admin lamang ang may pahintulot na gawin ito.
router.post('/delete-user', authenticateToken, async (req, res) => {
  try {
    const { userId } = req.body;

    // Kunin ang verified user mula sa JWT token
    const activeUser = req.user;

    // Pag hindi Super Admin, harangan ang access (403 Forbidden)
    if (!activeUser || activeUser.role !== 'Super Admin') {
      return res.status(403).json({ error: 'Permission denied: Only Super Administrators can delete system users.' });
    }

    // Hindi pwedeng burahin ng Super Admin ang kanyang sariling account habang naka-login
    if (userId === activeUser.id || userId === activeUser.userId) {
      return res.status(400).json({ error: 'Cannot delete your own account.' });
    }

    // Burahin ang user sa db. Dahil may CASCADE delete relation sa schema, mabubura rin ang foreign profiles.
    await pool.query('DELETE FROM users WHERE id = ?', [userId]);

    const newLog = {
      id: `log-${Date.now()}`,
      timestamp: new Date().toISOString().slice(0, 19).replace('T', ' '),
      userId: activeUser.id,
      userEmail: activeUser.email,
      userName: activeUser.userId || 'Super Admin',
      userRole: activeUser.role,
      action: 'Deleted System User',
      module: 'User Management / Settings',
      details: `Deleted user account: ID '${userId}'`
    };

    await pool.query(
      'INSERT INTO activity_logs (id, timestamp, user_id, user_email, user_name, user_role, action, module, details) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
      [newLog.id, newLog.timestamp, newLog.userId, newLog.userEmail, newLog.userName, newLog.userRole, newLog.action, newLog.module, newLog.details]
    );

    // Ibalik ang bagong listahan ng users pagkatapos ng deletion
    const [usersRows] = await pool.query('SELECT * FROM users');
    res.json({ success: true, users: usersRows.map(mapUserFromDB) });
  } catch (err) {
    console.error('Delete user error:', err);
    res.status(500).json({ error: 'Internal Server Error' });
  }
});

//POST /api/update-username
//Endpoint para sa pagpapalit ng login user_id ng kasalukuyang user. May limitasyon na isang beses lang kada 30 days.
router.post('/update-username', authenticateToken, async (req, res) => {
  try {
    const { newUsername } = req.body;
    const activeUserId = req.user.id;

    if (!newUsername || !newUsername.trim()) {
      return res.status(400).json({ error: 'Username cannot be empty.' });
    }

    const trimmedUsername = newUsername.trim();

    // I-verify kung may ganitong active user account sa database
    const [userRows] = await pool.query('SELECT * FROM users WHERE id = ?', [activeUserId]);
    if (userRows.length === 0) {
      return res.status(404).json({ error: 'User not found.' });
    }

    const user = mapUserFromDB(userRows[0]);

    // Siguraduhing iba talaga ang bagong ilalagay na username kumpara sa kasalukuyang gamit
    if (user.userId.toLowerCase() === trimmedUsername.toLowerCase()) {
      return res.status(400).json({ error: 'New username must be different from current username.' });
    }

    // Siguraduhing wala pang gumagamit ng bagong username na ito sa ibang account sa system
    const [existingRows] = await pool.query('SELECT id FROM users WHERE LOWER(user_id) = ? AND id != ?', [trimmedUsername.toLowerCase(), activeUserId]);
    if (existingRows.length > 0) {
      return res.status(400).json({ error: 'Username is already taken.' });
    }

    // I-check ang minimum 30 days once-a-month constraint gamit ang last_username_change timestamp
    if (user.lastUsernameChange) {
      const lastChange = new Date(user.lastUsernameChange);
      const now = new Date();
      const timeDiff = now.getTime() - lastChange.getTime();
      const daysDiff = timeDiff / (1000 * 3600 * 24);
      if (daysDiff < 30) {
        const daysRemaining = Math.ceil(30 - daysDiff);
        return res.status(400).json({
          error: `You can only change your username once a month. Please wait ${daysRemaining} day(s) before trying again.`
        });
      }
    }

    // I-save ang bagong username at i-update ang timestamp sa DB
    await pool.query(
      'UPDATE users SET user_id = ?, last_username_change = CURRENT_TIMESTAMP WHERE id = ?',
      [trimmedUsername, activeUserId]
    );

    // Itala ang username change sa activity logs
    const logId = `log-${Date.now()}`;
    await pool.query(
      'INSERT INTO activity_logs (id, timestamp, user_id, user_email, user_name, user_role, action, module, details) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
      [
        logId,
        new Date().toISOString().slice(0, 19).replace('T', ' '),
        user.id,
        user.email,
        user.name,
        user.role,
        'Changed Username',
        'Account Settings',
        `User changed username from '${user.userId}' to '${trimmedUsername}'`
      ]
    );

    // Kunin ulit ang pinakabagong updated data para mag-generate ng bagong JWT token
    const [updatedRows] = await pool.query('SELECT * FROM users WHERE id = ?', [activeUserId]);
    const updatedUser = mapUserFromDB(updatedRows[0]);

    // Dahil nagbago ang user_id, kailangang gawan ng bagong token ang user session
    const token = jwt.sign(
      { id: updatedUser.id, userId: updatedUser.userId, role: updatedUser.role, email: updatedUser.email },
      JWT_SECRET,
      { expiresIn: '24h' }
    );

    res.json({
      success: true,
      message: 'Username updated successfully!',
      user: updatedUser,
      token
    });
  } catch (err) {
    console.error('Update username error:', err);
    res.status(500).json({ error: 'Internal Server Error' });
  }
});

/**
 * Validates that a provided avatar value is empty/null, a safe http(s)/relative URL,
 * or a raster Base64 data URL within size limits.
 */
function sanitizeAvatarInput(avatar) {
  if (avatar === null || avatar === undefined || String(avatar).trim() === '') {
    return null;
  }
  const trimmed = String(avatar).trim();
  if (trimmed.length > 2000000) {
    return { error: 'Profile image payload is too large. Please upload a smaller image.' };
  }
  if (/^data:image\/(png|jpeg|jpg|webp|gif);base64,[A-Za-z0-9+/=]+$/i.test(trimmed)) {
    return trimmed;
  }
  if (/^https?:\/\/\S+$/i.test(trimmed) || /^\/assets\/\S+$/i.test(trimmed)) {
    return trimmed;
  }
  return { error: 'Invalid profile picture format. Use PNG, JPG, WEBP, GIF, or an HTTPS image URL.' };
}

// POST /api/update-profile
// Endpoint para i-update ang pangalan, email, at profile picture (avatar) ng naka-login na user (Admin, Super Admin, Employer, Chairperson, Alumni) sa database.
router.post('/update-profile', authenticateToken, async (req, res) => {
  try {
    const activeUserId = req.user.id;
    const { name, email, avatar } = req.body;

    const trimmedName = String(name || '').trim();
    const trimmedEmail = String(email || '').trim();

    if (!trimmedName) {
      return res.status(400).json({ error: 'Full name cannot be empty.' });
    }
    if (trimmedName.length > 120) {
      return res.status(400).json({ error: 'Full name must be 120 characters or fewer.' });
    }
    if (!trimmedEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
      return res.status(400).json({ error: 'Please enter a valid email address.' });
    }

    const sanitizedAvatar = sanitizeAvatarInput(avatar);
    if (sanitizedAvatar && typeof sanitizedAvatar === 'object' && sanitizedAvatar.error) {
      return res.status(400).json({ error: sanitizedAvatar.error });
    }

    const [userRows] = await pool.query('SELECT * FROM users WHERE id = ?', [activeUserId]);
    if (userRows.length === 0) {
      return res.status(404).json({ error: 'User not found.' });
    }

    const currentUser = mapUserFromDB(userRows[0]);

    if (trimmedEmail.toLowerCase() !== (currentUser.email || '').toLowerCase()) {
      const [existingEmailRows] = await pool.query(
        'SELECT id FROM users WHERE LOWER(email) = ? AND id != ?',
        [trimmedEmail.toLowerCase(), activeUserId]
      );
      if (existingEmailRows.length > 0) {
        return res.status(400).json({ error: 'That email address is already linked to another account.' });
      }
    }

    await pool.query(
      'UPDATE users SET name = ?, email = ?, avatar = ? WHERE id = ?',
      [encrypt(trimmedName), trimmedEmail, sanitizedAvatar, activeUserId]
    );

    const changedParts = [];
    if (trimmedName !== currentUser.name) changedParts.push('name');
    if (trimmedEmail !== currentUser.email) changedParts.push('email');
    if ((sanitizedAvatar || null) !== (currentUser.avatar || null)) changedParts.push('profile picture');

    const logId = `log-${Date.now()}`;
    await pool.query(
      'INSERT INTO activity_logs (id, timestamp, user_id, user_email, user_name, user_role, action, module, details) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
      [
        logId,
        new Date().toISOString().slice(0, 19).replace('T', ' '),
        currentUser.id,
        trimmedEmail,
        trimmedName,
        currentUser.role,
        'Updated Account Profile',
        'Account Settings',
        changedParts.length > 0
          ? `User updated ${changedParts.join(', ')}.`
          : 'User saved account profile settings.'
      ]
    );

    const [updatedRows] = await pool.query('SELECT * FROM users WHERE id = ?', [activeUserId]);
    const updatedUser = mapUserFromDB(updatedRows[0]);

    const token = jwt.sign(
      { id: updatedUser.id, userId: updatedUser.userId, role: updatedUser.role, email: updatedUser.email },
      JWT_SECRET,
      { expiresIn: '24h' }
    );

    res.json({
      success: true,
      message: 'Profile details and photo updated successfully!',
      user: updatedUser,
      token
    });
  } catch (err) {
    console.error('Update profile error:', err);
    res.status(500).json({ error: 'Internal Server Error' });
  }
});

export default router;
