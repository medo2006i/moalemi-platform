// التحقق المبدئي من الجلسة قبل عرض واجهة المعلم، مع التوافق مع CSP (script-src 'self').
(() => {
  try {
    const raw = sessionStorage.getItem('moalemi_user_session');
    const session = raw ? JSON.parse(raw) : null;
    if (!session || !session.access_token) {
      document.documentElement.classList.add('auth-checking');
      location.replace('account.html');
      return;
    }
    document.documentElement.classList.add('auth-checking');
  } catch {
    document.documentElement.classList.add('auth-checking');
    location.replace('account.html');
  }
})();
