# Generates index.html and compositions/*.html for the sirpi demo film (v2) from shared parts and real capture data.
# Run from video/: python3 build-scenes.py
import json, datetime, html, re, glob, os

cap = json.load(open("assets/capture/capture.json"))
BOX = cap["boxes"]
invoices = json.loads(cap["texts"]["invoices"])
csv_lines = cap["texts"]["csv"].strip().split("\n")
C = "assets/capture/"
GROUND = "#eef0ed"
USERS = {"alice": ("Alice", "AM", "#ff5a36"), "bob": ("Bob", "BO", "#3d7bfd"), "sam": ("Sam", "SP", "#8b5cf6"),
         "jo": ("Jo", "JL", "#e64980"), "ravi": ("Ravi", "RM", "#f59f00"), "mia": ("Mia", "MK", "#868e96")}

def center(name):
    b = BOX[name]
    return (round(b["x"] + b["width"] / 2), round(b["y"] + b["height"] / 2))

def day(iso):
    d = datetime.date.fromisoformat(iso)
    return f"{d.day} {d.strftime('%b')}"

FONTS = """
@font-face { font-family: "Iowan Old Style"; src: local("Iowan Old Style"), local("IowanOldStyle-Roman"); font-weight: 400; }
@font-face { font-family: "Avenir Next"; src: local("AvenirNext-Regular"), local("Avenir Next"); font-weight: 400; }
@font-face { font-family: "Avenir Next"; src: local("AvenirNext-DemiBold"), local("Avenir Next Demi Bold"); font-weight: 600; }
"""
BASE_CSS = f"""
#root {{ position: absolute; inset: 0; overflow: hidden; background: {GROUND}; font-family: Outfit, sans-serif; color: #1b1e22; }}
.cam {{ position: absolute; left: 0; top: 0; width: 1440px; height: 856px; transform-origin: 0 0; }}
.win {{ position: absolute; inset: 0; border-radius: 16px; overflow: hidden; background: #fff;
  box-shadow: 0 50px 100px -30px rgba(18, 24, 21, 0.34), 0 0 0 1px rgba(0, 0, 0, 0.06); }}
.bar {{ position: absolute; left: 0; top: 0; width: 1440px; height: 46px; background: #f6f7f5; border-bottom: 1px solid #e3e4e0; }}
.dot {{ position: absolute; top: 17px; width: 12px; height: 12px; border-radius: 50%; background: #d4d6d1; }}
.tag {{ position: absolute; left: 86px; top: 7px; height: 32px; padding: 0 14px; border-radius: 9px; background: #1b1e22; color: #fff;
  font: 600 19px/32px Outfit, sans-serif; letter-spacing: -0.01em; }}
.addr {{ position: absolute; left: 460px; top: 9px; width: 520px; height: 28px; border-radius: 8px; background: #fff;
  border: 1px solid #e3e4e0; font: 500 14px/26px Outfit, sans-serif; color: #5d636b; text-align: center; }}
.view {{ position: absolute; left: 0; top: 46px; width: 1440px; height: 810px; overflow: hidden; background: #eef0ee; }}
.view img {{ position: absolute; left: 0; top: 0; width: 1440px; height: 810px; }}
.cap {{ position: absolute; left: 254px; top: 66px; background: #1b1e22; color: #fff; font: 600 50px/1.12 Outfit, sans-serif;
  letter-spacing: -0.025em; padding: 16px 30px 18px; border-radius: 18px; white-space: nowrap; opacity: 0;
  box-shadow: 0 18px 40px -16px rgba(0, 0, 0, 0.35); }}
.cap span, .big span {{ display: inline-block; }}
.big {{ position: absolute; left: 192px; font: 600 112px/1.04 Outfit, sans-serif; letter-spacing: -0.035em; white-space: nowrap; }}
.serif {{ font-family: "Iowan Old Style", serif; font-weight: 400; letter-spacing: -0.01em; }}
.nc {{ position: absolute; left: 0; top: 0; width: 1px; height: 1px; }}
.nc svg {{ position: absolute; left: -3px; top: -3px; width: 40px; height: 58px; filter: drop-shadow(0 5px 9px rgba(0, 0, 0, 0.25)); }}
.nc path {{ fill: var(--c); stroke: #fff; stroke-width: 1.7; stroke-linejoin: round; }}
.nc b {{ position: absolute; left: 28px; top: 46px; background: var(--c); color: #fff; font: 600 30px/1 Outfit, sans-serif;
  padding: 9px 15px 10px; border-radius: 4px 13px 13px 13px; white-space: nowrap; box-shadow: 0 6px 14px rgba(0, 0, 0, 0.18); }}
"""
HELPERS = """
const V = 46;
const F = { x: 254, y: 186, scale: 0.98 };
const cam = (cx, cy, s, fx, fy) => ({ x: fx - s * cx, y: fy - s * (cy + V), scale: s });
const at = (c, px, py) => ({ x: c.x + c.scale * px, y: c.y + c.scale * (py + V) });
const toCss = (c, fx, fy) => ({ x: (fx - c.x) / c.scale, y: (fy - c.y) / c.scale - V });
const words = (tl, sel, t, gap = 0.067) =>
  tl.fromTo(sel + " span", { opacity: 0, filter: "blur(8px)" }, { opacity: 1, filter: "blur(0px)", duration: 0.16, stagger: gap, ease: "power2.out" }, t);
function capIn(tl, sel, t) {
  tl.fromTo(sel, { opacity: 0, filter: "blur(8px)", scale: 0.97 }, { opacity: 1, filter: "blur(0px)", scale: 1, transformOrigin: "0% 50%", duration: 0.16, ease: "power2.out" }, t);
}
const capOut = (tl, sel, t) => tl.to(sel, { opacity: 0, filter: "blur(8px)", duration: 0.18, ease: "power3.in" }, t);
const out = (tl, sel, t) => tl.to(sel, { opacity: 0, filter: "blur(10px)", duration: 0.22, ease: "power3.in" }, t);
function click(tl, sel, t) {
  tl.to(sel + " svg", { scale: 0.84, transformOrigin: "3px 3px", duration: 0.08, ease: "power2.out" }, t);
  tl.to(sel + " svg", { scale: 1, duration: 0.16, ease: "power2.out" }, t + 0.08);
}
const move = (tl, sel, p, t, d = 0.7) => tl.to(sel, { x: p.x, y: p.y, duration: d, ease: "power3.inOut" }, t);
"""
ARROW = "M1 1 L1 21.5 L6.2 16.6 L9.8 24.6 L13.2 23.1 L9.7 15.3 L16.4 15.3 Z"

def ncur(id, user):
    name, _, color = USERS[user]
    return f'<div class="nc" id="{id}" style="--c:{color}"><svg viewBox="0 0 18 26"><path d="{ARROW}"/></svg><b>{name}</b></div>'

def spans(text):
    return " ".join(f"<span>{html.escape(w)}</span>" for w in text.split(" "))

WIN_CAP_X = 254  # one fixed caption spot, above the browser frame
WIN_CAP = f"left:{WIN_CAP_X}px"
def capdiv(id, text, style=""):
    return f'<div class="cap" id="{id}" style="{style}">{spans(text)}</div>'

