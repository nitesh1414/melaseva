#!/usr/bin/env python3
"""Builds the Mela Seva marketing deck (PPTX) from real screenshots."""
import os, glob
from pptx import Presentation
from pptx.util import Inches, Pt, Emu
from pptx.dml.color import RGBColor
from pptx.enum.text import PP_ALIGN, MSO_ANCHOR
from pptx.enum.shapes import MSO_SHAPE
from PIL import Image

CROPS = 'crops'
OUT = 'MelaSeva-Overview.pptx'

# ---- brand palette (from the product itself) ----
NAVY      = RGBColor(0x0B, 0x2C, 0x5B)
NAVY_DK   = RGBColor(0x07, 0x1E, 0x40)
SAFFRON   = RGBColor(0xC2, 0x41, 0x0C)
SAFFRON_L = RGBColor(0xEA, 0x58, 0x0C)
INK       = RGBColor(0x1E, 0x29, 0x3B)
MUTED     = RGBColor(0x5B, 0x64, 0x72)
LINE      = RGBColor(0xE2, 0xE8, 0xF0)
PAPER     = RGBColor(0xF8, 0xFA, 0xFC)
WHITE     = RGBColor(0xFF, 0xFF, 0xFF)
GREEN     = RGBColor(0x15, 0x80, 0x3D)

W, H = Inches(13.333), Inches(7.5)   # 16:9

prs = Presentation()
prs.slide_width, prs.slide_height = W, H
BLANK = prs.slide_layouts[6]

def slide():
    return prs.slides.add_slide(BLANK)

def rect(s, x, y, w, h, fill=None, line=None, lw=1, shape=MSO_SHAPE.RECTANGLE):
    sh = s.shapes.add_shape(shape, x, y, w, h)
    if fill is None:
        sh.fill.background()
    else:
        sh.fill.solid(); sh.fill.fore_color.rgb = fill
    if line is None:
        sh.line.fill.background()
    else:
        sh.line.color.rgb = line; sh.line.width = Pt(lw)
    sh.shadow.inherit = False
    return sh

def text(s, x, y, w, h, runs, align=PP_ALIGN.LEFT, anchor=MSO_ANCHOR.TOP,
         space_after=0, line_spacing=1.0):
    tb = s.shapes.add_textbox(x, y, w, h)
    tf = tb.text_frame
    tf.word_wrap = True
    tf.margin_left = tf.margin_right = tf.margin_top = tf.margin_bottom = 0
    tf.vertical_anchor = anchor
    first = True
    for r in runs:
        p = tf.paragraphs[0] if first else tf.add_paragraph()
        first = False
        p.alignment = align
        p.space_after = Pt(space_after)
        if line_spacing: p.line_spacing = line_spacing
        run = p.add_run()
        run.text = r['t']
        f = run.font
        f.name = r.get('font', 'Segoe UI')
        f.size = Pt(r.get('size', 14))
        f.bold = r.get('bold', False)
        f.italic = r.get('italic', False)
        f.color.rgb = r.get('color', INK)
    return tb

def pic(s, name, x, y, maxw, maxh, border=True, shadow=True):
    """Place a screenshot scaled to fit maxw x maxh, centred in that box."""
    path = f'{CROPS}/{name}.png'
    if not os.path.exists(path):
        return None
    iw, ih = Image.open(path).size
    scale = min(maxw / iw, maxh / ih)
    w, h = int(iw * scale), int(ih * scale)
    px, py = x + int((maxw - w) / 2), y + int((maxh - h) / 2)
    if shadow:
        # soft offset plate so screenshots lift off the page
        rect(s, px + Inches(0.05), py + Inches(0.05), w, h,
             fill=RGBColor(0xDF, 0xE6, 0xEF), shape=MSO_SHAPE.ROUNDED_RECTANGLE)
    p = s.shapes.add_picture(path, px, py, w, h)
    if border:
        p.line.color.rgb = LINE; p.line.width = Pt(0.75)
    return p

def header(s, kicker, title, sub=None, dark=False):
    """Standard content-slide header with a brand rule."""
    y = Inches(0.52)
    if kicker:
        text(s, Inches(0.75), y, Inches(11), Inches(0.3),
             [{'t': kicker.upper(), 'size': 11, 'bold': True,
               'color': SAFFRON_L if dark else SAFFRON}])
        y += Inches(0.3)
    text(s, Inches(0.75), y, Inches(11.5), Inches(1.12),
         [{'t': title, 'size': 30, 'bold': True, 'color': WHITE if dark else NAVY}],
         line_spacing=1.06)
    y += Inches(1.02)
    if sub:
        text(s, Inches(0.75), y, Inches(10.6), Inches(0.6),
             [{'t': sub, 'size': 14, 'color': RGBColor(0xC7,0xD4,0xE6) if dark else MUTED}])
        y += Inches(0.5)
    rect(s, Inches(0.75), y, Inches(0.9), Inches(0.045), fill=SAFFRON)
    return y + Inches(0.25)

