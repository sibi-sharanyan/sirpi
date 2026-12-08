# Generates compositions/s1..s10.html from shared parts and the real capture data.
# Run from video/: python3 build-scenes.py
import json, datetime, html

cap = json.load(open("assets/capture/capture.json"))
invoices = json.loads(cap["texts"]["invoices"])
csv_lines = cap["texts"]["csv"].strip().split("\n")
C = "assets/capture/"

def day(iso):
    d = datetime.date.fromisoformat(iso)
    return f"{d.day} {d.strftime('%b')}"

FONTS = """
@font-face { font-family: "Iowan Old Style"; src: local("Iowan Old Style"), local("IowanOldStyle-Roman"); font-weight: 400; }
@font-face { font-family: "Avenir Next"; src: local("AvenirNext-Regular"), local("Avenir Next"); font-weight: 400; }
@font-face { font-family: "Avenir Next"; src: local("AvenirNext-DemiBold"), local("Avenir Next Demi Bold"); font-weight: 600; }
"""
BASE_CSS = """
#root { position: absolute; inset: 0; overflow: hidden; background: #e8ebe8; font-family: Outfit, sans-serif; color: #1b1e22; }
.cam { position: absolute; left: 0; top: 0; width: 1440px; height: 856px; transform-origin: 0 0; }
.win { position: absolute; inset: 0; border-radius: 14px; overflow: hidden; background: #fff;
  box-shadow: 0 40px 90px -24px rgba(18, 24, 21, 0.32), 0 0 0 1px rgba(0, 0, 0, 0.06); }
.bar { position: absolute; left: 0; top: 0; width: 1440px; height: 46px; background: #f4f5f3; border-bottom: 1px solid #e3e4e0; }
.dot { position: absolute; top: 17px; width: 12px; height: 12px; border-radius: 50%; background: #d4d6d1; }
.addr { position: absolute; left: 460px; top: 9px; width: 520px; height: 28px; border-radius: 8px; background: #fff;
  border: 1px solid #e3e4e0; font: 500 14px/26px Outfit, sans-serif; color: #5d636b; text-align: center; }
.view { position: absolute; left: 0; top: 46px; width: 1440px; height: 810px; overflow: hidden; background: #eef0ee; }
.view img { position: absolute; left: 0; top: 0; width: 1440px; height: 810px; }
.cap { position: absolute; left: 192px; top: 108px; background: #1b1e22; color: #fff; font: 600 44px/1.15 Outfit, sans-serif;
  letter-spacing: -0.02em; padding: 14px 26px 16px; border-radius: 14px; white-space: nowrap; opacity: 0; }
.cap span { display: inline-block; }
.cursor { position: absolute; left: 0; top: 0; width: 40px; height: 58px; filter: drop-shadow(0 6px 10px rgba(0, 0, 0, 0.28)); }
"""
HELPERS = """
const V = 46;
const F = { x: 132, y: 48, scale: 1.15 };
const cam = (cx, cy, s, fx, fy) => ({ x: fx - s * cx, y: fy - s * (cy + V), scale: s });
const at = (c, px, py) => ({ x: c.x + c.scale * px - 2, y: c.y + c.scale * (py + V) - 2 });
const toCss = (c, fx, fy) => ({ x: (fx - c.x) / c.scale, y: (fy - c.y) / c.scale - V });
function capIn(tl, sel, t) {
  tl.fromTo(sel, { opacity: 0 }, { opacity: 1, duration: 0.12, ease: "power2.out" }, t);
  tl.fromTo(sel + " span", { opacity: 0, filter: "blur(6px)" }, { opacity: 1, filter: "blur(0px)", duration: 0.13, stagger: 0.067, ease: "power2.out" }, t);
}
function capOut(tl, sel, t) { tl.to(sel, { opacity: 0, filter: "blur(8px)", duration: 0.2, ease: "power3.in" }, t); }
function click(tl, sel, t) {
  tl.to(sel, { scale: 0.86, transformOrigin: "2px 2px", duration: 0.08, ease: "power2.out" }, t);
  tl.to(sel, { scale: 1, duration: 0.14, ease: "power2.out" }, t + 0.08);
}
"""
CURSOR = '<svg class="cursor" id="{id}" viewBox="0 0 18 26"><path d="M1 1 L1 21.5 L6.2 16.6 L9.8 24.6 L13.2 23.1 L9.7 15.3 L16.4 15.3 Z" fill="#fff" stroke="#1b1e22" stroke-width="1.4" stroke-linejoin="round"/></svg>'

def words(text):
    return " ".join(f"<span>{html.escape(w)}</span>" for w in text.split(" "))

def cap(id, text):
    return f'<div class="cap" id="{id}">{words(text)}</div>'

def window(prefix, addr, view_inner, extra_bar=""):
    return f'''<div class="cam" id="{prefix}-cam"><div class="win">
  <div class="bar"><i class="dot" style="left:18px"></i><i class="dot" style="left:38px"></i><i class="dot" style="left:58px"></i>{extra_bar}<div class="addr" id="{prefix}-addr" data-layout-ignore>{addr}</div></div>
  <div class="view" id="{prefix}-view">{view_inner}</div>
</div></div>'''

def scene(sid, css, body, script, fonts=False):
    return f'''<template>
<style>
{FONTS if fonts else ""}{BASE_CSS}{css}
</style>
<div id="root" data-composition-id="{sid}" data-width="1920" data-height="1080">
{body}
</div>
<script>
(() => {{
{HELPERS}
const tl = gsap.timeline({{ paused: true }});
{script}
window.__timelines["{sid}"] = tl;
}})();
</script>
</template>
'''