def window(prefix, addr, view_inner, extra_bar=""):
    return f'''<div class="cam" id="{prefix}-cam"><div class="win">
  <div class="bar"><i class="dot" style="left:18px"></i><i class="dot" style="left:38px"></i><i class="dot" style="left:58px"></i><span class="tag" data-layout-ignore>Your app</span>{extra_bar}<div class="addr" id="{prefix}-addr" data-layout-ignore>{addr}</div></div>
  <div class="view" id="{prefix}-view">{view_inner}</div>
</div></div>'''

def img(id, name):
    return f'<img id="{id}" src="{C}{name}.png" alt="">'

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

S, SCENES, CUES = {}, [], {}
def add(sid, dur, cues, content):
    S[sid] = content
    SCENES.append((sid, dur))
    CUES[sid] = cues

BUBBLE = center("bubble")
PICK = center("pickBtn")
SEND = center("sendBtn")
KEEP = center("keepBtn")
CARD = center("previewCard")

# ---------- 1. This is your app ----------
add("app", 2.4, [(0.05, "whoosh-short")], scene("app", "", f"""
<div class="big" id="app-t" style="top:110px">{spans("This is your app.")}</div>
{window("app", "localhost:4000/invoices", img("app-i", "inv-alice-nb"))}
""", """
const T = { x: 341, y: 300, scale: 0.86 };
gsap.set("#app-cam", { x: T.x, y: 760, scale: T.scale });
tl.to("#app-cam", { y: T.y, duration: 0.7, ease: "expo.out" }, 0.0);
words(tl, "#app-t", 0.05, 0.06);
out(tl, "#app-t", 1.3);
tl.to("#app-cam", { x: F.x, y: F.y, scale: F.scale, duration: 0.85, ease: "power2.inOut" }, 1.4);
""", fonts=True))

# ---------- 2. Alice is one of your users ----------
add("users", 2.6, [], scene("users", "", f"""
{window("users", "localhost:4000/invoices", img("users-i", "inv-alice-nb"))}
{ncur("users-alice", "alice")}
{capdiv("users-c", "Alice is one of your users", WIN_CAP)}
""", """
gsap.set("#users-cam", { x: F.x, y: F.y, scale: F.scale });
gsap.set("#users-alice", { x: 1960, y: 1180 });
move(tl, "#users-alice", at(F, 760, 420), 0.0, 0.8);
move(tl, "#users-alice", at(F, 700, 390), 1.5, 0.8);
capIn(tl, "#users-c", 0.3);
"""))

# ---------- 3. The overdue invoices sink to the bottom ----------
rings = "".join(f'<div class="ring" style="top:{y - 4}px"></div>' for y in (1501, 1549, 1835, 1978))
add("hunt", 3.4, [(1.7, "pop")], scene("hunt", """
#hunt-scroll { position: absolute; left: 0; top: 0; width: 1440px; height: 2170px; }
#hunt-scroll img { height: 2170px; }
.ring { position: absolute; left: 277px; width: 1118px; height: 56px; border: 3px solid #e03131; border-radius: 10px; opacity: 0; }
""", f"""
{window("hunt", "localhost:4000/invoices", f'<div id="hunt-scroll"><img src="{C}inv-full-nb.png" alt="">{rings}</div>')}
{ncur("hunt-alice", "alice")}
{capdiv("hunt-c", "Alice can't spot overdue invoices", WIN_CAP)}
""", """
gsap.set("#hunt-cam", { x: F.x, y: F.y, scale: F.scale });
gsap.set("#hunt-alice", at(F, 700, 390));
capIn(tl, "#hunt-c", 0.12);
tl.to("#hunt-scroll", { y: -1250, duration: 1.6, ease: "power2.inOut" }, 0.1);
move(tl, "#hunt-alice", at(F, 760, 560), 0.1, 1.6);
tl.fromTo("#hunt-scroll .ring", { opacity: 0, scale: 0.97 }, { opacity: 1, scale: 1, duration: 0.4, stagger: 0.1, ease: "expo.out" }, 1.7);
move(tl, "#hunt-alice", at(F, 905, 270), 1.75, 0.6);
"""))

# ---------- 4. She asks your team; every user wants something different ----------
REQS = [("bob", "Sync invoices to Xero"), ("mia", "Bulk price update"), ("sam", "Show stock as bars"),
        ("jo", "Blur contacts when sharing"), ("ravi", "Export orders to CSV")]
def req(id, user, text, extra=""):
    name, ini, color = USERS[user]
    return (f'<div class="req{extra}" id="{id}"><i style="background:{color}">{ini}</i><span class="rt">{html.escape(text)}</span>'
            f'<span class="ok">✓</span></div>')
BACKLOG_CSS = """
.board { position: absolute; background: #fff; border-radius: 26px; box-shadow: 0 50px 100px -30px rgba(18, 24, 21, 0.3), 0 0 0 1px rgba(0, 0, 0, 0.05); }
.board h3 { position: absolute; left: 40px; top: 34px; font: 600 46px/1 Outfit, sans-serif; letter-spacing: -0.025em; }
.board h3 em { font-style: normal; font-weight: 500; color: #8a8f96; font-size: 30px; margin-left: 14px; letter-spacing: 0; }
.req { position: absolute; left: 30px; right: 30px; height: 96px; border-radius: 16px; background: #f6f7f5; border: 1px solid #ebece9;
  display: flex; align-items: center; gap: 20px; padding: 0 22px; font: 500 30px/1.2 Outfit, sans-serif; }
.req i { flex: none; width: 54px; height: 54px; border-radius: 50%; color: #fff; font: 600 20px/54px Outfit, sans-serif; font-style: normal; text-align: center; letter-spacing: 0.03em; }
.req .rt { flex: 1; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.req .ok { flex: none; width: 46px; height: 46px; border-radius: 50%; background: #2c7a69; color: #fff; font: 700 26px/46px Outfit, sans-serif; text-align: center; opacity: 0; }
.req.alice { background: #fff4f0; border-color: #ffd3c4; }
.slot { position: absolute; left: 0; right: 0; height: 96px; }
"""
BOARD_XY = (1010, 150)
add("backlog", 3.4, [(0.0, "click-soft"), (0.25, "whoosh"), (1.0, "pop")], scene("backlog", BACKLOG_CSS + f"""
#bl-board {{ left: {BOARD_XY[0]}px; top: {BOARD_XY[1]}px; width: 790px; height: 820px; }}
#bl-new {{ position: absolute; left: 0; top: 0; width: 790px; }}
.ring {{ position: absolute; left: 277px; width: 1118px; height: 56px; border: 3px solid #e03131; border-radius: 10px; }}
""", f"""
{window("bl", "localhost:4000/invoices", f'<div id="bl-scroll" style="position:absolute;left:0;top:-1250px;width:1440px;height:2170px"><img src="{C}inv-full-nb.png" alt="" style="height:2170px">{rings}</div>')}
<div class="board" id="bl-board"><h3>Your backlog<em>feature requests</em></h3>
{"".join(f'<div class="slot" style="top:{120 + i * 110}px">{req(f"bl-r{i}", u, t)}</div>' for i, (u, t) in enumerate(REQS))}
</div>
<div id="bl-new">{req("bl-a", "alice", "Overdue invoices at the top", " alice")}</div>
{ncur("bl-alice", "alice")}
{capdiv("bl-c1", "She asks your team", WIN_CAP)}
{capdiv("bl-c2", "Every user wants something different")}
""", """
const L = { x: 80, y: 262, scale: 0.6 };
gsap.set("#bl-cam", { x: L.x, y: L.y, scale: L.scale });
gsap.set("#bl-alice", at(L, 905, 270));
gsap.set("#bl-new", { x: 0, y: 0, opacity: 0 });
capIn(tl, "#bl-c1", 0.0);
const from = at(L, 905, 270), to = { x: 1010, y: 150 + 120 + 5 * 110 }; // A board slot's box, so the card lines up.
tl.set("#bl-new", { x: from.x - 40, y: from.y - 30, scale: 0.75, opacity: 1, transformOrigin: "0% 0%" }, 0.22);
tl.to("#bl-new", { x: to.x, y: to.y, scale: 1, duration: 0.75, ease: "power3.inOut" }, 0.25);
capOut(tl, "#bl-c1", 1.3);
capIn(tl, "#bl-c2", 1.4);
"""))

