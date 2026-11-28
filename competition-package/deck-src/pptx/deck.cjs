// Генерира UniPut_Presentation.pptx (pptxgenjs). Анимациите и Morph преходите
// се добавят след това от animate.py — pptxgenjs не пише анимации.
// Внимание: имената на шаблоните (defineSlideMaster title) трябва да са на латиница — pptxgenjs
// ги ползва в имената на файловете в архива, а PowerPoint отказва да отвори файл с кирилица там.
//
// Конвенция за имена на обекти (objectName):
//   aNN-ефект-име  → анимира се при влизане в слайда, по ред NN
//                    ефекти: up (изплуване), fade, wipe (отляво), zoom
//   !!име          → Morph свързва обектите с едно и също име между слайдовете
const path = require("path");
const pptxgen = require("pptxgenjs");
const { applyTheme } = require(process.env.PPTX_SKILL + "/scripts/apply_theme.js");

const HERE = __dirname;
const OUT = process.env.DECK_OUT || path.resolve(HERE, "..", "..", "UniPut_Presentation.pptx");
const ASSETS = process.env.DECK_ASSETS || HERE;

// Цветовете на сайта (тъмна тема, src/index.css)
const THEME = {
    name: "УниПът",
    headFontFace: "Segoe UI",
    bodyFontFace: "Segoe UI",
    colors: {
        dk1: "08111F",   // фон
        lt1: "F8FBFF",   // текст
        dk2: "0F1D32",   // повърхност
        lt2: "B8C8DE",   // приглушен текст
        accent1: "78A7FF", // основен (син)
        accent2: "C9F27E", // акцент (лайм)
        accent3: "55759E", // силна граница
        accent4: "172A46", // повърхност 2
        accent5: "86E0AC",
        accent6: "152B29", // текст върху лайм
        hlink: "78A7FF",
        folHlink: "B8C8DE",
    },
};

const pres = new pptxgen();
pres.layout = "LAYOUT_WIDE"; // 13.333 × 7.5 in
pres.title = "УниПът";
pres.author = "Мартин Атанасов, Ивън Минков";
pres.theme = { headFontFace: THEME.headFontFace, bodyFontFace: THEME.bodyFontFace };
const C = pres.SchemeColor;
const BG = C.text1, SURF = C.text2, INK = C.background1, MUTED = C.background2;
const BRAND = C.accent1, LIME = C.accent2, EDGE = C.accent3, SURF2 = C.accent4, ON_LIME = C.accent6;
const MONO = "Consolas";

const W = 13.333, MX = 0.9;
const TOTAL = 18;

// ── Рамки (layouts) ────────────────────────────────────────────────────────
pres.defineSlideMaster({
    title: "Cover",
    background: { path: path.join(ASSETS, "bg-dark.png") },
    objects: [],
});
pres.defineSlideMaster({
    title: "Content",
    background: { path: path.join(ASSETS, "bg-dark.png") },
    margin: [0.5, 0.9, 0.5, 0.9],
    objects: [
        { image: { path: path.join(ASSETS, "logo.png"), x: MX, y: 0.42, w: 0.47, h: 0.4 } },
        { text: { text: "УниПът", options: { x: MX + 0.55, y: 0.42, w: 2, h: 0.4, fontSize: 15, bold: true, color: INK, margin: 0, valign: "middle" } } },
        { placeholder: { options: { name: "eyebrow", type: "body", x: MX, y: 1.25, w: 8, h: 0.35, fontSize: 13, bold: true, color: BRAND, charSpacing: 3, margin: 0, valign: "middle" }, text: "" } },
        { placeholder: { options: { name: "title", type: "title", x: MX, y: 1.62, w: 11.5, h: 0.95, fontSize: 40, bold: true, color: INK, margin: 0, valign: "top", align: "left" }, text: "" } },
    ],
    slideNumber: { x: W - MX - 0.6, y: 0.42, w: 0.6, h: 0.4, fontSize: 13, bold: true, color: MUTED, align: "right" },
});

// ── Помощни ────────────────────────────────────────────────────────────────
const T = (slide, text, o) => slide.addText(text, Object.assign({ isTextBox: true, margin: 0, color: INK, fontSize: 18 }, o));

// Маршрут долу: линия, точки за всеки слайд; запълнената част и текущата точка
// имат едни и същи имена във всички слайдове → Morph ги „плъзга“ напред.
function route(slide, n) {
    const y = 6.88, x0 = MX + 0.06, x1 = W - MX - 0.06;
    const step = (x1 - x0) / (TOTAL - 1);
    slide.addShape(pres.ShapeType.line, { x: x0, y, w: x1 - x0, h: 0, line: { color: EDGE, width: 1.25 }, objectName: "!!route-line" });
    if (n > 1) slide.addShape(pres.ShapeType.line, { x: x0, y, w: step * (n - 1), h: 0, line: { color: BRAND, width: 2.25 }, objectName: "!!route-fill" });
    for (let k = 1; k <= TOTAL; k++) {
        if (k === n) continue;
        const r = 0.11, done = k < n;
        slide.addShape(pres.ShapeType.ellipse, { x: x0 + step * (k - 1) - r / 2, y: y - r / 2, w: r, h: r,
            fill: { color: done ? BRAND : BG }, line: { color: done ? BRAND : EDGE, width: 1.25 }, objectName: "!!route-dot-" + k });
    }
    const R = 0.22;
    slide.addShape(pres.ShapeType.ellipse, { x: x0 + step * (n - 1) - R / 2, y: y - R / 2, w: R, h: R,
        fill: { color: LIME }, line: { color: LIME, width: 1 }, objectName: "!!route-cur" });
}

function content(eyebrow, title, section) {
    const s = pres.addSlide({ masterName: "Content", sectionTitle: section });
    s.addText(eyebrow, { placeholder: "eyebrow" });
    s.addText(title, { placeholder: "title" });
    return s;
}

const o2 = (n) => String(n).padStart(2, "0");

// Слайд за страница от сайта: адрес, три кратки точки вляво, визуален елемент вдясно.
// Точките заемат ред 03–05; визуалният елемент — от 06 нататък.
function page(n, eyebrow, title, url, points, visual, notes) {
    const s = content(eyebrow, title, "Страниците");
    T(s, url, { x: MX, y: 2.62, w: 6, h: 0.32, fontSize: 14, fontFace: MONO, color: MUTED, objectName: "a02-fade-url" });
    points.forEach(([head, sub], i) => {
        const y = 3.3 + i * 1.0, o = o2(3 + i);
        s.addShape(pres.ShapeType.ellipse, { x: MX, y: y + 0.12, w: 0.16, h: 0.16, fill: { color: i === 0 ? LIME : BRAND }, line: { color: i === 0 ? LIME : BRAND, width: 0 }, objectName: `a${o}-zoom-pd${i}` });
        T(s, [
            { text: head, options: { fontSize: 20, bold: true, color: INK, breakLine: true } },
            { text: sub, options: { fontSize: 15, color: MUTED } },
        ], { x: MX + 0.42, y, w: 5.3, h: 0.85, valign: "top", paraSpaceAfter: 3, objectName: `a${o}-up-pt${i}` });
    });
    visual(s);
    route(s, n);
    s.addNotes(notes);
    return s;
}
const VX = 7.25, VW = W - MX - VX; // дясна колона за визуалния елемент
const card = (s, x, y, w, h, o, name, fill, edge) =>
    s.addShape(pres.ShapeType.roundRect, { x, y, w, h, rectRadius: 0.16, fill: { color: fill || SURF }, line: { color: edge || fill || EDGE, width: 1.25 }, objectName: `a${o}-up-${name}` });

