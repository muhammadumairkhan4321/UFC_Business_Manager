const TOKEN_KEY = 'ufc_auth_token';

export function getStoredToken() {
  return localStorage.getItem(TOKEN_KEY) || '';
}

export function setStoredToken(token) {
  if (token) localStorage.setItem(TOKEN_KEY, token);
  else localStorage.removeItem(TOKEN_KEY);
}

export async function apiFetch(path, { method = 'GET', body = null, isFormData = false } = {}) {
  const token = getStoredToken();
  const headers = {};
  if (token) headers.Authorization = `Bearer ${token}`;
  if (body !== null && !isFormData) headers['Content-Type'] = 'application/json';

  const res = await fetch(`/api/v1${path}`, {
    method,
    headers,
    body: body === null ? undefined : isFormData ? body : JSON.stringify(body),
  });

  if (res.status === 401) {
    setStoredToken('');
    window.dispatchEvent(new Event('ufc:unauthorized'));
  }

  const contentType = res.headers.get('content-type') || '';
  if (contentType.includes('application/json')) {
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || `Request failed (${res.status})`);
    return data;
  }

  if (!res.ok) {
    throw new Error(`Request failed (${res.status})`);
  }
  return res;
}

export async function downloadAuthorizedFile(path, filename) {
  const token = getStoredToken();
  const sep = path.includes('?') ? '&' : '?';
  const res = await fetch(`/api/v1${path}${sep}token=${encodeURIComponent(token)}`);
  if (!res.ok) {
    const text = await res.text();
    throw new Error(text || 'Download failed');
  }
  const blob = await res.blob();
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
}

export function openAuthorizedPdf(path) {
  const token = getStoredToken();
  const sep = path.includes('?') ? '&' : '?';
  window.open(`/api/v1${path}${sep}token=${encodeURIComponent(token)}`, '_blank');
}

export function fmtMoney(val, symbol = 'Rs.') {
  const num = Number(val || 0);
  return `${symbol} ${num.toLocaleString('en-US', {
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  })}`;
}

export function hasPerm(user, perm) {
  if (!user) return false;
  if (user.role === 'admin') return true;
  return Array.isArray(user.permissions) && user.permissions.includes(perm);
}