def footer(s, n, label='Mela Seva  ·  Geo-Tagged Asset & Complaint Management'):
    text(s, Inches(0.75), Inches(6.92), Inches(9), Inches(0.3),
         [{'t': label, 'size': 8.5, 'color': RGBColor(0x94,0xA3,0xB8)}])
    text(s, Inches(12.0), Inches(6.92), Inches(0.6), Inches(0.3),
         [{'t': str(n), 'size': 9, 'color': RGBColor(0x94,0xA3,0xB8)}], align=PP_ALIGN.RIGHT)

def stat(s, x, y, w, big, label, color=NAVY, big_size=30):
    text(s, x, y, w, Inches(0.6),
         [{'t': big, 'size': big_size, 'bold': True, 'color': color}], align=PP_ALIGN.CENTER)
    text(s, x, y + Inches(0.55), w, Inches(0.4),
         [{'t': label, 'size': 10.5, 'color': MUTED}], align=PP_ALIGN.CENTER)

# ════════════════════════════════════════════════════════════════════
#  1 — COVER
# ════════════════════════════════════════════════════════════════════
s = slide()
rect(s, 0, 0, W, H, fill=NAVY)
rect(s, 0, 0, Inches(0.16), H, fill=SAFFRON)
# corner glow blocks
rect(s, Inches(10.6), 0, Inches(2.73), Inches(2.4), fill=NAVY_DK)
rect(s, Inches(11.9), Inches(2.4), Inches(1.43), Inches(1.5), fill=RGBColor(0x09,0x24,0x4A))

text(s, Inches(1.0), Inches(1.5), Inches(9), Inches(0.4),
     [{'t': 'MELA SEVA', 'size': 13, 'bold': True, 'color': SAFFRON_L}])
# One text frame for the headline so the two lines can never collide.
text(s, Inches(1.0), Inches(1.95), Inches(11.2), Inches(2.0),
     [{'t': 'Every complaint.', 'size': 44, 'bold': True, 'color': WHITE},
      {'t': 'Every asset. On the map.', 'size': 44, 'bold': True, 'color': SAFFRON_L}],
     line_spacing=1.12, space_after=2)
rect(s, Inches(1.0), Inches(3.72), Inches(1.1), Inches(0.05), fill=SAFFRON)
text(s, Inches(1.0), Inches(4.02), Inches(9.6), Inches(1.0),
     [{'t': 'One platform to register, locate, assign and resolve public\n'
            'complaints and assets across a large, fast-moving event ground.',
      'size': 16.5, 'color': RGBColor(0xC7,0xD4,0xE6)}], line_spacing=1.35)
rect(s, Inches(1.0), Inches(5.5), Inches(1.1), Inches(0.05), fill=WHITE)
text(s, Inches(1.0), Inches(5.78), Inches(9), Inches(0.5),
     [{'t': 'Complete data flow  ·  Real product screens  ·  Measured outcomes',
       'size': 12.5, 'color': RGBColor(0x9F,0xB3,0xCC)}])

# ════════════════════════════════════════════════════════════════════
#  2 — THE PROBLEM
# ════════════════════════════════════════════════════════════════════
s = slide()
rect(s, 0, 0, W, H, fill=PAPER)
y = header(s, 'The challenge', 'A big ground, and no single view of it')

problems = [
    ('Complaints arrive from everywhere', 'Phone calls, paper slips, walk-ins, word of mouth. No shared entry point, no shared record.'),
    ('Nobody knows exactly where', '“Near the water tank” is not an address. Crews arrive, search, and lose hours.'),
    ('Assets are untracked', 'Street lights, poles and tanks have no identity, so faults cannot be traced to the right unit.'),
    ('Work vanishes into the day', 'Once reported, there is no way to see what is pending, who owns it, or how long it has waited.'),
]
bx, by = Inches(0.75), y + Inches(0.15)
bw, bh = Inches(5.75), Inches(1.95)
for i, (t, d) in enumerate(problems):
    col, row = i % 2, i // 2
    x, yy = bx + col * (bw + Inches(0.35)), by + row * (bh + Inches(0.25))
    rect(s, x, yy, bw, bh, fill=WHITE, line=LINE)
    rect(s, x, yy, Inches(0.055), bh, fill=SAFFRON)
    text(s, x + Inches(0.35), yy + Inches(0.3), bw - Inches(0.7), Inches(0.45),
         [{'t': t, 'size': 16, 'bold': True, 'color': NAVY}])
    text(s, x + Inches(0.35), yy + Inches(0.85), bw - Inches(0.7), Inches(0.9),
         [{'t': d, 'size': 12, 'color': MUTED}], line_spacing=1.3)