scenes = {}

# ---------- s1: the overdue invoices are buried at the bottom ----------
rings = "".join(f'<div class="ring" style="top:{y-4}px"></div>' for y in (1501, 1549, 1835, 1978))
scenes["s1"] = scene("s1", """
#s1-scroll { position: absolute; left: 0; top: 0; width: 1440px; height: 2170px; }
#s1-scroll img { height: 2170px; }
.ring { position: absolute; left: 277px; width: 1118px; height: 56px; border: 3px solid #c62828; border-radius: 10px; opacity: 0; }
""", f"""
{window("s1", "localhost:4000/invoices", f'<div id="s1-scroll"><img src="{C}inv-full.png" alt="">{rings}</div>')}
{cap("s1-capA", "Alice checks overdue invoices every Monday")}
{cap("s1-capB", "They're always at the bottom")}
""", """
gsap.set("#s1-cam", { x: F.x, y: F.y, scale: F.scale });
tl.fromTo("#s1-capA", { opacity: 0 }, { opacity: 1, duration: 0.12 }, 0.2);
tl.fromTo("#s1-capA span", { color: "#6b7079" }, { color: "#ffffff", duration: 0.12, stagger: 0.08, ease: "none" }, 0.2);
tl.fromTo("#s1-scroll", { y: 0 }, { y: -1250, duration: 2.4, ease: "power2.inOut" }, 0.8);
capOut(tl, "#s1-capA", 2.9);
capIn(tl, "#s1-capB", 3.1);
tl.fromTo("#s1-scroll .ring", { opacity: 0, scale: 0.97 }, { opacity: 1, scale: 1, duration: 0.4, stagger: 0.1, ease: "expo.out" }, 3.55);
tl.to("#s1-capB", { opacity: 0, duration: 0.15, ease: "power2.in" }, 4.74);
tl.to("#s1-cam", { x: F.x - 560, filter: "blur(14px)", duration: 0.28, ease: "power3.in" }, 4.72);
""")

# ---------- s2: she asks; six weeks later it is still waiting ----------
weeks = "".join(f"<span>{n} week{'s' if n > 1 else ''}</span>" for n in range(1, 7))
thread = f'''<div class="card" id="{{p}}-card">
  <div class="msg"><div class="av">AM</div><div><p class="who">Alice Moreau <em>Mon 26 Oct</em></p>
    <p class="txt">Could overdue invoices show at the top? I miss them every Monday.</p></div></div>
  <div class="msg" id="{{p}}-reply"><div class="av bean"><i></i></div><div><p class="who">Halden team <em>Mon 26 Oct</em></p>
    <p class="txt">Thanks Alice! We've added it to the roadmap.</p>
    <div class="status"><b>Backlog</b><span class="roll" data-layout-ignore><span class="strip" id="{{p}}-strip">{weeks}</span></span><span class="tail">waiting</span></div></div></div>
</div>'''
THREAD_CSS = """
.card { position: absolute; left: 192px; top: 250px; width: 1240px; padding: 56px 60px 52px; background: #fff; border-radius: 28px;
  box-shadow: 0 40px 90px -24px rgba(18, 24, 21, 0.25), 0 0 0 1px rgba(0, 0, 0, 0.05); }
.msg { display: flex; gap: 28px; }
.msg + .msg { margin-top: 44px; padding-top: 44px; border-top: 1px solid #ebece9; }
.av { flex: none; width: 76px; height: 76px; border-radius: 50%; background: #3a2e28; color: #efe8e1; font: 600 28px/76px Outfit, sans-serif; text-align: center; letter-spacing: 0.04em; }
.av.bean { background: #251d19; position: relative; }
.av.bean i { position: absolute; left: 27px; top: 18px; width: 22px; height: 38px; border-radius: 50%; background: #b5322a; transform: rotate(28deg); }
.who { font: 600 30px/1.2 Outfit, sans-serif; }
.who em { font-style: normal; font-weight: 400; color: #8a8f96; margin-left: 12px; font-size: 28px; }
.txt { margin-top: 10px; font: 400 40px/1.35 Outfit, sans-serif; max-width: 1010px; }
.status { margin-top: 22px; display: flex; align-items: center; gap: 16px; font: 500 30px/1 Outfit, sans-serif; color: #6f6863; }
.status b { font-weight: 600; padding: 9px 16px; border-radius: 9px; background: #efeeea; color: #5d5650; }
.roll { display: inline-block; height: 36px; overflow: hidden; line-height: 36px; }
.strip { display: block; } .strip span { display: block; height: 36px; }
"""
scenes["s2"] = scene("s2", THREAD_CSS, f"""
{thread.replace("{p}", "s2")}
{cap("s2-capA", "She asked the Halden team")}
{cap("s2-capB", "Six weeks later, it's still waiting")}
""", """
tl.fromTo("#s2-card", { x: 300, opacity: 0.35, filter: "blur(14px)" }, { x: 0, opacity: 1, filter: "blur(0px)", duration: 0.32, ease: "power3.out" }, 0);
capIn(tl, "#s2-capA", 0.25);
tl.fromTo("#s2-reply", { y: 30, opacity: 0 }, { y: 0, opacity: 1, duration: 0.5, ease: "expo.out" }, 1.5);
capOut(tl, "#s2-capA", 2.3);
capIn(tl, "#s2-capB", 2.5);
for (let i = 1; i < 6; i++) tl.set("#s2-strip", { y: -36 * i }, 2.6 + i * 0.2);
""")