# ---------- 5. What if she built the feature herself? With sirpi, she can ----------
L_ = "M7.5 3.5H13.6L12.846 7.427A1.6 1.6 0 0 0 12.254 10.573L11.746 13.427A1.6 1.6 0 0 0 11.154 16.573L10.4 20.5H7.5A4 4 0 0 1 3.5 16.5V7.5A4 4 0 0 1 7.5 3.5Z"
R_ = "M13.6 3.5H16.5A4 4 0 0 1 20.5 7.5V16.5A4 4 0 0 1 16.5 20.5H10.4L11.154 16.573A1.6 1.6 0 0 0 11.746 13.427L12.254 10.573A1.6 1.6 0 0 0 12.846 7.427Z"
MARK = f'<svg class="mark" viewBox="0 0 24 24"><path d="{L_}" fill="#1b1e22"/><path class="mr" d="{R_}" fill="#2c7a69"/></svg>'
add("whatif", 2.95, [(0.0, "click-soft"), (1.65, "pop")], scene("whatif", """
#wi-a { top: 340px; } #wi-b { top: 470px; } #wi-c { top: 400px; font-size: 136px; }
#wi-c .serif { color: #2c7a69; font-size: 158px; }
#wi-c .mark { width: 132px; height: 132px; vertical-align: -14px; margin: 0 6px 0 4px; }
""", f"""
<div class="big" id="wi-a">{spans("What if she built")}</div>
<div class="big" id="wi-b">{spans("the feature herself?")}</div>
<div class="big" id="wi-c"><span>With</span> <span>{MARK}</span><span class="serif">sirpi,</span> <span>she</span> <span>can.</span></div>
""", """
tl.fromTo(["#wi-a", "#wi-b"], { opacity: 0, filter: "blur(10px)" }, { opacity: 1, filter: "blur(0px)", duration: 0.16, ease: "power2.out" }, 0.0);
tl.set(["#wi-a", "#wi-b"], { opacity: 0 }, 1.65);
tl.fromTo("#wi-c", { opacity: 0, filter: "blur(10px)", scale: 0.97 }, { opacity: 1, filter: "blur(0px)", scale: 1, transformOrigin: "0% 50%", duration: 0.2, ease: "power2.out" }, 1.65);
""", fonts=True))

# ---------- 6. You add one script tag; every user gets this button ----------
DIM = 'style="opacity:0.45"'
CODE_BEFORE = ['<span class="p">&lt;!doctype html&gt;</span>', '<span class="p">&lt;</span><span class="t">html</span> <span class="k">lang</span><span class="p">=</span><span class="s">"en"</span><span class="p">&gt;</span>',
               '<span class="p">&lt;</span><span class="t">head</span><span class="p">&gt;</span>',
               '  <span class="p">&lt;</span><span class="t">title</span><span class="p">&gt;</span>Halden<span class="p">&lt;/</span><span class="t">title</span><span class="p">&gt;</span>']
CODE_NEW = ['  <span class="p">&lt;</span><span class="t">script</span> <span class="k">src</span><span class="p">=</span><span class="s">"https://sirpi.halden.app/sirpi.js"</span>',
            f'          <span {DIM}><span class="k">data-user</span><span class="p">=</span><span class="s">"u_123"</span> <span class="k">data-hash</span><span class="p">=</span><span class="s">"5d41…c592"</span></span><span class="p">&gt;&lt;/</span><span class="t">script</span><span class="p">&gt;</span>']
CODE_AFTER = ['  <span class="p">&lt;</span><span class="t">link</span> <span class="k">rel</span><span class="p">=</span><span class="s">"stylesheet"</span> <span class="k">href</span><span class="p">=</span><span class="s">"/app.css"</span><span class="p">&gt;</span>',
              '<span class="p">&lt;/</span><span class="t">head</span><span class="p">&gt;</span>']
def line(id, n, code, cls="", later=None):
    num = f'<b><span class="n1">{n}</span><span class="n2">{later}</span></b>' if later else f"<b>{n}</b>"
    return f'<div class="ln{cls}" id="{id}">{num}<code>{code}</code></div>'
code_html = ("".join(line(f"in-b{i}", i + 1, c) for i, c in enumerate(CODE_BEFORE))
             + "".join(line(f"in-n{i}", 5 + i, c, " new") for i, c in enumerate(CODE_NEW))
             + "".join(line(f"in-a{i}", 5 + i, c, later=7 + i) for i, c in enumerate(CODE_AFTER)))