// ════════════════════════════════════════════════════════════════════════════
// 1 · Корица
pres.addSection({ title: "Въведение" });
{
    const s = pres.addSlide({ masterName: "Cover", sectionTitle: "Въведение" });
    s.addImage({ path: path.join(ASSETS, "logo.png"), x: MX, y: 0.55, w: 0.6, h: 0.51, objectName: "a00-fade-logo" });
    T(s, "859 СПЕЦИАЛНОСТИ  ·  51 УНИВЕРСИТЕТА", { x: MX, y: 1.55, w: 7, h: 0.35, fontSize: 13, bold: true, color: BRAND, charSpacing: 3, objectName: "a01-fade-eyebrow" });
    T(s, "Какво да уча", { x: MX, y: 2.0, w: 7.6, h: 1.2, fontSize: 72, bold: true, objectName: "a02-up-title1" });
    T(s, "и", { x: MX, y: 3.15, w: 0.8, h: 1.2, fontSize: 72, bold: true, objectName: "a03-up-title2" });
    s.addShape(pres.ShapeType.roundRect, { x: MX + 0.78, y: 3.27, w: 3.4, h: 1.02, rectRadius: 0.12, fill: { color: LIME }, line: { color: LIME, width: 0 }, objectName: "a04-zoom-hl" });
    T(s, "къде?", { x: MX + 0.95, y: 3.15, w: 3.2, h: 1.2, fontSize: 72, bold: true, color: ON_LIME, objectName: "a05-fade-title3" });
    T(s, "Интереси, бал и срокове — на едно място.", { x: MX, y: 4.65, w: 6.6, h: 0.5, fontSize: 22, color: MUTED, objectName: "a06-up-sub" });
    T(s, [
        { text: "Мартин Атанасов  ·  Ивън Минков", options: { bold: true, color: INK } },
        { text: "      uniput.eu", options: { bold: true, color: BRAND } },
    ], { x: MX, y: 6.35, w: 8, h: 0.4, fontSize: 15, objectName: "a12-fade-authors" });

    // Маршрут вдясно: крива с четири спирки
    const ox = 8.25, oy = 1.05, rw = 4.2, rh = 4.9;
    s.addShape(pres.ShapeType.custGeom, {
        x: ox, y: oy, w: rw, h: rh, line: { color: BRAND, width: 4.5 }, fill: { type: "none" },
        points: [
            { x: 0.05, y: 4.75 },
            { x: 1.5, y: 3.0, curve: { type: "cubic", x1: 0.6, y1: 4.25, x2: 0.55, y2: 3.15 } },
            { x: 2.65, y: 2.4, curve: { type: "cubic", x1: 2.3, y1: 2.88, x2: 2.45, y2: 2.95 } },
            { x: 4.05, y: 0.15, curve: { type: "cubic", x1: 2.95, y1: 1.55, x2: 3.5, y2: 0.55 } },
        ],
        objectName: "a07-wipe-route",
    });
    const stops = [[0.05, 4.75, "Интереси", 0.28], [1.5, 3.0, "Бал", 0.28], [2.65, 2.4, "Срокове", 0.28], [4.05, 0.15, "Твоят път", 0.42]];
    stops.forEach(([px, py, label, r], i) => {
        const end = i === stops.length - 1;
        s.addShape(pres.ShapeType.ellipse, { x: ox + px - r / 2, y: oy + py - r / 2, w: r, h: r,
            fill: { color: end ? LIME : BG }, line: { color: end ? LIME : INK, width: 2.75 }, objectName: `a${String(8 + i).padStart(2, "0")}-zoom-stop${i}` });
        T(s, label, end
            ? { x: ox + px - 2.25, y: oy + py - 0.2, w: 1.75, h: 0.4, fontSize: 14, bold: true, align: "right", objectName: `a${String(8 + i).padStart(2, "0")}-fade-lbl${i}` }
            : { x: ox + px + 0.25, y: oy + py - 0.05, w: 1.6, h: 0.4, fontSize: 14, bold: true, color: MUTED, objectName: `a${String(8 + i).padStart(2, "0")}-fade-lbl${i}` });
    });
    route(s, 1);
    s.addNotes(
        "Здравейте! Ние сме Мартин Атанасов и Ивън Минков, а това е УниПът. " +
        "Всеки зрелостник си задава един и същ въпрос: какво да уча и къде? " +
        "УниПът събира на едно място трите неща, които решават този избор: интересите, приемния бал и сроковете.");
}

// 2 · Проблемът
pres.addSection({ title: "Проблем и решение" });
{
    const s = content("ПРОБЛЕМЪТ", "Един избор. Десетки формули.", "Проблем и решение");
    s.addShape(pres.ShapeType.roundRect, { x: MX, y: 3.15, w: 2.85, h: 2.2, rectRadius: 0.18, fill: { color: LIME }, line: { color: LIME, width: 0 }, objectName: "a02-zoom-51box" });
    T(s, "51", { x: MX, y: 3.2, w: 2.85, h: 2.1, fontSize: 130, bold: true, color: ON_LIME, align: "center", valign: "middle", objectName: "a03-fade-51" });
    T(s, "университета —\nвсеки смята бала\nпо свой правилник", { x: MX + 3.15, y: 3.45, w: 3.4, h: 1.6, fontSize: 20, color: MUTED, valign: "middle", paraSpaceAfter: 2, objectName: "a04-up-51txt" });

    const cards = [
        ["ПЛОВДИВСКИ УНИВЕРСИТЕТ", "3×Изпит/ДЗИ(Мат/Инф) + 2×Мат(д) + Инф(д)", 7.55, 2.55, -2.5],
        ["ТРАКИЙСКИ УНИВЕРСИТЕТ · МЕДИЦИНА", "ДЗИ(БЕЛ) + 3×Изпит(Био) + 3×Изпит(Хим)", 7.95, 3.85, 2],
        ["СОФИЙСКИ УНИВЕРСИТЕТ", "3.25×Изпит(Мат) / 2.75×ДЗИ(ИТ) + Мат(д)", 7.45, 5.1, -1.5],
    ];
    cards.forEach(([uni, f, x, y, rot], i) => {
        const n = String(5 + i * 2).padStart(2, "0"), m = String(6 + i * 2).padStart(2, "0");
        s.addShape(pres.ShapeType.roundRect, { x, y, w: 4.95, h: 1.0, rectRadius: 0.14, rotate: rot, fill: { color: SURF }, line: { color: EDGE, width: 1.25 }, objectName: `a${n}-up-card${i}` });
        T(s, [
            { text: uni, options: { fontSize: 11, bold: true, color: BRAND, charSpacing: 1.5, breakLine: true } },
            { text: f, options: { fontSize: 14.5, color: INK, fontFace: MONO } },
        ], { x: x + 0.28, y: y + 0.14, w: 4.45, h: 0.74, rotate: rot, valign: "middle", objectName: `a${m}-fade-cardtxt${i}` });
    });
    route(s, 2);
    s.addNotes(
        "Проблемът: в България има 51 университета с данни за прием и всеки смята бала по свой правилник. " +
        "Тук са три реални формули от нашата база. Ученикът трябва сам да намери правилника, да разбере коефициентите " +
        "и да сметне на ръка. Една сгрешена точка може да промени решението.");
}