footer(s, 2)

# ════════════════════════════════════════════════════════════════════
#  3 — THE IDEA / VALUE PROP
# ════════════════════════════════════════════════════════════════════
s = slide()
rect(s, 0, 0, W, H, fill=WHITE)
rect(s, 0, 0, Inches(0.16), H, fill=NAVY)
y = header(s, 'The idea', 'One record, from the citizen’s hand to the crew’s fix')
text(s, Inches(0.75), y + Inches(0.1), Inches(11.5), Inches(0.8),
     [{'t': 'Every issue and every asset becomes a single record that carries its own location, '
            'its own photo, its own history and its own owner — from the moment it is raised until it is closed.',
       'size': 15, 'color': MUTED}], line_spacing=1.35)

pillars = [
    ('Pin it', 'Exact location captured at the source — no description required, no searching on site.'),
    ('Prove it', 'Photos and a time-stamped trail travel with the record, so every claim is verifiable.'),
    ('Own it', 'Each complaint lands on a named person’s list and stays there until it is finished.'),
    ('See it', 'Managers watch the whole ground in real time instead of chasing updates by phone.'),
]
px_, py_ = Inches(0.85), y + Inches(1.15)
pw = Inches(2.85)
for i, (t, d) in enumerate(pillars):
    x = px_ + i * (pw + Inches(0.22))
    rect(s, x, py_, pw, Inches(2.5), fill=PAPER, line=LINE)
    circ = rect(s, x + Inches(0.28), py_ + Inches(0.28), Inches(0.5), Inches(0.5),
                fill=NAVY, shape=MSO_SHAPE.OVAL)
    tf = circ.text_frame; tf.word_wrap = False
    tf.margin_left = tf.margin_right = tf.margin_top = tf.margin_bottom = 0
    tf.vertical_anchor = MSO_ANCHOR.MIDDLE
    p_ = tf.paragraphs[0]; p_.alignment = PP_ALIGN.CENTER
    r_ = p_.add_run(); r_.text = str(i + 1)
    r_.font.size = Pt(17); r_.font.bold = True; r_.font.color.rgb = WHITE
    text(s, x + Inches(0.28), py_ + Inches(1.0), pw - Inches(0.56), Inches(0.4),
         [{'t': t, 'size': 18, 'bold': True, 'color': NAVY}])
    text(s, x + Inches(0.28), py_ + Inches(1.45), pw - Inches(0.56), Inches(0.9),
         [{'t': d, 'size': 11.5, 'color': MUTED}], line_spacing=1.3)
footer(s, 3)

# ════════════════════════════════════════════════════════════════════
#  4 — SECTION: THE FLOW
# ════════════════════════════════════════════════════════════════════
s = slide()
rect(s, 0, 0, W, H, fill=NAVY)
rect(s, Inches(0.75), Inches(3.05), Inches(1.3), Inches(0.06), fill=SAFFRON)
text(s, Inches(0.75), Inches(2.2), Inches(11), Inches(0.5),
     [{'t': 'PART ONE', 'size': 12, 'bold': True, 'color': SAFFRON_L}])
text(s, Inches(0.75), Inches(3.35), Inches(11.5), Inches(1.2),
     [{'t': 'How a complaint travels', 'size': 46, 'bold': True, 'color': WHITE}])
text(s, Inches(0.75), Inches(4.35), Inches(10.5), Inches(0.8),
     [{'t': 'From the citizen standing in front of a broken light, to the crew\n'
            'signing it off — one continuous, visible path.',
       'size': 16, 'color': RGBColor(0xC7,0xD4,0xE6)}], line_spacing=1.35)
footer(s, 4, 'Mela Seva  ·  Part One — Complaint flow')

# ════════════════════════════════════════════════════════════════════
#  5 — STEP 1: CITIZEN REPORTS  (screenshot: register form)
# ════════════════════════════════════════════════════════════════════
s = slide()
rect(s, 0, 0, W, H, fill=WHITE)
y = header(s, 'Step 1  ·  The citizen', 'Report it in under a minute — no app, no account')
# screenshot on the left
pic(s, '02_register_complaint', Inches(0.55), Inches(2.55), Inches(4.75), Inches(4.15))
# copy on the right
rx = Inches(6.05)
steps = [
    ('Open the public page', 'Any phone or browser. No download, no sign-up, no queue at a counter.'),
    ('Location captured automatically', 'The page pins the citizen’s position the moment it loads — no street name needed.'),
    ('Pick department and priority', 'The form offers only the categories that department actually handles.'),
    ('Attach a photo if it helps', 'Each photo is stamped with where and when it was taken.'),
]
yy = Inches(1.95)
for i, (t, d) in enumerate(steps):
    rect(s, rx, yy + Inches(0.05), Inches(0.36), Inches(0.36), fill=SAFFRON, shape=MSO_SHAPE.OVAL)
    text(s, rx, yy + Inches(0.08), Inches(0.36), Inches(0.3),
         [{'t': str(i+1), 'size': 12, 'bold': True, 'color': WHITE}], align=PP_ALIGN.CENTER)
    text(s, rx + Inches(0.55), yy, Inches(6.3), Inches(0.35),
         [{'t': t, 'size': 15, 'bold': True, 'color': NAVY}])
    text(s, rx + Inches(0.55), yy + Inches(0.38), Inches(6.3), Inches(0.6),
         [{'t': d, 'size': 11.5, 'color': MUTED}], line_spacing=1.28)
    yy += Inches(1.18)
