// Edge Function: deadline-reminders
// ─────────────────────────────────────────────────────────────────────────────
// Единствената retention механика за 12. клас (CLAUDE.md §12/§18): имейл
// напомняне 7 и 1 дни преди края на срока за кандидатстване в даден университет.
//
// Две действия:
//   POST { action: "subscribe", email, university_name? }
//        → записва (service role, bypass RLS) + праща confirm имейл (double opt-in).
//        user_id НЕ се приема от тялото: взима се от сесията (Authorization) и
//        се записва само ако имейлът на акаунта съвпада със заявения.
//   POST { action: "send" }  (извиква се от pg_cron дневно; изисква CRON_SECRET и съответстващ x-cron-key)
//        → (1) праща confirm имейли на непотвърдените отпреди < 30 дни
//          (2) праща напомняния на потвърдените: етап 7 (2–7 дни преди срока)
//              и етап 1 (днес/утре) — всеки етап веднъж, виж schedule.ts
//          (3) записва резултата в reminder_runs
//
// ДОРМАНТНО без RESEND_API_KEY: записва редовете, но не праща имейли и връща
// { emailPending: true }. Активира се само с добавяне на секрета — нула промени
// по кода. За да заработи:
//   1. Resend: домейнът mail.uniput.eu е създаден (eu-west-1); DNS записите са в Netlify DNS
//   2. supabase secrets set RESEND_API_KEY=re_xxx  (и CRON_SECRET за планираното изпращане; по избор SITE_URL, MAIL_FROM)
//   3. Vault: service_role_key и cron_secret — графикът се създава от
//      migrations/20261221200400_reminder_cron_guarded.sql при `supabase db push`

import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.4";
import { layout, esc } from "./emailLayout.ts";
import { daysUntil, pendingReminders, whenLabel } from "./schedule.ts";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SERVICE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const RESEND_API_KEY = Deno.env.get("RESEND_API_KEY") ?? "";
const CRON_SECRET = Deno.env.get("CRON_SECRET") ?? "";
const SITE_URL = (Deno.env.get("SITE_URL") ?? "https://uniput.eu").replace(/\/+$/, "");
// Само ASCII в адреса: кирилица преди „@" не е валиден имейл. Домейнът е потвърден в Resend (eu-west-1).
const MAIL_FROM = Deno.env.get("MAIL_FROM") ?? "УниПът <reminders@mail.uniput.eu>";

const CORS = {
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-cron-key",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
};

const json = (body: unknown, status = 200) =>
    new Response(JSON.stringify(body), { status, headers: { ...CORS, "Content-Type": "application/json" } });

const admin = createClient(SUPABASE_URL, SERVICE_KEY, { auth: { persistSession: false } });

const EMAIL_RE = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;

// ── Изпращане през Resend (no-op без ключ) ──────────────────────────────────
async function sendEmail(to: string, subject: string, text: string, html?: string): Promise<boolean> {
    if (!RESEND_API_KEY) return false;
    const res = await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: { Authorization: `Bearer ${RESEND_API_KEY}`, "Content-Type": "application/json" },
        body: JSON.stringify({ from: MAIL_FROM, to, subject, text, ...(html ? { html } : {}) }),
    });
    if (!res.ok) {
        console.error("resend error", res.status, await res.text());
        return false;
    }
    return true;
}

function confirmEmailBody(token: string, uni: string | null): string {
    const link = `${SITE_URL}/reminders/confirm?token=${token}`;
    const scope = uni ? `за срокове в „${uni}"` : "за всички дати за прием (кандидатстване, изпит, класиране, записване)";
    return [
        "Здравей,",
        "",
        `Заяви напомняния по имейл ${scope} от УниПът.`,
        "Потвърди, за да ги активираш:",
        "",
        link,
        "",
        "Ако не си ти — просто игнорирай този имейл, няма да получиш нищо повече.",
        "",
        "— УниПът · uniput.eu",
    ].join("\n");
}

