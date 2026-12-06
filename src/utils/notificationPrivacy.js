/**
 * @file notificationPrivacy.js
 * @description Shared privacy helpers for notification visibility across backend APIs and frontend state.
 * Ensures verification codes, OTPs, password recovery notices, and user-targeted notifications
 * are strictly visible only to the intended recipient user.
 */

const SECURITY_CODE_KEYWORDS = [
  'verification code',
  'otp',
  'password recovery',
  'mfa security',
  'security pin',
  'reset code'
];

const CREDENTIAL_KEYWORDS = [
  'pass: bsc123',
  'temporary password',
  'portal access invitation'
];

/**
 * Checks if a notification contains a personal security/verification code.
 * @param {string} title
 * @param {string} text
 * @returns {boolean}
 */
export function isSecurityCodeNotification(title = '', text = '') {
  const combined = `${title} ${text}`.toLowerCase();
  return SECURITY_CODE_KEYWORDS.some(kw => combined.includes(kw));
}

/**
 * Checks if a notification contains sensitive security or credential info
 * that must never be persisted in shared localStorage caches.
 * @param {string} title
 * @param {string} text
 * @returns {boolean}
 */
export function isSensitiveNotification(title = '', text = '') {
  return (
    isSecurityCodeNotification(title, text) ||
    CREDENTIAL_KEYWORDS.some(kw => `${title} ${text}`.toLowerCase().includes(kw))
  );
}

/**
 * Determines whether `currentUser` is allowed to view notification `notif`.
 * Works with both DB snake_case rows (`user_id`) and mapped camelCase objects (`userId`).
 * @param {Object} notif
 * @param {Object} currentUser
 * @returns {boolean}
 */
export function canUserAccessNotification(notif, currentUser) {
  if (!notif || !currentUser) return false;

  const title = String(notif.title || '');
  const text = String(notif.text || '');
  const titleLower = title.toLowerCase();
  const textLower = text.toLowerCase();

  const rawNotifUserId = notif.user_id ?? notif.userId ?? null;
  const normNotifUserId = rawNotifUserId ? String(rawNotifUserId).trim().toLowerCase() : '';

  const currentIds = [currentUser.id, currentUser.userId]
    .filter(Boolean)
    .map(v => String(v).trim().toLowerCase());
  const currentEmail = currentUser.email ? String(currentUser.email).trim().toLowerCase() : '';
  const currentName = currentUser.name ? String(currentUser.name).trim().toLowerCase() : '';

  const matchesOwnerId = Boolean(normNotifUserId && currentIds.includes(normNotifUserId));

  // 1. Security code / OTP / Password recovery notifications:
  //    Strictly only visible to the exact target user — never to other users or Admins.
  if (isSecurityCodeNotification(title, text)) {
    const emailMatches = textLower.match(/[a-z0-9._%+\-*]+@[a-z0-9.-]+\.[a-z]{2,}/g) || [];
    const unmaskedEmails = emailMatches.filter(em => !em.includes('*'));
    if (unmaskedEmails.length > 0) {
      return Boolean(currentEmail && unmaskedEmails.includes(currentEmail));
    }

    if (normNotifUserId) {
      return matchesOwnerId;
    }

    return Boolean(
      (currentEmail && textLower.includes(currentEmail)) ||
      (currentName && textLower.includes(currentName))
    );
  }

  // 2. Credential / invitation notifications: only visible to the owning user_id
  if (CREDENTIAL_KEYWORDS.some(kw => `${titleLower} ${textLower}`.includes(kw))) {
    return matchesOwnerId;
  }

  // 3. Any user-targeted notification (has user_id): only visible to that user
  if (normNotifUserId) {
    return matchesOwnerId;
  }

  // 4. Broadcast / system-wide notifications (no user_id and non-sensitive)
  return true;
}
