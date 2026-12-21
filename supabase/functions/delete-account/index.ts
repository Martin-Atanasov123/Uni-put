// Edge Function: delete-account
// ─────────────────────────────────────────────────────────────────────────────
// Реално изтриване на акаунта и личните данни към него (GDPR, CLAUDE.md §9).
//
// POST (без тяло), Authorization: Bearer <потребителски access token>.
// Потвърждението по имейл вече е направено в UI-я (Profile.jsx); тук само
// проверяваме, че токенът принадлежи на реален, все още валиден потребител.
//
// Стъпки — всяка се проверява; при грешка спираме ПРЕДИ да изтрием акаунта,
// за да може потребителят да опита пак (всички стъпки са идемпотентни):
//   1. Проверява токена → взима user.id и имейла.
//   2. Трие файловете от Storage: снимките към сигналите (папката {uid}/ и
//      старите снимки, записани в корена на bucket-а) и аватара ({uid}/).
//      Само Storage API трие файла физически — затова не става с SQL.
//   3. erase_account_data(): трие сигналите, абонаментите за напомняния и
//      съобщенията от „Пиши ни“ (и тези по имейла на акаунта) и маха личните
//      полета от одитния журнал.
//   4. supabase.auth.admin.deleteUser(user.id). Външните ключове са CASCADE,
//      така че нищо не може да остане с висящ user_id.
//
// Служебни акаунти (admin/moderator) не се изтриват оттук — само администратор
// ги маха. Одитният журнал не пречи: admin_id става NULL, записът остава.

import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.4";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const ANON_KEY = Deno.env.get("SUPABASE_ANON_KEY")!;
const SERVICE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;

const REPORTS_BUCKET = "reports-screenshots";
const AVATARS_BUCKET = "avatars";
const PUBLIC_REPORT_PREFIX = `/storage/v1/object/public/${REPORTS_BUCKET}/`;

const CORS = {
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
};

const json = (body: unknown, status = 200) =>
    new Response(JSON.stringify(body), { status, headers: { ...CORS, "Content-Type": "application/json" } });

const admin = createClient(SUPABASE_URL, SERVICE_KEY, { auth: { persistSession: false } });

class StepError extends Error {
    constructor(public step: string, cause: string) {
        super(`${step}: ${cause}`);
    }
}

// Снимка към сигнал: новите пазят пътя в bucket-а, старите — публичен URL.
function reportObjectPath(reference: string | null): string | null {
    if (!reference) return null;
    let path = reference;
    if (/^https?:/i.test(reference)) {
        try {
            const url = new URL(reference);
            if (!url.pathname.startsWith(PUBLIC_REPORT_PREFIX)) return null;
            path = decodeURIComponent(url.pathname.slice(PUBLIC_REPORT_PREFIX.length));
        } catch {
            return null;
        }
    }
    return path && !path.split("/").includes("..") ? path : null;
}

async function listFolder(bucket: string, folder: string): Promise<string[]> {
    const paths: string[] = [];
    for (let offset = 0; ; offset += 100) {
        const { data, error } = await admin.storage.from(bucket).list(folder, { limit: 100, offset });
        if (error) throw new StepError(`list_${bucket}`, error.message);
        // Записи без id са подпапки; файловете на потребителя са директно в {uid}/.
        for (const item of data ?? []) if (item.id) paths.push(`${folder}/${item.name}`);
        if (!data || data.length < 100) return paths;
    }
}

async function removeObjects(bucket: string, paths: string[]): Promise<number> {
    const unique = [...new Set(paths)];
    for (let i = 0; i < unique.length; i += 100) {
        const { error } = await admin.storage.from(bucket).remove(unique.slice(i, i + 100));
        if (error) throw new StepError(`remove_${bucket}`, error.message);
    }
    return unique.length;
}

async function eraseAccount(userId: string, email: string | null) {
    const { data: reports, error: reportsError } = await admin
        .from("reports").select("screenshot_url").eq("user_id", userId);
    if (reportsError) throw new StepError("read_reports", reportsError.message);

    // Само файлове от папката на потребителя или старите в корена на bucket-а —
    // никога чужда папка, дори ако screenshot_url е подправен.
    const reportFiles = (reports ?? [])
        .map((r) => reportObjectPath(r.screenshot_url))
        .filter((p): p is string => !!p && (p.startsWith(`${userId}/`) || !p.includes("/")));
    const screenshots = await removeObjects(REPORTS_BUCKET, [...reportFiles, ...await listFolder(REPORTS_BUCKET, userId)]);
    const avatars = await removeObjects(AVATARS_BUCKET, await listFolder(AVATARS_BUCKET, userId));

    const { data: erased, error: eraseError } = await admin.rpc("erase_account_data", { p_user: userId, p_email: email });
    if (eraseError) throw new StepError("erase_account_data", eraseError.message);

    return { screenshots, avatars, ...(erased ?? {}) };
}

Deno.serve(async (req) => {
    if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
    if (req.method !== "POST") return json({ error: "method_not_allowed" }, 405);

    const authHeader = req.headers.get("Authorization") ?? "";
    const token = authHeader.replace(/^Bearer\s+/i, "").trim();
    if (!token) return json({ error: "unauthorized" }, 401);

    const asUser = createClient(SUPABASE_URL, ANON_KEY, {
        auth: { persistSession: false },
        global: { headers: { Authorization: `Bearer ${token}` } },
    });
    const { data: { user }, error: userErr } = await asUser.auth.getUser();
    if (userErr || !user) return json({ error: "unauthorized" }, 401);

    if (["admin", "moderator"].includes(String(user.app_metadata?.role ?? ""))) {
        return json({
            error: "staff_account",
            message: "Този акаунт е служебен и не може да се изтрие оттук. Помоли администратор да го премахне.",
        }, 403);
    }

    let summary: Record<string, unknown>;
    try {
        summary = await eraseAccount(user.id, user.email ?? null);
    } catch (err) {
        const step = err instanceof StepError ? err.step : "unknown";
        console.error("[delete-account] cleanup failed", user.id, step, err instanceof Error ? err.message : err);
        return json({
            error: "cleanup_failed",
            step,
            message: "Не успяхме да изтрием всички твои данни, затова акаунтът още не е изтрит. Опитай пак след малко или ни пиши.",
        }, 500);
    }

    const { error: delErr } = await admin.auth.admin.deleteUser(user.id);
    if (delErr) {
        console.error("[delete-account] deleteUser failed", user.id, delErr.message);
        return json({ error: "delete_failed", message: "Изтриването не мина. Опитай пак или ни пиши." }, 500);
    }

    console.log("[delete-account] erased", user.id, JSON.stringify(summary));
    return json({ ok: true });
});
