import 'jsr:@supabase/functions-js/edge-runtime.d.ts';
import { createClient } from '@supabase/supabase-js';

const CORS_HEADERS: Readonly<Record<string, string>> = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

function jsonResponse(body: Record<string, unknown>, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      ...CORS_HEADERS,
      'Content-Type': 'application/json; charset=utf-8',
    },
  });
}

function asString(value: unknown): string {
  return typeof value === 'string' ? value.trim() : '';
}

function asOptionalUuid(value: unknown): string | null {
  if (typeof value !== 'string') {
    return null;
  }
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}

const PROFILE_COLUMNS = 'id, email, full_name, title, is_head_admin, coach_id, role_model_id, active';

Deno.serve(async (req: Request): Promise<Response> => {
  if (req.method === 'OPTIONS') {
    return new Response(null, { status: 204, headers: CORS_HEADERS });
  }

  if (req.method !== 'POST') {
    return jsonResponse({ error: 'Method not allowed.' }, 405);
  }

  const supabaseUrl = Deno.env.get('SUPABASE_URL');
  const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  if (!supabaseUrl || !serviceRoleKey) {
    return jsonResponse({ error: 'Server configuration error.' }, 500);
  }

  const authHeader = req.headers.get('Authorization') ?? '';
  if (!authHeader.startsWith('Bearer ')) {
    return jsonResponse({ error: 'Необхідна авторизація.' }, 401);
  }
  const token = authHeader.slice('Bearer '.length).trim();
  if (!token) {
    return jsonResponse({ error: 'Необхідна авторизація.' }, 401);
  }

  const adminClient = createClient(supabaseUrl, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  const { data: userData, error: userError } = await adminClient.auth.getUser(token);
  if (userError || !userData.user) {
    return jsonResponse({ error: 'Недійсний токен авторизації.' }, 401);
  }

  const { data: callerProfile, error: callerError } = await adminClient
    .from('user_profiles')
    .select('id, is_head_admin, active')
    .eq('id', userData.user.id)
    .maybeSingle();

  if (callerError || !callerProfile || !callerProfile.active || !callerProfile.is_head_admin) {
    return jsonResponse({ error: 'Керування користувачами доступне лише Головному адміну.' }, 403);
  }

  let body: Record<string, unknown>;
  try {
    const parsed: unknown = await req.json();
    if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) {
      return jsonResponse({ error: 'Некоректний формат запиту.' }, 400);
    }
    body = parsed as Record<string, unknown>;
  } catch {
    return jsonResponse({ error: 'Некоректний JSON у запиті.' }, 400);
  }

  const action = asString(body['action']);

  if (action === 'create') {
    const name = asString(body['name']);
    const title = asString(body['title']) || 'Співробітник';
    const email = asString(body['email']).toLowerCase();
    const password = typeof body['password'] === 'string' ? body['password'] : '';
    const roleModelId = asString(body['roleModelId']);
    const coachId = asOptionalUuid(body['coachId']);
    const active = body['active'] !== false;

    if (name.length < 2) {
      return jsonResponse({ error: 'Вкажіть ПІБ користувача (щонайменше 2 символи).' }, 400);
    }
    if (!email.includes('@')) {
      return jsonResponse({ error: 'Вкажіть коректний email.' }, 400);
    }
    if (password.length < 6) {
      return jsonResponse({ error: 'Пароль має містити щонайменше 6 символів.' }, 400);
    }
    if (!roleModelId) {
      return jsonResponse({ error: 'Оберіть модель керування.' }, 400);
    }

    const { data: roleModel } = await adminClient
      .from('role_models')
      .select('id')
      .eq('id', roleModelId)
      .maybeSingle();
    if (!roleModel) {
      return jsonResponse({ error: 'Обрану модель керування не знайдено.' }, 400);
    }

    if (coachId) {
      const { data: coach } = await adminClient
        .from('coaches')
        .select('id')
        .eq('id', coachId)
        .maybeSingle();
      if (!coach) {
        return jsonResponse({ error: 'Обраного тренера не знайдено.' }, 400);
      }
    }

    const { data: createdAuth, error: createError } = await adminClient.auth.admin.createUser({
      email,
      password,
      email_confirm: true,
      user_metadata: { full_name: name, title },
    });

    if (createError || !createdAuth.user) {
      return jsonResponse({ error: createError?.message ?? 'Не вдалося створити користувача.' }, 400);
    }

    const { data: updatedProfile, error: profileError } = await adminClient
      .from('user_profiles')
      .update({
        email,
        full_name: name,
        title,
        is_head_admin: false,
        coach_id: coachId,
        role_model_id: roleModelId,
        active,
      })
      .eq('id', createdAuth.user.id)
      .select(PROFILE_COLUMNS)
      .single();

    if (profileError || !updatedProfile) {
      await adminClient.auth.admin.deleteUser(createdAuth.user.id);
      return jsonResponse(
        { error: profileError?.message ?? 'Не вдалося оновити профіль користувача.' },
        500,
      );
    }

    return jsonResponse({ profile: updatedProfile }, 201);
  }

  if (action === 'update') {
    const userId = asString(body['userId']);
    const name = asString(body['name']);
    const title = asString(body['title']);
    const email = asString(body['email']).toLowerCase();
    const password = typeof body['password'] === 'string' ? body['password'] : '';
    const roleModelId = asString(body['roleModelId']);
    const coachId = asOptionalUuid(body['coachId']);
    const active = body['active'] !== false;

    if (!userId) {
      return jsonResponse({ error: 'Не вказано ID користувача.' }, 400);
    }
    if (name.length < 2) {
      return jsonResponse({ error: 'Вкажіть ПІБ користувача (щонайменше 2 символи).' }, 400);
    }
    if (!email.includes('@')) {
      return jsonResponse({ error: 'Вкажіть коректний email.' }, 400);
    }
    if (password.length > 0 && password.length < 6) {
      return jsonResponse({ error: 'Пароль має містити щонайменше 6 символів.' }, 400);
    }
    if (!roleModelId) {
      return jsonResponse({ error: 'Оберіть модель керування.' }, 400);
    }

    const { data: targetProfile, error: targetError } = await adminClient
      .from('user_profiles')
      .select('id, email, title, is_head_admin')
      .eq('id', userId)
      .maybeSingle();

    if (targetError || !targetProfile) {
      return jsonResponse({ error: 'Користувача не знайдено.' }, 404);
    }
    if (targetProfile.is_head_admin) {
      return jsonResponse({ error: 'Обліковий запис Головного адміна захищено від змін.' }, 403);
    }

    const { data: roleModel } = await adminClient
      .from('role_models')
      .select('id')
      .eq('id', roleModelId)
      .maybeSingle();
    if (!roleModel) {
      return jsonResponse({ error: 'Обрану модель керування не знайдено.' }, 400);
    }

    if (coachId) {
      const { data: coach } = await adminClient
        .from('coaches')
        .select('id')
        .eq('id', coachId)
        .maybeSingle();
      if (!coach) {
        return jsonResponse({ error: 'Обраного тренера не знайдено.' }, 400);
      }
    }

    const nextTitle = title || targetProfile.title || 'Співробітник';
    const authAttributes: {
      email?: string;
      password?: string;
      user_metadata: { full_name: string; title: string };
    } = {
      user_metadata: { full_name: name, title: nextTitle },
    };
    if (email !== targetProfile.email.toLowerCase()) {
      authAttributes.email = email;
    }
    if (password.length >= 6) {
      authAttributes.password = password;
    }

    const { error: authUpdateError } = await adminClient.auth.admin.updateUserById(
      userId,
      authAttributes,
    );
    if (authUpdateError) {
      return jsonResponse({ error: authUpdateError.message }, 400);
    }

    const { data: updatedProfile, error: profileError } = await adminClient
      .from('user_profiles')
      .update({
        email,
        full_name: name,
        title: nextTitle,
        coach_id: coachId,
        role_model_id: roleModelId,
        active,
      })
      .eq('id', userId)
      .select(PROFILE_COLUMNS)
      .single();

    if (profileError || !updatedProfile) {
      return jsonResponse(
        { error: profileError?.message ?? 'Не вдалося оновити профіль користувача.' },
        500,
      );
    }

    return jsonResponse({ profile: updatedProfile });
  }

  if (action === 'delete') {
    const userId = asString(body['userId']);
    if (!userId) {
      return jsonResponse({ error: 'Не вказано ID користувача.' }, 400);
    }

    const { data: targetProfile, error: targetError } = await adminClient
      .from('user_profiles')
      .select('id, is_head_admin')
      .eq('id', userId)
      .maybeSingle();

    if (targetError || !targetProfile) {
      return jsonResponse({ error: 'Користувача не знайдено.' }, 404);
    }
    if (targetProfile.is_head_admin) {
      return jsonResponse({ error: 'Неможливо видалити Головного адміна.' }, 403);
    }

    const { error: deleteError } = await adminClient.auth.admin.deleteUser(userId);
    if (deleteError) {
      return jsonResponse({ error: deleteError.message }, 400);
    }

    return jsonResponse({ ok: true });
  }

  return jsonResponse({ error: 'Невідома дія.' }, 400);
});