function confirmEmailHtml(token: string, uni: string | null): string {
    const link = `${SITE_URL}/reminders/confirm?token=${token}`;
    const scope = uni ? `за срокове в <strong style="color:#F1F5F9;">${esc(uni)}</strong>` : "за всички дати за прием (кандидатстване, изпит, класиране, записване)";
    return layout({
        preheader: "Потвърди с един клик и ще ти напомним преди всеки срок.",
        eyebrow: "Напомняния за срокове",
        title: "Потвърди напомнянията си",
        paragraphs: [
            `Заяви напомняния по имейл ${scope} от УниПът. Ще ти пишем само когато срокът наближава — 7 дни и 1 ден преди края.`,
        ],
        button: { label: "Потвърди напомнянията", url: link },
        note: { title: "Не си ти?", text: "Просто игнорирай този имейл — няма да получиш нищо повече." },
        footerReason: "Получаваш този имейл, защото адресът ти беше използван за напомняния в УниПът.",
    });
}

const TYPE_LABEL: Record<string, string> = {
    application: "Срок за кандидатстване",
    exam: "Приемен изпит",
    ranking: "Класиране",
    enrollment: "Записване",
};

function reminderEmailHtml(
    uni: string, title: string, dateStr: string, daysLeft: number, sourceUrl: string | null, unsubToken: string, eventType = "application",
): string {
    const unsub = `${SITE_URL}/reminders/unsubscribe?token=${unsubToken}`;
    const when = whenLabel(daysLeft);
    const source = sourceUrl && /^https?:\/\//.test(sourceUrl)
        ? `Официален източник: <a href="${esc(sourceUrl)}" target="_blank" style="color:#22D3EE;text-decoration:none;">${esc(sourceUrl)}</a>`
        : undefined;
    return layout({
        preheader: `${esc(title)} в ${esc(uni)} — ${esc(dateStr)}.`,
        eyebrow: TYPE_LABEL[eventType] ?? "Дата от календара",
        title: `${esc(title)} изтича ${when}`,
        paragraphs: [
            `Срокът <strong style="color:#F1F5F9;">„${esc(title)}“</strong> в <strong style="color:#F1F5F9;">${esc(uni)}</strong> изтича <strong style="color:#F1F5F9;">${when}</strong> — ${esc(dateStr)}.`,
            "Провери какво още ти трябва и не изпускай класирането.",
        ],
        button: { label: "Виж бала си в калкулатора", url: `${SITE_URL}/calculator/` },
        secondary: source,
        footerReason: "Получаваш това напомняне, защото си го заявил в УниПът.",
        unsubscribeUrl: unsub,
    });
}

function reminderEmailBody(
    uni: string, title: string, dateStr: string, daysLeft: number, sourceUrl: string | null, unsubToken: string,
): string {
    const unsub = `${SITE_URL}/reminders/unsubscribe?token=${unsubToken}`;
    const when = whenLabel(daysLeft);
    return [
        `⏰ Срокът „${title}" в ${uni} изтича ${when} — ${dateStr}.`,
        "",
        "Провери какво още ти трябва и не изпускай класирането.",
        sourceUrl ? `Официален източник: ${sourceUrl}` : "",
        `Твоят бал и шансове: ${SITE_URL}/calculator/`,
        "",
        "———",
        `Спри напомнянията: ${unsub}`,
        "— УниПът · uniput.eu",
    ].filter(Boolean).join("\n");
}

const MONTHS = ["януари", "февруари", "март", "април", "май", "юни", "юли", "август", "септември", "октомври", "ноември", "декември"];
function fmtDate(iso: string): string {
    const [y, m, d] = iso.split("-").map(Number);
    return `${d} ${MONTHS[m - 1]} ${y} г.`;
}

// ── action: subscribe ──────────────────────────────────────────────────────
// Кой е вписаният потребител — само от неговия access token, никога от тялото.
// Анонимният ключ също идва като Bearer, но getUser() го отхвърля → null.
async function sessionUser(req: Request): Promise<{ id: string; email: string } | null> {
    const token = (req.headers.get("Authorization") ?? "").replace(/^Bearer\s+/i, "").trim();
    if (!token) return null;
    const { data, error } = await admin.auth.getUser(token);
    if (error || !data.user?.email) return null;
    return { id: data.user.id, email: data.user.email.toLowerCase() };
}

const SUB_COLUMNS = "id, user_id, confirmed_at, confirm_token, unsubscribed_at, confirm_sent_at";

