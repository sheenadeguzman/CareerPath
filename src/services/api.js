/**
 * @file api.js
 * @description Stateless API service helper para sa CareerPath frontend client.
 * Dito nakalagay ang lahat ng client-side HTTP/Fetch requests papuntang backend API routes.
 */
const API_BASE = (import.meta.env.VITE_API_URL || '').replace(/\/$/, '');

/**
 * Helper function para i-process ang fetch responses at i-validate kung success o error.
 * Awtomatiko nitong ini-extract ang response body bilang JSON.
 */
async function handleResponse(response) {
  if (!response.ok) {
    // Pag may error, kuhanin ang error text galing sa server response kung mayroon
    const errorData = await response.json().catch(() => ({}));
    const errMsg = errorData.message || errorData.error || `HTTP error! status: ${response.status}`;
    throw new Error(errMsg);
  }
  return response.json();
}

/**
 * Mag-authenticate ng user (Alumni, Admin, Dept Chair, o Employer).
 */
export async function loginUser(credentials, headers = { 'Content-Type': 'application/json' }) {
  const response = await fetch(`${API_BASE}/api/login`, {
    method: 'POST',
    headers,
    body: JSON.stringify(credentials)
  });
  return handleResponse(response);
}

/**
 * Kuhanin ang kumpletong dashboard sync data mula sa database.
 */
export async function fetchDashboardData(headers) {
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 6000);
  try {
    const response = await fetch(`${API_BASE}/api/data`, {
      headers,
      signal: controller.signal
    });
    return await handleResponse(response);
  } finally {
    clearTimeout(timeoutId);
  }
}

/**
 * I-save o i-update ang alumni profile details.
 */
export async function saveAlumni(profile, activeUserId, headers) {
  const response = await fetch(`${API_BASE}/api/save-alumni`, {
    method: 'POST',
    headers,
    body: JSON.stringify({ profile, activeUserId })
  });
  return handleResponse(response);
}

/**
 * I-save o i-update ang partner employer details.
 */
export async function saveEmployer(employer, activeUserId, headers) {
  const response = await fetch(`${API_BASE}/api/save-employer`, {
    method: 'POST',
    headers,
    body: JSON.stringify({ employer, activeUserId })
  });
  return handleResponse(response);
}

/**
 * I-save o i-update ang job vacancy posting.
 */
export async function saveJob(job, activeUserId, headers) {
  const response = await fetch(`${API_BASE}/api/save-job`, {
    method: 'POST',
    headers,
    body: JSON.stringify({ job, activeUserId })
  });
  return handleResponse(response);
}

/**
 * I-save o i-update ang survey configuration (CHED Graduate Tracer surveys).
 */
export async function saveSurvey(survey, activeUserId, headers) {
  const response = await fetch(`${API_BASE}/api/save-survey`, {
    method: 'POST',
    headers,
    body: JSON.stringify({ survey, activeUserId })
  });
  return handleResponse(response);
}

/**
 * Isumite ang survey response ng isang alumnus.
 */
export async function submitSurveyResponse(surveyId, alumniId, alumniName, answers, headers) {
  const response = await fetch(`${API_BASE}/api/submit-survey-response`, {
    method: 'POST',
    headers,
    body: JSON.stringify({ surveyId, alumniId, alumniName, answers })
  });
  return handleResponse(response);
}

/**
 * Bulk import ng alumni records mula sa spreadsheet upload ng admin.
 */
export async function bulkImportAlumni(rows, activeUserId, headers) {
  const response = await fetch(`${API_BASE}/api/import-alumni`, {
    method: 'POST',
    headers,
    body: JSON.stringify({ rows, activeUserId })
  });
  return handleResponse(response);
}

/**
 * Burahin ang profile at user account ng isang alumnus.
 */
export async function deleteAlumni(studentId, activeUserId, headers) {
  const response = await fetch(`${API_BASE}/api/delete-alumni`, {
    method: 'POST',
    headers,
    body: JSON.stringify({ studentId, activeUserId })
  });
  return handleResponse(response);
}

/**
 * Burahin ang maramihang profiles at user accounts ng mga alumni (Bulk Deletion).
 */
export async function deleteMultipleAlumni(studentIds, activeUserId, headers) {
  const response = await fetch(`${API_BASE}/api/delete-multiple-alumni`, {
    method: 'POST',
    headers,
    body: JSON.stringify({ studentIds, activeUserId })
  });
  return handleResponse(response);
}

/**
 * Magpadala ng batch email reminders (nudge alerts) sa mga alumni.
 */
export async function sendBatchReminders(targetAlumniIds, activeUserId, customSubject, customBody, headers, recipients = null) {
  const response = await fetch(`${API_BASE}/api/send-email`, {
    method: 'POST',
    headers,
    body: JSON.stringify({ targetAlumniIds, activeUserId, customSubject, customBody, recipients })
  });
  return handleResponse(response);
}

/**
 * Mag-invite ng bagong system user at gumawa ng login credentials.
 */
export async function inviteUserByEmail(email, role, activeUserId, headers) {
  const response = await fetch(`${API_BASE}/api/invite-user`, {
    method: 'POST',
    headers,
    body: JSON.stringify({ email, role, activeUserId })
  });
  return handleResponse(response);
}

/**
 * Baguhin ang status (read/unread) ng notification base sa notification ID.
 */
export async function toggleNotificationRead(id, read, headers) {
  const response = await fetch(`${API_BASE}/api/toggle-notification-read`, {
    method: 'POST',
    headers,
    body: JSON.stringify({ id, read })
  });
  return handleResponse(response);
}

/**
 * Burahin ang isang system user account.
 */
export async function deleteUser(userId, activeUserId, headers) {
  const response = await fetch(`${API_BASE}/api/delete-user`, {
    method: 'POST',
    headers,
    body: JSON.stringify({ userId, activeUserId })
  });
  return handleResponse(response);
}