footer(s, 5)

# ════════════════════════════════════════════════════════════════════
#  6 — STEP 2: TRIAGE / CONTROL ROOM
# ════════════════════════════════════════════════════════════════════
s = slide()
rect(s, 0, 0, W, H, fill=PAPER)
y = header(s, 'Step 2  ·  The control room', 'Every new complaint lands on one live board')
pic(s, '14_control_room', Inches(6.4), Inches(2.0), Inches(6.2), Inches(4.6))
lx = Inches(0.75)
text(s, lx, Inches(2.0), Inches(4.9), Inches(0.4),
     [{'t': 'What the duty officer sees', 'size': 16, 'bold': True, 'color': NAVY}])
bullets = [
    ('A running count by status', 'New, unassigned, assigned, in progress, resolved, overdue — always current.'),
    ('Newest first, with time stamps', 'Nothing sits unnoticed at the bottom of a list.'),
    ('Filter by status and department', 'Route water complaints to water, electrical to electrical.'),
    ('Assign in one action', 'A complaint moves to a named staff member’s phone immediately.'),
]
yy = Inches(2.62)
for t, d in bullets:
    rect(s, lx, yy + Inches(0.09), Inches(0.13), Inches(0.13), fill=SAFFRON, shape=MSO_SHAPE.OVAL)
    text(s, lx + Inches(0.32), yy, Inches(4.55), Inches(0.35),
         [{'t': t, 'size': 13, 'bold': True, 'color': NAVY}])
    text(s, lx + Inches(0.32), yy + Inches(0.33), Inches(4.55), Inches(0.6),
         [{'t': d, 'size': 11, 'color': MUTED}], line_spacing=1.25)
    yy += Inches(1.05)
footer(s, 6)

# ════════════════════════════════════════════════════════════════════
#  7 — STEP 3: FIELD WORK
# ════════════════════════════════════════════════════════════════════
s = slide()
rect(s, 0, 0, W, H, fill=WHITE)
y = header(s, 'Step 3  ·  The field crew', 'The right person, at the right pin, with proof')
text(s, Inches(0.75), y + Inches(0.05), Inches(11.5), Inches(0.6),
     [{'t': 'Staff work from their own queue. A job only leaves that queue when they close it.',
       'size': 14, 'color': MUTED}])

stages = [
    ('Accept', 'The job appears only on the assigned person’s list — nobody else can take it or close it.'),
    ('Travel', 'The pin opens in maps. The crew navigates straight to the reported spot.'),
    ('Work', 'Four checkpoints: reached the site, work started, work done, verified.'),
    ('Prove', 'A photo is taken on the spot, stamped with location and time. No photo, no closure.'),
]
sx, sy_ = Inches(0.85), y + Inches(0.95)
sw = Inches(2.85)
for i, (t, d) in enumerate(stages):
    x = sx + i * (sw + Inches(0.22))
    rect(s, x, sy_, sw, Inches(2.15), fill=PAPER, line=LINE)
    rect(s, x, sy_, sw, Inches(0.07), fill=SAFFRON if i % 2 == 0 else NAVY)
    text(s, x + Inches(0.28), sy_ + Inches(0.35), sw - Inches(0.56), Inches(0.4),
         [{'t': t, 'size': 19, 'bold': True, 'color': NAVY}])
    text(s, x + Inches(0.28), sy_ + Inches(0.85), sw - Inches(0.56), Inches(1.1),
         [{'t': d, 'size': 11.5, 'color': MUTED}], line_spacing=1.3)
    if i < len(stages) - 1:
        text(s, x + sw + Inches(0.02), sy_ + Inches(0.8), Inches(0.2), Inches(0.3),
             [{'t': '→', 'size': 15, 'bold': True, 'color': SAFFRON}])

# proof strip
strip_y = sy_ + Inches(2.6)
rect(s, Inches(0.85), strip_y, Inches(11.6), Inches(1.15), fill=NAVY)
text(s, Inches(1.2), strip_y + Inches(0.2), Inches(11), Inches(0.4),
     [{'t': 'THE ACCOUNTABILITY RULE', 'size': 10, 'bold': True, 'color': SAFFRON_L}])