// 3 · Решението
{
    const s = content("РЕШЕНИЕТО", "Пътят на ученика", "Проблем и решение");
    const y = 3.55, xs = [MX, MX + 3.95, MX + 7.9];
    s.addShape(pres.ShapeType.line, { x: MX + 0.17, y: y + 0.17, w: 7.9, h: 0, line: { color: BRAND, width: 4.5 }, objectName: "a02-wipe-path" });
    const steps = [["Открий", "по интереси и направления"], ["Сравни", "по точната формула"], ["Планирай", "срокове, любими, оценки"]];
    steps.forEach(([w, d], i) => {
        const last = i === 2, base = 3 + i * 2;
        s.addShape(pres.ShapeType.ellipse, { x: xs[i], y, w: 0.34, h: 0.34, fill: { color: last ? LIME : BG }, line: { color: last ? LIME : INK, width: 3.5 }, objectName: `a${String(base).padStart(2, "0")}-zoom-node${i}` });
        T(s, [
            { text: w, options: { fontSize: 44, bold: true, color: INK, breakLine: true } },
            { text: d, options: { fontSize: 18, color: MUTED } },
        ], { x: xs[i], y: y + 0.6, w: 3.6, h: 1.45, valign: "top", paraSpaceAfter: 6, objectName: `a${String(base + 1).padStart(2, "0")}-up-step${i}` });
    });
    s.addShape(pres.ShapeType.roundRect, { x: MX, y: 5.85, w: 5.6, h: 0.56, rectRadius: 0.28, fill: { color: SURF }, line: { color: EDGE, width: 1 }, objectName: "a09-fade-chip" });
    s.addShape(pres.ShapeType.ellipse, { x: MX + 0.25, y: 6.06, w: 0.14, h: 0.14, fill: { color: LIME }, line: { color: LIME, width: 0 }, objectName: "a10-fade-chipdot" });
    T(s, "Първият резултат — без регистрация", { x: MX + 0.55, y: 5.85, w: 5, h: 0.56, fontSize: 16, bold: true, valign: "middle", objectName: "a10-fade-chiptxt" });
    route(s, 3);
    s.addNotes(
        "Решението следва пътя на ученика в три стъпки. Открий: каталог по направления и кариерен тест по интереси. " +
        "Сравни: балът по точната формула на всяка програма. Планирай: срокове за прием, любими специалности и въведени оценки. " +
        "Важно: първият полезен резултат е без регистрация. Акаунтът само добавя синхронизация и история.");
}

// 4 · Числата
pres.addSection({ title: "Продуктът" });
{
    const s = content("ПРОДУКТЪТ", "Реални данни, не макет", "Продуктът");
    s.addShape(pres.ShapeType.roundRect, { x: MX, y: 2.95, w: 5.9, h: 3.25, rectRadius: 0.2, fill: { color: BRAND }, line: { color: BRAND, width: 0 }, objectName: "a02-zoom-hero" });
    T(s, "859", { x: MX + 0.4, y: 3.05, w: 5.3, h: 2.2, fontSize: 150, bold: true, color: BG, objectName: "a03-fade-859" });
    T(s, "специалности", { x: MX + 0.45, y: 5.3, w: 5, h: 0.6, fontSize: 24, bold: true, color: BG, objectName: "a04-fade-859lbl" });
    const stats = [["51", "университета"], ["17", "града"], ["1269", "програми с формула"]];
    stats.forEach(([n, l], i) => {
        const y = 2.95 + i * 1.12, o = String(5 + i).padStart(2, "0");
        T(s, [
            { text: n, options: { fontSize: 46, bold: true, color: i === 2 ? LIME : INK } },
            { text: "   " + l, options: { fontSize: 18, color: MUTED } },
        ], { x: 7.35, y, w: 5.1, h: 0.95, valign: "middle", objectName: `a${o}-up-stat${i}` });
    });
    T(s, "Прием 2026/2027  ·  сверено с базата преди всяко издание", { x: MX, y: 6.3, w: 8, h: 0.32, fontSize: 12, color: MUTED, objectName: "a09-fade-src" });
    route(s, 4);
    s.addNotes(
        "Това не е макет — това са реални данни за прием 2026/2027: 859 специалности в 51 университета и 17 града, " +
        "общо 1269 програми, всяка със собствена формула за бал. Към тях: 68 общежития и кариерен каталог с 910 специалности и 1002 професии. " +
        "Числата се сверяват автоматично с базата преди всяко издание.");
}

// 5 · Картата на сайта
pres.addSection({ title: "Страниците" });
{
    const s = content("КАКВО ИМА В САЙТА", "Осем инструмента, един път", "Страниците");
    const tiles = [
        ["Каталог", "/universities"], ["Калкулатор", "/calculator"], ["Кариерен тест", "/career-advisor"], ["ДЗИ Стратег", "/dzi-strateg"],
        ["Прием след 7. клас", "/priem-7-klas"], ["Календар", "/calendar"], ["Общежития", "/dormitories"], ["Моят профил", "/profile"],
    ];
    const tw = 2.68, th = 1.5, gap = (W - 2 * MX - 4 * tw) / 3;
    tiles.forEach(([name, url], i) => {
        const x = MX + (i % 4) * (tw + gap), y = 3.0 + Math.floor(i / 4) * (th + 0.3), o = o2(2 + i);
        s.addShape(pres.ShapeType.roundRect, { x, y, w: tw, h: th, rectRadius: 0.16, fill: { color: i === 1 ? LIME : SURF }, line: { color: i === 1 ? LIME : EDGE, width: 1.25 }, objectName: `a${o}-zoom-tile${i}` });
        T(s, [
            { text: o2(i + 1), options: { fontSize: 12, bold: true, color: i === 1 ? ON_LIME : BRAND, charSpacing: 2, breakLine: true } },
            { text: name, options: { fontSize: 19, bold: true, color: i === 1 ? ON_LIME : INK, breakLine: true } },
            { text: url, options: { fontSize: 12, color: i === 1 ? ON_LIME : MUTED, fontFace: MONO } },
        ], { x: x + 0.25, y: y + 0.15, w: tw - 0.4, h: th - 0.3, valign: "middle", paraSpaceAfter: 4, objectName: `a${o}-fade-tilet${i}` });
    });
    route(s, 5);
    s.addNotes(
        "Сайтът има осем основни инструмента — всеки отговаря на конкретен въпрос на ученика. " +
        "Ще минем бързо през всеки, а после ще ги покажем на живо.");
}

