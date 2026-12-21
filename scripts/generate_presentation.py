# scripts/generate_presentation.py
# Generates a 14-slide 16:9 PowerPoint presentation for OrbitCore.
# Palette: OrbitCore Deep Space Navy (#0B0D17), Crisp Slate-White (#F8FAFC),
# and minimal WCAG AA Teal accents (#6BD8CB on dark, #0F766E on light).
# ZERO gradients and ZERO drop shadows anywhere. Screenshots preserve exact aspect ratio.

import os
from PIL import Image
from pptx import Presentation
from pptx.util import Inches, Pt
from pptx.dml.color import RGBColor
from pptx.enum.text import PP_ALIGN, MSO_ANCHOR
from pptx.enum.shapes import MSO_SHAPE
from pptx.oxml.ns import qn
from lxml import etree

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SHOTS = os.path.join(ROOT, "docs", "screenshots")
OUT_PATH = os.path.join(ROOT, "docs", "OrbitCore_Presentation.pptx")

# Dark Slides (01, 03, 05, 07, 09, 11, 13) — Deep Space & Electric Teal
DARK_BG = RGBColor(0x0B, 0x0D, 0x17)        # Deep Space Navy
DARK_CARD = RGBColor(0x13, 0x1B, 0x2E)      # Elevated Slate Navy
DARK_BORDER = RGBColor(0x25, 0x32, 0x4D)    # Hairline Navy Border
LIGHT_TEXT = RGBColor(0xF1, 0xF5, 0xF9)     # Crisp Off-White Ink
MUTED_ON_DARK = RGBColor(0x94, 0xA3, 0xB8)  # Muted Slate
ACCENT_DARK = RGBColor(0x6B, 0xD8, 0xCB)    # OrbitCore Electric Teal (~11.6:1 on #0B0D17)

# Light Slides (02, 04, 06, 08, 10, 12, 14) — Crisp Slate-White & Deep Teal
LIGHT_BG = RGBColor(0xF8, 0xFA, 0xFC)       # Crisp Slate-White
LIGHT_CARD = RGBColor(0xFF, 0xFF, 0xFF)     # Pure White Surface
LIGHT_BORDER = RGBColor(0xCB, 0xD5, 0xE1)   # Hairline Slate Border
DARK_TEXT = RGBColor(0x0F, 0x17, 0x2A)      # Midnight Slate Ink
MUTED_ON_LIGHT = RGBColor(0x47, 0x55, 0x69) # Muted Slate
ACCENT_LIGHT = RGBColor(0x0F, 0x76, 0x6E)   # WCAG AA Deep Teal 700 (~5.4:1 on #F8FAFC / #FFFFFF)

FONT_SANS = "Segoe UI"
FONT_MONO = "Consolas"

SLIDE_W = Inches(13.333)
SLIDE_H = Inches(7.5)
MARGIN_X = Inches(0.65)
TOTAL_SLIDES = 14


def disable_shadow(shape):
    shape.shadow.inherit = False
    spPr = shape._element.spPr
    for tag in ("a:effectLst", "a:effectDag"):
        existing = spPr.find(qn(tag))
        if existing is not None:
            spPr.remove(existing)
    spPr.append(etree.Element(qn("a:effectLst")))


def set_bg(slide, color):
    bg = slide.background
    fill = bg.fill
    fill.solid()
    fill.fore_color.rgb = color


def add_rect(slide, x, y, w, h, fill_color=None, border_color=None, border_pt=1.0):
    shape = slide.shapes.add_shape(MSO_SHAPE.RECTANGLE, x, y, w, h)
    if fill_color is not None:
        shape.fill.solid()
        shape.fill.fore_color.rgb = fill_color
    else:
        shape.fill.background()
    if border_color is not None:
        shape.line.color.rgb = border_color
        shape.line.width = Pt(border_pt)
    else:
        shape.line.fill.background()
    disable_shadow(shape)
    return shape


def add_text(slide, x, y, w, h, text, size=14, color=LIGHT_TEXT, bold=False, font=FONT_SANS,
             align=PP_ALIGN.LEFT, valign=MSO_ANCHOR.TOP, line_spacing=1.18):
    tb = slide.shapes.add_textbox(x, y, w, h)
    tf = tb.text_frame
    tf.word_wrap = True
    tf.vertical_anchor = valign
    tf.margin_left = Inches(0)
    tf.margin_right = Inches(0)
    tf.margin_top = Inches(0)
    tf.margin_bottom = Inches(0)
    lines = text.split("\n")
    for idx, line in enumerate(lines):
        p = tf.paragraphs[0] if idx == 0 else tf.add_paragraph()
        p.alignment = align
        p.line_spacing = line_spacing
        r = p.add_run()
        r.text = line
        r.font.name = font
        r.font.size = Pt(size)
        r.font.color.rgb = color
        r.font.bold = bold
    return tb


def add_footer(slide, num, is_dark):
    line_col = DARK_BORDER if is_dark else LIGHT_BORDER
    muted = MUTED_ON_DARK if is_dark else MUTED_ON_LIGHT
    accent = ACCENT_DARK if is_dark else ACCENT_LIGHT
    add_rect(slide, MARGIN_X, Inches(6.92), SLIDE_W - MARGIN_X * 2, Pt(0.75), fill_color=line_col)
    add_text(slide, MARGIN_X, Inches(7.02), Inches(4.0), Inches(0.3),
             "ORBITCORE", size=9.5, color=muted, bold=True, font=FONT_MONO)

    tb = slide.shapes.add_textbox(SLIDE_W - MARGIN_X - Inches(1.8), Inches(7.02), Inches(1.8), Inches(0.3))
    tf = tb.text_frame
    tf.margin_left = tf.margin_right = tf.margin_top = tf.margin_bottom = 0
    p = tf.paragraphs[0]
    p.alignment = PP_ALIGN.RIGHT
    r1 = p.add_run()
    r1.text = f"{num:02d}"
    r1.font.name = FONT_MONO
    r1.font.size = Pt(10)
    r1.font.bold = True
    r1.font.color.rgb = accent
    r2 = p.add_run()
    r2.text = f" / {TOTAL_SLIDES:02d}"
    r2.font.name = FONT_MONO
    r2.font.size = Pt(10)
    r2.font.color.rgb = muted