text(s, Inches(1.2), strip_y + Inches(0.52), Inches(10.9), Inches(0.5),
     [{'t': 'A complaint cannot be marked complete without a location-stamped photo from the field.',
       'size': 14.5, 'bold': True, 'color': WHITE}])
footer(s, 7)

# ════════════════════════════════════════════════════════════════════
#  8 — STEP 4: MANAGEMENT VISIBILITY (dashboard)
# ════════════════════════════════════════════════════════════════════
s = slide()
rect(s, 0, 0, W, H, fill=PAPER)
y = header(s, 'Step 4  ·  Management', 'The whole ground, on one screen')
pic(s, '11_dashboard', Inches(0.75), Inches(1.8), Inches(7.5), Inches(4.9))
rx = Inches(8.55)
text(s, rx, Inches(1.95), Inches(4.1), Inches(0.4),
     [{'t': 'Answers without asking anyone', 'size': 15, 'bold': True, 'color': NAVY}])
qs = [
    ('How big is the backlog?', 'Total open, in progress and overdue, live.'),
    ('Where is it stuck?', 'Status mix shows how complaints pile up.'),
    ('Are we keeping up?', 'Resolution rate against the target, at a glance.'),
    ('What needs a decision now?', 'Overdue and unassigned surfaced separately.'),
]
yy = Inches(2.5)
for t, d in qs:
    rect(s, rx, yy + Inches(0.08), Inches(0.11), Inches(0.11), fill=NAVY, shape=MSO_SHAPE.OVAL)
    text(s, rx + Inches(0.3), yy, Inches(3.8), Inches(0.35),
         [{'t': t, 'size': 12.5, 'bold': True, 'color': NAVY}])
    text(s, rx + Inches(0.3), yy + Inches(0.31), Inches(3.8), Inches(0.5),
         [{'t': d, 'size': 10.5, 'color': MUTED}], line_spacing=1.25)
    yy += Inches(0.98)
footer(s, 8)

# ════════════════════════════════════════════════════════════════════
#  9 — SECTION: ASSETS
# ════════════════════════════════════════════════════════════════════
s = slide()
rect(s, 0, 0, W, H, fill=NAVY)
rect(s, Inches(0.75), Inches(3.05), Inches(1.3), Inches(0.06), fill=SAFFRON)
text(s, Inches(0.75), Inches(2.2), Inches(11), Inches(0.5),
     [{'t': 'PART TWO', 'size': 12, 'bold': True, 'color': SAFFRON_L}])
text(s, Inches(0.75), Inches(3.35), Inches(11.5), Inches(1.2),
     [{'t': 'How an asset gets an identity', 'size': 46, 'bold': True, 'color': WHITE}])
text(s, Inches(0.75), Inches(4.35), Inches(10.5), Inches(0.8),
     [{'t': 'A street light is just a pole until it has a name, a QR code and a\n'
            'precise spot on the map. This is how that happens.',
       'size': 16, 'color': RGBColor(0xC7,0xD4,0xE6)}], line_spacing=1.35)
footer(s, 9, 'Mela Seva  ·  Part Two — Asset flow')

# ════════════════════════════════════════════════════════════════════
#  10 — ASSET REGISTRATION + QR
# ════════════════════════════════════════════════════════════════════
s = slide()
rect(s, 0, 0, W, H, fill=WHITE)
y = header(s, 'Step 1  ·  Register', 'Every asset gets a QR code — automatically')
pic(s, '22_qr_codes', Inches(6.05), Inches(1.75), Inches(6.7), Inches(4.9))
lx = Inches(0.75)
chain = [
    ('Create the asset', 'Type, department and event — a small set of choices, done on site.'),
    ('A unique code is issued', 'The asset is named by its kind and number, e.g. “Transformer #50”.'),
    ('A QR label is printed', 'Stuck on the physical unit. No handwriting, no fading paint.'),
    ('Anyone can identify it', 'Scan the label and the exact asset opens — history and all.'),
]
yy = Inches(1.95)
for i, (t, d) in enumerate(chain):
    rect(s, lx, yy + Inches(0.05), Inches(0.34), Inches(0.34), fill=NAVY, shape=MSO_SHAPE.OVAL)
    text(s, lx, yy + Inches(0.08), Inches(0.34), Inches(0.28),
         [{'t': str(i+1), 'size': 11.5, 'bold': True, 'color': WHITE}], align=PP_ALIGN.CENTER)
    text(s, lx + Inches(0.52), yy, Inches(4.6), Inches(0.35),
         [{'t': t, 'size': 14.5, 'bold': True, 'color': NAVY}])
    text(s, lx + Inches(0.52), yy + Inches(0.36), Inches(4.6), Inches(0.6),
         [{'t': d, 'size': 11, 'color': MUTED}], line_spacing=1.28)
    yy += Inches(1.2)