# ---------- s3: reveal, then the field collapses into the chat bubble ----------
scenes["s3"] = scene("s3", FONTS + THREAD_CSS + """
#s3-field { position: absolute; inset: 0; background: #2c7a69; }
#s3-title { position: absolute; left: 192px; top: 470px; color: #fff; font: 600 78px/1.1 Outfit, sans-serif; letter-spacing: -0.025em; white-space: nowrap; }
#s3-title span { display: inline-block; }
#s3-title .brand { font: 400 92px/1 "Iowan Old Style", serif; letter-spacing: 0; }
""", f"""
{thread.replace("{p}", "s3")}
{window("s3", "localhost:4000/invoices", f'<img src="{C}inv-plain.png" alt="">')}
<div id="s3-field"></div>
<div id="s3-title"><span>With</span> <span class="brand">sirpi,</span> <span>she</span> <span>changes</span> <span>it</span> <span>herself</span></div>
""", """
gsap.set("#s3-strip", { y: -180 });
gsap.set("#s3-cam", { x: F.x, y: F.y, scale: F.scale, opacity: 0 });
const bx = F.x + F.scale * 1396, by = F.y + F.scale * (766 + V);
tl.fromTo("#s3-field", { clipPath: "circle(0px at 1190px 735px)" }, { clipPath: "circle(2300px at 1190px 735px)", duration: 0.45, ease: "power2.inOut" }, 0);
tl.set("#s3-card", { opacity: 0 }, 0.5);
tl.set("#s3-cam", { opacity: 1 }, 0.5);
tl.fromTo("#s3-title span", { opacity: 0, filter: "blur(6px)" }, { opacity: 1, filter: "blur(0px)", duration: 0.14, stagger: 0.07, ease: "power2.out" }, 0.5);
tl.to("#s3-title", { opacity: 0, filter: "blur(8px)", duration: 0.2, ease: "power3.in" }, 2.75);
tl.to("#s3-field", { clipPath: `circle(28px at ${bx}px ${by}px)`, backgroundColor: "#1b1e22", duration: 0.6, ease: "power3.inOut" }, 2.9);
tl.to("#s3-field", { opacity: 0, duration: 0.08 }, 3.5);
""")

# ---------- s4: point, ask, send (one take on the real app) ----------
scenes["s4"] = scene("s4", """
.cover { position: absolute; background: #fcfcfb; transform-origin: 100% 50%; opacity: 0; }
""", f"""
{window("s4", "localhost:4000/invoices", "".join(f'<img id="s4-{n}" src="{C}inv-{n}.png" alt="">' for n in ("plain", "open", "pick", "typed", "working"))
  + '<div class="cover" id="s4-c1" style="left:1067px;top:625px;width:324px;height:24px"></div><div class="cover" id="s4-c2" style="left:1067px;top:648px;width:72px;height:21px"></div>')}
{cap("s4-capA", "Point at it")}
{cap("s4-capB", "Say what you want")}
{cap("s4-capC", "sirpi writes the change")}
{CURSOR.format(id="s4-cur")}
""", """
const C2 = cam(1240, 648, 2.3, 1150, 640);
const P = cam(1232, 440, 1.55, 1000, 540);
const Z = cam(600, 330, 2.4, 960, 540);
gsap.set("#s4-cam", { x: F.x, y: F.y, scale: F.scale });
gsap.set(["#s4-open", "#s4-pick", "#s4-typed", "#s4-working"], { opacity: 0 });
tl.fromTo("#s4-cur", { x: 1980, y: 1140 }, { ...at(F, 1396, 766), duration: 0.85, ease: "power3.inOut" }, 0.1);
click(tl, "#s4-cur", 1.0);
tl.to("#s4-open", { opacity: 1, duration: 0.15 }, 1.05);
tl.to("#s4-cur", { ...at(F, 1120, 692), duration: 0.65, ease: "power3.inOut" }, 1.35);
click(tl, "#s4-cur", 2.1);
tl.set("#s4-pick", { opacity: 1 }, 2.15);
capIn(tl, "#s4-capA", 2.2);
tl.to("#s4-cur", { ...at(F, 700, 330), duration: 0.7, ease: "power3.inOut" }, 2.3);
click(tl, "#s4-cur", 3.3);
tl.set(["#s4-c1", "#s4-c2"], { opacity: 1 }, 3.35);
tl.to("#s4-typed", { opacity: 1, duration: 0.12 }, 3.35);
tl.to("#s4-cur", { opacity: 0, duration: 0.15 }, 3.45);
tl.to("#s4-cam", { x: C2.x, y: C2.y, scale: C2.scale, duration: 0.8, ease: "power2.inOut" }, 3.5);
capOut(tl, "#s4-capA", 3.7);
capIn(tl, "#s4-capB", 3.95);
tl.fromTo("#s4-c1", { scaleX: 1 }, { scaleX: 0, duration: 1.7, ease: "steps(46)" }, 4.3);
tl.fromTo("#s4-c2", { scaleX: 1 }, { scaleX: 0, duration: 0.5, ease: "steps(13)" }, 6.0);
tl.set("#s4-cur", at(C2, 1300, 740), 6.55);
tl.to("#s4-cur", { opacity: 1, duration: 0.15 }, 6.6);
tl.to("#s4-cur", { ...at(C2, 1380, 692), duration: 0.55, ease: "power3.inOut" }, 6.7);
click(tl, "#s4-cur", 7.3);
tl.to("#s4-working", { opacity: 1, duration: 0.12 }, 7.35);
tl.to("#s4-cur", { opacity: 0, duration: 0.2 }, 7.5);
tl.to("#s4-cam", { x: P.x, y: P.y, scale: P.scale, duration: 0.8, ease: "power2.inOut" }, 7.45);
capOut(tl, "#s4-capB", 8.1);
capIn(tl, "#s4-capC", 8.35);
capOut(tl, "#s4-capC", 10.0);
tl.to("#s4-cam", { x: Z.x, y: Z.y, scale: Z.scale, filter: "blur(12px)", duration: 0.75, ease: "power3.in" }, 10.2);
""")

