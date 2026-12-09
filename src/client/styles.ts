// Panel styles. Adopted into the shadow root, so nothing leaks in or out and strict CSP is fine.
export const STYLES = `
:host { all: initial; }
* { box-sizing: border-box; }
[hidden] { display: none !important; }

:host {
  --bg: #fcfcfb; --bg-2: #f2f3f1; --ink: #1b1e22; --ink-2: #5d636b; --line: #e2e4e0;
  --accent: #2c7a69; --accent-ink: #ffffff; --accent-soft: rgb(44 122 105 / 0.1);
  --danger: #a73a2b; --danger-soft: rgb(167 58 43 / 0.08);
  --shadow: 0 1px 2px rgb(18 20 23 / 0.06), 0 18px 40px -12px rgb(18 20 23 / 0.28);
  --sans: ui-sans-serif, system-ui, -apple-system, "Segoe UI", Roboto, "Helvetica Neue", sans-serif;
  --serif: ui-serif, "Iowan Old Style", "Palatino Linotype", Palatino, Georgia, serif;
  --mono: ui-monospace, "SF Mono", Menlo, Consolas, monospace;
  font: 13.5px/1.45 var(--sans); color: var(--ink); -webkit-font-smoothing: antialiased;
}
@media (prefers-color-scheme: dark) {
  :host {
    --bg: #1a1c1f; --bg-2: #232629; --ink: #e8e9ea; --ink-2: #9aa0a7; --line: #31353a;
    --accent: #5ec2aa; --accent-ink: #0d2620; --accent-soft: rgb(94 194 170 / 0.13);
    --danger: #f0907f; --danger-soft: rgb(240 144 127 / 0.1);
    --shadow: 0 1px 2px rgb(0 0 0 / 0.3), 0 18px 44px -12px rgb(0 0 0 / 0.6);
  }
}

button { font: inherit; color: inherit; cursor: pointer; border: 0; background: none; padding: 0; }
button:disabled { cursor: default; opacity: 0.55; }
:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }
code, pre { font-family: var(--mono); font-size: 12px; }

/* Bubble */
.bubble {
  position: fixed; right: 20px; bottom: 20px; z-index: 2147483646;
  width: 48px; height: 48px; border-radius: 50%; display: grid; place-items: center;
  background: var(--ink); color: var(--bg); box-shadow: var(--shadow);
  transition: transform 140ms ease;
}
.bubble:hover { transform: translateY(-1px); }

/* Panel */
.panel {
  position: fixed; right: 20px; bottom: 80px; z-index: 2147483647;
  width: min(376px, calc(100vw - 24px)); height: min(580px, calc(100vh - 100px));
  display: flex; flex-direction: column; overflow: hidden;
  background: var(--bg); border: 1px solid var(--line); border-radius: 14px; box-shadow: var(--shadow);
  transform-origin: bottom right; animation: open 150ms ease-out;
}
@keyframes open { from { opacity: 0; transform: translateY(6px) scale(0.98); } }

header {
  display: flex; align-items: center; gap: 10px; padding: 10px 10px 0 14px;
  border-bottom: 1px solid var(--line);
}
.mark { display: flex; align-items: center; gap: 7px; padding-bottom: 9px; color: var(--ink); }
.acc { fill: var(--accent); }
.word { font: 400 18px/1 var(--serif); letter-spacing: 0.01em; color: var(--ink); }
nav { display: flex; gap: 2px; margin-left: 6px; flex: 1; align-self: stretch; }
.tab {
  position: relative; padding: 4px 8px 10px; color: var(--ink-2); font-weight: 500;
  display: flex; align-items: flex-end; gap: 6px;
}
.tab:hover { color: var(--ink); }
.tab[aria-selected="true"] { color: var(--ink); }
.tab[aria-selected="true"]::after {
  content: ""; position: absolute; left: 8px; right: 8px; bottom: -1px; height: 2px;
  border-radius: 2px; background: var(--accent);
}
.count:not(:empty) {
  min-width: 18px; height: 18px; padding: 0 5px; border-radius: 9px; font-size: 11px; line-height: 18px;
  text-align: center; background: var(--bg-2); color: var(--ink-2); font-variant-numeric: tabular-nums;
}
.icon-btn { width: 28px; height: 28px; margin-bottom: 8px; border-radius: 7px; display: grid; place-items: center; color: var(--ink-2); }
.icon-btn:hover { background: var(--bg-2); color: var(--ink); }

.view { flex: 1; min-height: 0; display: flex; flex-direction: column; }
.mine { overflow-y: auto; }

/* Chat log */
.log { flex: 1; overflow-y: auto; padding: 14px; display: flex; flex-direction: column; gap: 10px; scroll-behavior: smooth; }
.msg { max-width: 92%; overflow-wrap: anywhere; }
.msg.user {
  align-self: flex-end; padding: 8px 11px; border-radius: 12px 12px 4px 12px;
  background: var(--bg-2); white-space: pre-wrap;
}
.msg.user .on { display: block; margin-bottom: 3px; color: var(--accent); font-size: 11px; }
.msg.assistant { align-self: flex-start; }
.msg.error {
  align-self: stretch; max-width: none; padding: 9px 11px; border-radius: 10px;
  color: var(--danger); background: var(--danger-soft);
}
.working { color: var(--ink-2); display: inline-flex; align-items: baseline; gap: 2px; }
.working i { width: 3px; height: 3px; border-radius: 50%; background: currentColor; animation: blink 1s infinite; }
.working i:nth-child(2) { animation-delay: 0.15s; } .working i:nth-child(3) { animation-delay: 0.3s; }
@keyframes blink { 50% { opacity: 0.2; } }

.empty { margin: auto 0 4px; color: var(--ink-2); }
.empty h2 { margin: 0 0 6px; font: 400 21px/1.25 var(--serif); color: var(--ink); letter-spacing: -0.005em; }
.empty p { margin: 0 0 14px; max-width: 34ch; }
.examples { display: flex; flex-wrap: wrap; gap: 6px; }
.example {
  padding: 5px 10px; border: 1px solid var(--line); border-radius: 999px; color: var(--ink); font-size: 12.5px;
}
.example:hover { border-color: var(--accent); color: var(--accent); }

/* Preview card and mod rows share a layout */
.preview, .mod, .offer { display: flex; flex-direction: column; gap: 8px; }
.preview, .offer { width: 300px; max-width: 100%; padding: 12px; border: 1px solid var(--line); border-radius: 12px; background: var(--bg); }
.preview.done { opacity: 0.72; }
.summary { margin: 0; font-weight: 600; font-size: 14px; line-height: 1.35; }
.status { margin: 0; font-size: 12px; color: var(--ink-2); display: flex; align-items: center; gap: 6px; }
.status.live { color: var(--accent); font-weight: 500; }
.status.kept { color: var(--accent); }
.dot { width: 7px; height: 7px; border-radius: 50%; background: currentColor; box-shadow: 0 0 0 3px var(--accent-soft); }
.warn { margin: 0; padding: 7px 9px; border-radius: 8px; font-size: 12.5px; color: var(--danger); background: var(--danger-soft); }
.writes { margin: 0; padding: 7px 9px; border-radius: 8px; font-size: 12.5px; background: var(--accent-soft); color: var(--ink); }
.writes strong { font-weight: 600; color: var(--accent); }
.actions { display: flex; gap: 6px; }
.primary, .secondary { height: 30px; padding: 0 14px; border-radius: 8px; font-weight: 500; }
.primary { background: var(--accent); color: var(--accent-ink); }
.primary:hover:not(:disabled) { filter: brightness(1.08); }
.secondary { border: 1px solid var(--line); }
.secondary:hover:not(:disabled) { background: var(--bg-2); }

details.code summary {
  width: fit-content; font-size: 12px; color: var(--ink-2); cursor: pointer; list-style: none;
  display: flex; align-items: center; gap: 5px;
}
details.code summary::-webkit-details-marker { display: none; }
details.code summary::before {
  content: ""; width: 5px; height: 8px; background: currentColor; clip-path: polygon(0 0, 100% 50%, 0 100%);
  transition: transform 120ms;
}
details.code[open] summary::before { transform: rotate(90deg); }
details.code summary:hover { color: var(--ink); }
pre {
  margin: 8px 0 0; padding: 9px 10px; max-height: 150px; overflow: auto; border-radius: 8px;
  background: var(--bg-2); line-height: 1.5; white-space: pre-wrap; overflow-wrap: anywhere;
}

/* Composer */
.composer { padding: 10px 12px 12px; display: flex; flex-direction: column; gap: 8px; }
.field {
  display: flex; flex-direction: column; gap: 8px; padding: 10px 10px 8px 12px;
  border: 1px solid var(--line); border-radius: 12px; background: var(--bg);
  transition: border-color 120ms, box-shadow 120ms;
}
.field:focus-within { border-color: var(--accent); box-shadow: 0 0 0 3px var(--accent-soft); }
textarea:focus-visible { outline: none; }
.chip {
  align-self: flex-start; max-width: 100%; display: flex; align-items: center; gap: 6px; padding: 3px 4px 3px 8px;
  border-radius: 6px; background: var(--accent-soft); color: var(--accent);
}
.chip code { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.chip-x { width: 18px; height: 18px; border-radius: 4px; display: grid; place-items: center; }
.chip-x:hover { background: var(--accent-soft); }
textarea {
  all: unset; box-sizing: border-box; width: 100%; min-height: 22px; max-height: 120px; overflow-y: auto;
  font: 14px/1.45 var(--sans); color: var(--ink); white-space: pre-wrap; resize: none;
}
textarea::placeholder { color: var(--ink-2); opacity: 0.85; }
.row { display: flex; justify-content: space-between; align-items: center; }
.ghost {
  height: 30px; padding: 0 10px 0 8px; border-radius: 8px; display: flex; align-items: center; gap: 6px;
  color: var(--ink-2); border: 1px solid var(--line); font-size: 12.5px; font-weight: 500;
}
.ghost:hover { color: var(--accent); border-color: var(--accent); }
.send { width: 32px; height: 32px; border-radius: 50%; display: grid; place-items: center; background: var(--ink); color: var(--bg); }

/* My customizations */
.mods { list-style: none; margin: 0; padding: 0; }
.mods .empty { padding: 18px 14px; }
.mod { padding: 14px; border-bottom: 1px solid var(--line); }
.mod-head { display: flex; flex-direction: column; gap: 3px; }
.meta { display: flex; gap: 8px; align-items: center; font-size: 12px; color: var(--ink-2); }
.kind { padding: 0 6px; border-radius: 4px; background: var(--bg-2); font-size: 11px; font-weight: 600; letter-spacing: 0.02em; }
.mod.broken .kind { background: var(--danger-soft); color: var(--danger); }

/* Feature request offer: what sirpi can't build */
.offer p { margin: 0; }
.ticket { display: flex; flex-direction: column; gap: 3px; padding: 9px 11px; border: 1px dashed var(--line); border-radius: 10px; background: var(--bg-2); }
.label { font-size: 11px; font-weight: 600; letter-spacing: 0.06em; text-transform: uppercase; color: var(--ink-2); }
.details { font-size: 12.5px; color: var(--ink-2); }
.instead { align-self: flex-start; text-align: left; }

/* Asking before a mod changes the app's data, and telling the user when the app said no */
.confirm {
  position: fixed; right: 20px; bottom: 80px; z-index: 2147483647; width: min(340px, calc(100vw - 24px));
  display: flex; flex-direction: column; gap: 8px; padding: 14px;
  background: var(--bg); border: 1px solid var(--line); border-top: 3px solid var(--accent); border-radius: 14px;
  box-shadow: var(--shadow); animation: open 150ms ease-out;
}
.confirm pre { margin: 0; }
.eyebrow { margin: 0; font-size: 11px; font-weight: 600; letter-spacing: 0.06em; text-transform: uppercase; color: var(--accent); }
.from { margin: 0; font-size: 12px; color: var(--ink-2); }
.notice {
  position: fixed; right: 80px; bottom: 24px; z-index: 2147483647; max-width: min(380px, calc(100vw - 110px));
  padding: 9px 13px; border-radius: 10px; background: var(--ink); color: var(--bg); font-size: 13px; box-shadow: var(--shadow);
  animation: open 150ms ease-out;
}

/* Picker: corner brackets like a sculptor's marks */
.hl {
  position: fixed; z-index: 2147483645; pointer-events: none; border-radius: 3px;
  --c: var(--accent);
  background:
    linear-gradient(var(--c) 0 0) top left / 12px 2px no-repeat, linear-gradient(var(--c) 0 0) top left / 2px 12px no-repeat,
    linear-gradient(var(--c) 0 0) top right / 12px 2px no-repeat, linear-gradient(var(--c) 0 0) top right / 2px 12px no-repeat,
    linear-gradient(var(--c) 0 0) bottom left / 12px 2px no-repeat, linear-gradient(var(--c) 0 0) bottom left / 2px 12px no-repeat,
    linear-gradient(var(--c) 0 0) bottom right / 12px 2px no-repeat, linear-gradient(var(--c) 0 0) bottom right / 2px 12px no-repeat,
    var(--accent-soft);
  box-shadow: inset 0 0 0 1px rgb(44 122 105 / 0.45);
}
.hl-label {
  position: fixed; z-index: 2147483646; pointer-events: none; padding: 3px 7px; border-radius: 5px;
  font: 500 11.5px/1.4 var(--mono); background: var(--accent); color: var(--accent-ink); white-space: nowrap;
}
.pick-hint {
  position: fixed; left: 50%; bottom: 24px; transform: translateX(-50%); z-index: 2147483647; pointer-events: none;
  padding: 8px 14px; border-radius: 999px; background: var(--ink); color: var(--bg); font-size: 13px; box-shadow: var(--shadow);
}
kbd { font: 600 11px var(--mono); padding: 1px 5px; border-radius: 4px; background: rgb(127 127 127 / 0.3); }

@media (prefers-reduced-motion: reduce) {
  *, *::before, *::after { animation: none !important; transition: none !important; scroll-behavior: auto !important; }
}
`;