B2 = (1396, 766, 3.3, 900, 560)
add("install", 5.0, [(0.95, "typing"), (2.6, "whoosh-short"), (3.2, "pop"), (4.05, "pop")], scene("install", """
#in-t { top: 104px; font-size: 96px; }
#in-ed { position: absolute; left: 192px; top: 268px; width: 1536px; height: 640px; background: #1b1e22; border-radius: 24px; overflow: hidden;
  box-shadow: 0 50px 100px -30px rgba(18, 24, 21, 0.45); }
#in-ed .fn { position: absolute; left: 0; right: 0; top: 0; height: 64px; border-bottom: 1px solid #2c3036; color: #9aa0a7; font: 500 24px/64px Outfit, sans-serif; padding-left: 32px; }
.ln { position: absolute; left: 0; right: 0; top: 0; height: 52px; display: flex; align-items: center; font: 500 30px/1 "IBM Plex Mono", monospace; color: #e8e9ea; white-space: pre; }
.ln b { width: 92px; text-align: right; padding-right: 30px; color: #5c636b; font-weight: 500; position: relative; height: 30px; }
.ln b span { position: absolute; right: 30px; } .n2 { opacity: 0; }
.ln.new { background: rgba(94, 194, 170, 0.14); box-shadow: inset 4px 0 0 #5ec2aa; }
.ln.new code { clip-path: inset(0 100% 0 0); }
.p { color: #8a9099; } .t { color: #e8e9ea; } .k { color: #8fd3bf; } .s { color: #f0c98b; }
.pulse { position: absolute; left: 0; top: 0; width: 80px; height: 80px; margin: -40px 0 0 -40px; border-radius: 50%; border: 7px solid #2c7a69; opacity: 0; }
""", f"""
<div class="big" id="in-t">{spans("You add one script tag.")}</div>
<div id="in-ed"><div class="fn">halden/index.html</div>{code_html}</div>
{window("in", "localhost:4000/invoices", img("in-nb", "inv-alice-nb") + img("in-b", "inv-plain"))}
<div class="pulse" id="in-p1"></div><div class="pulse" id="in-p2"></div>
{capdiv("in-c", "Every user gets this button", "left:1030px;top:512px")}
""", f"""
const top0 = 64 + 22, H = 52;
for (let i = 0; i < 4; i++) gsap.set(`#in-b${{i}}`, {{ y: top0 + i * H }});
for (let i = 0; i < 2; i++) gsap.set(`#in-n${{i}}`, {{ y: top0 + (4 + i) * H, opacity: 0 }});
for (let i = 0; i < 2; i++) gsap.set(`#in-a${{i}}`, {{ y: top0 + (4 + i) * H }});
gsap.set("#in-cam", {{ x: F.x, y: F.y, scale: F.scale, opacity: 0 }});
gsap.set("#in-b", {{ opacity: 0 }});
words(tl, "#in-t", 0.0, 0.06);
tl.fromTo("#in-ed", {{ y: 30, opacity: 0.3 }}, {{ y: 0, opacity: 1, duration: 0.5, ease: "expo.out" }}, 0.0);
for (let i = 0; i < 2; i++) tl.to(`#in-a${{i}}`, {{ y: top0 + (6 + i) * H, duration: 0.4, ease: "power3.inOut" }}, 0.6);
tl.set("#in-ed .n1", {{ opacity: 0 }}, 0.8);
tl.set("#in-ed .n2", {{ opacity: 1 }}, 0.8);
tl.set(["#in-n0", "#in-n1"], {{ opacity: 1 }}, 0.9);
tl.to("#in-n0 code", {{ clipPath: "inset(0 0% 0 0)", duration: 0.85, ease: "steps(46)" }}, 0.95);
tl.to("#in-n1 code", {{ clipPath: "inset(0 0% 0 0)", duration: 0.65, ease: "steps(50)" }}, 1.85);
out(tl, "#in-t", 2.55);
tl.to("#in-ed", {{ y: -1000, duration: 0.4, ease: "power3.in" }}, 2.55);
tl.set("#in-cam", {{ opacity: 1 }}, 2.7);
tl.fromTo("#in-cam", {{ y: F.y + 900 }}, {{ y: F.y, duration: 0.55, ease: "expo.out", immediateRender: false }}, 2.7);
tl.to("#in-b", {{ opacity: 1, duration: 0.12 }}, 3.2);
const Bf = at(F, {BUBBLE[0]}, {BUBBLE[1]});
gsap.set("#in-p1", {{ x: Bf.x, y: Bf.y, opacity: 0 }});
tl.fromTo("#in-p1", {{ opacity: 0.9, scale: 0.7 }}, {{ opacity: 0, scale: 2.2, duration: 0.8, ease: "expo.out", immediateRender: false }}, 3.22);
const B2 = cam(...{list(B2)});
tl.to("#in-cam", {{ x: B2.x, y: B2.y, scale: B2.scale, duration: 0.75, ease: "power2.inOut" }}, 3.25);
const Bz = at(B2, {BUBBLE[0]}, {BUBBLE[1]});
gsap.set("#in-p2", {{ x: Bz.x, y: Bz.y, opacity: 0 }});
tl.fromTo("#in-p2", {{ opacity: 1, scale: 2.0 }}, {{ opacity: 0, scale: 3.6, duration: 0.9, ease: "expo.out", immediateRender: false }}, 4.05);
capIn(tl, "#in-c", 3.9);
""", fonts=True))

# ---------- 7. Alice points at it and says what she wants ----------
add("ask", 6.2, [(0.6, "click"), (2.0, "click"), (2.85, "click"), (3.7, "typing"), (5.8, "click")], scene("ask", """
.cover { position: absolute; background: #fcfcfb; transform-origin: 100% 50%; opacity: 0; }
""", f"""
{window("ask", "localhost:4000/invoices", "".join(img(f"ask-{n}", f"inv-{n}") for n in ("plain", "open", "pick", "typed", "working"))
  + '<div class="cover" id="ask-c1" style="left:1067px;top:625px;width:324px;height:24px"></div><div class="cover" id="ask-c2" style="left:1067px;top:648px;width:72px;height:21px"></div>')}
{ncur("ask-alice", "alice")}
{capdiv("ask-k1", "She points at it", WIN_CAP)}
{capdiv("ask-k2", "And says what she wants", WIN_CAP)}
""", f"""
const B2 = cam(...{list(B2)});
const C2 = cam(1240, 648, 2.3, 1150, 640);
gsap.set("#ask-cam", {{ x: B2.x, y: B2.y, scale: B2.scale }});
gsap.set(["#ask-open", "#ask-pick", "#ask-typed", "#ask-working"], {{ opacity: 0 }});
gsap.set("#ask-alice", {{ x: 1960, y: 1180 }});
move(tl, "#ask-alice", at(B2, {BUBBLE[0]}, {BUBBLE[1]}), 0.0, 0.55);
click(tl, "#ask-alice", 0.6);
tl.to("#ask-open", {{ opacity: 1, duration: 0.15 }}, 0.65);
tl.to("#ask-cam", {{ x: F.x, y: F.y, scale: F.scale, duration: 0.7, ease: "power2.inOut" }}, 0.7);
move(tl, "#ask-alice", at(F, {BUBBLE[0]}, {BUBBLE[1]}), 0.7, 0.7);
move(tl, "#ask-alice", at(F, {PICK[0]}, {PICK[1]}), 1.45, 0.45);
click(tl, "#ask-alice", 2.0);
tl.set("#ask-pick", {{ opacity: 1 }}, 2.05);
capIn(tl, "#ask-k1", 2.05);
move(tl, "#ask-alice", at(F, 700, 330), 2.15, 0.5);
click(tl, "#ask-alice", 2.85);
tl.set(["#ask-c1", "#ask-c2"], {{ opacity: 1 }}, 2.9);
tl.to("#ask-typed", {{ opacity: 1, duration: 0.12 }}, 2.9);
tl.to("#ask-alice", {{ opacity: 0, duration: 0.15 }}, 2.95);
tl.to("#ask-cam", {{ x: C2.x, y: C2.y, scale: C2.scale, duration: 0.7, ease: "power2.inOut" }}, 3.0);
capOut(tl, "#ask-k1", 3.05);
capIn(tl, "#ask-k2", 3.2);
tl.fromTo("#ask-c1", {{ scaleX: 1 }}, {{ scaleX: 0, duration: 1.2, ease: "steps(46)" }}, 3.7);
tl.fromTo("#ask-c2", {{ scaleX: 1 }}, {{ scaleX: 0, duration: 0.35, ease: "steps(13)" }}, 4.9);
tl.set("#ask-alice", at(C2, 1310, 745), 5.25);
tl.to("#ask-alice", {{ opacity: 1, duration: 0.12 }}, 5.3);
move(tl, "#ask-alice", at(C2, {SEND[0]}, {SEND[1]}), 5.35, 0.4);
click(tl, "#ask-alice", 5.8);
tl.to("#ask-working", {{ opacity: 1, duration: 0.12 }}, 5.85);
tl.to("#ask-alice", {{ opacity: 0, duration: 0.15 }}, 5.95);
"""))

