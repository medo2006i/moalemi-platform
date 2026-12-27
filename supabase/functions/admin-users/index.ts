// تعمل الوظيفة على الخادم البعيد؛ مفتاح الإدارة لا يصل إلى المتصفح.
import { createClient } from '@supabase/supabase-js';

// الحقول التي تحتاجها لوحة الإدارة فقط من سجل Auth.
type AdminListedUser = {
  id: string;
  user_metadata: Record<string, unknown>;
  email?: string;
  phone?: string;
  created_at: string;
  last_sign_in_at?: string | null;
  banned_until?: string | null;
  email_confirmed_at?: string | null;
};
const corsHeaders = {
  'Access-Control-Allow-Origin': Deno.env.get('ADMIN_APP_ORIGIN') ?? '',
  'Access-Control-Allow-Headers': 'authorization, apikey, content-type, x-client-info',
  'Access-Control-Allow-Methods': 'GET, DELETE, OPTIONS',
  'Vary': 'Origin',
};

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), {
  status, headers: { ...corsHeaders, 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' },
});

Deno.serve(async (request) => {
  if (request.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  const expectedOrigin = Deno.env.get('ADMIN_APP_ORIGIN');
  if (!expectedOrigin || request.headers.get('origin') !== expectedOrigin) return json({ error: 'Origin is not allowed.' }, 403);
  if (request.method !== 'GET' && request.method !== 'DELETE') return json({ error: 'Method not allowed.' }, 405);

  const url = Deno.env.get('SUPABASE_URL');
  const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  const adminUserId = Deno.env.get('ADMIN_USER_ID');
  const authHeader = request.headers.get('Authorization');
  if (!url || !serviceKey || !adminUserId || !authHeader) return json({ error: 'Admin function is not configured.' }, 503);

  const admin = createClient(url, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } });
  const token = authHeader.replace(/^Bearer\s+/i, '');
  const { data: identity, error: authError } = await admin.auth.getUser(token);
  if (authError || identity.user?.id !== adminUserId) return json({ error: 'غير مصرح. هذا الحساب ليس مدير المنصة.' }, 403);

  if (request.method === 'DELETE') {
    let body: { userId?: unknown };
    try { body = await request.json(); } catch { return json({ error: 'Invalid JSON body.' }, 400); }
    const userId = typeof body.userId === 'string' ? body.userId : '';
    if (!userId || userId === adminUserId) return json({ error: 'معرّف المستخدم غير صالح أو محاولة حذف حساب المدير.' }, 400);
    const { error } = await admin.auth.admin.deleteUser(userId);
    if (error) return json({ error: 'تعذر حذف الحساب.' }, 400);
    return json({ ok: true });
  }

  // النوع الصريح يمنع TypeScript من استنتاج never[] من المصفوفة الفارغة.
  const users: AdminListedUser[] = [];
  for (let page = 1; ; page++) {
    const { data, error } = await admin.auth.admin.listUsers({ page, perPage: 1000 });
    if (error || !data) return json({ error: 'تعذر تحميل الحسابات.' }, 502);
    users.push(...data.users);
    if (data.users.length < 1000) break;
  }
  const cutoff = Date.now() - 30 * 24 * 60 * 60 * 1000;
  const result = users.map((user) => ({
    id: user.id,
    name: typeof user.user_metadata?.full_name === 'string' ? user.user_metadata.full_name : '',
    email: user.email ?? '',
    phone: user.phone ?? '',
    createdAt: user.created_at,
    lastSignInAt: user.last_sign_in_at ?? null,
    status: user.banned_until ? 'موقوف' : user.email && !user.email_confirmed_at ? 'غير مؤكد' : 'نشط',
  }));
  return json({
    stats: {
      total: users.length,
      active30d: users.filter((u) => u.last_sign_in_at && Date.parse(u.last_sign_in_at) >= cutoff).length,
      unconfirmed: users.filter((u) => u.email && !u.email_confirmed_at).length,
    },
    users: result,
  });
});