// 6 · Каталог и търсене
page(6, "КАТАЛОГ", "Намери специалността си", "/universities  ·  /specialnosti", [
    ["Търсене, което прощава", "правописни грешки и друг ред на думите"],
    ["Филтри в базата", "град, направление, степен"],
    ["Страница за всяка специалност", "всички университети, които я предлагат"],
], (s) => {
    card(s, VX, 3.15, VW, 0.85, "06", "search", SURF2, BRAND);
    T(s, "музикална педагогика", { x: VX + 0.35, y: 3.15, w: VW - 0.7, h: 0.85, fontSize: 20, valign: "middle", objectName: "a07-fade-q" });
    s.addShape(pres.ShapeType.line, { x: VX + 0.6, y: 4.1, w: 0, h: 0.6, line: { color: EDGE, width: 2, dashType: "dash", endArrowType: "triangle" }, objectName: "a08-wipe-qar" });
    card(s, VX, 4.85, VW, 1.3, "09", "hit", LIME);
    T(s, [
        { text: "СХОДНА СПЕЦИАЛНОСТ", options: { fontSize: 11, bold: true, color: ON_LIME, charSpacing: 2, breakLine: true } },
        { text: "Педагогика на обучението по музика", options: { fontSize: 20, bold: true, color: ON_LIME } },
    ], { x: VX + 0.35, y: 4.85, w: VW - 0.6, h: 1.3, valign: "middle", paraSpaceAfter: 4, objectName: "a10-fade-hitt" });
}, "Каталогът е входът. Търсенето прощава правописни грешки и намира сходни специалности, дори думите да са в друг ред — " +
   "„музикална педагогика“ намира „Педагогика на обучението по музика“. Филтрите по град, направление и степен работят в базата, " +
   "а всяка специалност има собствена страница с всички университети, които я предлагат.");

// 7 · Балът
{
    const s = content("КАЛКУЛАТОР", "Бал по точната формула", "Страниците");
    T(s, "Информатика  ·  Пловдивски университет", { x: MX, y: 2.75, w: 7, h: 0.4, fontSize: 16, bold: true, color: MUTED, objectName: "a02-fade-prog" });
    const rows = [["×3", "Изпит или ДЗИ", "5.50"], ["×2", "Математика, диплома", "5.75"], ["×1", "Информатика / ИТ", "6.00"]];
    rows.forEach(([k, l, g], i) => {
        const y = 3.35 + i * 0.98, o = String(3 + i).padStart(2, "0");
        s.addShape(pres.ShapeType.roundRect, { x: MX, y, w: 6.9, h: 0.8, rectRadius: 0.14, fill: { color: SURF }, line: { color: EDGE, width: 1 }, objectName: `a${o}-up-row${i}` });
        T(s, [
            { text: k + "   ", options: { fontSize: 26, bold: true, color: BRAND } },
            { text: l, options: { fontSize: 18, color: INK } },
        ], { x: MX + 0.3, y, w: 4.6, h: 0.8, valign: "middle", objectName: `a${o}-up-rowtxt${i}` });
        T(s, g, { x: MX + 5.35, y, w: 1.3, h: 0.8, fontSize: 24, bold: true, align: "right", valign: "middle", objectName: `a${o}-up-rowg${i}` });
    });
    s.addShape(pres.ShapeType.roundRect, { x: 8.45, y: 3.35, w: 3.98, h: 2.76, rectRadius: 0.22, fill: { color: LIME }, line: { color: LIME, width: 0 }, objectName: "a06-zoom-score" });
    T(s, [
        { text: "ТВОЯТ БАЛ", options: { fontSize: 13, bold: true, color: ON_LIME, charSpacing: 3, breakLine: true } },
        { text: "34.00", options: { fontSize: 80, bold: true, color: ON_LIME, breakLine: true } },
        { text: "от 36", options: { fontSize: 20, bold: true, color: ON_LIME } },
    ], { x: 8.8, y: 3.5, w: 3.4, h: 2.45, valign: "middle", objectName: "a07-fade-scoretxt" });
    T(s, "Минимален бал 2025: 18.00 — ориентир, не гаранция", { x: 8.45, y: 6.25, w: 4.2, h: 0.32, fontSize: 12, color: MUTED, objectName: "a08-fade-hist" });
    T(s, "Конвертор ДЗИ точки → оценка  ·  споделяне с линк", { x: MX, y: 6.25, w: 6.9, h: 0.32, fontSize: 12, color: MUTED, objectName: "a09-fade-extra" });
    route(s, 7);
    s.addNotes(
        "Ето как работи калкулаторът по реалната формула на Информатика в Пловдивския университет. " +
        "Всяко събираемо има свой коефициент: три пъти най-високата от изпит или ДЗИ, два пъти математика от дипломата и веднъж информатика. " +
        "С оценки 5.50, 5.75 и 6.00 балът е 34.00 от 36. Показваме и минималния бал от миналата година — като ориентир, не като гаранция.");
}

// 8 · Кариерен тест
page(8, "КАРИЕРЕН ТЕСТ", "Открий какво ти пасва", "/career-advisor", [
    ["30, 60 или 90 въпроса", "кратка или по-точна версия"],
    ["Профил в шест измерения", "професии и специалности по съвпадение"],
    ["Сподели профила", "като картинка или линк"],
], (s) => {
    card(s, VX, 3.15, VW, 1.45, "06", "q");
    T(s, "ВЪПРОС 12 ОТ 30", { x: VX + 0.35, y: 3.33, w: 3, h: 0.3, fontSize: 11, bold: true, color: MUTED, charSpacing: 2, objectName: "a07-fade-qn" });
    s.addShape(pres.ShapeType.line, { x: VX + 0.35, y: 3.82, w: VW - 0.7, h: 0, line: { color: EDGE, width: 3 }, objectName: "a07-fade-track" });
    s.addShape(pres.ShapeType.line, { x: VX + 0.35, y: 3.82, w: (VW - 0.7) * 0.4, h: 0, line: { color: BRAND, width: 3 }, objectName: "a08-wipe-prog" });
    T(s, "Обичам да разбирам как работят нещата", { x: VX + 0.35, y: 3.98, w: VW - 0.7, h: 0.45, fontSize: 17, bold: true, objectName: "a08-fade-qt" });
    card(s, VX, 4.85, VW, 1.35, "09", "type", LIME);
    T(s, [
        { text: "ТВОЯТ ТИП", options: { fontSize: 11, bold: true, color: ON_LIME, charSpacing: 2, breakLine: true } },
        { text: "Изследовател (I)", options: { fontSize: 28, bold: true, color: ON_LIME, breakLine: true } },
        { text: "→ изчисли бал за тези специалности", options: { fontSize: 14, color: ON_LIME } },
    ], { x: VX + 0.35, y: 4.85, w: VW - 0.6, h: 1.35, valign: "middle", paraSpaceAfter: 2, objectName: "a10-fade-typet" });
}, "Кариерният тест е за ученика, който още не знае какво иска. Има три версии — 30, 60 и 90 въпроса. " +
   "Резултатът е профил в шест измерения по модела RIASEC, а от него — професии и специалности, подредени по съвпадение. " +
   "Профилът се споделя като картинка или линк и води директно към калкулатора.");

