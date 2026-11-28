# python animate.py UniPut_Presentation.pptx
# Добавя към всеки слайд:
#   • Morph преход (PowerPoint 2019 / 365; по-старите версии показват плавно избледняване);
#   • анимации при влизане за обектите с име aNN-ефект-… — тръгват сами след прехода,
#     по реда NN (еднакъв NN = заедно), без допълнителни кликове.
# Ефекти: up (изплуване), fade, wipe (отляво надясно), zoom (увеличаване от центъра).
# Заглавието и надзаглавието от шаблона се анимират първи.
import re
import sys
import zipfile

STEP_MS = 140          # между две поредни стъпки
DUR = {"fade": 500, "up": 650, "wipe": 700, "zoom": 500}
PRESET = {"fade": ("10", "0"), "up": ("42", "0"), "wipe": ("22", "8"), "zoom": ("53", "16")}

TRANSITION = (
    '<mc:AlternateContent xmlns:mc="http://schemas.openxmlformats.org/markup-compatibility/2006">'
    '<mc:Choice xmlns:p159="http://schemas.microsoft.com/office/powerpoint/2015/09/main" Requires="p159">'
    '<p:transition xmlns:p14="http://schemas.microsoft.com/office/powerpoint/2010/main" spd="slow" p14:dur="1100">'
    '<p159:morph option="byObject"/></p:transition></mc:Choice>'
    '<mc:Fallback><p:transition spd="slow"><p:fade/></p:transition></mc:Fallback>'
    '</mc:AlternateContent>'
)


class Ids:
    def __init__(self):
        self.n = 2

    def __call__(self):
        self.n += 1
        return self.n


def tgt(spid):
    return f'<p:tgtEl><p:spTgt spid="{spid}"/></p:tgtEl>'


def effect(ids, spid, kind, delay, first):
    preset_id, subtype = PRESET[kind]
    d = DUR[kind]
    node = "afterEffect" if first else "withEffect"
    beh = [
        f'<p:set><p:cBhvr><p:cTn id="{ids()}" dur="1" fill="hold"><p:stCondLst><p:cond delay="0"/></p:stCondLst></p:cTn>'
        f'{tgt(spid)}<p:attrNameLst><p:attrName>style.visibility</p:attrName></p:attrNameLst></p:cBhvr>'
        f'<p:to><p:strVal val="visible"/></p:to></p:set>'
    ]
    if kind == "wipe":
        beh.append(f'<p:animEffect transition="in" filter="wipe(left)"><p:cBhvr><p:cTn id="{ids()}" dur="{d}"/>{tgt(spid)}</p:cBhvr></p:animEffect>')
    else:
        beh.append(f'<p:animEffect transition="in" filter="fade"><p:cBhvr><p:cTn id="{ids()}" dur="{d}"/>{tgt(spid)}</p:cBhvr></p:animEffect>')
    if kind == "up":
        beh.append(
            f'<p:anim calcmode="lin" valueType="num"><p:cBhvr><p:cTn id="{ids()}" dur="{d}" decel="100000" fill="hold"/>{tgt(spid)}'
            f'<p:attrNameLst><p:attrName>ppt_y</p:attrName></p:attrNameLst></p:cBhvr><p:tavLst>'
            f'<p:tav tm="0"><p:val><p:strVal val="#ppt_y+0.045"/></p:val></p:tav>'
            f'<p:tav tm="100000"><p:val><p:strVal val="#ppt_y"/></p:val></p:tav></p:tavLst></p:anim>')
    if kind == "zoom":
        for attr in ("ppt_w", "ppt_h"):
            beh.append(
                f'<p:anim calcmode="lin" valueType="num"><p:cBhvr><p:cTn id="{ids()}" dur="{d}" decel="100000" fill="hold"/>{tgt(spid)}'
                f'<p:attrNameLst><p:attrName>{attr}</p:attrName></p:attrNameLst></p:cBhvr><p:tavLst>'
                f'<p:tav tm="0"><p:val><p:strVal val="#{attr}*0.7"/></p:val></p:tav>'
                f'<p:tav tm="100000"><p:val><p:strVal val="#{attr}"/></p:val></p:tav></p:tavLst></p:anim>')
    return (
        f'<p:par><p:cTn id="{ids()}" presetID="{preset_id}" presetClass="entr" presetSubtype="{subtype}" fill="hold" grpId="0" nodeType="{node}">'
        f'<p:stCondLst><p:cond delay="{delay}"/></p:stCondLst><p:childTnLst>{"".join(beh)}</p:childTnLst></p:cTn></p:par>'
    )