# ---------- s5: the payoff, rebuilt invoices card with Halden's own styles ----------
plain = [i for i in invoices if i["status"] != "Overdue"][:8]
overdue = [i for i in invoices if i["status"] == "Overdue"]
def row(inv, cls, idx):
    return (f'<div class="row {cls}" id="s5-r{idx}"><span class="c0 id">{inv["id"]}</span><span class="c1">{html.escape(inv["cafe"])}</span>'
            f'<span class="c2 muted">{day(inv["issued"])}</span><span class="c3">{day(inv["due"])}</span>'
            f'<span class="c4 num">£{inv["amount"]:,.2f}</span><span class="c5"><i class="pill {inv["status"].lower()}">{inv["status"]}</i></span></div>')
rows_html = "".join(row(r, "plain", i) for i, r in enumerate(plain)) + "".join(row(r, "late", 8 + k) for k, r in enumerate(overdue))
scenes["s5"] = scene("s5", """
#s5-card { position: absolute; left: 150px; top: 200px; width: 1620px; height: 830px; background: #fff; border-radius: 24px; overflow: hidden;
  box-shadow: 0 40px 90px -24px rgba(18, 24, 21, 0.32), 0 0 0 1px rgba(0, 0, 0, 0.06); font-family: "Avenir Next", sans-serif; color: #211b18; }
.head { position: absolute; left: 48px; right: 48px; top: 30px; display: flex; justify-content: space-between; align-items: baseline; }
.head h2 { font: 600 30px/1.2 "Avenir Next", sans-serif; }
.head span { font-size: 23px; color: #6f6863; }
.ths, .row { position: absolute; left: 48px; right: 48px; display: flex; align-items: center; }
.ths { top: 96px; height: 52px; border-bottom: 2px solid #e2e1dc; font-size: 25px; font-weight: 500; color: #6f6863; }
#s5-rows { position: absolute; left: 0; right: 0; top: 150px; height: 656px; overflow: hidden; }
.row { top: 0; height: 82px; border-bottom: 2px solid #e2e1dc; font-size: 29px; }
.c0 { width: 13.3%; } .c1 { width: 28.2%; } .c2 { width: 12.6%; } .c3 { width: 12.6%; } .c4 { width: 16.2%; padding-right: 32px; } .c5 { width: 17.1%; }
.num { text-align: right; font-variant-numeric: tabular-nums; } .id, .muted { color: #6f6863; }
.pill { font-style: normal; display: inline-block; padding: 3px 16px; border-radius: 999px; font-size: 25px; font-weight: 600; }
.pill.due { color: #3a5a8c; background: rgba(58, 90, 140, 0.1); } .pill.paid { color: #2f7048; background: rgba(47, 112, 72, 0.1); }
.pill.overdue { color: #b5322a; background: rgba(181, 50, 42, 0.09); }
""", f"""
<div id="s5-card"><div class="head"><h2>All invoices</h2><span>Net 14 days</span></div>
<div class="ths" data-layout-ignore><span class="c0">Invoice</span><span class="c1">Café</span><span class="c2">Issued</span><span class="c3">Due</span><span class="c4 num">Amount</span><span class="c5">Status</span></div>
<div id="s5-rows">{rows_html}</div></div>
{cap("s5-cap", "See it before you keep it")}
""", """
const H = 82;
for (let i = 0; i < 8; i++) gsap.set(`#s5-r${i}`, { y: i * H });
for (let k = 0; k < 4; k++) gsap.set(`#s5-r${8 + k}`, { y: (8 + k) * H + 120 });
tl.fromTo("#s5-card", { scale: 1.06, opacity: 0.55, filter: "blur(10px)" }, { scale: 1, opacity: 1, filter: "blur(0px)", duration: 0.4, ease: "expo.out" }, 0);
capIn(tl, "#s5-cap", 0.35);
for (let i = 0; i < 8; i++) tl.to(`#s5-r${i}`, { y: (i + 4) * H, duration: 0.7, ease: "power3.inOut" }, 0.9);
for (let k = 0; k < 4; k++) tl.to(`#s5-r${8 + k}`, { y: k * H, duration: 0.8, ease: "expo.out" }, 0.95 + k * 0.07);
tl.to("#s5-rows .late span:not(.c5)", { color: "#c62828", duration: 0.3, ease: "power2.out" }, 1.55);
tl.set("#s5-rows .late", { fontWeight: 600 }, 1.6);
""", fonts=True)