# ---------- 8. She previews it live and keeps it: one framing on the real app ----------
# The table rows are rebuilt with Halden's own styles at their real positions, so they can move;
# the sirpi panel is the real capture, layered on top and swapped as the state changes.
plain = [i for i in invoices if i["status"] != "Overdue"][:10]
overdue = [i for i in invoices if i["status"] == "Overdue"]
COLS = [0, 157, 468, 607]  # Invoice, Café, Issued, Due: css x offsets from the table's left edge (285)
def prow(inv, cls, idx):
    cells = [inv["id"], html.escape(inv["cafe"]), day(inv["issued"]), day(inv["due"])]
    return f'<div class="pr {cls}" id="pv-r{idx}">' + "".join(f'<span class="k{j}" style="left:{COLS[j]}px">{c}</span>' for j, c in enumerate(cells)) + "</div>"
prows = "".join(prow(r, "plain", i) for i, r in enumerate(plain)) + "".join(prow(r, "late", 10 + k) for k, r in enumerate(overdue))
PANEL_CLIP = "clip-path: inset(150px 20px 80px 1044px)"
add("preview", 5.8, [(0.6, "whoosh-short"), (1.15, "pop"), (4.0, "click")], scene("preview", """
#pv-rows { position: absolute; left: 285px; top: 307px; width: 760px; height: 503px; overflow: hidden; background: #fff;
  font: 400 14px/47px "Avenir Next", sans-serif; color: #211b18; }
.pr { position: absolute; left: 0; top: 0; width: 760px; height: 48px; border-bottom: 1px solid #e2e1dc; background: #fff; }
.pr span { position: absolute; top: 0; white-space: nowrap; }
.pr .k0, .pr .k2 { color: #6f6863; }
.panel { position: absolute; left: 0; top: 0; width: 1440px; height: 810px; """ + PANEL_CLIP + """; }
""", f"""
{window("pv", "localhost:4000/invoices", img("pv-base", "inv-working") + f'<div id="pv-rows">{prows}</div>'
  + f'<img class="panel" id="pv-pw" src="{C}inv-working.png" alt=""><img class="panel" id="pv-pp" src="{C}inv-preview.png" alt=""><img class="panel" id="pv-pk" src="{C}inv-kept.png" alt="">')}
{ncur("pv-alice", "alice")}
{capdiv("pv-c1", "She previews it live", WIN_CAP)}
{capdiv("pv-c2", "And keeps it", WIN_CAP)}
""", f"""
const C2 = cam(1240, 648, 2.3, 1150, 640);
const W = cam(660, 480, 2.0, 900, 640);
const K = cam({CARD[0]}, {CARD[1]}, 2.4, 960, 620);
const H = 48;
gsap.set("#pv-cam", {{ x: C2.x, y: C2.y, scale: C2.scale }});
gsap.set(["#pv-pp", "#pv-pk"], {{ opacity: 0 }});
for (let i = 0; i < 10; i++) gsap.set(`#pv-r${{i}}`, {{ y: i * H }});
for (let k = 0; k < 4; k++) gsap.set(`#pv-r${{10 + k}}`, {{ y: (10 + k) * H + 60 }});
tl.to("#pv-cam", {{ x: W.x, y: W.y, scale: W.scale, duration: 0.55, ease: "power2.inOut" }}, 0.0);
for (let i = 0; i < 10; i++) tl.to(`#pv-r${{i}}`, {{ y: (i + 4) * H, duration: 0.6, ease: "power3.inOut" }}, 0.6);
for (let k = 0; k < 4; k++) tl.to(`#pv-r${{10 + k}}`, {{ y: k * H, duration: 0.7, ease: "expo.out" }}, 0.65 + k * 0.06);
tl.to("#pv-pp", {{ opacity: 1, duration: 0.15 }}, 0.65);
tl.to("#pv-rows .late span", {{ color: "#c62828", duration: 0.25, ease: "power2.out" }}, 1.1);
tl.set("#pv-rows .late", {{ fontWeight: 600 }}, 1.15);
capIn(tl, "#pv-c1", 1.15);
capOut(tl, "#pv-c1", 2.95);
tl.to("#pv-cam", {{ x: K.x, y: K.y, scale: K.scale, duration: 0.6, ease: "power2.inOut" }}, 2.95);
const kp = at(K, {KEEP[0]}, {KEEP[1]});
gsap.set("#pv-alice", {{ x: kp.x + 160, y: kp.y + 140, opacity: 0 }});
tl.to("#pv-alice", {{ opacity: 1, duration: 0.12 }}, 3.5);
move(tl, "#pv-alice", kp, 3.55, 0.35);
click(tl, "#pv-alice", 4.0);
tl.to("#pv-pk", {{ opacity: 1, duration: 0.12 }}, 4.05);
capIn(tl, "#pv-c2", 4.1);
tl.to("#pv-alice", {{ opacity: 0, duration: 0.15 }}, 4.3);
tl.to(["#pv-cam", "#pv-c2"], {{ opacity: 0, filter: "blur(12px)", duration: 0.2, ease: "power3.in" }}, 5.6);
""", fonts=True))

# ---------- 10. Only Alice sees it; Bob sees the app you shipped ----------
def crop(id, image, user):
    name, ini, color = USERS[user]
    return (f'<div class="who" id="{id}-w"><i style="background:{color}">{ini}</i>{name}\'s Halden</div>'
            f'<div class="crop" id="{id}"><img src="{C}{image}.png" alt=""></div>')