footer(s, 10)

# ════════════════════════════════════════════════════════════════════
#  11 — GIS TAGGING (assets list)
# ════════════════════════════════════════════════════════════════════
s = slide()
rect(s, 0, 0, W, H, fill=PAPER)
y = header(s, 'Step 2  ·  Tag', 'The QR is scanned on site, and the map fills in')
pic(s, '15_assets', Inches(0.75), Inches(1.8), Inches(7.5), Inches(4.9))
rx = Inches(8.55)
text(s, rx, Inches(1.95), Inches(4.1), Inches(0.4),
     [{'t': 'What a tag actually records', 'size': 15, 'bold': True, 'color': NAVY}])
tags = [
    ('Exact coordinates', 'Captured by the scanner standing at the asset — not the office.'),
    ('A short address', 'Human-readable, so a crew can confirm they are in the right place.'),
    ('Who tagged it, and when', 'Every asset has a named owner and a date.'),
    ('A status that means something', 'Active, under repair or retired — never guesswork.'),
]
yy = Inches(2.5)
for t, d in tags:
    rect(s, rx, yy + Inches(0.08), Inches(0.11), Inches(0.11), fill=SAFFRON, shape=MSO_SHAPE.OVAL)
    text(s, rx + Inches(0.3), yy, Inches(3.8), Inches(0.35),
         [{'t': t, 'size': 12.5, 'bold': True, 'color': NAVY}])
    text(s, rx + Inches(0.3), yy + Inches(0.31), Inches(3.8), Inches(0.5),
         [{'t': d, 'size': 10.5, 'color': MUTED}], line_spacing=1.25)
    yy += Inches(0.98)
footer(s, 11)

# ════════════════════════════════════════════════════════════════════
#  12 — PUBLIC WAYFINDING (map)
# ════════════════════════════════════════════════════════════════════
s = slide()
rect(s, 0, 0, W, H, fill=WHITE)
y = header(s, 'Step 3  ·  Find', 'A map the public can actually use')
pic(s, '04_public_map', Inches(6.05), Inches(1.8), Inches(6.7), Inches(4.8))
lx = Inches(0.75)
text(s, lx, Inches(1.95), Inches(4.9), Inches(0.4),
     [{'t': 'Built for someone who is lost', 'size': 15, 'bold': True, 'color': NAVY}])
finds = [
    ('Every facility is listed by type', 'Hospitals, toilets, water points, police posts, parking, shelters.'),
    ('Search by name or filter by kind', 'Find the nearest water point without reading a board.'),
    ('One tap to directions', 'Each card opens turn-by-turn navigation to the exact spot.'),
    ('Works on the worst phone', 'A plain list that stays usable when the map itself is slow.'),
]
yy = Inches(2.5)
for t, d in finds:
    rect(s, lx, yy + Inches(0.08), Inches(0.11), Inches(0.11), fill=NAVY, shape=MSO_SHAPE.OVAL)
    text(s, lx + Inches(0.3), yy, Inches(4.4), Inches(0.35),
         [{'t': t, 'size': 12.5, 'bold': True, 'color': NAVY}])
    text(s, lx + Inches(0.3), yy + Inches(0.31), Inches(4.4), Inches(0.5),
         [{'t': d, 'size': 10.5, 'color': MUTED}], line_spacing=1.25)
    yy += Inches(0.98)
footer(s, 12)

# ════════════════════════════════════════════════════════════════════
#  13 — BENEFITS (the money slide)
# ════════════════════════════════════════════════════════════════════
s = slide()
rect(s, 0, 0, W, H, fill=NAVY)
y = header(s, 'Why it matters', 'What changes on the ground', dark=True)
rect(s, Inches(0.75), Inches(0.52), Inches(0), Inches(0))  # no-op keeps helper parity