# ---------- s6: keep ----------
scenes["s6"] = scene("s6", "", f"""
{window("s6", "localhost:4000/invoices", f'<img id="s6-preview" src="{C}inv-preview.png" alt=""><img id="s6-kept" src="{C}inv-kept.png" alt="">')}
{cap("s6-cap", "Keep it")}
{CURSOR.format(id="s6-cur")}
""", """
const Zin = cam(600, 330, 2.0, 960, 560);
const K = cam(1209, 372, 2.4, 960, 560);
gsap.set("#s6-kept", { opacity: 0 });
tl.fromTo("#s6-cam", { x: Zin.x, y: Zin.y, scale: Zin.scale, filter: "blur(8px)" }, { x: F.x, y: F.y, scale: F.scale, filter: "blur(0px)", duration: 0.85, ease: "power2.inOut" }, 0);
capIn(tl, "#s6-cap", 0.9);
tl.fromTo("#s6-cur", { x: 1980, y: 900 }, { ...at(F, 1102, 421), duration: 0.75, ease: "power3.inOut" }, 1.0);
click(tl, "#s6-cur", 1.9);
tl.to("#s6-kept", { opacity: 1, duration: 0.12 }, 1.95);
tl.to("#s6-cur", { opacity: 0, duration: 0.2 }, 2.2);
tl.to("#s6-cam", { x: K.x, y: K.y, scale: K.scale, duration: 0.75, ease: "power2.inOut" }, 2.3);
""")

# ---------- s7: survives a reload; only Alice sees it ----------
reload_icon = '<svg id="s7-reload" class="rl" viewBox="0 0 24 24"><path d="M19 12a7 7 0 1 1-2.05-4.95M19 4.5V8h-3.5" fill="none" stroke="#6f747b" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>'
def crop(id, img):
    return f'<div class="crop" id="{id}"><img src="{C}{img}" alt=""></div>'
scenes["s7"] = scene("s7", """
.rl { position: absolute; left: 418px; top: 12px; width: 22px; height: 22px; }
#s7-veil { position: absolute; inset: 0; background: #fff; opacity: 0; }
.crop { position: absolute; top: 330px; width: 860px; height: 560px; border-radius: 16px; overflow: hidden; background: #eef0ee;
  box-shadow: 0 34px 80px -24px rgba(18, 24, 21, 0.3), 0 0 0 1px rgba(0, 0, 0, 0.06); opacity: 0; }
.crop img { position: absolute; left: -255px; top: -220px; width: 1584px; height: 891px; }
.who { position: absolute; top: 258px; display: flex; align-items: center; gap: 16px; font: 600 40px/1 Outfit, sans-serif; opacity: 0; }
.who i { font-style: normal; width: 58px; height: 58px; border-radius: 50%; background: #3a2e28; color: #efe8e1; font-size: 20px; line-height: 58px; text-align: center; letter-spacing: 0.04em; }
""", f"""
{window("s7", "localhost:4000/invoices", f'<img id="s7-result" src="{C}inv-result.png" alt=""><img id="s7-reloaded" src="{C}inv-reloaded.png" alt=""><div id="s7-veil"></div>', reload_icon)}
<div class="who" id="s7-wa" style="left:100px"><i>AM</i>Alice</div>
<div class="who" id="s7-wb" style="left:980px"><i>BO</i>Bob</div>
{crop("s7-a", "inv-reloaded.png").replace('class="crop"', 'class="crop" style="left:80px"')}
{crop("s7-b", "inv-bob.png").replace('class="crop"', 'class="crop" style="left:980px"')}
{cap("s7-capA", "Still there after a reload")}
{cap("s7-capB", "Only Alice sees her change")}
""", """
gsap.set("#s7-cam", { x: F.x, y: F.y, scale: F.scale });
gsap.set("#s7-reloaded", { opacity: 0 });
capIn(tl, "#s7-capA", 0.2);
tl.fromTo("#s7-reload", { rotation: 0 }, { rotation: 360, transformOrigin: "50% 50%", duration: 0.5, ease: "power2.inOut" }, 0.6);
tl.to("#s7-veil", { opacity: 0.85, duration: 0.12, ease: "power2.out" }, 0.6);
tl.set("#s7-reloaded", { opacity: 1 }, 0.72);
tl.to("#s7-veil", { opacity: 0, duration: 0.28, ease: "power2.out" }, 0.74);
capOut(tl, "#s7-capA", 2.4);
tl.to("#s7-cam", { scale: 0.62, x: 420, y: 250, opacity: 0, duration: 0.35, ease: "power3.in" }, 2.5);
tl.fromTo("#s7-a", { x: -120, opacity: 0, filter: "blur(12px)" }, { x: 0, opacity: 1, filter: "blur(0px)", duration: 0.55, ease: "expo.out" }, 2.75);
tl.fromTo("#s7-b", { x: 120, opacity: 0, filter: "blur(12px)" }, { x: 0, opacity: 1, filter: "blur(0px)", duration: 0.55, ease: "expo.out" }, 2.87);
tl.fromTo(["#s7-wa", "#s7-wb"], { opacity: 0 }, { opacity: 1, duration: 0.25, stagger: 0.12, ease: "power2.out" }, 3.0);
capIn(tl, "#s7-capB", 3.2);
""")