// 9 · ДЗИ Стратег
page(9, "ДЗИ СТРАТЕГ", "Кой втори ДЗИ да избереш", "/dzi-strateg", [
    ["БЕЛ е задължителен", "вторият изпит е твой избор"],
    ["По официалните формули", "колко специалности отваря всеки предмет"],
    ["Решение преди изпита", "а не след резултатите"],
], (s) => {
    const y = 3.2;
    card(s, VX, y, 2.15, 1.2, "06", "bel");
    T(s, "БЕЛ", { x: VX, y, w: 2.15, h: 1.2, fontSize: 30, bold: true, align: "center", valign: "middle", objectName: "a06-up-belt" });
    T(s, "+", { x: VX + 2.15, y, w: 0.9, h: 1.2, fontSize: 40, bold: true, color: MUTED, align: "center", valign: "middle", objectName: "a07-fade-plus" });
    s.addShape(pres.ShapeType.roundRect, { x: VX + 3.05, y, w: 2.15, h: 1.2, rectRadius: 0.16, fill: { color: LIME }, line: { color: LIME, width: 0 }, objectName: "a08-zoom-q" });
    T(s, "?", { x: VX + 3.05, y, w: 2.15, h: 1.2, fontSize: 44, bold: true, color: ON_LIME, align: "center", valign: "middle", objectName: "a08-zoom-qt" });
    const subj = ["Математика", "Биология", "Химия", "Английски", "История", "География"];
    subj.forEach((t, i) => {
        const cw = 1.6, x = VX + (i % 3) * (cw + 0.21), yy = 4.8 + Math.floor(i / 3) * 0.7, o = o2(9 + Math.floor(i / 3));
        s.addShape(pres.ShapeType.roundRect, { x, y: yy, w: cw, h: 0.5, rectRadius: 0.25, fill: { color: BG }, line: { color: EDGE, width: 1 }, objectName: `a${o}-up-sj${i}` });
        T(s, t, { x, y: yy, w: cw, h: 0.5, fontSize: 13, bold: true, color: MUTED, align: "center", valign: "middle", objectName: `a${o}-up-sjt${i}` });
    });
}, "ДЗИ Стратег отговаря на въпрос, който ученикът решава още в 11. клас: кой втори зрелостен изпит да избере. " +
   "Българският е задължителен, а вторият предмет определя колко специалности ще можеш да караш. " +
   "Подредбата е по официалните формули за балообразуване от нашата база.");

// 10 · Прием след 7. клас
page(10, "ПРИЕМ СЛЕД 7. КЛАС", "Виж в кои гимназии влизаш", "/priem-7-klas", [
    ["Бал за всяка паралелка", "по формулата на РУО — НВО и свидетелство"],
    ["Минимални балове", "от последните 4 кампании"],
    ["Помощник за желанията", "къде е сигурно, възможно и риск"],
], (s) => {
    ["София", "Варна", "Русе", "Бургас"].forEach((r, i) => {
        const cw = 1.2, x = VX + i * (cw + 0.143);
        s.addShape(pres.ShapeType.roundRect, { x, y: 3.2, w: cw, h: 0.52, rectRadius: 0.26, fill: { color: i === 0 ? INK : BG }, line: { color: i === 0 ? INK : EDGE, width: 1 }, objectName: `a06-up-rg${i}` });
        T(s, r, { x, y: 3.2, w: cw, h: 0.52, fontSize: 13, bold: true, color: i === 0 ? BG : MUTED, align: "center", valign: "middle", objectName: `a06-up-rgt${i}` });
    });
    const lv = [["Сигурно", C.accent5, BG], ["Възможно", BRAND, BG], ["Риск", SURF, INK]];
    lv.forEach(([t, fill, ink], i) => {
        const y = 4.05 + i * 0.75, o = o2(7 + i);
        s.addShape(pres.ShapeType.roundRect, { x: VX, y, w: VW, h: 0.6, rectRadius: 0.14, fill: { color: fill }, line: { color: i === 2 ? EDGE : fill, width: 1 }, objectName: `a${o}-up-lv${i}` });
        T(s, t, { x: VX + 0.35, y, w: 3, h: 0.6, fontSize: 18, bold: true, color: ink, valign: "middle", objectName: `a${o}-up-lvt${i}` });
        T(s, ["1. желание", "2. желание", "3. желание"][i], { x: VX + VW - 2.35, y, w: 2.0, h: 0.6, fontSize: 13, color: ink, align: "right", valign: "middle", objectName: `a${o}-up-lvn${i}` });
    });
}, "Разширихме и към по-малките: прием след 7. клас. За София, Варна, Русе и Бургас ученикът вижда бала си за всяка паралелка " +
   "по формулата на РУО, минималните балове от последните четири кампании и помощник, който подсказва къде е сигурно, къде е възможно и къде е риск.");