add("only", 3.0, [(0.0, "whoosh-short"), (0.85, "whoosh-short")], scene("only", """
.crop { position: absolute; left: 0; top: 300px; width: 880px; height: 620px; border-radius: 18px; overflow: hidden; background: #eef0ee;
  box-shadow: 0 40px 90px -28px rgba(18, 24, 21, 0.32), 0 0 0 1px rgba(0, 0, 0, 0.06); }
.crop img { position: absolute; left: -255px; top: -220px; width: 1584px; height: 891px; }
.who { position: absolute; left: 0; top: 222px; display: flex; align-items: center; gap: 16px; font: 600 44px/1 Outfit, sans-serif; letter-spacing: -0.02em; }
.who i { font-style: normal; width: 60px; height: 60px; border-radius: 50%; color: #fff; font-size: 21px; line-height: 60px; text-align: center; letter-spacing: 0.04em; }
""", f"""
{crop("on-a", "inv-reloaded", "alice")}
{crop("on-b", "inv-bob", "bob")}
{ncur("on-alice", "alice")}{ncur("on-bob", "bob")}
{capdiv("on-c1", "Only Alice sees it")}
{capdiv("on-c2", "Bob sees the app you shipped")}
""", """
gsap.set(["#on-a", "#on-a-w"], { x: 520 }); gsap.set("#on-a-w", { x: 530 });
gsap.set(["#on-b", "#on-b-w"], { x: 2000, opacity: 0 });
gsap.set("#on-alice", { x: 960, y: 470 }); gsap.set("#on-bob", { x: 2000, y: 1100 });
tl.fromTo(["#on-a", "#on-a-w"], { opacity: 0.4, filter: "blur(10px)" }, { opacity: 1, filter: "blur(0px)", duration: 0.3, ease: "expo.out" }, 0.0);
capIn(tl, "#on-c1", 0.15);
tl.to("#on-a", { x: 60, duration: 0.55, ease: "power3.inOut" }, 0.8);
tl.to("#on-a-w", { x: 70, duration: 0.55, ease: "power3.inOut" }, 0.8);
move(tl, "#on-alice", { x: 500, y: 470 }, 0.8, 0.55);
tl.to(["#on-b", "#on-b-w"], { opacity: 1, duration: 0.2 }, 0.85);
tl.fromTo("#on-b", { x: 1500 }, { x: 980, duration: 0.55, ease: "expo.out", immediateRender: false }, 0.85);
tl.fromTo("#on-b-w", { x: 1510 }, { x: 990, duration: 0.55, ease: "expo.out", immediateRender: false }, 0.85);
move(tl, "#on-bob", { x: 1440, y: 520 }, 0.95, 0.6);
capOut(tl, "#on-c1", 0.8);
capIn(tl, "#on-c2", 0.9);
"""))

# ---------- 11. Every user, their own change ----------
WISHES = [("sam", "stock", "localhost:4000/inventory", "Show stock as bars.", (836, 560, 1.6, 960, 650), (1010, 420), 2.5),
          ("jo", "blur", "localhost:4000/customers", "Blur contacts when sharing.", (836, 420, 1.6, 960, 640), (318, 154), 2.5),
          ("ravi", "export", "localhost:4000/", "Export orders to CSV.", (662, 640, 2.3, 960, 640), center("exportBtn"), 3.1)]
view = ""
for k, (u, n, *_r) in enumerate(WISHES):
    view += (f'<div class="wish" id="wi{k}"><img src="{C}{n}-before.png" alt=""><img class="after" id="wf{k}" src="{C}{n}-after.png" alt=""></div>')
addr = "".join(f'<span class="a" id="wa{k}">{w[2]}</span>' for k, w in enumerate(WISHES))
csv_rows = "".join(f"<div>{html.escape(l)}</div>" for l in csv_lines[:3])
def wish_cap(k, user, text):
    name, _, color = USERS[user]
    return (f'<div class="cap" id="wq{k}" style="left:{WIN_CAP_X}px"><span style="color:{color}">{name}:</span> {spans("“" + text + "”")}</div>'
            f'<div class="only" id="wo{k}" style="background:{color}">Only {name} sees this</div>')
starts = [0.0, 2.4, 4.8]
wcues = []
for k, s0 in enumerate(starts):
    if k: wcues.append((s0, "click-soft"))
    wcues += [(s0 + 0.7, "whoosh"), (s0 + 1.3, "pop")]
wcues += [(6.4, "pop"), (7.65, "whoosh-short")]
add("wishes", 7.9, wcues, scene("wishes", """
.wish { position: absolute; inset: 0; opacity: 0; }
.a { position: absolute; left: 0; right: 0; opacity: 0; }
.only { position: absolute; right: 254px; top: 72px; padding: 10px 20px 11px; border-radius: 12px; color: #fff; font: 600 32px/1 Outfit, sans-serif; opacity: 0;
  box-shadow: 0 12px 28px -12px rgba(0, 0, 0, 0.35); }
#wcsv { position: absolute; left: 900px; top: 600px; width: 920px; padding: 26px 30px 24px; background: #fff; border-radius: 20px; opacity: 0;
  box-shadow: 0 40px 90px -28px rgba(18, 24, 21, 0.38), 0 0 0 1px rgba(0, 0, 0, 0.06); }
#wcsv p { font: 600 30px/1.2 Outfit, sans-serif; display: flex; justify-content: space-between; margin-bottom: 14px; }
#wcsv p span { font-weight: 400; color: #5d636b; font-size: 26px; }
#wcsv .lines { font: 500 22px/1.6 "IBM Plex Mono", monospace; color: #3a3f45; white-space: nowrap; overflow: hidden; }
""", f"""
{window("w", addr, view)}
{"".join(ncur(f"wc{k}", w[0]) for k, w in enumerate(WISHES))}
{"".join(wish_cap(k, w[0], w[3]) for k, w in enumerate(WISHES))}
<div id="wcsv"><p>orders.csv <span>40 orders</span></p><div class="lines">{csv_rows}</div></div>
""", f"""
const W = {json.dumps([w[4] for w in WISHES])};
const T = {json.dumps([list(w[5]) for w in WISHES])};
const S0 = {json.dumps(starts)};
const A = [1210, -40], B = [700, 1120];
W.forEach((w, k) => {{
  const c = cam(...w), t0 = S0[k];
  const put = (el, v) => (t0 === 0 ? gsap.set(el, v) : tl.set(el, v, t0));
  put(`#wi${{k}}`, {{ opacity: 1 }});
  if (k > 0) tl.set(`#wi${{k - 1}}`, {{ opacity: 0 }}, t0);
  put(`#wa${{k}}`, {{ opacity: 1 }});
  if (k > 0) tl.set(`#wa${{k - 1}}`, {{ opacity: 0 }}, t0);
  if (k === 0) gsap.set("#w-cam", {{ x: c.x, y: c.y, scale: c.scale }});
  else tl.set("#w-cam", {{ x: c.x, y: c.y, scale: c.scale }}, t0);
  // Diagonal wipe: the "after" capture is revealed over the "before" one along a slanted edge.
  const slant = 420;
  const hidden = `polygon(-${{slant}}px 0px, -${{slant}}px 0px, -${{2 * slant}}px 810px, -${{2 * slant}}px 810px)`;
  gsap.set(`#wf${{k}}`, {{ clipPath: hidden }});
  tl.fromTo(`#wf${{k}}`, {{ clipPath: hidden }},
    {{ clipPath: `polygon(-${{slant}}px 0px, ${{1440 + 2 * slant}}px 0px, ${{1440 + slant}}px 810px, -${{2 * slant}}px 810px)`, duration: 0.6, ease: "power2.inOut", immediateRender: false }}, t0 + 0.7);
  tl.fromTo(`#wo${{k}}`, {{ opacity: 0, scale: 0.9 }}, {{ opacity: 1, scale: 1, transformOrigin: "100% 50%", duration: 0.25, ease: "expo.out", immediateRender: false }}, t0 + 1.3);
  if (k < 2) tl.to(`#wo${{k}}`, {{ opacity: 0, duration: 0.12 }}, S0[k + 1] - 0.15);
  const cur = `#wc${{k}}`, target = at(c, ...T[k]);
  if (k === 0) gsap.set(cur, {{ x: 2000, y: target.y + 220 }});
  else gsap.set(cur, {{ x: 2000, y: 1200 }});
  tl.fromTo(cur, {{ x: 2000, y: target.y + 220 }}, {{ x: target.x, y: target.y, duration: 0.55, ease: "power3.out", immediateRender: false }}, t0 + 0.05);
  if (k < 2) tl.to(cur, {{ opacity: 0, duration: 0.12 }}, S0[k + 1] - 0.05);
  capIn(tl, `#wq${{k}}`, t0 + 0.08);
  if (k < 2) capOut(tl, `#wq${{k}}`, S0[k + 1] - 0.2);
}});
tl.fromTo("#wcsv", {{ y: 30, opacity: 0 }}, {{ y: 0, opacity: 1, duration: 0.45, ease: "expo.out" }}, 6.4);
tl.to(["#w-cam", "#wcsv", "#wc2", "#wq2", "#wo2"], {{ x: "-=560", filter: "blur(14px)", opacity: 0, duration: 0.25, ease: "power3.in" }}, 7.62);
"""))