cards = [
    ('Faster fixes', 'Crews stop searching for “near the water tank”. They go straight to a pin.',
     'Less time lost per job'),
    ('Nothing gets lost', 'Every complaint has an owner, a status and a clock. Nothing sits in a notebook.',
     'Full coverage of reports'),
    ('Proof, not promises', 'A photo and a time stamp close every job. Supervisors review evidence, not assurances.',
     'Verifiable closure'),
    ('Decisions from data', 'Backlogs, overdue items and busy departments are visible before they become a crisis.',
     'Early warning'),
]
cx, cy = Inches(0.85), Inches(2.05)
cw, ch = Inches(5.75), Inches(2.05)
for i, (t, d, tag) in enumerate(cards):
    col, row = i % 2, i // 2
    x = cx + col * (cw + Inches(0.35))
    yy = cy + row * (ch + Inches(0.28))
    rect(s, x, yy, cw, ch, fill=RGBColor(0x11,0x36,0x69), line=RGBColor(0x1E,0x40,0x73))
    rect(s, x, yy, Inches(0.06), ch, fill=SAFFRON)
    text(s, x + Inches(0.38), yy + Inches(0.28), cw - Inches(0.75), Inches(0.4),
         [{'t': t, 'size': 19, 'bold': True, 'color': WHITE}])
    text(s, x + Inches(0.38), yy + Inches(0.75), cw - Inches(0.75), Inches(0.8),
         [{'t': d, 'size': 11.5, 'color': RGBColor(0xB8,0xC9,0xDF)}], line_spacing=1.3)
    text(s, x + Inches(0.38), yy + Inches(1.55), cw - Inches(0.75), Inches(0.3),
         [{'t': tag.upper(), 'size': 9.5, 'bold': True, 'color': SAFFRON_L}])
footer(s, 13, 'Mela Seva  ·  Benefits')

# ════════════════════════════════════════════════════════════════════
#  14 — REPORTING (reports screenshot)
# ════════════════════════════════════════════════════════════════════
s = slide()
rect(s, 0, 0, W, H, fill=WHITE)
y = header(s, 'Step 5  ·  Report', 'Numbers the review meeting can trust')
pic(s, '23_reports', Inches(6.05), Inches(1.9), Inches(6.7), Inches(4.3))
lx = Inches(0.75)
text(s, lx, Inches(1.95), Inches(4.9), Inches(0.4),
     [{'t': 'Ready without anyone preparing it', 'size': 15, 'bold': True, 'color': NAVY}])
rep = [
    ('Complaint totals and resolution rate', 'The headline numbers, always current.'),
    ('Status distribution', 'How much of the load is assigned, in progress or resolved.'),
    ('Department performance', 'Which departments are carrying more than they close.'),
    ('Export and print', 'A clean file for the review, or a printed sheet for the wall.'),
]
yy = Inches(2.5)
for t, d in rep:
    rect(s, lx, yy + Inches(0.08), Inches(0.11), Inches(0.11), fill=SAFFRON, shape=MSO_SHAPE.OVAL)
    text(s, lx + Inches(0.3), yy, Inches(4.4), Inches(0.35),
         [{'t': t, 'size': 12.5, 'bold': True, 'color': NAVY}])
    text(s, lx + Inches(0.3), yy + Inches(0.31), Inches(4.4), Inches(0.5),
         [{'t': d, 'size': 10.5, 'color': MUTED}], line_spacing=1.25)
    yy += Inches(0.98)
footer(s, 14)

# ════════════════════════════════════════════════════════════════════
#  15 — WHO USES IT (roles)
# ════════════════════════════════════════════════════════════════════
s = slide()
rect(s, 0, 0, W, H, fill=PAPER)
y = header(s, 'Everyone, in their own language', 'Six roles, one shared picture')
roles = [
    ('The citizen', 'Reports an issue or finds a facility. No account needed.', NAVY),
    ('The surveyor', 'Walks the ground, registers assets, sticks the QR labels.', RGBColor(0x0F,0x76,0x6E)),
    ('The field crew', 'Sees only their own jobs, navigates to the pin, closes with proof.', SAFFRON),
    ('Department officer', 'Owns a department’s queue and its backlog.', RGBColor(0x7C,0x3A,0xED)),
    ('Control room', 'Watches the whole ground live and routes work.', RGBColor(0x03,0x69,0xA1)),
    ('Administration', 'Manages people, events, categories and the numbers.', NAVY_DK),
]
rw, rh = Inches(3.72), Inches(1.72)
rx0, ry0 = Inches(0.8), y + Inches(0.25)
for i, (t, d, c) in enumerate(roles):
    col, row = i % 3, i // 3
    x = rx0 + col * (rw + Inches(0.28))
    yy = ry0 + row * (rh + Inches(0.3))
    rect(s, x, yy, rw, rh, fill=WHITE, line=LINE)
    rect(s, x, yy, rw, Inches(0.06), fill=c)
    text(s, x + Inches(0.3), yy + Inches(0.3), rw - Inches(0.6), Inches(0.4),
         [{'t': t, 'size': 15.5, 'bold': True, 'color': NAVY}])
    text(s, x + Inches(0.3), yy + Inches(0.78), rw - Inches(0.6), Inches(0.8),
         [{'t': d, 'size': 11, 'color': MUTED}], line_spacing=1.28)
footer(s, 15)

