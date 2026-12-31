// واجهة الدخول وإنشاء الحساب؛ الطلبات لا تبدأ قبل إعداد خدمة الحسابات.
const config = window.MOALLEMI_SUPABASE || {};
const form = document.querySelector('#account-form');
const statusBox = document.querySelector('#account-status');
let authView = 'login';
const googleButton = document.querySelector('#google-signin');
const phoneButton = document.querySelector('#phone-signin');
const backLink = document.querySelector('.account-back');
if (backLink) {
  try {
    const existingSession = JSON.parse(sessionStorage.getItem('moalemi_user_session') || 'null');
    backLink.hidden = !existingSession?.access_token;
  } catch { backLink.hidden = true; }
}
googleButton.hidden = config.authProviders?.google !== true;
phoneButton.hidden = config.authProviders?.phone !== true;
document.querySelector('.account-divider').hidden = googleButton.hidden && phoneButton.hidden;

function showStatus(message, error = false) {
  statusBox.textContent = message;
  statusBox.classList.toggle('error', error);
}
function configured() { return Boolean(config.url && config.publishableKey); }
function endpoint(path) { return `${config.url.replace(/\/$/, '')}/auth/v1/${path}`; }
function saveSession(data) {
  const session = { ...data, expires_at: data.expires_at || Math.floor(Date.now() / 1000) + Number(data.expires_in || 3600) };
  sessionStorage.setItem('moalemi_user_session', JSON.stringify(session));
}
function openTeacherApp() { location.assign('index.html'); }
function showConfirmationPending(email) {
  showStatus('\u0627\u0644\u062d\u0633\u0627\u0628 \u0645\u0648\u062c\u0648\u062f. \u0623\u0643\u0651\u062f \u0627\u0644\u0628\u0631\u064a\u062f \u0623\u0648 \u0623\u0639\u062f \u0625\u0631\u0633\u0627\u0644 \u0631\u0627\u0628\u0637 \u0627\u0644\u062a\u0623\u0643\u064a\u062f.');
  let button = document.querySelector('#resend-confirmation');
  if (!button) {
    button = document.createElement('button');
    button.id = 'resend-confirmation'; button.type = 'button'; button.className = 'account-provider';
    button.textContent = '\u0625\u0639\u0627\u062f\u0629 \u0625\u0631\u0633\u0627\u0644 \u0631\u0627\u0628\u0637 \u0627\u0644\u062a\u0623\u0643\u064a\u062f';
    statusBox.insertAdjacentElement('afterend', button);
  }
  button.hidden = false;
  button.onclick = async () => {
    button.disabled = true;
    try {
      await authRequest(`resend?redirect_to=${encodeURIComponent(location.href.split('#')[0])}`, { type: 'signup', email });
      showStatus('\u0623\u0631\u0633\u0644\u062a \u0631\u0627\u0628\u0637\u0627\u064b \u062c\u062f\u064a\u062f\u0627\u064b. \u0627\u0641\u062d\u0635 \u0627\u0644\u0648\u0627\u0631\u062f.');
    } catch (error) { if (/email not confirmed/i.test(error.message)) return showConfirmationPending(email); showStatus(error.message, true); }
    finally { window.setTimeout(() => { button.disabled = false; }, 60000); }
  };
}
// يرسل JSON إلى واجهة Auth ويحوّل رسائل أخطاء المزود إلى نص يظهر للمستخدم.
async function authRequest(path, body) {
  const response = await fetch(endpoint(path), {
    method: 'POST',
    headers: { apikey: config.publishableKey, 'Content-Type': 'application/json' },
    body: JSON.stringify(body)
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    let message = data.msg || data.message || data.error_description || 'تعذر تنفيذ الطلب. تحقق من البيانات وإعدادات خدمة الحسابات.';
    if (/provider is not enabled|unsupported provider/i.test(message)) message = '\u0647\u0630\u0627 \u0627\u0644\u062e\u064a\u0627\u0631 \u0644\u0645 \u064a\u064f\u0641\u0639\u0651\u0644 \u0641\u064a \u062e\u062f\u0645\u0629 \u0627\u0644\u062d\u0633\u0627\u0628\u0627\u062a \u0628\u0639\u062f. \u064a\u062d\u062a\u0627\u062c Google \u0625\u0644\u0649 \u0625\u0639\u062f\u0627\u062f OAuth\u060c \u0648\u0627\u0644\u0647\u0627\u062a\u0641 \u0625\u0644\u0649 \u0645\u0632\u0648\u0651\u062f SMS.';
    if (data.error_code === 'over_email_send_rate_limit' || /only request this after/i.test(message)) message = '\u0627\u0646\u062a\u0638\u0631 \u0642\u0644\u064a\u0644\u0627\u064b \u0642\u0628\u0644 \u0637\u0644\u0628 \u0631\u0627\u0628\u0637 \u062a\u0623\u0643\u064a\u062f \u062c\u062f\u064a\u062f.';
    const error = new Error(message);
    error.code = data.error_code || data.code;
    throw error;
  }
  return data;
}
// نفس النموذج يعرض ثلاثة أوضاع: دخول، إنشاء حساب، واستعادة كلمة المرور.
function setAuthView(view) {
  authView = view;
  document.querySelectorAll('[data-auth-view]').forEach(button => button.classList.toggle('active', button.dataset.authView === view));
  document.querySelector('#account-name-row').hidden = view !== 'signup';
  document.querySelector('#account-password-row').hidden = view === 'recovery';
  document.querySelector('#account-confirm-row').hidden = !['signup', 'reset'].includes(view);
  document.querySelector('#forgot-password').hidden = view !== 'login';
  const labels = {
    login: '\u062a\u0633\u062c\u064a\u0644 \u0627\u0644\u062f\u062e\u0648\u0644',
    signup: '\u0625\u0646\u0634\u0627\u0621 \u0627\u0644\u062d\u0633\u0627\u0628',
    recovery: '\u0625\u0631\u0633\u0627\u0644 \u0631\u0627\u0628\u0637 \u0627\u0644\u0627\u0633\u062a\u0639\u0627\u062f\u0629',
    reset: '\u062d\u0641\u0638 \u0643\u0644\u0645\u0629 \u0627\u0644\u0645\u0631\u0648\u0631 \u0627\u0644\u062c\u062f\u064a\u062f\u0629'
  };
  document.querySelector('#account-submit').textContent = labels[view] || labels.login;
  form.elements.password.required = view !== 'recovery';
  form.elements.confirmPassword.required = view === 'signup' || view === 'reset';
  form.elements.password.autocomplete = view === 'login' ? 'current-password' : 'new-password';
  if (view !== 'reset') showStatus(configured() ? '\u0623\u062f\u062e\u0644 \u0628\u064a\u0627\u0646\u0627\u062a\u0643 \u0644\u0644\u0645\u062a\u0627\u0628\u0639\u0629.' : '\u062e\u062f\u0645\u0629 \u0627\u0644\u062d\u0633\u0627\u0628\u0627\u062a \u063a\u064a\u0631 \u0645\u0639\u062f\u0651\u0629.', !configured());
}

async function updatePassword(password) {
  let session;
  try { session = JSON.parse(sessionStorage.getItem('moalemi_user_session') || 'null'); } catch { session = null; }
  if (!session?.access_token) throw new Error('\u0627\u0646\u062a\u0647\u062a \u0635\u0644\u0627\u062d\u064a\u0629 \u0631\u0627\u0628\u0637 \u0627\u0644\u0627\u0633\u062a\u0639\u0627\u062f\u0629. \u0627\u0637\u0644\u0628 \u0631\u0627\u0628\u0637\u0627\u064b \u062c\u062f\u064a\u062f\u0627\u064b.');
  const response = await fetch(endpoint('user'), {
    method: 'PUT',
    headers: { apikey: config.publishableKey, Authorization: `Bearer ${session.access_token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ password })
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.msg || data.message || '\u062a\u0639\u0630\u0631 \u062a\u062d\u062f\u064a\u062b \u0643\u0644\u0645\u0629 \u0627\u0644\u0645\u0631\u0648\u0631.');
}

document.querySelectorAll('[data-auth-view]').forEach(button => button.addEventListener('click', () => setAuthView(button.dataset.authView)));
document.querySelector('#forgot-password').addEventListener('click', () => setAuthView('recovery'));
form.addEventListener('submit', async event => {
  event.preventDefault();
  if (!configured()) return showStatus('\u062e\u062f\u0645\u0629 \u0627\u0644\u062d\u0633\u0627\u0628\u0627\u062a \u063a\u064a\u0631 \u0645\u0639\u062f\u0651\u0629.', true);
  const values = new FormData(form);
  const email = String(values.get('email') || '').trim();
  const password = String(values.get('password') || '');
  try {
    showStatus('\u062c\u0627\u0631\u064d \u0627\u0644\u0627\u062a\u0635\u0627\u0644 \u0628\u062e\u062f\u0645\u0629 \u0627\u0644\u062d\u0633\u0627\u0628\u0627\u062a...');
    if (authView === 'recovery') {
      await authRequest(`recover?redirect_to=${encodeURIComponent(location.href.split('#')[0])}`, { email });
      return showStatus('\u0625\u0630\u0627 \u0643\u0627\u0646 \u0627\u0644\u0628\u0631\u064a\u062f \u0645\u0633\u062c\u0644\u0627\u064b\u060c \u0633\u064a\u0635\u0644\u0643 \u0631\u0627\u0628\u0637 \u0627\u0644\u0627\u0633\u062a\u0639\u0627\u062f\u0629.');
    }
    if (authView === 'reset') {
      if (password !== values.get('confirmPassword')) return showStatus('\u0643\u0644\u0645\u062a\u0627 \u0627\u0644\u0645\u0631\u0648\u0631 \u063a\u064a\u0631 \u0645\u062a\u0637\u0627\u0628\u0642\u062a\u064a\u0646.', true);
      await updatePassword(password);
      sessionStorage.removeItem('moalemi_user_session');
      setAuthView('login');
      return showStatus('\u062a\u0645 \u062a\u063a\u064a\u064a\u0631 \u0643\u0644\u0645\u0629 \u0627\u0644\u0645\u0631\u0648\u0631. \u0633\u062c\u0651\u0644 \u0627\u0644\u062f\u062e\u0648\u0644 \u0628\u0643\u0644\u0645\u062a\u0643 \u0627\u0644\u062c\u062f\u064a\u062f\u0629.');
    }
    if (authView === 'signup') {
      if (password !== values.get('confirmPassword')) return showStatus('\u0643\u0644\u0645\u062a\u0627 \u0627\u0644\u0645\u0631\u0648\u0631 \u063a\u064a\u0631 \u0645\u062a\u0637\u0627\u0628\u0642\u062a\u064a\u0646.', true);
      const created = await authRequest(`signup?redirect_to=${encodeURIComponent(location.href.split('#')[0])}`, { email, password, data: { full_name: String(values.get('name') || '').trim() } });
      if (created.access_token) { saveSession(created); return openTeacherApp(); }
      return showConfirmationPending(email);
    }
    const data = await authRequest('token?grant_type=password', { email, password });
    saveSession(data);
    openTeacherApp();
  } catch (error) {
    if (/email not confirmed/i.test(error.message)) return showConfirmationPending(email);
    showStatus(error.message, true);
  }
});

document.querySelector('#google-signin').addEventListener('click', () => {
  if (!configured()) return showStatus('\u062e\u062f\u0645\u0629 \u0627\u0644\u062d\u0633\u0627\u0628\u0627\u062a \u063a\u064a\u0631 \u0645\u0639\u062f\u0651\u0629.', true);
  if (config.authProviders?.google !== true) return showStatus('\u062a\u0633\u062c\u064a\u0644 Google \u064a\u062d\u062a\u0627\u062c \u0625\u0639\u062f\u0627\u062f OAuth \u0641\u064a Google \u0648Supabase \u0623\u0648\u0644\u0627\u064b.', true);
  location.href = `${endpoint('authorize')}?apikey=${encodeURIComponent(config.publishableKey)}&provider=google&redirect_to=${encodeURIComponent(location.href.split('#')[0])}`;
});
document.querySelector('#phone-signin').addEventListener('click', async () => {
  if (!configured()) return showStatus('\u062e\u062f\u0645\u0629 \u0627\u0644\u062d\u0633\u0627\u0628\u0627\u062a \u063a\u064a\u0631 \u0645\u0639\u062f\u0651\u0629.', true);
  if (config.authProviders?.phone !== true) return showStatus('\u062a\u0633\u062c\u064a\u0644 \u0627\u0644\u0647\u0627\u062a\u0641 \u064a\u062d\u062a\u0627\u062c \u062a\u0641\u0639\u064a\u0644 Phone \u0648\u0625\u0639\u062f\u0627\u062f \u0645\u0632\u0648\u0651\u062f SMS \u0641\u064a Supabase.', true);
  const phone = prompt('\u0623\u062f\u062e\u0644 \u0631\u0642\u0645\u0643 \u0628\u0635\u064a\u063a\u0629 \u062f\u0648\u0644\u064a\u0629\u060c \u0645\u062b\u0627\u0644: +2189...');
  if (!phone) return;
  try {
    await authRequest('otp', { phone, create_user: true });
    const token = prompt('\u0623\u062f\u062e\u0644 \u0631\u0645\u0632 \u0627\u0644\u062a\u062d\u0642\u0642 \u0627\u0644\u0630\u064a \u0648\u0635\u0644\u0643 \u0628\u0631\u0633\u0627\u0644\u0629 SMS:');
    if (!token) return showStatus('\u062a\u0645 \u0625\u0644\u063a\u0627\u0621 \u0625\u062f\u062e\u0627\u0644 \u0627\u0644\u0631\u0645\u0632.');
    const data = await authRequest('verify', { phone, token, type: 'sms' });
    saveSession(data);
    openTeacherApp();
  } catch (error) { showStatus(error.message, true); }
});

setAuthView('login');
const callbackParams = new URLSearchParams(location.hash.replace(/^#/, ''));
if (callbackParams.has('access_token')) {
  const session = {
    access_token: callbackParams.get('access_token'),
    refresh_token: callbackParams.get('refresh_token'),
    token_type: callbackParams.get('token_type'),
    expires_in: callbackParams.get('expires_in')
  };
  const callbackType = callbackParams.get('type');
  history.replaceState(null, '', location.pathname + location.search);
  saveSession(session);
  if (callbackType === 'recovery') {
    setAuthView('reset');
    showStatus('\u0623\u062f\u062e\u0644 \u0643\u0644\u0645\u0629 \u0645\u0631\u0648\u0631 \u062c\u062f\u064a\u062f\u0629 \u0644\u062d\u0633\u0627\u0628\u0643.');
  } else {
    openTeacherApp();
  }
} else if (callbackParams.has('error_description')) {
  showStatus(callbackParams.get('error_description'), true);
  history.replaceState(null, '', location.pathname + location.search);
}