def add_header(slide, section_tag, title, subtitle=None, is_dark=False):
    fg = LIGHT_TEXT if is_dark else DARK_TEXT
    muted = MUTED_ON_DARK if is_dark else MUTED_ON_LIGHT
    accent = ACCENT_DARK if is_dark else ACCENT_LIGHT
    add_rect(slide, MARGIN_X, Inches(0.55), Inches(0.32), Pt(3), fill_color=accent)
    add_text(slide, MARGIN_X + Inches(0.45), Inches(0.46), Inches(6.0), Inches(0.28),
             section_tag, size=10, color=accent, bold=True, font=FONT_MONO)
    add_text(slide, MARGIN_X, Inches(0.78), Inches(11.8), Inches(0.65),
             title, size=32, color=fg, bold=True, line_spacing=1.08)
    if subtitle:
        add_text(slide, MARGIN_X, Inches(1.38), Inches(11.5), Inches(0.42),
                 subtitle, size=14, color=muted, line_spacing=1.2)


def add_framed_image(slide, img_path, box_x, box_y, max_w, max_h, border_color, pad_in=0.05):
    """Places img_path centered inside (box_x, box_y, max_w, max_h) preserving exact aspect ratio."""
    with Image.open(img_path) as im:
        iw, ih = im.size
    aspect = iw / ih
    avail_w = max_w - Inches(pad_in * 2)
    avail_h = max_h - Inches(pad_in * 2)
    if (avail_w / avail_h) > aspect:
        pic_h = avail_h
        pic_w = pic_h * aspect
    else:
        pic_w = avail_w
        pic_h = pic_w / aspect
    frame_w = pic_w + Inches(pad_in * 2)
    frame_h = pic_h + Inches(pad_in * 2)
    fx = box_x + (max_w - frame_w) / 2
    fy = box_y + (max_h - frame_h) / 2
    add_rect(slide, fx, fy, frame_w, frame_h, fill_color=None, border_color=border_color, border_pt=1.0)
    slide.shapes.add_picture(img_path, fx + Inches(pad_in), fy + Inches(pad_in), width=pic_w, height=pic_h)
    return fx, fy, frame_w, frame_h


def add_point_item(slide, x, y, w, idx_str, heading, body, is_dark):
    fg = LIGHT_TEXT if is_dark else DARK_TEXT
    muted = MUTED_ON_DARK if is_dark else MUTED_ON_LIGHT
    border = DARK_BORDER if is_dark else LIGHT_BORDER
    accent = ACCENT_DARK if is_dark else ACCENT_LIGHT
    add_rect(slide, x, y, w, Pt(1), fill_color=border)
    add_text(slide, x, y + Inches(0.14), Inches(0.55), Inches(0.3),
             idx_str, size=11, color=accent, bold=True, font=FONT_MONO)
    add_text(slide, x + Inches(0.48), y + Inches(0.11), w - Inches(0.48), Inches(0.34),
             heading, size=15.5, color=fg, bold=True)
    add_text(slide, x + Inches(0.48), y + Inches(0.47), w - Inches(0.48), Inches(0.95),
             body, size=12.5, color=muted, line_spacing=1.28)