// 11 · Календар
page(11, "КАЛЕНДАР", "Не изпускай нито една дата", "/calendar", [
    ["Всички дати за прием", "по университети и градове"],
    ["Напомняне по имейл", "7 дни и 1 ден преди всяка дата"],
    ["Потвърждение и отписване", "с един клик, без спам"],
], (s) => {
    const stops = ["Кандидатстване", "Приемен изпит", "Класиране", "Записване"];
    s.addShape(pres.ShapeType.line, { x: VX + 0.15, y: 3.35, w: 0, h: 2.25, line: { color: BRAND, width: 3 }, objectName: "a06-wipe-tl" });
    stops.forEach((t, i) => {
        const y = 3.2 + i * 0.75, o = o2(7 + i), last = i === stops.length - 1;
        s.addShape(pres.ShapeType.ellipse, { x: VX, y, w: 0.3, h: 0.3, fill: { color: last ? LIME : BG }, line: { color: last ? LIME : INK, width: 2.5 }, objectName: `a${o}-zoom-tn${i}` });
        T(s, t, { x: VX + 0.55, y: y - 0.06, w: 2.4, h: 0.42, fontSize: 17, bold: true, valign: "middle", objectName: `a${o}-fade-tt${i}` });
    });
    s.addShape(pres.ShapeType.roundRect, { x: VX + 2.95, y: 3.55, w: VW - 2.95, h: 1.9, rectRadius: 0.18, fill: { color: LIME }, line: { color: LIME, width: 0 }, objectName: "a11-zoom-mail" });
    T(s, [
        { text: "ИМЕЙЛ", options: { fontSize: 11, bold: true, color: ON_LIME, charSpacing: 2, breakLine: true } },
        { text: "След 7 дни:", options: { fontSize: 16, color: ON_LIME, breakLine: true } },
        { text: "Класиране", options: { fontSize: 24, bold: true, color: ON_LIME } },
    ], { x: VX + 3.2, y: 3.55, w: VW - 3.35, h: 1.9, valign: "middle", paraSpaceAfter: 3, objectName: "a12-fade-mailt" });
}, "Календарът събира датите за прием по университети — кандидатстване, приемни изпити, класирания и записване. " +
   "Ученикът може да се абонира за един университет или за всички и получава имейл 7 дни и 1 ден преди всяка дата. " +
   "Абонаментът се потвърждава с линк, а отписването е с един клик.");

// 12 · Общежития
page(12, "ОБЩЕЖИТИЯ", "Къде ще живееш", "/dormitories", [
    ["68 общежития", "в университетските градове"],
    ["Филтър по университет", "и колко е пътят до него"],
    ["Калкулатор „Оцеляване“", "наем, сметки и депозит в евро"],
], (s) => {
    s.addShape(pres.ShapeType.roundRect, { x: VX, y: 3.15, w: 2.4, h: 1.45, rectRadius: 0.18, fill: { color: BRAND }, line: { color: BRAND, width: 0 }, objectName: "a06-zoom-n68" });
    T(s, "68", { x: VX, y: 3.15, w: 2.4, h: 1.45, fontSize: 64, bold: true, color: BG, align: "center", valign: "middle", objectName: "a07-fade-n68t" });
    T(s, "общежития\nс цени и разстояние", { x: VX + 2.7, y: 3.15, w: VW - 2.7, h: 1.45, fontSize: 17, color: MUTED, valign: "middle", objectName: "a07-fade-n68l" });
    card(s, VX, 4.8, VW, 1.45, "08", "calc");
    T(s, "КАЛКУЛАТОР „ОЦЕЛЯВАНЕ“", { x: VX + 0.35, y: 4.93, w: 4, h: 0.3, fontSize: 11, bold: true, color: BRAND, charSpacing: 2, objectName: "a09-fade-calch" });
    T(s, [
        { text: "Наем", options: { color: INK } }, { text: " + ", options: { color: MUTED } },
        { text: "сметки", options: { color: INK } }, { text: " + ", options: { color: MUTED } },
        { text: "депозит", options: { color: INK } }, { text: " = ", options: { color: MUTED } },
        { text: "бюджет", options: { color: LIME } },
    ], { x: VX + 0.35, y: 5.35, w: VW - 0.6, h: 0.6, fontSize: 16, bold: true, valign: "middle", objectName: "a10-fade-calceq" });
}, "Изборът на град носи и въпроса къде ще живееш. Имаме 68 общежития с цени и разстояние до университета, " +
   "филтър по университет и калкулатор „Оцеляване“, който събира наем, сметки и депозит в евро.");

// 13 · Моят профил
page(13, "МОЯТ ПРОФИЛ", "Всичко твое — на едно място", "/favorites  ·  /my-grades  ·  /profile", [
    ["Без акаунт", "любимите се пазят на устройството"],
    ["С акаунт", "синхрон, прогрес и наближаващи срокове"],
    ["Роли", "ученик и администратор за сигналите"],
], (s) => {
    const items = [["Любими", "сравнение една до друга"], ["Моите оценки", "въвеждаш ги веднъж"], ["Прогрес", "следваща стъпка и срокове"]];
    items.forEach(([t, d], i) => {
        const y = 3.15 + i * 1.05, o = o2(6 + i * 2), last = i === 2;
        card(s, VX, y, VW, 0.88, o, "pc" + i, last ? LIME : SURF);
        T(s, [
            { text: t + "   ", options: { fontSize: 19, bold: true, color: last ? ON_LIME : INK } },
            { text: d, options: { fontSize: 14, color: last ? ON_LIME : MUTED } },
        ], { x: VX + 0.35, y, w: VW - 0.6, h: 0.88, valign: "middle", objectName: `a${o2(7 + i * 2)}-fade-pct${i}` });
    });
}, "Последната част е личното пространство. Без акаунт любимите се пазят на устройството. С акаунт се синхронизират, " +
   "оценките се въвеждат веднъж и калкулаторът ги зарежда сам, а профилът показва прогреса и наближаващите срокове. " +
   "Има и роли: администраторът преглежда сигналите за грешни данни, изпратени със скрийншот.");

// 14 · Архитектурата
pres.addSection({ title: "Как е направено" });
{
    const s = content("АРХИТЕКТУРА", "Разпределена система", "Как е направено");
    const box = (x, y, w, h, title, sub, o, fill) => {
        s.addShape(pres.ShapeType.roundRect, { x, y, w, h, rectRadius: 0.16, fill: { color: fill || SURF }, line: { color: fill || EDGE, width: 1.25 }, objectName: `a${o}-up-box-${title}` });
        T(s, [
            { text: title, options: { fontSize: 20, bold: true, color: fill === BRAND ? BG : fill === LIME ? ON_LIME : INK, breakLine: !!sub } },
            ...(sub ? [{ text: sub, options: { fontSize: 13.5, color: fill === BRAND ? BG : MUTED } }] : []),
        ], { x: x + 0.3, y, w: w - 0.5, h, valign: "middle", paraSpaceAfter: 2, objectName: `a${o}-up-boxt-${title}` });
    };
    const arrow = (x, y, w, h, o) => s.addShape(pres.ShapeType.line, { x, y, w, h, line: { color: EDGE, width: 2, dashType: "dash", endArrowType: "triangle" }, objectName: `a${o}-wipe-ar${o}` });
    box(MX, 3.2, 2.9, 1.25, "Браузър", "React 19 · Vite", "02");
    arrow(MX + 2.95, 3.82, 1.05, 0, "03");
    box(MX + 4.05, 3.2, 3.1, 1.25, "Supabase", "API · Auth · Storage", "04");
    arrow(MX + 7.2, 3.82, 1.05, 0, "05");
    box(MX + 8.3, 3.2, 3.2, 1.25, "PostgreSQL", "RLS · 20 миграции", "06", BRAND);
    arrow(MX + 5.6, 4.5, 0, 0.75, "07");
    box(MX + 4.05, 5.3, 3.1, 0.85, "Edge Functions", null, "08");
    arrow(MX + 7.2, 5.72, 1.05, 0, "09");
    box(MX + 8.3, 5.3, 3.2, 0.85, "Имейл · Resend", null, "10", LIME);
    T(s, "Филтри и страници —\nв базата, не в браузъра", { x: MX, y: 5.35, w: 3.9, h: 0.75, fontSize: 14, color: MUTED, objectName: "a11-fade-note" });
    route(s, 14);
    s.addNotes(
        "Архитектурата е разпределена. Браузърът е React приложение, хоствано на Netlify. Данните идват през Supabase — API, вход и съхранение на файлове — " +
        "от PostgreSQL с политики за достъп на ниво ред и 20 версионирани миграции. Edge Functions изпращат имейл напомняния. " +
        "Филтрирането и страниците стават в базата, а не в браузъра — каталогът не тегли всички 1300 програми.");
}