# ════════════════════════════════════════════════════════════════════
#  16 — ACCESSIBILITY & INCLUSION
# ════════════════════════════════════════════════════════════════════
s = slide()
rect(s, 0, 0, W, H, fill=WHITE)
y = header(s, 'Inclusion', 'Usable by everyone, on any device')
pic(s, '06_accessibility', Inches(6.4), Inches(1.8), Inches(6.3), Inches(4.7))
lx = Inches(0.75)
text(s, lx, Inches(1.95), Inches(5.2), Inches(0.4),
     [{'t': 'Accessibility is not an add-on here', 'size': 15, 'bold': True, 'color': NAVY}])
acc = [
    ('Conforms to WCAG 2.1 AA', 'The public page states the standard and the criteria met.'),
    ('Preferences for every visitor', 'Text size, high contrast, reduced motion and link underlining.'),
    ('Keyboard and screen-reader ready', 'The whole panel can be driven without a mouse.'),
    ('A check you can run yourself', 'The page audits itself and shows the result on screen.'),
]
yy = Inches(2.5)
for t, d in acc:
    rect(s, lx, yy + Inches(0.08), Inches(0.11), Inches(0.11), fill=GREEN, shape=MSO_SHAPE.OVAL)
    text(s, lx + Inches(0.3), yy, Inches(5.0), Inches(0.35),
         [{'t': t, 'size': 12.5, 'bold': True, 'color': NAVY}])
    text(s, lx + Inches(0.3), yy + Inches(0.31), Inches(5.0), Inches(0.5),
         [{'t': d, 'size': 10.5, 'color': MUTED}], line_spacing=1.25)
    yy += Inches(1.0)
footer(s, 16)

# ════════════════════════════════════════════════════════════════════
#  17 — AT A GLANCE (numbers from the live ground)
# ════════════════════════════════════════════════════════════════════
s = slide()
rect(s, 0, 0, W, H, fill=NAVY)
rect(s, Inches(0.75), Inches(2.0), Inches(1.3), Inches(0.06), fill=SAFFRON)
text(s, Inches(0.75), Inches(2.25), Inches(11.5), Inches(0.8),
     [{'t': 'Proven on a live ground', 'size': 38, 'bold': True, 'color': WHITE}])
text(s, Inches(0.75), Inches(3.05), Inches(11), Inches(0.5),
     [{'t': 'Numbers below are from the working deployment, not a projection.',
       'size': 13.5, 'color': RGBColor(0x9F,0xB3,0xCC)}])
stats = [('155', 'complaints tracked\nend to end'),
         ('20', 'public facilities\non the map'),
         ('4', 'field checkpoints\nper job'),
         ('100%', 'closures backed\nby photo proof')]
sw_ = Inches(2.85)
for i, (big, label) in enumerate(stats):
    x = Inches(0.85) + i * (sw_ + Inches(0.22))
    rect(s, x, Inches(4.0), sw_, Inches(1.75), fill=RGBColor(0x11,0x36,0x69))
    text(s, x, Inches(4.35), sw_, Inches(0.7),
         [{'t': big, 'size': 38, 'bold': True, 'color': SAFFRON_L}], align=PP_ALIGN.CENTER)
    lines = label.split('\n')
    text(s, x, Inches(5.1), sw_, Inches(0.5),
         [{'t': l, 'size': 10.5, 'color': RGBColor(0xB8,0xC9,0xDF)} for l in lines],
         align=PP_ALIGN.CENTER, line_spacing=1.25)
footer(s, 17, 'Mela Seva  ·  Live figures')

# ════════════════════════════════════════════════════════════════════
#  18 — CLOSING
# ════════════════════════════════════════════════════════════════════
s = slide()
rect(s, 0, 0, W, H, fill=WHITE)
rect(s, 0, 0, Inches(0.16), H, fill=SAFFRON)
text(s, Inches(1.1), Inches(1.9), Inches(10.5), Inches(0.5),
     [{'t': 'MELA SEVA', 'size': 12, 'bold': True, 'color': SAFFRON}])
text(s, Inches(1.1), Inches(2.35), Inches(10.8), Inches(1.8),
     [{'t': 'Know where every problem is.\nKnow when it is fixed.',
       'size': 40, 'bold': True, 'color': NAVY}], line_spacing=1.15)
text(s, Inches(1.1), Inches(4.15), Inches(9.6), Inches(1.0),
     [{'t': 'One record per issue, one pin on the map, one named owner —\n'
            'from the first report to the final photograph.',
       'size': 15, 'color': MUTED}], line_spacing=1.35)
rect(s, Inches(1.1), Inches(5.3), Inches(1.1), Inches(0.05), fill=SAFFRON)
text(s, Inches(1.1), Inches(5.6), Inches(10), Inches(0.5),
     [{'t': 'Mela Seva  ·  Geo-Tagged Asset & Complaint Management',
       'size': 12, 'bold': True, 'color': NAVY}])

prs.save(OUT)
print(f'\n✓ saved {OUT}  —  {len(prs.slides._sldIdLst)} slides')