# ---------- s8: three more wishes, each split open along a line of drill holes ----------
wishes = [
    ("stock", "localhost:4000/inventory", "“Show stock as bars. Flag under 20 kg.”", (836, 511, 1.4, 960, 580)),
    ("blur", "localhost:4000/customers", "“Blur contacts while I share my screen.”", (836, 445, 1.3, 960, 640)),
    ("export", "localhost:4000/", "“Export all orders to CSV.”", (656, 595, 1.9, 960, 600)),
]
view = ""
for k, (n, *_rest) in enumerate(wishes):
    view += (f'<div class="wish" id="s8-w{k}"><img src="{C}{n}-after.png" alt="">'
             f'<img class="half" id="s8-l{k}" src="{C}{n}-before.png" alt=""><img class="half" id="s8-r{k}" src="{C}{n}-before.png" alt="">'
             + "".join(f'<i class="hole" id="s8-h{k}{j}"></i>' for j in range(5)) + "</div>")
addr = "".join(f'<span class="a" id="s8-a{k}">{w[1]}</span>' for k, w in enumerate(wishes))
csv_rows = "".join(f"<div>{html.escape(l)}</div>" for l in csv_lines[:3])
scenes["s8"] = scene("s8", """
.wish { position: absolute; inset: 0; opacity: 0; }
.a { position: absolute; left: 0; right: 0; opacity: 0; }
.hole { position: absolute; left: 0; top: 0; width: 26px; height: 26px; border-radius: 50%; background: #1b1e22; box-shadow: 0 0 0 4px #fff, 0 6px 14px rgba(0, 0, 0, 0.25); opacity: 0; }
#s8-csv { position: absolute; left: 900px; top: 600px; width: 920px; padding: 26px 30px 24px; background: #fff; border-radius: 18px; opacity: 0;
  box-shadow: 0 34px 80px -24px rgba(18, 24, 21, 0.35), 0 0 0 1px rgba(0, 0, 0, 0.06); }
#s8-csv p { font: 600 28px/1.2 Outfit, sans-serif; display: flex; justify-content: space-between; margin-bottom: 14px; }
#s8-csv p span { font-weight: 400; color: #5d636b; font-size: 24px; }
#s8-csv .lines { font: 500 22px/1.6 "IBM Plex Mono", monospace; color: #3a3f45; white-space: nowrap; overflow: hidden; }
""", f"""
{window("s8", f'{addr}', view)}
{cap("s8-c0", wishes[0][2])}
{cap("s8-c1", wishes[1][2])}
{cap("s8-c2", wishes[2][2])}
<div id="s8-csv"><p>orders.csv <span>40 orders</span></p><div class="lines">{csv_rows}</div></div>
""", f"""
const W = {json.dumps([w[3] for w in wishes])};
const A = [1210, -40], B = [700, 1120];
W.forEach((w, k) => {{
  const c = cam(...w), t0 = k * 3.5;
  const put = (el, v) => (t0 === 0 ? gsap.set(el, v) : tl.set(el, v, t0));
  put(`#s8-w${{k}}`, {{ opacity: 1 }});
  if (k > 0) tl.set(`#s8-w${{k - 1}}`, {{ opacity: 0 }}, t0);
  put(`#s8-a${{k}}`, {{ opacity: 1 }});
  if (k > 0) tl.set(`#s8-a${{k - 1}}`, {{ opacity: 0 }}, t0);
  if (k === 0) gsap.set("#s8-cam", {{ x: c.x, y: c.y, scale: c.scale }});
  else tl.fromTo("#s8-cam", {{ x: c.x + 320, y: c.y, scale: c.scale, filter: "blur(14px)" }},
    {{ x: c.x, y: c.y, scale: c.scale, filter: "blur(0px)", duration: 0.3, ease: "power3.out", immediateRender: false }}, t0);
  // The split line, from frame space into this wish's css space.
  const p = toCss(c, ...A), q = toCss(c, ...B);
  const xAt = (y) => p.x + (q.x - p.x) * (y - p.y) / (q.y - p.y);
  const x0 = xAt(0), x1 = xAt(810);
  put(`#s8-l${{k}}`, {{ clipPath: `polygon(0px 0px, ${{x0}}px 0px, ${{x1}}px 810px, 0px 810px)` }}, t0);
  put(`#s8-r${{k}}`, {{ clipPath: `polygon(${{x0}}px 0px, 1440px 0px, 1440px 810px, ${{x1}}px 810px)` }}, t0);
  for (let j = 0; j < 5; j++) {{
    const fy = 230 + j * 160, fx = A[0] + (B[0] - A[0]) * (fy - A[1]) / (B[1] - A[1]);
    const h = toCss(c, fx, fy), size = 26 / c.scale * 1.2;
    put(`#s8-h${{k}}${{j}}`, {{ x: h.x - size / 2, y: h.y - size / 2, width: size, height: size }});
    tl.fromTo(`#s8-h${{k}}${{j}}`, {{ opacity: 0, scale: 0.3 }}, {{ opacity: 1, scale: 1, duration: 0.3, ease: "expo.out" }}, t0 + 0.85 + j * 0.06);
    tl.to(`#s8-h${{k}}${{j}}`, {{ opacity: 0, duration: 0.25, ease: "power2.in" }}, t0 + 1.55);
  }}
  tl.to(`#s8-l${{k}}`, {{ x: -70, y: 45, opacity: 0, duration: 0.55, ease: "power3.in" }}, t0 + 1.35);
  tl.to(`#s8-r${{k}}`, {{ x: 70, y: -45, opacity: 0, duration: 0.55, ease: "power3.in" }}, t0 + 1.35);
  capIn(tl, `#s8-c${{k}}`, t0 + 0.15);
  if (k < 2) capOut(tl, `#s8-c${{k}}`, t0 + 3.2);
}});
tl.fromTo("#s8-csv", {{ y: 30, opacity: 0 }}, {{ y: 0, opacity: 1, duration: 0.5, ease: "expo.out" }}, 7 + 1.9);
capOut(tl, "#s8-c2", 10.4);
tl.to(["#s8-cam", "#s8-csv"], {{ x: "-=560", filter: "blur(14px)", opacity: 0, duration: 0.3, ease: "power3.in" }}, 10.45);
""")