SHAPE_RE = re.compile(r'<p:(sp|pic|cxnSp)>(.*?)</p:\1>', re.S)


def animate_slide(xml):
    items = []  # (order, spid, kind, is_sp)
    for m in SHAPE_RE.finditer(xml):
        tag, body = m.group(1), m.group(2)
        c = re.search(r'<p:cNvPr id="(\d+)" name="([^"]*)"', body)
        if not c:
            continue
        spid, name = c.group(1), c.group(2)
        nm = re.match(r'a(\d\d)-(up|fade|wipe|zoom)-', name)
        if nm:
            items.append((int(nm.group(1)), spid, nm.group(2), tag == "sp"))
        elif re.search(r'<p:ph[^>]*type="title"', body):
            items.append((1, spid, "up", True))
        elif re.search(r'<p:ph[^>]*type="body"', body):
            items.append((0, spid, "fade", True))
    if not items:
        return xml, 0
    items.sort(key=lambda t: (t[0], int(t[1])))
    ids = Ids()
    pars = []
    first_order = items[0][0]
    for i, (order, spid, kind, _) in enumerate(items):
        delay = (order - first_order) * STEP_MS
        pars.append(effect(ids, spid, kind, delay, first=(i == 0)))
    outer, inner = ids(), ids()
    seq = (
        f'<p:par><p:cTn id="{outer}" fill="hold"><p:stCondLst><p:cond delay="indefinite"/>'
        f'<p:cond evt="onBegin" delay="0"><p:tn val="2"/></p:cond></p:stCondLst><p:childTnLst>'
        f'<p:par><p:cTn id="{inner}" fill="hold"><p:stCondLst><p:cond delay="0"/></p:stCondLst>'
        f'<p:childTnLst>{"".join(pars)}</p:childTnLst></p:cTn></p:par></p:childTnLst></p:cTn></p:par>'
    )
    bld = "".join(f'<p:bldP spid="{spid}" grpId="0" animBg="1"/>' for _, spid, _, is_sp in items if is_sp)
    timing = (
        '<p:timing><p:tnLst><p:par><p:cTn id="1" dur="indefinite" restart="never" nodeType="tmRoot"><p:childTnLst>'
        '<p:seq concurrent="1" nextAc="seek"><p:cTn id="2" dur="indefinite" nodeType="mainSeq"><p:childTnLst>'
        f'{seq}</p:childTnLst></p:cTn>'
        '<p:prevCondLst><p:cond evt="onPrev" delay="0"><p:tgtEl><p:sldTgt/></p:tgtEl></p:cond></p:prevCondLst>'
        '<p:nextCondLst><p:cond evt="onNext" delay="0"><p:tgtEl><p:sldTgt/></p:tgtEl></p:cond></p:nextCondLst>'
        '</p:seq></p:childTnLst></p:cTn></p:par></p:tnLst>'
        f'{"<p:bldLst>" + bld + "</p:bldLst>" if bld else ""}</p:timing>'
    )
    xml = re.sub(r'<p:transition.*?</p:transition>|<p:timing>.*?</p:timing>', '', xml, flags=re.S)
    if '</p:clrMapOvr>' in xml:
        xml = xml.replace('</p:clrMapOvr>', '</p:clrMapOvr>' + TRANSITION + timing, 1)
    else:
        xml = xml.replace('</p:cSld>', '</p:cSld>' + TRANSITION + timing, 1)
    return xml, len(items)


def main(path):
    with zipfile.ZipFile(path) as z:
        infos = z.infolist()
        data = {i.filename: z.read(i.filename) for i in infos}
    report = []
    for name in list(data):
        if re.match(r'ppt/slides/slide\d+\.xml$', name):
            xml, n = animate_slide(data[name].decode('utf-8'))
            data[name] = xml.encode('utf-8')
            report.append((int(re.search(r'(\d+)', name.split('/')[-1]).group(1)), n))
    tmp = path + '.tmp'
    with zipfile.ZipFile(tmp, 'w', zipfile.ZIP_DEFLATED) as z:
        # [Content_Types].xml първи — както го пише PowerPoint
        for i in sorted(infos, key=lambda i: i.filename != '[Content_Types].xml'):
            z.writestr(i.filename, data[i.filename])
    import os
    os.replace(tmp, path)
    for k, n in sorted(report):
        print(f'слайд {k:2d}: {n} анимирани обекта + Morph')


if __name__ == '__main__':
    main(sys.argv[1])
