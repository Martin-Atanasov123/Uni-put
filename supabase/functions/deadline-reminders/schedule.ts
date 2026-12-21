// Чиста логика за графика на напомнянията — без Deno/Supabase, за да се тества
// с Vitest (src/__tests__/functions/reminderSchedule.test.js).
//
// Всяко събитие има два етапа: 7 дни и 1 ден преди срока. Пазим ключ за всеки
// етап поотделно ("<event_id>:7", "<event_id>:1"), иначе след първото писмо
// второто никога не тръгва. Етапите са прозорци, а не точни дни: ако cron-ът
// пропусне ден или човек се запише 3 дни преди срока, напомнянето пак тръгва.

export type ReminderStage = 7 | 1;

export interface ReminderEvent {
    id: string;
    university_name: string;
    deadline: string; // YYYY-MM-DD
}

export interface ReminderSubscription {
    university_name: string | null;
    notified_keys: string[] | null;
}

/** Цели дни от днес (UTC) до датата; отрицателно, ако е минала. */
export function daysUntil(iso: string, now: Date = new Date()): number {
    const [y, m, d] = iso.split("-").map(Number);
    const target = Date.UTC(y, m - 1, d);
    const today = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());
    return Math.round((target - today) / 86_400_000);
}

/** Етап за оставащите дни: 1 (днес/утре), 7 (2–7 дни) или null. */
export function reminderStage(daysLeft: number): ReminderStage | null {
    if (!Number.isFinite(daysLeft) || daysLeft < 0) return null;
    if (daysLeft <= 1) return 1;
    if (daysLeft <= 7) return 7;
    return null;
}

export const reminderKey = (eventId: string, stage: ReminderStage): string => `${eventId}:${stage}`;

/** „днес“, „утре“ или „след N дни“. */
export function whenLabel(daysLeft: number): string {
    if (daysLeft <= 0) return "днес";
    if (daysLeft === 1) return "утре";
    return `след ${daysLeft} дни`;
}

/** Кои напомняния трябва да получи абонатът сега, с ключа, който да запише след успех. */
export function pendingReminders<E extends ReminderEvent>(
    sub: ReminderSubscription,
    events: E[],
    now: Date = new Date(),
): Array<{ event: E; stage: ReminderStage; days: number; key: string }> {
    const sent = new Set(sub.notified_keys ?? []);
    const out: Array<{ event: E; stage: ReminderStage; days: number; key: string }> = [];
    for (const event of events) {
        if (sub.university_name && sub.university_name !== event.university_name) continue;
        const days = daysUntil(event.deadline, now);
        const stage = reminderStage(days);
        if (stage === null) continue;
        const key = reminderKey(event.id, stage);
        if (sent.has(key)) continue;
        out.push({ event, stage, days, key });
    }
    return out;
}