// 15 · Алгоритмите
{
    const s = content("АЛГОРИТМИ", "Две проверими ядра", "Как е направено");
    T(s, [
        { text: "Σ ", options: { color: INK } },
        { text: "коеф.", options: { color: BRAND } },
        { text: " × ", options: { color: INK } },
        { text: "оценка", options: { color: BRAND } },
    ], { x: MX, y: 3.05, w: 6.2, h: 0.95, fontSize: 48, bold: true, objectName: "a02-up-eq" });
    T(s, "Най-добрата валидна оценка за всяко събираемо, умножена и сумирана.", { x: MX, y: 4.1, w: 5.4, h: 0.85, fontSize: 18, color: MUTED, objectName: "a03-up-eqtxt" });

    // RIASEC шестоъгълник
    const cx = 9.85, cy = 4.05, R = 1.45;
    const V = [0, 1, 2, 3, 4, 5].map((i) => {
        const a = (-90 + 60 * i) * Math.PI / 180;
        return [cx + R * Math.cos(a), cy + R * Math.sin(a)];
    });
    const minX = cx - R, minY = cy - R;
    const hexPts = V.map(([x, y]) => ({ x: x - minX, y: y - minY }));
    hexPts.push({ close: true });
    s.addShape(pres.ShapeType.custGeom, { x: minX, y: minY, w: 2 * R, h: 2 * R, points: hexPts, fill: { color: SURF2 }, line: { color: EDGE, width: 1.5 }, objectName: "a04-zoom-hex" });
    // профил (пример): по-силни I и A
    const prof = [0.55, 0.9, 0.82, 0.48, 0.38, 0.6].map((k, i) => {
        const a = (-90 + 60 * i) * Math.PI / 180;
        return { x: cx + R * k * Math.cos(a) - minX, y: cy + R * k * Math.sin(a) - minY };
    });
    prof.push({ close: true });
    s.addShape(pres.ShapeType.custGeom, { x: minX, y: minY, w: 2 * R, h: 2 * R, points: prof, fill: { color: BRAND, transparency: 55 }, line: { color: BRAND, width: 3 }, objectName: "a05-zoom-prof" });
    "RIASEC".split("").forEach((ch, i) => {
        const [px, py] = V[i], r = 0.46;
        const o = String(6 + i).padStart(2, "0");
        s.addShape(pres.ShapeType.ellipse, { x: px - r / 2, y: py - r / 2, w: r, h: r, fill: { color: BG }, line: { color: INK, width: 2 }, objectName: `a${o}-zoom-v${i}` });
        T(s, ch, { x: px - r / 2, y: py - r / 2, w: r, h: r, fontSize: 15, bold: true, align: "center", valign: "middle", objectName: `a${o}-zoom-vt${i}` });
    });
    T(s, "RIASEC профил  ·  30 / 60 / 90 въпроса", { x: 7.55, y: 5.85, w: 4.6, h: 0.4, fontSize: 15, bold: true, color: MUTED, align: "center", objectName: "a11-fade-hexlbl" });

    s.addShape(pres.ShapeType.roundRect, { x: MX, y: 5.45, w: 5.6, h: 0.75, rectRadius: 0.16, fill: { color: LIME }, line: { color: LIME, width: 0 }, objectName: "a12-up-ai" });
    T(s, "Без генеративен AI в решенията", { x: MX + 0.3, y: 5.45, w: 5.1, h: 0.75, fontSize: 18, bold: true, color: ON_LIME, valign: "middle", objectName: "a12-up-aitxt" });
    route(s, 15);
    s.addNotes(
        "Имаме две ядра, които могат да се проверят. Първото е балът: за всяко събираемо системата избира най-добрата валидна оценка, умножава я по коефициента и сумира. " +
        "Второто е кариерният тест по модела RIASEC на Холанд — 30, 60 или 90 въпроса дават профил в шест измерения, а подреждането на професии и специалности е детерминирано. " +
        "Не използваме генеративен AI за решенията — всеки резултат може да се обясни и повтори.");
}

// 16 · Качеството
{
    const s = content("КАЧЕСТВО", "Доказателства, не обещания", "Как е направено");
    T(s, "155", { x: MX, y: 2.85, w: 5.2, h: 2.1, fontSize: 150, bold: true, color: BRAND, objectName: "a02-up-155" });
    T(s, "автоматизирани теста", { x: MX + 0.08, y: 4.95, w: 5, h: 0.5, fontSize: 24, bold: true, objectName: "a03-up-155lbl" });
    T(s, "31 тест файла  ·  20 SQL миграции", { x: MX + 0.08, y: 5.5, w: 5.5, h: 0.4, fontSize: 16, color: MUTED, objectName: "a04-fade-mini" });

    const px = 7.55, steps = ["npm audit", "ESLint", "Vitest", "Production build", "Playwright E2E"];
    T(s, "ПРИ ВСЕКИ PUSH", { x: px, y: 2.85, w: 4, h: 0.32, fontSize: 12, bold: true, color: MUTED, charSpacing: 3, objectName: "a05-fade-pipeh" });
    s.addShape(pres.ShapeType.line, { x: px + 0.15, y: 3.55, w: 0, h: 2.55, line: { color: BRAND, width: 3 }, objectName: "a06-wipe-pipe" });
    steps.forEach((st, i) => {
        const y = 3.4 + i * 0.64, last = i === steps.length - 1, o = String(7 + i).padStart(2, "0");
        s.addShape(pres.ShapeType.ellipse, { x: px, y, w: 0.3, h: 0.3, fill: { color: last ? LIME : BG }, line: { color: last ? LIME : INK, width: 2.5 }, objectName: `a${o}-zoom-pn${i}` });
        T(s, st, { x: px + 0.55, y: y - 0.06, w: 4, h: 0.42, fontSize: 20, bold: true, valign: "middle", objectName: `a${o}-fade-pt${i}` });
    });
    route(s, 16);
    s.addNotes(
        "Качеството не обещаваме — показваме го. Проектът има 155 автоматизирани теста в 31 файла и 20 версионирани SQL миграции. " +
        "При всеки push GitHub Actions пуска пет проверки: уязвими зависимости, ESLint, тестовете с Vitest, production build и Playwright тестове в истински браузър. " +
        "Отделно скриптове сверяват формулите и публичните числа с базата.");
}