# ---------- 12. Your backlog gets shorter (match cut on the backlog board) ----------
ORDER = REQS + [("alice", "Overdue invoices at the top")]
DONE = [2, 3, 4, 5]
sh_cards = "".join(f'<div class="slot" id="sh-s{i}" style="top:{120 + i * 110}px">{req(f"sh-r{i}", u, t, " alice" if u == "alice" else "")}</div>' for i, (u, t) in enumerate(ORDER))
add("shorter", 3.0, [(0.4, "click-soft"), (0.55, "click-soft"), (0.7, "click-soft"), (0.85, "click-soft")], scene("shorter", BACKLOG_CSS + f"""
#sh-board {{ left: {BOARD_XY[0]}px; top: {BOARD_XY[1]}px; width: 790px; height: 820px; }}
#sh-t {{ top: 360px; font-size: 104px; }}
""", f"""
<div class="big" id="sh-t"><span>Your</span> <span>backlog</span><br><span>gets</span> <span>shorter.</span></div>
<div class="board" id="sh-board"><h3>Your backlog<em>feature requests</em></h3>{sh_cards}</div>
""", f"""
tl.fromTo("#sh-board", {{ opacity: 0.5, filter: "blur(10px)" }}, {{ opacity: 1, filter: "blur(0px)", duration: 0.25, ease: "expo.out" }}, 0.0);
tl.fromTo("#sh-t", {{ opacity: 0, filter: "blur(10px)" }}, {{ opacity: 1, filter: "blur(0px)", duration: 0.18, ease: "power2.out" }}, 0.05);
{json.dumps(DONE)}.forEach((i, n) => {{
  const t = 0.4 + n * 0.15;
  tl.to(`#sh-r${{i}} .ok`, {{ opacity: 1, duration: 0.12 }}, t);
  tl.to(`#sh-r${{i}} .rt`, {{ color: "#9aa0a7", textDecoration: "line-through", duration: 0.12 }}, t);
  tl.to(`#sh-s${{i}}`, {{ x: 140, opacity: 0, duration: 0.4, ease: "power3.in" }}, t + 0.4);
}});
"""))

# ---------- 12b. It calls your existing API: Bob's Mark shipped button, on the real app ----------
WRITES_LINE = center("apiWrites")
SHIP_BTN = center("apiBtn")
CONFIRM = center("confirmCard")
ALLOW = center("allowBtn")
pd = BOX["apiPillDone"]
ship_ring = (f'<div id="ap-ring" style="position:absolute;left:{pd["x"] - 7}px;top:{pd["y"] - 7}px;width:{pd["width"] + 14}px;'
             f'height:{pd["height"] + 14}px;border:3px solid #2c7a69;border-radius:999px;opacity:0"></div>')
bob_color = USERS["bob"][2]
add("api", 6.2, [(0.0, "whoosh-short"), (2.45, "click"), (3.9, "click"), (4.65, "pop")], scene("api", "", f"""
{window("ap", "localhost:4000/orders", "".join(img(f"ap-{n}", f"api-{n}") for n in ("preview", "buttons", "confirm", "done")) + ship_ring)}
{ncur("ap-bob", "bob")}
<div class="cap" id="ap-c1" style="left:{WIN_CAP_X}px"><span style="color:{bob_color}">Bob:</span> {spans("“Add a Mark shipped button”")}</div>
{capdiv("ap-c2", "It calls your existing API, with Bob's OK", WIN_CAP)}
""", f"""
const P = cam({WRITES_LINE[0]}, {WRITES_LINE[1]}, 2.2, 1000, 600);  // the preview: "Can change data"
const R = cam(800, {SHIP_BTN[1]}, 1.55, 960, 520);                 // whole order rows: id, café, status, new button
const Q = cam({CONFIRM[0]}, {CONFIRM[1]}, 2.0, 1150, 600);          // sirpi asks first
gsap.set("#ap-cam", {{ x: F.x, y: F.y + 900, scale: F.scale }});
gsap.set(["#ap-buttons", "#ap-confirm", "#ap-done"], {{ opacity: 0 }});
gsap.set("#ap-bob", {{ x: 2000, y: 1200, opacity: 1 }});
tl.to("#ap-cam", {{ y: F.y, duration: 0.55, ease: "expo.out" }}, 0.0);
capIn(tl, "#ap-c1", 0.15);
tl.to("#ap-cam", {{ x: P.x, y: P.y, scale: P.scale, duration: 0.7, ease: "power2.inOut" }}, 0.55);
tl.to("#ap-buttons", {{ opacity: 1, duration: 0.15 }}, 1.6);
tl.to("#ap-cam", {{ x: R.x, y: R.y, scale: R.scale, duration: 0.6, ease: "power2.inOut" }}, 1.55);
move(tl, "#ap-bob", at(R, {SHIP_BTN[0]}, {SHIP_BTN[1]}), 1.75, 0.6);
click(tl, "#ap-bob", 2.45);
tl.set("#ap-confirm", {{ opacity: 1 }}, 2.5);
tl.to("#ap-bob", {{ opacity: 0, duration: 0.12 }}, 2.55);
capOut(tl, "#ap-c1", 2.5);
tl.to("#ap-cam", {{ x: Q.x, y: Q.y, scale: Q.scale, duration: 0.6, ease: "power2.inOut" }}, 2.55);
capIn(tl, "#ap-c2", 2.7);
const a = at(Q, {ALLOW[0]}, {ALLOW[1]});
tl.set("#ap-bob", {{ x: a.x + 170, y: a.y + 120 }}, 3.2);
tl.to("#ap-bob", {{ opacity: 1, duration: 0.12 }}, 3.25);
move(tl, "#ap-bob", a, 3.3, 0.45);
click(tl, "#ap-bob", 3.9);
tl.set("#ap-done", {{ opacity: 1 }}, 3.95);
tl.to("#ap-bob", {{ opacity: 0, duration: 0.12 }}, 4.0);
tl.to("#ap-cam", {{ x: R.x, y: R.y, scale: R.scale, duration: 0.6, ease: "power2.inOut" }}, 4.0);
tl.fromTo("#ap-ring", {{ opacity: 0, scale: 1.4 }}, {{ opacity: 1, scale: 1, transformOrigin: "50% 50%", duration: 0.35, ease: "expo.out", immediateRender: false }}, 4.65);
tl.to(["#ap-cam", "#ap-c2"], {{ opacity: 0, filter: "blur(12px)", duration: 0.2, ease: "power3.in" }}, 5.95);
"""))