async function handleSubscribe(req: Request, body: Record<string, unknown>) {
    const email = String(body.email ?? "").trim().toLowerCase();
    const universityName = body.university_name ? String(body.university_name).slice(0, 200) : null;

    if (!EMAIL_RE.test(email) || email.length > 254) return json({ error: "invalid_email" }, 400);

    // Абонаментът се връзва към акаунт само ако имейлът е на същия акаунт —
    // иначе всеки би могъл да закачи чужд имейл към своя профил или обратно.
    const user = await sessionUser(req);
    const userId = user && user.email === email ? user.id : null;

    // Съществуващо активно/отписано записване за тази двойка (имейл × университет)?
    let q = admin.from("reminder_subscriptions")
        .select(SUB_COLUMNS)
        .eq("email", email);
    q = universityName === null ? q.is("university_name", null) : q.eq("university_name", universityName);
    // Може да има стар отписан ред до активния — активният е с приоритет.
    const { data: existing } = await q.order("unsubscribed_at", { ascending: false, nullsFirst: true }).limit(1).maybeSingle();

    let row = existing;
    if (row && row.unsubscribed_at) {
        const { data } = await admin.from("reminder_subscriptions")
            .update({
                unsubscribed_at: null, confirmed_at: null, confirm_token: crypto.randomUUID(), confirm_sent_at: null,
                notified_keys: [], ...(userId ? { user_id: userId } : {}),
            })
            .eq("id", row.id).select(SUB_COLUMNS).single();
        row = data;
    } else if (!row) {
        const { data, error } = await admin.from("reminder_subscriptions")
            .insert({ email, university_name: universityName, user_id: userId })
            .select(SUB_COLUMNS).single();
        if (error) {
            if (error.code === "23505") return json({ ok: true, alreadySubscribed: true });
            console.error("insert error", error);
            return json({ error: "db_error" }, 500);
        }
        row = data;
    } else if (userId && !row.user_id) {
        await admin.from("reminder_subscriptions").update({ user_id: userId }).eq("id", row.id);
    }

    if (row?.confirmed_at) return json({ ok: true, alreadyConfirmed: true });

    // Повторно „Запиши ме“ не бива да праща нов имейл всеки път — същият праг от
    // 3 дни като в дневния cron. Иначе формата става инструмент за спам към чужд адрес.
    const resendCut = new Date(Date.now() - 3 * 86_400_000).toISOString();
    if (row?.confirm_sent_at && row.confirm_sent_at > resendCut) return json({ ok: true, emailPending: false });

    let emailed = false;
    if (RESEND_API_KEY && row) {
        emailed = await sendEmail(email, "Потвърди напомнянията от УниПът", confirmEmailBody(row.confirm_token, universityName), confirmEmailHtml(row.confirm_token, universityName));
        if (emailed) {
            await admin.from("reminder_subscriptions").update({ confirm_sent_at: new Date().toISOString() }).eq("id", row.id);
        }
    }
    return json({ ok: true, emailPending: !emailed });
}

// ── action: send (cron) ────────────────────────────────────────────────────
async function sendAdminReviewReminders() {
    const cutoff = new Date(Date.now() - 30 * 86_400_000).toISOString();
    const { data: schedules, error } = await admin.from("admin_review_schedule")
        .select("admin_id,last_reviewed_at,last_reminded_at").lte("last_reviewed_at", cutoff);
    if (error) { console.error("admin review schedule", error); return; }
    for (const schedule of schedules ?? []) {
        if (schedule.last_reminded_at && schedule.last_reminded_at >= schedule.last_reviewed_at) continue;
        const { data: userResult, error: userError } = await admin.auth.admin.getUserById(schedule.admin_id);
        if (userError || userResult.user?.app_metadata?.role !== "admin" || !userResult.user.email) continue;
        const sent = await sendEmail(userResult.user.email, "Време е за проверка на приема в УниПът",
            `Измина месец от последната отбелязана проверка на приема (${schedule.last_reviewed_at.slice(0, 10)}). Отвори ${SITE_URL}/admin, копирай промпта от „Месечна проверка на приема“ и го изпрати в Codex. След преглед отбележи проверката като завършена.`);
        if (sent) await admin.from("admin_review_schedule")
            .update({ last_reminded_at: new Date().toISOString() })
            .eq("admin_id", schedule.admin_id).eq("last_reviewed_at", schedule.last_reviewed_at);
    }
}

