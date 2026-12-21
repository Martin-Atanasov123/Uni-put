// Към кой акаунт да се върже абонаментът — чиста функция, тествана с Vitest
// (src/__tests__/functions/reminderOwner.test.js).
//
// user_id никога не идва от тялото на заявката (НОИТ, т.4). Взимаме вписания
// потребител от неговия access token и го връзваме само ако имейлът на
// акаунта съвпада със заявения — иначе всеки би закачил чужд имейл към
// своя профил или своя имейл към чужд.
export function subscriptionOwner(
    sessionUser: { id: string; email: string } | null,
    requestedEmail: string,
): string | null {
    if (!sessionUser?.id || !sessionUser.email) return null;
    const requested = requestedEmail.trim().toLowerCase();
    return sessionUser.email.trim().toLowerCase() === requested ? sessionUser.id : null;
}
