import { wrapText, roundRect } from "@/lib/shareCard";

// ── Споделяне на резултат ────────────────────────────────────────────────────
// Growth move (CLAUDE.md §11): моментът след разкриване на бала е най-силният
// за споделяне. Дава се (1) линк, който отваря калкулатора със същата
// специалност — приятелят въвежда СВОИ оценки (нула PII в URL-а), и (2) канава
// картинка за screenshot в Viber/WhatsApp/Instagram.

export function buildShareUrl(specialty, university) {
    const p = new URLSearchParams({ specialty });
    if (university) p.set("university", university);
    return `${window.location.origin}/calculator/?${p.toString()}`;
}

// Рисува 1080×1350 (4:5) картинка на резултата — без външни шрифтове/asset-и,
// за да е надеждно във всеки браузър. Връща canvas.
export function drawCalcResultCard({ university, specialty, score, maxBall, chance, marginPts, minBall, minYear }) {
    const W = 1080;
    const PAD = 88;
    const INNER = W - PAD * 2;
    const canvas = document.createElement("canvas");
    const ctx = canvas.getContext("2d");
    const font = (size, weight = 400) =>
        `${weight} ${size}px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Arial, sans-serif`;
    const mono = (size, weight = 400) =>
        `${weight} ${size}px ui-monospace, "SF Mono", Menlo, Consolas, monospace`;

    // ── Фаза 1: пресмятаме реда, за да оразмерим канавата по съдържанието
    ctx.font = font(28, 600);
    const uniLines = wrapText(ctx, university, INNER).slice(0, 2);
    ctx.font = font(58, 800);
    const specLines = wrapText(ctx, specialty, INNER).slice(0, 2);

    const LOGO_BLOCK = 96;
    const uniH = uniLines.length * 40;
    const specH = specLines.length * 70;
    const scoreBlockH = 176 + 56;      // число + подредове
    const bandH = chance ? 200 : 0;
    const bandGap = chance ? 56 : 0;
    const contentH = LOGO_BLOCK + 34 + uniH + 20 + specH + 48 + scoreBlockH + bandGap + bandH;
    const FOOTER = 90;
    const H = Math.round(PAD + contentH + FOOTER + PAD);

    canvas.width = W; canvas.height = H;

    // ── Фаза 2: рисуване
    ctx.fillStyle = "#0F172A";
    ctx.fillRect(0, 0, W, H);
    const glow = ctx.createRadialGradient(W * 0.82, H * 0.16, 0, W * 0.82, H * 0.16, W * 0.85);
    glow.addColorStop(0, "rgba(23,86,217,0.16)");
    glow.addColorStop(1, "rgba(23,86,217,0)");
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, W, H);
    ctx.textBaseline = "alphabetic";

    // Лого
    ctx.fillStyle = "#1756D9";
    ctx.fillRect(PAD, PAD, 8, 40);
    ctx.fillStyle = "#F1F5F9";
    ctx.font = font(38, 800);
    ctx.fillText("УниПът", PAD + 24, PAD + 32);

    // Университет + специалност
    let y = PAD + LOGO_BLOCK + 34;
    ctx.fillStyle = "#94A3B8";
    ctx.font = font(28, 600);
    for (const line of uniLines) { ctx.fillText(line, PAD, y); y += 40; }
    y += 20;
    ctx.fillStyle = "#F1F5F9";
    ctx.font = font(58, 800);
    for (const line of specLines) { ctx.fillText(line, PAD, y); y += 70; }

    // Бал — голямо число с cyan→violet градиент
    y += 48 + 176;
    ctx.font = mono(176, 900);
    const scoreText = score.toFixed(2);
    const scoreW = ctx.measureText(scoreText).width;
    const grad = ctx.createLinearGradient(PAD, 0, PAD + scoreW, 0);
    grad.addColorStop(0, "#1756D9");
    grad.addColorStop(1, "#1756D9");
    ctx.fillStyle = grad;
    ctx.fillText(scoreText, PAD, y);
    if (maxBall) {
        ctx.fillStyle = "#64748B";
        ctx.font = font(40, 700);
        ctx.fillText(`/ ${Number(maxBall)}`, PAD + scoreW + 22, y);
    }
    ctx.fillStyle = "#64748B";
    ctx.font = font(24, 700);
    ctx.fillText("КОНКУРСЕН БАЛ", PAD + 4, y + 44);
    if (minBall != null) {
        ctx.fillStyle = "#94A3B8";
        ctx.font = font(26, 500);
        ctx.textAlign = "right";
        ctx.fillText(`минимален бал ${minYear || ""}: ${minBall.toFixed(2)}`, W - PAD, y + 44);
        ctx.textAlign = "left";
    }

    // Лента „шанс за прием"
    if (chance) {
        const tone = { green: "#10b981", amber: "#FBBF24", red: "#f87171" }[chance.tone];
        y += bandGap;
        roundRect(ctx, PAD, y, INNER, bandH, 24);
        ctx.fillStyle = tone + "1A"; // ~10% алфа
        ctx.fill();
        ctx.strokeStyle = tone;
        ctx.lineWidth = 2;
        ctx.stroke();

        ctx.fillStyle = "#94A3B8";
        ctx.font = font(24, 700);
        ctx.fillText("ШАНС ЗА ПРИЕМ", PAD + 44, y + 56);
        ctx.fillStyle = tone;
        ctx.font = font(56, 800);
        ctx.fillText(chance.label, PAD + 44, y + 118);
        if (marginPts != null) {
            ctx.fillStyle = "#94A3B8";
            ctx.font = font(28, 600);
            const sign = marginPts >= 0 ? "+" : "−";
            ctx.fillText(`${sign}${Math.abs(marginPts).toFixed(2)} т. спрямо миналогодишния праг`, PAD + 44, y + 162);
        }
    }

    // Футър
    ctx.fillStyle = "#64748B";
    ctx.font = font(28, 700);
    ctx.fillText("uniput.eu", PAD, H - PAD);
    ctx.fillStyle = "#94A3B8";
    ctx.font = font(26, 500);
    ctx.textAlign = "right";
    ctx.fillText("Изчисли своя бал безплатно", W - PAD, H - PAD);
    ctx.textAlign = "left";

    return canvas;
}