async function handleSend() {
    let confirmSent = 0, remindersSent = 0;

    // (1) confirm имейли за непотвърдени (< 30 дни, не пращани в последните 3 дни)
    const cutoff = new Date(Date.now() - 30 * 86_400_000).toISOString();
    const resendCut = new Date(Date.now() - 3 * 86_400_000).toISOString();
    const { data: pending } = await admin
        .from("reminder_subscriptions")
        .select("id, email, university_name, confirm_token, confirm_sent_at")
        .is("confirmed_at", null)
        .is("unsubscribed_at", null)
        .gte("created_at", cutoff)
        .limit(200);
    for (const s of pending ?? []) {
        if (s.confirm_sent_at && s.confirm_sent_at > resendCut) continue;
        if (await sendEmail(s.email, "Потвърди напомнянията от УниПът", confirmEmailBody(s.confirm_token, s.university_name), confirmEmailHtml(s.confirm_token, s.university_name))) {
            await admin.from("reminder_subscriptions").update({ confirm_sent_at: new Date().toISOString() }).eq("id", s.id);
            confirmSent++;
        }
    }

    // (2) напомняния: етап 7 (2–7 дни преди срока) и етап 1 (днес/утре)
    const { data: events } = await admin
        .from("admission_events")
        .select("id, university_name, event_type, title, start_date, end_date, source_url")
        .in("event_type", ["application", "exam", "ranking", "enrollment"])
        .eq("is_confirmed", true);
    const dueEvents = (events ?? [])
        .map((e) => ({ ...e, deadline: e.end_date ?? e.start_date }))
        .filter((e) => e.deadline && daysUntil(e.deadline) >= 0 && daysUntil(e.deadline) <= 7);
    await sendAdminReviewReminders();

    let failures = 0;
    if (dueEvents.length > 0) {
        const { data: subs, error: subsError } = await admin
            .from("reminder_subscriptions")
            .select("id, email, university_name, unsubscribe_token, notified_keys")
            .not("confirmed_at", "is", null)
            .is("unsubscribed_at", null)
            .limit(5000);
        if (subsError) { console.error("subscriptions", subsError); failures++; }
        for (const s of subs ?? []) {
            const sent = new Set<string>(s.notified_keys ?? []);
            const before = sent.size;
            for (const { event: e, days, key } of pendingReminders(s, dueEvents)) {
                const when = whenLabel(days);
                const ok = await sendEmail(
                    s.email,
                    `⏰ ${when.charAt(0).toUpperCase()}${when.slice(1)}: ${e.title} — ${e.university_name}`,
                    reminderEmailBody(e.university_name, e.title, fmtDate(e.deadline), days, e.source_url, s.unsubscribe_token),
                    reminderEmailHtml(e.university_name, e.title, fmtDate(e.deadline), days, e.source_url, s.unsubscribe_token, e.event_type),
                );
                if (ok) {
                    sent.add(key);
                    remindersSent++;
                } else if (RESEND_API_KEY) {
                    failures++;
                }
            }
            if (sent.size !== before) {
                const { error } = await admin.from("reminder_subscriptions")
                    .update({ notified_keys: [...sent], last_notified_at: new Date().toISOString() })
                    .eq("id", s.id);
                if (error) { console.error("notified_keys", s.id, error); failures++; }
            }
        }
    }

    // „succeeded“ в cron.job_run_details значи само, че заявката е тръгнала;
    // реалният резултат се вижда тук.
    const { error: runError } = await admin.from("reminder_runs").insert({
        confirm_sent: confirmSent, reminders_sent: remindersSent, due_events: dueEvents.length,
        failures, email_enabled: Boolean(RESEND_API_KEY),
    });
    if (runError) console.error("reminder_runs", runError);
    return json({ ok: true, confirmSent, remindersSent, dueEvents: dueEvents.length, failures });
}

Deno.serve(async (req) => {
    if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
    if (req.method !== "POST") return json({ error: "method_not_allowed" }, 405);

    let body: Record<string, unknown>;
    try { body = await req.json(); } catch { return json({ error: "bad_json" }, 400); }

    const action = String(body.action ?? "");
    if (action === "subscribe") return handleSubscribe(req, body);
    if (action === "send") {
        if (!CRON_SECRET) return json({ error: "scheduler_unconfigured" }, 503);
        if (req.headers.get("x-cron-key") !== CRON_SECRET) return json({ error: "forbidden" }, 403);
        return handleSend();
    }
    return json({ error: "unknown_action" }, 400);
});
