/* Shared client-side helpers for CityWatch Cloud */

function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function showToast(message, type = 'info') {
  let container = document.getElementById('toast-container');
  if (!container) {
    container = document.createElement('div');
    container.id = 'toast-container';
    container.className = 'toast-container';
    document.body.appendChild(container);
  }
  const toast = document.createElement('div');
  toast.className = `toast toast-${type}`;
  toast.textContent = message;
  container.appendChild(toast);
  setTimeout(() => {
    toast.remove();
  }, 4000);
}

async function apiRequest(url, options = {}) {
  const res = await fetch(url, {
    credentials: 'same-origin',
    headers: {
      'Content-Type': 'application/json',
      ...(options.headers || {})
    },
    ...options
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.message || data.error || `Request failed (${res.status})`);
  }
  return data;
}

function fileToBase64(file) {
  return new Promise((resolve, reject) => {
    if (!file) return resolve(null);
    if (file.size > 4 * 1024 * 1024) {
      return reject(new Error('Image size must be 4MB or less.'));
    }
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(new Error('Failed to read image file.'));
    reader.readAsDataURL(file);
  });
}

function formatDate(iso) {
  if (!iso) return '';
  return new Date(iso).toLocaleString();
}

async function requireRole(expectedRole) {
  try {
    const data = await apiRequest('/api/auth');
    if (!data.authenticated || !data.user) {
      window.location.href = '/login.html';
      return null;
    }
    if (expectedRole && data.user.role !== expectedRole) {
      window.location.href = `/${data.user.role}.html`;
      return null;
    }
    return data.user;
  } catch {
    window.location.href = '/login.html';
    return null;
  }
}

async function logoutUser() {
  try {
    await apiRequest('/api/auth?action=logout', { method: 'POST', body: '{}' });
  } finally {
    window.location.href = '/login.html';
  }
}

function statusBadge(status) {
  const s = (status || 'pending').toLowerCase();
  return `<span class="badge badge-${escapeHtml(s)}">${escapeHtml(s)}</span>`;
}