# ---------- 13. Unsafe changes get refused: the real refusal, inside the app ----------
RJ = center("rejectMsg")
add("control", 3.2, [(0.0, "click-soft"), (0.95, "pop")], scene("control", "", f"""
{window("ct", "localhost:4000/invoices", img("ct-i", "reject") + f'<div id="ct-cover" style="position:absolute;left:{BOX["rejectMsg"]["x"] - 2}px;top:{BOX["rejectMsg"]["y"] - 2}px;width:{BOX["rejectMsg"]["width"] + 4}px;height:{BOX["rejectMsg"]["height"] + 4}px;background:#fcfcfb"></div>')}
{capdiv("ct-c1", "Changes that could leak data get refused", WIN_CAP)}
""", f"""
const R = cam({RJ[0]}, {RJ[1]}, 3.0, 1060, 640);
gsap.set("#ct-cam", {{ x: F.x, y: F.y, scale: F.scale }});
capIn(tl, "#ct-c1", 0.05);
tl.to("#ct-cam", {{ x: R.x, y: R.y, scale: R.scale, duration: 0.7, ease: "power2.inOut" }}, 0.2);
tl.to("#ct-cover", {{ opacity: 0, duration: 0.12 }}, 0.95);
"""))

# ---------- 14. End card (light) ----------
add("end", 3.4, [(0.0, "whoosh-short"), (0.4, "impact-bass-1")], scene("end", """
#en-bg { position: absolute; inset: 0; background: #f6f7f5; }
#en-lock { position: absolute; left: 0; right: 0; top: 236px; display: flex; justify-content: center; align-items: center; gap: 34px; }
#en-mark { width: 168px; height: 168px; }
#en-word { font: 400 160px/1 "Iowan Old Style", serif; color: #1b1e22; padding-bottom: 18px; }
#en-tag { position: absolute; left: 0; right: 0; top: 486px; text-align: center; font: 600 96px/1.05 Outfit, sans-serif; color: #1b1e22; letter-spacing: -0.04em; }
#en-cta { position: absolute; left: 0; right: 0; top: 668px; text-align: center; }
#en-cta div { display: inline-block; padding: 20px 40px; border-radius: 18px; background: #1b1e22; font: 600 46px/1.2 Outfit, sans-serif; color: #fff; letter-spacing: -0.01em; }
#en-sub { position: absolute; left: 0; right: 0; top: 818px; text-align: center; font: 500 38px/1.2 Outfit, sans-serif; color: #5d636b; }
""", f"""
<div id="en-bg"></div>
<div id="en-lock"><svg id="en-mark" viewBox="0 0 24 24"><path d="{L_}" fill="#1b1e22"/><path id="en-right" d="{R_}" fill="#2c7a69"/></svg><div id="en-word">sirpi</div></div>
<div id="en-tag">Let your users shape your app.</div>
<div id="en-cta"><div data-var-text="cta">Add one script tag</div></div>
<div id="en-sub">Open source and self-hosted</div>
""", """
tl.fromTo("#en-lock", { opacity: 0.3, scale: 0.94, filter: "blur(10px)" }, { opacity: 1, scale: 1, filter: "blur(0px)", duration: 0.35, ease: "expo.out" }, 0.0);
tl.fromTo("#en-right", { x: 0, y: 0 }, { x: 2, y: -1.3, duration: 0.35, ease: "power4.out" }, 0.4);
tl.fromTo("#en-tag", { opacity: 0, filter: "blur(10px)" }, { opacity: 1, filter: "blur(0px)", duration: 0.22, ease: "power2.out" }, 0.35);
tl.fromTo(["#en-cta", "#en-sub"], { opacity: 0, filter: "blur(8px)" }, { opacity: 1, filter: "blur(0px)", duration: 0.22, stagger: 0.1, ease: "power2.out" }, 0.55);
""", fonts=True))

# ---------- write scenes and the root ----------
for f in glob.glob("compositions/*.html"):
    os.remove(f)
for sid, content in S.items():
    open(f"compositions/{sid}.html", "w").write(content)

PEAK = {"click": 0.073, "click-soft": 0.073, "whoosh": 0.162, "whoosh-short": 0.162, "pop": 0.12, "typing": 0.0, "impact-bass-1": 0.073}
DUR = {"click": 0.36, "click-soft": 0.36, "whoosh": 0.57, "whoosh-short": 0.57, "pop": 0.7, "typing": 1.5, "impact-bass-1": 2.1}
VOL = {"click": 0.76, "click-soft": 0.65, "whoosh": 0.54, "whoosh-short": 0.54, "pop": 0.6, "typing": 0.41, "impact-bass-1": 0.8}
SHORT_TYPING = {("ask", 3.7): 1.5, ("install", 0.95): 1.5}
hosts, audio, t, n = [], [], 0.0, 0
for sid, dur in SCENES:
    hosts.append(f'      <div id="{sid}" data-composition-id="{sid}" data-composition-src="compositions/{sid}.html" data-start="{round(t, 3)}" data-duration="{dur}" data-track-index="1" data-track-kind="graphics" data-width="1920" data-height="1080"></div>')
    for local, sfx in CUES[sid]:
        start = max(0.0, round(t + local + 1 / 30 - PEAK[sfx], 3))
        d = SHORT_TYPING.get((sid, local), DUR[sfx])
        audio.append(f'      <audio id="sfx-{n:02d}" class="clip" data-start="{start}" data-duration="{d}" data-track-index="{20 + n % 4}" src="assets/sfx/{sfx}.mp3" data-volume="{VOL[sfx]}"></audio>')
        n += 1
    t += dur
total = round(t, 3)
root = open("index.html").read()
root = re.sub(r'data-duration="[0-9.]+" data-width="1920" data-height="1080">\n      <div id="ground"></div>.*?\n    </div>\n    <script>',
              lambda m: f'data-duration="{total}" data-width="1920" data-height="1080">\n      <div id="ground"></div>\n' + "\n".join(hosts) + "\n" + "\n".join(audio) + "\n    </div>\n    <script>", root, flags=re.S)
root = root.replace('"default":"#e8ebe8"', f'"default":"{GROUND}"').replace("--color-ground: #e8ebe8", f"--color-ground: {GROUND}")
open("index.html", "w").write(root)
print(f"wrote {len(S)} scenes; root {total} s, {n} cues")