def build_deck():
    prs = Presentation()
    prs.slide_width = SLIDE_W
    prs.slide_height = SLIDE_H
    blank = prs.slide_layouts[6]

    # ── SLIDE 01: COVER (Dark Navy) ───────────────────────────────────────────
    s = prs.slides.add_slide(blank)
    set_bg(s, DARK_BG)
    add_rect(s, MARGIN_X, Inches(1.55), Inches(0.08), Inches(3.85), fill_color=ACCENT_DARK)
    add_text(s, MARGIN_X + Inches(0.35), Inches(1.58), Inches(8.0), Inches(0.35),
             "LOCAL-FIRST DESKTOP FOCUS ENGINE", size=11, color=ACCENT_DARK, bold=True, font=FONT_MONO)
    add_text(s, MARGIN_X + Inches(0.35), Inches(2.05), Inches(9.5), Inches(1.35),
             "OrbitCore", size=78, color=LIGHT_TEXT, bold=True, line_spacing=1.0)
    add_text(s, MARGIN_X + Inches(0.35), Inches(3.48), Inches(7.2), Inches(0.85),
             "Keyboard-first task tracker, active-window focus monitor,\nand 3D solar orbit widget — running 100% locally on Windows.",
             size=18, color=MUTED_ON_DARK, line_spacing=1.35)
    add_rect(s, MARGIN_X + Inches(0.35), Inches(4.78), Inches(6.9), Pt(1), fill_color=DARK_BORDER)
    add_text(s, MARGIN_X + Inches(0.35), Inches(4.95), Inches(8.5), Inches(0.35),
             "ELECTRON 42   /   REACT 19   /   THREE.JS   /   PYTHON   /   SQLITE WAL",
             size=10.5, color=LIGHT_TEXT, font=FONT_MONO)

    # Geometric flat orbit motif on the right (no gradients, no shadows)
    cx, cy = Inches(10.55), Inches(3.55)
    ring_outer = s.shapes.add_shape(MSO_SHAPE.OVAL, cx - Inches(1.75), cy - Inches(1.75), Inches(3.5), Inches(3.5))
    ring_outer.fill.background()
    ring_outer.line.color.rgb = DARK_BORDER
    ring_outer.line.width = Pt(1.5)
    disable_shadow(ring_outer)
    ring_mid = s.shapes.add_shape(MSO_SHAPE.OVAL, cx - Inches(1.15), cy - Inches(1.15), Inches(2.3), Inches(2.3))
    ring_mid.fill.background()
    ring_mid.line.color.rgb = LIGHT_TEXT
    ring_mid.line.width = Pt(1.2)
    disable_shadow(ring_mid)
    sun = s.shapes.add_shape(MSO_SHAPE.OVAL, cx - Inches(0.42), cy - Inches(0.42), Inches(0.84), Inches(0.84))
    sun.fill.solid()
    sun.fill.fore_color.rgb = ACCENT_DARK
    sun.line.fill.background()
    disable_shadow(sun)
    p1 = s.shapes.add_shape(MSO_SHAPE.OVAL, cx + Inches(0.95), cy - Inches(0.65), Inches(0.30), Inches(0.30))
    p1.fill.solid()
    p1.fill.fore_color.rgb = LIGHT_TEXT
    p1.line.fill.background()
    disable_shadow(p1)
    p2 = s.shapes.add_shape(MSO_SHAPE.OVAL, cx - Inches(1.62), cy + Inches(0.70), Inches(0.20), Inches(0.20))
    p2.fill.solid()
    p2.fill.fore_color.rgb = LIGHT_TEXT
    p2.line.fill.background()
    disable_shadow(p2)

    add_footer(s, 1, True)

    # ── SLIDE 02: THE PROBLEM (Light Slate-White) ─────────────────────────────
    s = prs.slides.add_slide(blank)
    set_bg(s, LIGHT_BG)
    add_header(s, "01 / PROBLEM", "Focus Tools Fail When They Add Friction",
               "Students and engineers lose deep work to fragmented apps, cloud bloat, and passive checklists.", False)

    cols = [
        ("01", "Context-Switching Tax",
         "Alt-tabbing between tasks, timers, and analytics breaks working memory.\n\nMost tools sit inside a browser tab right next to distractions."),
        ("02", "Cloud & Subscription Bloat",
         "Simple daily task trackers push accounts, sync delays, and telemetry.\n\nActivity logs and study schedules should stay private on disk."),
        ("03", "Passive Checklists",
         "Static to-do lists cannot tell when you drift into another window.\n\nWithout gentle enforcement and real time logs, planning stays disconnected from execution."),
    ]
    cw = Inches(3.78)
    gap = Inches(0.34)
    cy_top = Inches(2.25)
    ch = Inches(3.95)
    for i, (num, head, desc) in enumerate(cols):
        x = MARGIN_X + i * (cw + gap)
        add_rect(s, x, cy_top, cw, ch, fill_color=LIGHT_CARD, border_color=LIGHT_BORDER, border_pt=1.0)
        add_rect(s, x, cy_top, cw, Pt(3.5), fill_color=ACCENT_LIGHT)
        add_text(s, x + Inches(0.32), cy_top + Inches(0.38), Inches(1.0), Inches(0.45),
                 num, size=24, color=ACCENT_LIGHT, bold=True, font=FONT_MONO)
        add_text(s, x + Inches(0.32), cy_top + Inches(1.02), cw - Inches(0.64), Inches(0.72),
                 head, size=17.5, color=DARK_TEXT, bold=True, line_spacing=1.15)
        add_text(s, x + Inches(0.32), cy_top + Inches(1.88), cw - Inches(0.64), Inches(1.85),
                 desc, size=13, color=MUTED_ON_LIGHT, line_spacing=1.35)

    add_footer(s, 2, False)

    # ── SLIDE 03: WHAT ORBITCORE DOES (Dark Navy) ─────────────────────────────
    s = prs.slides.add_slide(blank)
    set_bg(s, DARK_BG)
    add_header(s, "02 / OVERVIEW", "What OrbitCore Does",
               "One lightweight Windows app combining task capture, real focus tracking, analytics, and spatial awareness.", True)

    cards = [
        ("01", "Today & Daily Review Workspace",
         "Keyboard-first capture (Ctrl+N), priority badges with redundant icons, Quick Wins (Ctrl+Q), and a Daily Review checklist with Top 3 Outcomes."),
        ("02", "Active Window Focus Monitor",
         "Python daemon inspects the active Windows foreground process against your approved app list, triggering advisory nudges or hard-block refocusing."),
        ("03", "Rollup-Backed Focus Analytics",
         "Single-writer SQLite WAL database maintains a daily_focus rollup table powering instant 30-day heatmaps, completion rates, streaks, and CSV export."),
        ("04", "3D Solar Orbit Desktop Widget",
         "Press Ctrl+O to switch to a frameless, translucent Three.js mini-widget where each active task orbits as a priority-mapped planet at 30 FPS."),
    ]
    qw = Inches(5.84)
    qh = Inches(2.02)
    qx_gap = Inches(0.35)
    qy_gap = Inches(0.32)
    for i, (num, head, desc) in enumerate(cards):
        col = i % 2
        row = i // 2
        x = MARGIN_X + col * (qw + qx_gap)
        y = Inches(2.15) + row * (qh + qy_gap)
        add_rect(s, x, y, qw, qh, fill_color=DARK_CARD, border_color=DARK_BORDER, border_pt=1.0)
        add_rect(s, x, y, Inches(0.06), qh, fill_color=ACCENT_DARK)
        add_text(s, x + Inches(0.32), y + Inches(0.28), Inches(0.6), Inches(0.32),
                 num, size=11, color=ACCENT_DARK, bold=True, font=FONT_MONO)
        add_text(s, x + Inches(0.32), y + Inches(0.60), qw - Inches(0.55), Inches(0.42),
                 head, size=18, color=LIGHT_TEXT, bold=True)
        add_text(s, x + Inches(0.32), y + Inches(1.06), qw - Inches(0.58), Inches(0.8),
                 desc, size=13, color=MUTED_ON_DARK, line_spacing=1.32)

    add_footer(s, 3, True)

    # ── SLIDE 04: TODAY WORKSPACE SCREENSHOT 01 (Light Slate-White) ───────────
    s = prs.slides.add_slide(blank)
    set_bg(s, LIGHT_BG)
    add_header(s, "03 / PRODUCT TOUR", "Today Workspace",
               "Clear visual hierarchy puts one active focus action front and center.", False)

    add_framed_image(s, os.path.join(SHOTS, "01-today-dashboard.png"),
                     MARGIN_X, Inches(1.98), Inches(7.75), Inches(4.68), LIGHT_BORDER)
    rx = Inches(8.72)
    rw = Inches(3.96)
    add_point_item(s, rx, Inches(2.10), rw, "01", "Single Primary CTA",
                   "Focus on the task row is the only filled high-emphasis button. Secondary actions stay quiet and tonal.", False)
    add_point_item(s, rx, Inches(3.60), rw, "02", "Always-Visible Focus Pill",
                   "Sticky FocusStatusBar displays the active task and elapsed minutes with an Esc exit button.", False)
    add_point_item(s, rx, Inches(5.10), rw, "03", "Daily Review & Quick Wins",
                   "Right-column checklist tracks Top 3 Outcomes and daily streaks without cluttering active tasks.", False)

    add_footer(s, 4, False)

    # ── SLIDE 05: PROGRESSIVE CAPTURE & INSIGHTS SCREENSHOT 02 (Dark Navy) ────
    s = prs.slides.add_slide(blank)
    set_bg(s, DARK_BG)
    add_header(s, "04 / PRODUCT TOUR", "Progressive Capture & Daily Insights",
               "Fields stay tucked away until needed, reducing visual noise and working memory load.", True)

    lx = MARGIN_X
    lw = Inches(3.96)
    add_point_item(s, lx, Inches(2.10), lw, "01", "Quick-Capture Bar (Ctrl+N)",
                   "Single-line input expands Due Date, Tags, Priority, and Schedule only when focused or clicked.", True)
    add_point_item(s, lx, Inches(3.60), lw, "02", "Inline Validation",
                   "Explicit <label> bindings, required checks on submit, and 44x44px hit targets keep entry error-free.", True)
    add_point_item(s, lx, Inches(5.10), lw, "03", "Flattened Daily Insights",
                   "No nested card clutter — Peak Focus Time, Top Task, and Distractions share one panel with 1px dividers.", True)

    add_framed_image(s, os.path.join(SHOTS, "02-quick-capture-insights.png"),
                     Inches(4.93), Inches(1.98), Inches(7.75), Inches(4.68), DARK_BORDER)

    add_footer(s, 5, True)

    # ── SLIDE 06: ANALYTICS DASHBOARD SCREENSHOT 03 (Light Slate-White) ───────
    s = prs.slides.add_slide(blank)
    set_bg(s, LIGHT_BG)
    add_header(s, "05 / PRODUCT TOUR", "Focus Analytics & Heatmap",
               "Instant metrics backed by SQLite daily_focus rollups instead of slow full-table scans.", False)

    add_framed_image(s, os.path.join(SHOTS, "03-analytics-dashboard.png"),
                     MARGIN_X, Inches(1.98), Inches(7.75), Inches(4.68), LIGHT_BORDER)
    add_point_item(s, rx, Inches(2.10), rw, "01", "Unified 3-Column Strip",
                   "Focus Time Today, Task Completion, and Current Streak sit in one panel with tabular monospace numerals.", False)
    add_point_item(s, rx, Inches(3.60), rw, "02", "30-Day Productivity Heatmap",
                   "Visualizes daily intensity directly from SQLite rollups, with an actionable empty-state CTA to begin focusing.", False)
    add_point_item(s, rx, Inches(5.10), rw, "03", "Focus Ratio & CSV Export",
                   "Compares focused vs. distracted minutes and exports raw local logs with one click.", False)

    add_footer(s, 6, False)

    # ── SLIDE 07: 3D SOLAR ORBIT MODE SCREENSHOT 06 (Dark Navy) ───────────────
    s = prs.slides.add_slide(blank)
    set_bg(s, DARK_BG)
    add_header(s, "06 / PRODUCT TOUR", "3D Solar Orbit Mode (Ctrl+O)",
               "A calm spatial HUD that keeps your highest-priority work visible without stealing focus.", True)

    add_framed_image(s, os.path.join(SHOTS, "06-orbit-3d-mode.png"),
                     MARGIN_X, Inches(1.98), Inches(7.35), Inches(4.68), DARK_BORDER)
    ox = Inches(8.35)
    ow = Inches(4.33)
    add_point_item(s, ox, Inches(2.10), ow, "01", "Priority-Mapped Orbits",
                   "High, Medium, and Low priority tasks orbit at distinct radii, sizes, colors, and speeds with hover tooltips.", True)
    add_point_item(s, ox, Inches(3.60), ow, "02", "Frameless Desktop Widget",
                   "Supports Always-on-Top overlay, floating window, or PowerShell-pinned desktop backdrop mode.", True)
    add_point_item(s, ox, Inches(5.10), ow, "03", "Engineered for Low Overhead",
                   "30 FPS render cap, 3-layer starfield, rAF-throttled raycasting, visibility pause, and 50-planet cap.", True)

    add_footer(s, 7, True)

    # ── SLIDE 08: THEMES & SETTINGS SCREENSHOTS 04 & 05 (Light Slate-White) ───
    s = prs.slides.add_slide(blank)
    set_bg(s, LIGHT_BG)
    add_header(s, "07 / ACCESSIBILITY & THEMES", "WCAG 2.2 AA Themes & Settings",
               "Six semantic palettes with real-token preview swatches and zero-shift monospace sliders.", False)

    add_framed_image(s, os.path.join(SHOTS, "04-settings-themes.png"),
                     MARGIN_X, Inches(1.96), Inches(5.82), Inches(3.75), LIGHT_BORDER)
    add_framed_image(s, os.path.join(SHOTS, "05-light-theme-today.png"),
                     MARGIN_X + Inches(6.21), Inches(1.96), Inches(5.82), Inches(3.75), LIGHT_BORDER)

    add_text(s, MARGIN_X, Inches(5.78), Inches(5.82), Inches(0.28),
             "FIG 04  —  Settings: 6 Theme Preview Cards (Dark & Light)", size=10, color=MUTED_ON_LIGHT, font=FONT_MONO)
    add_text(s, MARGIN_X + Inches(6.21), Inches(5.78), Inches(5.82), Inches(0.28),
             "FIG 05  —  Today Workspace in Light Teal (WCAG 2.2 AA)", size=10, color=MUTED_ON_LIGHT, font=FONT_MONO)

    add_rect(s, MARGIN_X, Inches(6.14), SLIDE_W - MARGIN_X * 2, Inches(0.54),
             fill_color=LIGHT_CARD, border_color=LIGHT_BORDER, border_pt=1.0)
    add_text(s, MARGIN_X + Inches(0.20), Inches(6.14), SLIDE_W - MARGIN_X * 2 - Inches(0.40), Inches(0.54),
             "Offline Plus Jakarta Sans + JetBrains Mono   |   44x44px Hit Targets   |   Instant :focus-visible Rings   |   prefers-reduced-motion",
             size=9.8, color=DARK_TEXT, bold=True, font=FONT_MONO, align=PP_ALIGN.CENTER, valign=MSO_ANCHOR.MIDDLE)

    add_footer(s, 8, False)

    # ── SLIDE 09: SYSTEM ARCHITECTURE DIAGRAM (Dark Navy) ─────────────────────
    s = prs.slides.add_slide(blank)
    set_bg(s, DARK_BG)
    add_header(s, "08 / HOW IT WORKS", "Multi-Process System Architecture",
               "Strict process isolation connects a responsive React UI to a single-writer Python SQLite backend.", True)

    nodes = [
        ("REACT 19\nRENDERER", "src/pages/\nThree.js · Vite 8", "UI & 3D HUD"),
        ("CONTEXT\nBRIDGE", "electron/\npreload.js", "IPC Whitelist"),
        ("ELECTRON\nMAIN", "electron/\nmain.js", "Router & Logs"),
        ("PYTHON\nMONITOR", "server/\nmonitor.py", "Win32 Tracker"),
        ("SINGLE-WRITER\nDB WORKER", "server/\ndbworker.py", "queue.Queue"),
        ("SQLITE\nWAL DB", "server/\ndb.py", "user_version=2"),
    ]
    nw = Inches(1.76)
    nh = Inches(2.05)
    ngap = Inches(0.29)
    ny = Inches(2.55)
    for i, (ntitle, npath, nrole) in enumerate(nodes):
        nx = MARGIN_X + i * (nw + ngap)
        border = ACCENT_DARK if i == 3 else DARK_BORDER
        add_rect(s, nx, ny, nw, nh, fill_color=DARK_CARD, border_color=border, border_pt=1.5 if i == 3 else 1.0)
        add_rect(s, nx, ny, nw, Pt(3), fill_color=ACCENT_DARK if i in (0, 3, 5) else LIGHT_TEXT)
        add_text(s, nx + Inches(0.14), ny + Inches(0.26), nw - Inches(0.28), Inches(0.66),
                 ntitle, size=12.5, color=LIGHT_TEXT, bold=True, align=PP_ALIGN.CENTER, line_spacing=1.18)
        add_text(s, nx + Inches(0.14), ny + Inches(1.06), nw - Inches(0.28), Inches(0.55),
                 npath, size=10, color=MUTED_ON_DARK, font=FONT_MONO, align=PP_ALIGN.CENTER, line_spacing=1.22)
        add_text(s, nx + Inches(0.14), ny + Inches(1.66), nw - Inches(0.28), Inches(0.28),
                 nrole, size=9.5, color=ACCENT_DARK, bold=True, font=FONT_MONO, align=PP_ALIGN.CENTER)

        if i < len(nodes) - 1:
            ax = nx + nw + Inches(0.05)
            arr = s.shapes.add_shape(MSO_SHAPE.RIGHT_ARROW, ax, ny + Inches(0.92), Inches(0.19), Inches(0.20))
            arr.fill.solid()
            arr.fill.fore_color.rgb = ACCENT_DARK
            arr.line.fill.background()
            disable_shadow(arr)

    strip_y = Inches(5.12)
    specs = [
        ("contextIsolation: true", "No Node.js in renderer; all IPC validated against allowedActions."),
        ("NDJSON over stdio", "Newline-delimited JSON links Electron Main to Python with startup queuing."),
        ("WAL + Single Writer", "One persistent connection prevents SQLite lock contention across threads."),
    ]
    sw = Inches(3.84)
    sgap = Inches(0.25)
    for i, (st, sd) in enumerate(specs):
        sx = MARGIN_X + i * (sw + sgap)
        add_rect(s, sx, strip_y, sw, Inches(1.22), fill_color=DARK_CARD, border_color=DARK_BORDER, border_pt=1.0)
        add_text(s, sx + Inches(0.24), strip_y + Inches(0.20), sw - Inches(0.48), Inches(0.32),
                 st, size=12, color=ACCENT_DARK, bold=True, font=FONT_MONO)
        add_text(s, sx + Inches(0.24), strip_y + Inches(0.56), sw - Inches(0.48), Inches(0.58),
                 sd, size=11.5, color=MUTED_ON_DARK, line_spacing=1.25)

    add_footer(s, 9, True)

    # ── SLIDE 10: FOCUS ENGINE & BATCHED IPC (Light Slate-White) ──────────────
    s = prs.slides.add_slide(blank)
    set_bg(s, LIGHT_BG)
    add_header(s, "09 / HOW IT WORKS", "Focus Engine & Batched IPC",
               "Event-driven session control and delta messaging keep CPU and memory overhead minimal.", False)

    pw = Inches(5.84)
    ph = Inches(4.45)
    py = Inches(2.05)

    # Left Panel: Active Window Enforcement
    add_rect(s, MARGIN_X, py, pw, ph, fill_color=LIGHT_CARD, border_color=LIGHT_BORDER, border_pt=1.0)
    add_rect(s, MARGIN_X, py, pw, Pt(3.5), fill_color=ACCENT_LIGHT)
    add_text(s, MARGIN_X + Inches(0.34), py + Inches(0.30), pw - Inches(0.68), Inches(0.4),
             "Active Window Enforcement", size=19, color=DARK_TEXT, bold=True)
    left_rows = [
        ("Session Lifecycle", "threading.Event + session ID prevents duplicate polling loops."),
        ("Lazy Win32 Imports", "pywin32, psutil, and DDG load only on first use."),
        ("Advisory & Hard-Block", "Flags off-task apps against approved target_apps."),
        ("Automatic Safety Stops", "30-min idle auto-pause plus configurable autoStopMinutes."),
        ("Atomic Rollup Flushes", "time_logs + daily_focus flush every 15s and on exit."),
    ]
    for i, (h, b) in enumerate(left_rows):
        ry = py + Inches(0.92) + i * Inches(0.68)
        add_rect(s, MARGIN_X + Inches(0.34), ry + Inches(0.08), Inches(0.08), Inches(0.08), fill_color=ACCENT_LIGHT)
        add_text(s, MARGIN_X + Inches(0.56), ry, pw - Inches(0.9), Inches(0.28),
                 h, size=13, color=DARK_TEXT, bold=True)
        add_text(s, MARGIN_X + Inches(0.56), ry + Inches(0.27), pw - Inches(0.9), Inches(0.34),
                 b, size=11.2, color=MUTED_ON_LIGHT, line_spacing=1.2)

    # Right Panel: Batched & Delta IPC
    rx_p = MARGIN_X + pw + Inches(0.35)
    add_rect(s, rx_p, py, pw, ph, fill_color=LIGHT_CARD, border_color=LIGHT_BORDER, border_pt=1.0)
    add_rect(s, rx_p, py, pw, Pt(3.5), fill_color=DARK_TEXT)
    add_text(s, rx_p + Inches(0.34), py + Inches(0.30), pw - Inches(0.68), Inches(0.4),
             "Batched & Delta IPC Channels", size=19, color=DARK_TEXT, bold=True)
    right_rows = [
        ("getBootstrap -> bootstrap", "Single startup payload replaces three separate round trips."),
        ("getTaskList -> tasks-page", "Paginated slim rows with Show More loading for large backlogs."),
        ("task-upserted / removed", "Delta patches update the keyed Map store without full reloads."),
        ("monitor-update / focus-tick", "Emits only on window state change; ticks every 15s while visible."),
        ("Visibility-Aware broadcast", "Skips sending ticks and heartbeats to hidden Electron windows."),
    ]
    for i, (h, b) in enumerate(right_rows):
        ry = py + Inches(0.92) + i * Inches(0.68)
        add_rect(s, rx_p + Inches(0.34), ry + Inches(0.08), Inches(0.08), Inches(0.08), fill_color=DARK_TEXT)
        add_text(s, rx_p + Inches(0.56), ry, pw - Inches(0.9), Inches(0.28),
                 h, size=12, color=DARK_TEXT, bold=True, font=FONT_MONO)
        add_text(s, rx_p + Inches(0.56), ry + Inches(0.26), pw - Inches(0.9), Inches(0.38),
                 b, size=11.5, color=MUTED_ON_LIGHT, line_spacing=1.2)

    add_footer(s, 10, False)

    # ── SLIDE 11: PERFORMANCE & RELIABILITY (Dark Navy) ───────────────────────
    s = prs.slides.add_slide(blank)
    set_bg(s, DARK_BG)
    add_header(s, "10 / PERFORMANCE", "Engineered Performance & Budgets",
               "Measured budgets enforced via ORBIT_PERF=1 instrumentation and a 200k-log seed database.", True)

    kpis = [
        ("< 150 MB", "Orbit Mode RAM Target", "Frameless WebGL widget stays lightweight alongside active dev tools."),
        ("30 FPS", "Capped WebGL Loop", "Automatic visibilitychange pause, 3-layer starfield, 50-planet cap."),
        ("v2", "SQLite Schema Rollups", "PRAGMA user_version = 2 with daily_focus table & partial deadline index."),
        ("<= 6/min", "Focus Renderer Commits", "Isolated FocusStatusBar timer & ref-tracked idle detection prevent thrash."),
    ]
    kw = Inches(2.82)
    kgap = Inches(0.25)
    ky = Inches(2.15)
    kh = Inches(2.85)
    for i, (val, label, desc) in enumerate(kpis):
        x = MARGIN_X + i * (kw + kgap)
        add_rect(s, x, ky, kw, kh, fill_color=DARK_CARD, border_color=DARK_BORDER, border_pt=1.0)
        add_rect(s, x, ky, kw, Pt(3), fill_color=ACCENT_DARK)
        add_text(s, x + Inches(0.26), ky + Inches(0.45), kw - Inches(0.52), Inches(0.75),
                 val, size=36, color=LIGHT_TEXT, bold=True, font=FONT_MONO)
        add_text(s, x + Inches(0.26), ky + Inches(1.28), kw - Inches(0.52), Inches(0.38),
                 label, size=13.5, color=ACCENT_DARK, bold=True)
        add_text(s, x + Inches(0.26), ky + Inches(1.75), kw - Inches(0.52), Inches(0.9),
                 desc, size=12, color=MUTED_ON_DARK, line_spacing=1.3)

    by = Inches(5.38)
    add_rect(s, MARGIN_X, by, SLIDE_W - MARGIN_X * 2, Inches(1.12), fill_color=DARK_CARD, border_color=DARK_BORDER, border_pt=1.0)
    highlights = [
        ("Startup Milestones", "app-ready, dashboard-created, python-spawned, and python-db-ready marks logged when ORBIT_PERF=1."),
        ("Async Main Process", "1s buffered async log writer + sync flush on quit, async PowerShell pinning, and async file dialogs."),
        ("Hardened SQLite", "Parameterized queries + EDITABLE_TASK_FIELDS column whitelist close SQL injection paths."),
    ]
    hw = Inches(3.70)
    for i, (ht, hd) in enumerate(highlights):
        hx = MARGIN_X + Inches(0.28) + i * (hw + Inches(0.20))
        add_text(s, hx, by + Inches(0.18), hw, Inches(0.28), ht, size=12, color=LIGHT_TEXT, bold=True)
        add_text(s, hx, by + Inches(0.48), hw, Inches(0.52), hd, size=10.8, color=MUTED_ON_DARK, line_spacing=1.22)

    add_footer(s, 11, True)

    # ── SLIDE 12: CORE BENEFITS (Light Slate-White) ───────────────────────────
    s = prs.slides.add_slide(blank)
    set_bg(s, LIGHT_BG)
    add_header(s, "11 / BENEFITS", "Why OrbitCore Matters",
               "Designed around human attention limits, data ownership, and everyday desktop reliability.", False)

    benefits = [
        ("01", "100% Local & Private",
         "Zero accounts, zero cloud sync, zero telemetry. Every task, focus session, and analytics rollup lives in one local SQLite WAL file you own and can export."),
        ("02", "Offline-First Desktop Speed",
         "Self-hosted Plus Jakarta Sans and bundled JetBrains Mono load immediately with no CDN dependency. Vite 8 code-splits Three.js and heavy modals for snappy boot."),
        ("03", "Accessible, Low-Friction UX",
         "WCAG 2.2 AA contrast across 6 themes, keyboard shortcuts (Ctrl+N, Ctrl+O, Ctrl+Q, ?), 44x44px hit targets, instant focus rings, and reduced-motion fallbacks."),
        ("04", "Clean, Maintainable Architecture",
         "Strict separation across electron/, server/, and src/ with documented IPC contracts, single-writer DB access, and repeatable benchmark seeding."),
    ]
    for i, (num, head, desc) in enumerate(benefits):
        col = i % 2
        row = i // 2
        x = MARGIN_X + col * (qw + qx_gap)
        y = Inches(2.15) + row * (qh + qy_gap)
        add_rect(s, x, y, qw, qh, fill_color=LIGHT_CARD, border_color=LIGHT_BORDER, border_pt=1.0)
        add_rect(s, x, y, Inches(0.06), qh, fill_color=ACCENT_LIGHT)
        add_text(s, x + Inches(0.32), y + Inches(0.28), Inches(0.6), Inches(0.32),
                 num, size=11, color=ACCENT_LIGHT, bold=True, font=FONT_MONO)
        add_text(s, x + Inches(0.32), y + Inches(0.58), qw - Inches(0.55), Inches(0.42),
                 head, size=18.5, color=DARK_TEXT, bold=True)
        add_text(s, x + Inches(0.32), y + Inches(1.06), qw - Inches(0.58), Inches(0.82),
                 desc, size=13, color=MUTED_ON_LIGHT, line_spacing=1.32)

    add_footer(s, 12, False)

    # ── SLIDE 13: CLEAN PROJECT STRUCTURE (Dark Navy) ─────────────────────────
    s = prs.slides.add_slide(blank)
    set_bg(s, DARK_BG)
    add_header(s, "12 / ARCHITECTURE MAP", "Clean Project Structure",
               "Reorganized into clear domain boundaries mirroring modern full-stack conventions.", True)

    tree_text = (
        "orbitcore/\n"
        "├── docs/\n"
        "│   ├── screenshots/         # 01–06 captures\n"
        "│   ├── ARCHITECTURE.md      # Process & IPC spec\n"
        "│   ├── PROJECT_CONVENTION.md\n"
        "│   └── OrbitCore_Presentation.pptx\n"
        "├── electron/                # Desktop shell\n"
        "│   ├── main.js              # Lifecycle & router\n"
        "│   └── preload.js           # contextBridge API\n"
        "├── public/\n"
        "│   ├── fonts/               # Plus Jakarta Sans\n"
        "│   ├── reminders/           # 25 local prompts\n"
        "│   ├── favicon.svg\n"
        "│   └── og-preview.svg\n"
        "├── scripts/                 # Build, seed & QA\n"
        "├── server/                  # Python + SQLite\n"
        "│   ├── db.py                # WAL schema & rollups\n"
        "│   ├── dbworker.py          # Single-writer queue\n"
        "│   └── monitor.py           # Active-window loop\n"
        "├── src/                     # React 19 frontend\n"
        "│   ├── components/layout/   # Status bar, overlays\n"
        "│   ├── components/ui/       # TaskRow, modals\n"
        "│   ├── data/                # themes.js, priority.js\n"
        "│   ├── hooks/               # useTheme.js\n"
        "│   ├── pages/               # Dashboard, Analytics, Settings, Orbit\n"
        "│   ├── services/            # electronBridge.js\n"
        "│   └── styles/              # tokens & a11y CSS\n"
        "├── PROJECT_MAP.md\n"
        "└── README.md"
    )
    add_rect(s, MARGIN_X, Inches(1.98), Inches(6.95), Inches(4.72),
             fill_color=DARK_CARD, border_color=DARK_BORDER, border_pt=1.0)
    add_rect(s, MARGIN_X, Inches(1.98), Inches(6.95), Pt(3), fill_color=ACCENT_DARK)
    add_text(s, MARGIN_X + Inches(0.28), Inches(2.14), Inches(6.45), Inches(4.42),
             tree_text, size=8.6, color=LIGHT_TEXT, font=FONT_MONO, line_spacing=1.09)

    sx_r = Inches(7.95)
    sw_r = Inches(4.73)
    layers = [
        ("electron/", "Shell & Security Boundary",
         "Owns BrowserWindows, async logging, desktop pinning, and whitelisted IPC routing."),
        ("server/", "Local Data & Monitor Layer",
         "Single-writer SQLite WAL worker, versioned migrations, and lazy-loaded Win32 tracking."),
        ("src/", "Modular React 19 Frontend",
         "Separates route-level pages, layout chrome, reusable UI primitives, hooks, data, and services."),
        ("docs/ & public/", "Assets & Onboarding",
         "Self-hosted fonts, SVGs, zero-padded screenshots, conventions, and PROJECT_MAP.md."),
    ]
    for i, (tag, head, desc) in enumerate(layers):
        ly = Inches(2.05) + i * Inches(1.18)
        add_rect(s, sx_r, ly, sw_r, Inches(1.02), fill_color=DARK_CARD, border_color=DARK_BORDER, border_pt=1.0)
        add_rect(s, sx_r, ly, Inches(0.06), Inches(1.02), fill_color=ACCENT_DARK if i < 3 else LIGHT_TEXT)
        add_text(s, sx_r + Inches(0.24), ly + Inches(0.14), Inches(1.8), Inches(0.26),
                 tag, size=10, color=ACCENT_DARK, bold=True, font=FONT_MONO)
        add_text(s, sx_r + Inches(0.24), ly + Inches(0.36), sw_r - Inches(0.42), Inches(0.28),
                 head, size=13.5, color=LIGHT_TEXT, bold=True)
        add_text(s, sx_r + Inches(0.24), ly + Inches(0.64), sw_r - Inches(0.42), Inches(0.34),
                 desc, size=10.8, color=MUTED_ON_DARK, line_spacing=1.18)

    add_footer(s, 13, True)

    # ── SLIDE 14: TECH STACK & ROADMAP (Light Slate-White) ────────────────────
    s = prs.slides.add_slide(blank)
    set_bg(s, LIGHT_BG)
    add_header(s, "13 / STACK & ROADMAP", "Technology Stack & Next Milestones",
               "Modern, battle-tested local-first technologies paired with a focused product roadmap.", False)

    tx = MARGIN_X
    tw = Inches(5.85)
    ty = Inches(2.06)
    stack_rows = [
        ("Desktop Shell", "Electron 42 (contextIsolation, async IPC)"),
        ("UI Framework", "React 19 + Vite 8 (Rolldown code-splitting)"),
        ("3D Engine", "Three.js (30 FPS cap, rAF raycasting)"),
        ("Styling & Fonts", "Tailwind CSS 3, Plus Jakarta Sans, JetBrains Mono"),
        ("Backend Monitor", "Python 3.10+, pywin32, psutil, PyInstaller"),
        ("Database", "SQLite 3 (WAL mode, daily_focus rollups)"),
        ("QA & Tooling", "Playwright Chromium, python-pptx, ORBIT_PERF=1"),
    ]
    row_h = Inches(0.45)
    add_rect(s, tx, ty, tw, row_h, fill_color=DARK_BG)
    add_text(s, tx + Inches(0.22), ty + Inches(0.11), Inches(1.9), Inches(0.26),
             "LAYER", size=10, color=ACCENT_DARK, bold=True, font=FONT_MONO)
    add_text(s, tx + Inches(2.15), ty + Inches(0.11), Inches(3.5), Inches(0.26),
             "TECHNOLOGY", size=10, color=LIGHT_TEXT, bold=True, font=FONT_MONO)
    for i, (layer, tech) in enumerate(stack_rows):
        ry = ty + (i + 1) * row_h
        bg = LIGHT_CARD if i % 2 == 0 else LIGHT_BG
        add_rect(s, tx, ry, tw, row_h, fill_color=bg, border_color=LIGHT_BORDER, border_pt=0.75)
        add_text(s, tx + Inches(0.22), ry + Inches(0.10), Inches(1.9), Inches(0.26),
                 layer, size=11.5, color=DARK_TEXT, bold=True)
        add_text(s, tx + Inches(2.15), ry + Inches(0.10), Inches(3.55), Inches(0.26),
                 tech, size=11.2, color=MUTED_ON_LIGHT)

    rmx = Inches(6.90)
    rmw = Inches(5.78)
    add_text(s, rmx, Inches(2.10), rmw, Inches(0.32),
             "PLANNED ROADMAP", size=10.5, color=ACCENT_LIGHT, bold=True, font=FONT_MONO)
    roadmap = [
        ("01", "Projects Sidebar", "Focused 5–8 project cap to keep weekly work scannable."),
        ("02", "Suggested Tag Set", "Quick presets (@waiting, @review, @blocked, @today)."),
        ("03", "Read-Only Calendar Export", "One-way Google Calendar export without cloud lock-in."),
        ("04", "Automated Integration Suite", "End-to-end Electron + Python IPC contract test runner."),
    ]
    for i, (num, head, desc) in enumerate(roadmap):
        ry = Inches(2.50) + i * Inches(0.84)
        add_rect(s, rmx, ry, rmw, Inches(0.72), fill_color=LIGHT_CARD, border_color=LIGHT_BORDER, border_pt=0.75)
        add_text(s, rmx + Inches(0.22), ry + Inches(0.20), Inches(0.45), Inches(0.32),
                 num, size=12, color=ACCENT_LIGHT, bold=True, font=FONT_MONO)
        add_text(s, rmx + Inches(0.72), ry + Inches(0.11), rmw - Inches(0.9), Inches(0.28),
                 head, size=13, color=DARK_TEXT, bold=True)
        add_text(s, rmx + Inches(0.72), ry + Inches(0.38), rmw - Inches(0.9), Inches(0.28),
                 desc, size=11.2, color=MUTED_ON_LIGHT)

    by_end = Inches(6.05)
    add_rect(s, MARGIN_X, by_end, SLIDE_W - MARGIN_X * 2, Inches(0.68), fill_color=DARK_BG)
    add_rect(s, MARGIN_X, by_end, Inches(0.10), Inches(0.68), fill_color=ACCENT_DARK)
    add_text(s, MARGIN_X + Inches(0.35), by_end + Inches(0.20), Inches(7.0), Inches(0.32),
             "OrbitCore — Focus locally. Ship deeply.", size=15, color=LIGHT_TEXT, bold=True)
    add_text(s, SLIDE_W - MARGIN_X - Inches(4.5), by_end + Inches(0.22), Inches(4.25), Inches(0.28),
             "github.com/raeyyanhabib/orbitcore", size=11, color=ACCENT_DARK, bold=True, font=FONT_MONO, align=PP_ALIGN.RIGHT)

    add_footer(s, 14, False)

    os.makedirs(os.path.dirname(OUT_PATH), exist_ok=True)
    prs.save(OUT_PATH)
    print(f"Saved presentation ({len(prs.slides)} slides): {OUT_PATH}")


if __name__ == "__main__":
    build_deck()
