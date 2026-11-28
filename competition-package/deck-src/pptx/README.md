# PowerPoint презентацията

`UniPut_Presentation.pptx` се генерира от тази папка:

```bash
cd competition-package/deck-src/pptx
npm install --no-save pptxgenjs@3.12.0
python qr.py                                                # QR кода към uniput.eu (нужен е pip install qrcode)
PPTX_SKILL=<папка със scripts/apply_theme.js> node deck.cjs   # слайдовете, цветовете на сайта
python animate.py ../../UniPut_Presentation.pptx            # Morph преходи и анимации
```

- `deck.cjs` — 18 слайда (въведение, 9 слайда за страниците на сайта, как е направено, демо с QR код); обектите с име `aNN-ефект-…` се анимират по ред NN,
  а `!!…` (маршрутът долу) се свързват между слайдовете от Morph.
- `animate.py` — добавя анимациите (pptxgenjs не ги пише). Morph работи в PowerPoint 2019/365;
  по-старите версии показват плавно избледняване.
- Имената на шаблоните трябва да са на латиница — иначе PowerPoint отказва файла.
- Шрифт: Segoe UI (има го на всеки Windows).
