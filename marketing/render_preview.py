"""Renders each PPTX slide to an HTML page (exact geometry) for visual QA."""
import base64, os, html
from pptx import Presentation
from pptx.util import Emu

EMU_PX = 914400 / 96.0   # 1 inch = 96 css px
prs = Presentation('MelaSeva-Overview.pptx')
SW = prs.slide_width / EMU_PX
SH = prs.slide_height / EMU_PX

def rgb(c, default='#000'):
    try:
        return '#%02x%02x%02x' % (c.rgb[0], c.rgb[1], c.rgb[2]) if hasattr(c,'rgb') and c.rgb else default
    except Exception:
        return default

def img_b64(path):
    with open(path,'rb') as f:
        return 'data:image/png;base64,' + base64.b64encode(f.read()).decode()

pages = []
for idx, s in enumerate(prs.slides, 1):
    parts = []
    for sh in s.shapes:
        l, t = sh.left/EMU_PX, sh.top/EMU_PX
        w, h = (sh.width or 0)/EMU_PX, (sh.height or 0)/EMU_PX
        st = f'position:absolute;left:{l:.1f}px;top:{t:.1f}px;width:{max(w,0):.1f}px;height:{max(h,0):.1f}px;'
        kind = str(sh.shape_type)
        if sh.shape_type == 13:   # picture
            try:
                blob = sh.image.blob
                uri = 'data:image/png;base64,' + base64.b64encode(blob).decode()
                parts.append(f'<img src="{uri}" style="{st}object-fit:fill;">')
            except Exception:
                pass
            continue
        fill = ''
        try:
            if sh.fill.type is not None and sh.fill.type == 1:
                fill = f'background:{rgb(sh.fill.fore_color)};'
        except Exception:
            pass
        radius = 'border-radius:50%;' if 'OVAL' in kind else ''
        border = ''
        try:
            if sh.line.color and sh.line.color.rgb:
                border = f'border:1px solid {rgb(sh.line.color)};'
        except Exception:
            pass
        if fill or border:
            parts.append(f'<div style="{st}{fill}{border}{radius}"></div>')
        if sh.has_text_frame and sh.text_frame.text.strip():
            paras = []
            for p_ in sh.text_frame.paragraphs:
                runs = ''.join(
                    f'<span style="font-size:{r.font.size.pt if r.font.size else 14}pt;'
                    f'font-weight:{700 if r.font.bold else 400};'
                    f'color:{rgb(r.font.color, "#1e293b")};'
                    f'font-style:{"italic" if r.font.italic else "normal"};">'
                    f'{html.escape(r.text)}</span>'
                    for r in p_.runs)
                al = {'LEFT':'left','CENTER':'center','RIGHT':'right'}.get(str(p_.alignment).split('.')[-1].split(' ')[0], 'left')
                ls = p_.line_spacing if isinstance(p_.line_spacing, float) else 1.0
                sa = p_.space_after.pt if p_.space_after else 0
                paras.append(f'<div style="text-align:{al};line-height:{ls};margin-bottom:{sa}pt;white-space:pre-wrap;">{runs}</div>')
            va = 'center' if 'MIDDLE' in str(sh.text_frame.vertical_anchor) else 'top'
            parts.append(f'<div style="{st}display:flex;flex-direction:column;justify-content:{va};overflow:hidden;">{"".join(paras)}</div>')
    pages.append(f'<div class="slide" id="s{idx}">{"".join(parts)}<div class="num">{idx}</div></div>')

doc = f'''<!doctype html><html><head><meta charset="utf-8">
<style>
 body{{margin:0;background:#475569;font-family:"Segoe UI",system-ui,sans-serif;padding:20px}}
 @media print {{ body{{padding:0;background:#fff}} }}
 .slide{{position:relative;width:{SW:.0f}px;height:{SH:.0f}px;background:#fff;
        overflow:hidden;page-break-after:always;break-after:page;
        page-break-inside:avoid;break-inside:avoid}}
 .slide:last-child{{page-break-after:auto;break-after:auto}}
 @page{{size:{SW:.0f}px {SH:.0f}px;margin:0}}
 @media screen {{ .slide{{margin:0 auto 28px;box-shadow:0 10px 30px rgba(0,0,0,.4)}} }}
</style></head><body>
{"".join(pages)}
</body></html>'''
open('preview.html','w').write(doc)
print(f'preview.html written — {len(pages)} slides at {SW:.0f}x{SH:.0f}px')
