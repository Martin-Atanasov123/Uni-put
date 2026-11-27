# python build_deck.py — събира UniPut_Presentation.html от deck-src/deck.template.html.
# Шрифтът Inter и логото се вграждат, за да е един самостоятелен файл (работи офлайн).
import base64
import os

here = os.path.dirname(os.path.abspath(__file__))
root = os.path.dirname(here)


def b64(path):
    with open(path, 'rb') as f:
        return base64.b64encode(f.read()).decode()


with open(os.path.join(here, 'deck-src', 'deck.template.html'), encoding='utf-8') as f:
    t = f.read()

fonts = os.path.join(root, 'node_modules', '@fontsource-variable', 'inter', 'files')
out = (t.replace('{{FONT_CYR}}', b64(os.path.join(fonts, 'inter-cyrillic-wght-normal.woff2')))
        .replace('{{FONT_LAT}}', b64(os.path.join(fonts, 'inter-latin-wght-normal.woff2')))
        .replace('{{LOGO}}', b64(os.path.join(root, 'public', 'logo-uniput.png'))))
assert '{{' not in out

with open(os.path.join(here, 'UniPut_Presentation.html'), 'w', encoding='utf-8') as f:
    f.write(out)
print('UniPut_Presentation.html', len(out) // 1024, 'KB')