# ---------- s9: one script tag ----------
scenes["s9"] = scene("s9", """
#s9-flood { position: absolute; inset: 0; background: #1b1e22; }
#s9-title { position: absolute; left: 192px; top: 290px; color: #fff; font: 600 68px/1.1 Outfit, sans-serif; letter-spacing: -0.025em; white-space: nowrap; }
#s9-title span { display: inline-block; }
#s9-code { position: absolute; left: 192px; top: 440px; width: 1536px; padding: 46px 54px; background: #26292e; border-radius: 22px; opacity: 0;
  font: 500 34px/1.65 "IBM Plex Mono", monospace; color: #e8e9ea; white-space: pre; }
#s9-code div { clip-path: inset(0 100% 0 0); }
.p { color: #8a9099; } .t { color: #e8e9ea; } .k { color: #8fd3bf; } .s { color: #f0c98b; }
#s9-facts { position: absolute; left: 192px; top: 760px; font: 500 38px/1.2 Outfit, sans-serif; color: #9aa0a7; white-space: nowrap; }
#s9-facts span { display: inline-block; }
""", """
<div id="s9-flood"></div>
<div id="s9-title"><span>For</span> <span>developers,</span> <span>it's</span> <span>one</span> <span>script</span> <span>tag</span></div>
<div id="s9-code"><div id="s9-l1"><span class="p">&lt;</span><span class="t">script</span> <span class="k">src</span><span class="p">=</span><span class="s">"https://sirpi.example.com/sirpi.js"</span></div><div id="s9-l2">        <span class="k">data-user</span><span class="p">=</span><span class="s">"u_123"</span> <span class="k">data-hash</span><span class="p">=</span><span class="s">"5d41…c592"</span><span class="p">&gt;&lt;/</span><span class="t">script</span><span class="p">&gt;</span></div></div>
<div id="s9-facts"><span>Self-hosted.</span> <span>Open</span> <span>source.</span> <span>Your</span> <span>model.</span></div>
""", """
tl.fromTo("#s9-flood", { backgroundColor: "#e8ebe8" }, { backgroundColor: "#1b1e22", duration: 0.45, ease: "power2.inOut" }, 0);
tl.fromTo("#s9-title span", { opacity: 0, filter: "blur(6px)" }, { opacity: 1, filter: "blur(0px)", duration: 0.13, stagger: 0.067, ease: "power2.out" }, 0.5);
tl.fromTo("#s9-code", { opacity: 0, filter: "blur(8px)" }, { opacity: 1, filter: "blur(0px)", duration: 0.2, ease: "power2.out" }, 0.95);
tl.fromTo("#s9-l1", { clipPath: "inset(0 100% 0 0)" }, { clipPath: "inset(0 0% 0 0)", duration: 0.9, ease: "steps(44)" }, 1.0);
tl.fromTo("#s9-l2", { clipPath: "inset(0 100% 0 0)" }, { clipPath: "inset(0 0% 0 0)", duration: 0.8, ease: "steps(40)" }, 1.95);
tl.fromTo("#s9-facts span", { opacity: 0, color: "#4a4f56" }, { opacity: 1, color: "#9aa0a7", duration: 0.12, stagger: 0.09, ease: "none" }, 3.0);
tl.to(["#s9-title", "#s9-code", "#s9-facts"], { opacity: 0, filter: "blur(8px)", duration: 0.22, ease: "power3.in" }, 5.2);
""")

