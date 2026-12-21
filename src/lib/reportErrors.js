// Превежда грешките от базата при подаване на сигнал в човешки текст.
// Лимитът (5 на час / 20 на денонощие) и проверките са в миграция
// 20261221200300_report_rate_limit.sql — тук само ги обясняваме на ученика.

export const REPORT_DESCRIPTION_MAX = 2000;

export function reportErrorMessage(error) {
    const code = error?.code ?? "";
    const message = error?.message ?? "";
    if (code === "PT429" || message.includes("report_rate_limited")) {
        return "Изпрати много сигнали за кратко време. Опитай пак след около час — вече получихме предишните.";
    }
    if (message.includes("reports_description_length")) {
        return `Описанието е твърде дълго. Съкрати го до ${REPORT_DESCRIPTION_MAX} знака.`;
    }
    if (code === "42501" || message.includes("row-level security")) {
        return "Сесията ти е изтекла. Влез отново и изпрати сигнала пак.";
    }
    return "Сигналът не се изпрати. Провери връзката и опитай пак.";
}
