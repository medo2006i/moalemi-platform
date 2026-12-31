/* عميل REST صغير للخدمة السحابية. المفتاح هنا عام؛ RLS يحمي سجلات كل معلم. */
(() => {
  const config = window.MOALLEMI_SUPABASE || {};
  const storageKey = 'moalemi_user_session';
  const apiBase = () => `${String(config.url || '').replace(/\/$/, '')}`;

  function readSession() {
    try { return JSON.parse(sessionStorage.getItem(storageKey) || 'null'); }
    catch { return null; }
  }
  function writeSession(value) {
    const expiresAt = value.expires_at || Math.floor(Date.now() / 1000) + Number(value.expires_in || 3600);
    const next = { ...value, expires_at: expiresAt };
    sessionStorage.setItem(storageKey, JSON.stringify(next));
    return next;
  }
  async function jsonResponse(response) {
    const body = await response.json().catch(() => ({}));
    if (!response.ok) {
      const error = new Error(body.message || body.msg || body.details || 'تعذر الاتصال بخدمة مُعلّمي السحابية.');
      error.status = response.status;
      error.code = body.code;
      if (body.code === '40001') error.conflict = true;
      throw error;
    }
    return body;
  }
  async function currentSession() {
    if (!config.url || !config.publishableKey) throw new Error('إعداد Supabase غير مكتمل.');
    let session = readSession();
    if (!session?.access_token) return null;
    if (session.expires_at && session.expires_at * 1000 < Date.now() + 60_000) {
      if (!session.refresh_token) {
        sessionStorage.removeItem(storageKey);
        return null;
      }
      const response = await fetch(`${apiBase()}/auth/v1/token?grant_type=refresh_token`, {
        method: 'POST',
        headers: { apikey: config.publishableKey, 'Content-Type': 'application/json' },
        body: JSON.stringify({ refresh_token: session.refresh_token })
      });
      if (!response.ok) {
        sessionStorage.removeItem(storageKey);
        return null;
      }
      session = writeSession(await response.json());
    }
    if (!session.user?.id) {
      const response = await fetch(`${apiBase()}/auth/v1/user`, {
        headers: { apikey: config.publishableKey, Authorization: `Bearer ${session.access_token}` }
      });
      if (!response.ok) {
        sessionStorage.removeItem(storageKey);
        return null;
      }
      session = writeSession({ ...session, user: await response.json() });
    }
    return session;
  }
  async function apiRequest(path, options = {}) {
    const session = await currentSession();
    if (!session) {
      location.replace('account.html');
      throw new Error('سجّل الدخول للمتابعة.');
    }
    const response = await fetch(`${apiBase()}${path}`, {
      ...options,
      headers: {
        apikey: config.publishableKey,
        Authorization: `Bearer ${session.access_token}`,
        ...(options.body ? { 'Content-Type': 'application/json' } : {}),
        ...options.headers
      }
    });
    return { session, body: await jsonResponse(response) };
  }
  async function readWorkspace() {
    const { session, body } = await apiRequest(`/rest/v1/teacher_workspaces?select=students,classes,revision&owner_id=eq.${encodeURIComponent(readSession()?.user?.id || '')}`);
    const row = body[0];
    return row
      ? { ready: true, revision: Number(row.revision) || 0, students: row.students, classes: row.classes }
      : { ready: false, revision: 0, students: [], classes: [], ownerId: session.user.id };
  }
  async function saveWorkspace(payload, expectedRevision) {
    const { body } = await apiRequest('/rest/v1/rpc/save_teacher_workspace', {
      method: 'POST',
      body: JSON.stringify({
        p_students: payload.students,
        p_classes: payload.classes,
        p_expected_revision: expectedRevision
      })
    });
    const revision = typeof body === 'number' ? body : Number(body?.[0]?.save_teacher_workspace ?? body?.[0]?.revision);
    if (!Number.isFinite(revision)) throw new Error('وصل رد غير متوقع من قاعدة البيانات.');
    return revision;
  }
  window.MoalemiCloud = { currentSession, readWorkspace, saveWorkspace };
})();