# ---------- s10: end card ----------
L = "M7.5 3.5H13.6L12.846 7.427A1.6 1.6 0 0 0 12.254 10.573L11.746 13.427A1.6 1.6 0 0 0 11.154 16.573L10.4 20.5H7.5A4 4 0 0 1 3.5 16.5V7.5A4 4 0 0 1 7.5 3.5Z"
R = "M13.6 3.5H16.5A4 4 0 0 1 20.5 7.5V16.5A4 4 0 0 1 16.5 20.5H10.4L11.154 16.573A1.6 1.6 0 0 0 11.746 13.427L12.254 10.573A1.6 1.6 0 0 0 12.846 7.427Z"
scenes["s10"] = scene("s10", FONTS + """
#s10-bg { position: absolute; inset: 0; background: #1b1e22; }
#s10-lock { position: absolute; left: 0; right: 0; top: 330px; display: flex; justify-content: center; align-items: center; gap: 34px; }
#s10-mark { width: 176px; height: 176px; opacity: 0; }
#s10-word { font: 400 168px/1 "Iowan Old Style", serif; color: #fff; clip-path: inset(0 100% 0 0); padding-bottom: 18px; }
#s10-tag { position: absolute; left: 0; right: 0; top: 600px; text-align: center; font: 500 48px/1.2 Outfit, sans-serif; color: #fff; letter-spacing: -0.01em; }
#s10-tag span { display: inline-block; }
#s10-cta { position: absolute; left: 0; right: 0; top: 712px; text-align: center; opacity: 0; }
#s10-cta div { display: inline-block; padding: 14px 26px; border-radius: 12px; background: rgba(0, 0, 0, 0.18); font: 500 30px/1.2 Outfit, sans-serif; color: #d9efe8; }
#s10-cta code { font: 500 30px/1.2 "IBM Plex Mono", monospace; color: #fff; margin-left: 10px; }
""", f"""
<div id="s10-bg"></div>
<div id="s10-lock"><svg id="s10-mark" viewBox="0 0 24 24"><path d="{L}" fill="#ffffff"/><path id="s10-right" d="{R}" fill="#a8e3d2"/></svg><div id="s10-word">sirpi</div></div>
<div id="s10-tag">{words("Let your users shape your app.")}</div>
<div id="s10-cta"><div>Try it:<code data-var-text="cta">bun run demo</code></div></div>
""", """
tl.fromTo("#s10-bg", { backgroundColor: "#1b1e22" }, { backgroundColor: "#2c7a69", duration: 0.45, ease: "power2.inOut" }, 0);
tl.fromTo("#s10-mark", { opacity: 0, scale: 0.8 }, { opacity: 1, scale: 1, duration: 0.6, ease: "expo.out" }, 0.4);
tl.fromTo("#s10-right", { x: 0, y: 0 }, { x: 2, y: -1.3, duration: 0.35, ease: "power4.out" }, 1.0);
tl.fromTo("#s10-word", { clipPath: "inset(0 100% 0 0)" }, { clipPath: "inset(0 0% 0 0)", duration: 0.5, ease: "power3.out" }, 1.15);
tl.fromTo("#s10-tag span", { opacity: 0, filter: "blur(6px)" }, { opacity: 1, filter: "blur(0px)", duration: 0.14, stagger: 0.07, ease: "power2.out" }, 1.9);
tl.fromTo("#s10-cta", { opacity: 0, filter: "blur(8px)" }, { opacity: 1, filter: "blur(0px)", duration: 0.2, ease: "power2.out" }, 2.6);
""")

for sid, content in scenes.items():
    open(f"compositions/{sid}.html", "w").write(content)
print("wrote", ", ".join(scenes))

# ---------- root: scene hosts and sound cues relative to their scene ----------
SCENES = [("s1", 5), ("s2", 5), ("s3", 3.6), ("s4", 11), ("s5", 4), ("s6", 4.5), ("s7", 6.5), ("s8", 10.8), ("s9", 5.5), ("s10", 6.5)]
CUES = {
    "s1": [(3.6, "pop")],
    "s2": [(0.0, "whoosh-short"), (1.6, "pop")],
    "s3": [(0.0, "whoosh"), (3.5, "pop")],
    "s4": [(1.0, "click"), (2.1, "click"), (3.3, "click"), (4.3, "typing"), (5.8, "typing"), (7.3, "click"), (10.6, "whoosh")],
    "s5": [(0.9, "whoosh-short"), (1.75, "pop")],
    "s6": [(1.9, "click")],
    "s7": [(0.6, "click-soft"), (2.6, "whoosh-short")],
    "s8": [(0.9, "pop"), (1.6, "whoosh"), (3.5, "whoosh-short"), (4.4, "pop"), (5.1, "whoosh-short"), (7.0, "whoosh-short"), (7.9, "pop"), (8.6, "whoosh"), (8.95, "pop"), (10.6, "whoosh-short")],
    "s9": [(0.0, "whoosh"), (1.0, "typing")],
    "s10": [(0.0, "whoosh"), (1.0, "impact-bass-1")],
}
PEAK = {"click": 0.073, "click-soft": 0.073, "whoosh": 0.162, "whoosh-short": 0.162, "pop": 0.12, "typing": 0.0, "impact-bass-1": 0.073}
DUR = {"click": 0.36, "click-soft": 0.36, "whoosh": 0.57, "whoosh-short": 0.57, "pop": 0.7, "typing": 1.5, "impact-bass-1": 2.1}
VOL = {"click": 0.7, "click-soft": 0.62, "whoosh": 0.5, "whoosh-short": 0.5, "pop": 0.56, "typing": 0.38, "impact-bass-1": 0.75}
hosts, audio, t, n = [], [], 0.0, 0
for sid, dur in SCENES:
    hosts.append(f'      <div id="{sid}" data-composition-id="{sid}" data-composition-src="compositions/{sid}.html" data-start="{round(t, 3)}" data-duration="{dur}" data-track-index="1" data-track-kind="graphics" data-width="1920" data-height="1080"></div>')
    for local, sfx in CUES[sid]:
        start = max(0.0, round(t + local + 1 / 30 - PEAK[sfx], 3))
        d = 0.9 if (sid, local) == ("s4", 5.8) else DUR[sfx]
        audio.append(f'      <audio id="sfx-{n:02d}" class="clip" data-start="{start}" data-duration="{d}" data-track-index="{20 + n % 4}" src="assets/sfx/{sfx}.mp3" data-volume="{VOL[sfx]}"></audio>')
        n += 1
    t += dur
total = round(t, 3)
root = open("index.html").read()
import re
root = re.sub(r'data-duration="[0-9.]+" data-width="1920" data-height="1080">\n      <div id="ground"></div>.*?\n    </div>\n    <script>',
              lambda m: f'data-duration="{total}" data-width="1920" data-height="1080">\n      <div id="ground"></div>\n' + "\n".join(hosts) + "\n" + "\n".join(audio) + "\n    </div>\n    <script>", root, flags=re.S)
open("index.html", "w").write(root)
print("root", total, "s,", n, "cues")