// 17 · Дизайнът
pres.addSection({ title: "Финал" });
{
    const s = content("ДИЗАЙН", "Една система, две теми", "Финал");
    const mock = (x, dark, o) => {
        const bg = dark ? "0F1D32" : "FFFFFF", ink = dark ? "F8FBFF" : "152B29", brand = dark ? "78A7FF" : "1756D9", onb = dark ? "101A30" : "FFFFFF", edge = dark ? "55759E" : "6F847B", ok = dark ? "86E0AC" : "17633D";
        s.addShape(pres.ShapeType.roundRect, { x, y: 2.95, w: 5.4, h: 3.2, rectRadius: 0.22, fill: { color: bg }, line: { color: edge, width: 1.25 }, objectName: `a${o}-up-mock${dark ? "d" : "l"}` });
        s.addShape(pres.ShapeType.roundRect, { x: x + 0.4, y: 3.35, w: 4.6, h: 0.7, rectRadius: 0.12, fill: { color: brand }, line: { color: brand, width: 0 }, objectName: `a${o}-up-btn${dark ? "d" : "l"}` });
        T(s, "Изчисли моя бал →", { x: x + 0.4, y: 3.35, w: 4.6, h: 0.7, fontSize: 18, bold: true, color: onb, align: "center", valign: "middle", objectName: `a${o}-up-btnt${dark ? "d" : "l"}` });
        ["Информатика", "Медицина", "Право"].forEach((c, k) => {
            const cx2 = x + 0.4 + [0, 1.75, 3.2][k], cw = [1.6, 1.3, 0.95][k];
            s.addShape(pres.ShapeType.roundRect, { x: cx2, y: 4.3, w: cw, h: 0.5, rectRadius: 0.25, fill: { color: k === 0 ? ink : bg }, line: { color: k === 0 ? ink : edge, width: 1 }, objectName: `a${o}-up-chip${k}${dark ? "d" : "l"}` });
            T(s, c, { x: cx2, y: 4.3, w: cw, h: 0.5, fontSize: 13, bold: true, color: k === 0 ? bg : ink, align: "center", valign: "middle", objectName: `a${o}-up-chipt${k}${dark ? "d" : "l"}` });
        });
        T(s, "▲  Над средното с 4.2 точки", { x: x + 0.4, y: 5.1, w: 4.6, h: 0.5, fontSize: 16, bold: true, color: ok, objectName: `a${o}-up-ok${dark ? "d" : "l"}` });
    };
    mock(MX, true, "02");
    mock(MX + 5.95, false, "03");
    T(s, "Контраст над 4.5:1  ·  клавиатурен фокус  ·  намалено движение", { x: MX, y: 6.25, w: 11.5, h: 0.35, fontSize: 13, color: MUTED, objectName: "a04-fade-a11y" });
    route(s, 17);
    s.addNotes(
        "Дизайнът е една система с две теми — тъмна и светла. Всички цветове са токени: една промяна важи за целия сайт. " +
        "Контрастът на текста е над 4.5:1 и в двете теми, фокусът от клавиатурата се вижда, а движението се намалява, ако потребителят го е поискал.");
}

// 18 · Демонстрация
{
    const s = pres.addSlide({ masterName: "Cover", sectionTitle: "Финал" });
    s.addImage({ path: path.join(ASSETS, "logo.png"), x: MX, y: 0.55, w: 0.6, h: 0.51, objectName: "a00-fade-logo" });
    T(s, "ДЕМОНСТРАЦИЯ", { x: MX, y: 1.55, w: 6, h: 0.35, fontSize: 13, bold: true, color: BRAND, charSpacing: 3, objectName: "a01-fade-eyebrow" });
    T(s, "uniput.eu", { x: MX, y: 1.95, w: 7.4, h: 1.55, fontSize: 96, bold: true, objectName: "a02-up-url" });
    const items = ["Търсене на специалност", "Калкулатор за бал", "Кариерен тест", "Любими и роли"];
    s.addShape(pres.ShapeType.line, { x: MX + 0.15, y: 4.05, w: 0, h: 1.95, line: { color: BRAND, width: 3 }, objectName: "a03-wipe-list" });
    items.forEach((it, i) => {
        const y = 3.9 + i * 0.62, last = i === items.length - 1, o = String(4 + i).padStart(2, "0");
        s.addShape(pres.ShapeType.ellipse, { x: MX, y, w: 0.3, h: 0.3, fill: { color: last ? LIME : BG }, line: { color: last ? LIME : INK, width: 2.5 }, objectName: `a${o}-zoom-dn${i}` });
        T(s, it, { x: MX + 0.6, y: y - 0.07, w: 5, h: 0.44, fontSize: 20, bold: true, valign: "middle", objectName: `a${o}-fade-dt${i}` });
    });
    // QR към сайта — лаймова плочка, полето около кода е самата плочка
    const qx = 9.05, qy = 1.0, qs = 3.38, pad = 0.32;
    s.addShape(pres.ShapeType.roundRect, { x: qx, y: qy, w: qs, h: qs, rectRadius: 0.24, fill: { color: LIME }, line: { color: LIME, width: 0 }, objectName: "a08-zoom-qrtile" });
    s.addImage({ path: path.join(ASSETS, "qr-uniput.png"), x: qx + pad, y: qy + pad, w: qs - 2 * pad, h: qs - 2 * pad, altText: "QR код към uniput.eu", objectName: "a09-fade-qr" });
    T(s, "Сканирай и пробвай", { x: qx, y: qy + qs + 0.15, w: qs, h: 0.4, fontSize: 16, bold: true, color: MUTED, align: "center", objectName: "a10-fade-qrlbl" });
    s.addShape(pres.ShapeType.roundRect, { x: qx, y: 5.2, w: qs, h: 0.9, rectRadius: 0.45, fill: { color: SURF }, line: { color: EDGE, width: 1.25 }, objectName: "a11-zoom-live" });
    T(s, "Сега — на живо", { x: qx, y: 5.2, w: qs, h: 0.9, fontSize: 24, bold: true, color: INK, align: "center", valign: "middle", objectName: "a12-fade-livet" });
    T(s, "Мартин Атанасов  ·  Ивън Минков", { x: MX, y: 6.35, w: 7, h: 0.4, fontSize: 15, bold: true, color: MUTED, objectName: "a13-fade-authors" });
    route(s, 18);
    s.addNotes(
        "Сега ще покажем продукта на живо на uniput.eu: търсене на специалност, калкулатора за бал, кариерния тест и накрая любими, оценки и ролите на потребителите. " +
        "QR кодът води към сайта — можете да го пробвате и вие, докато показваме. Благодарим ви!");
}

(async () => {
    await pres.writeFile({ fileName: OUT });
    await applyTheme(OUT, THEME);
    console.log("written", OUT);
})();
