# Review: sirpi demo film (v2, 58.5 s)

## Creative calls
- **Storyline:** "Your app, her way". The film is told to the app builder in the second person: "This is your app", "Alice is one of your users", "Your backlog", "You add one script tag". Two other storylines are in `STORYLINES.md`: "Two people, one app" and "Split the stone".
- **Roles on screen:**
  - A "Your app" tag sits in every browser frame.
  - Users are named multiplayer cursors: Alice orange, Bob blue, Sam violet, Jo pink, Ravi amber.
  - The backlog opens as the problem and closes as the payoff, with only the requests sirpi can't do left on it.
- **Look:**
  - The ground is stone `#eef0ed`, with Outfit 600 display type and ink caption chips in one fixed spot above the browser frame.
  - Verdigris appears only on the word "sirpi", the new code lines, the button ring and the mark.
  - The teal full-frame fields from v1 are gone. The end card is light.
- **Your API, with permission (added after the hill-climb):** a 6 s beat after the backlog payoff. Bob asks for a "Mark shipped" button; the preview says "Can change data: Moves an order to a new status"; he clicks it on order #1047; sirpi asks first and shows `POST /api/orders/1047/status`; he allows it and the order turns Shipped. It is real Haiku output against the demo's OpenAPI spec. It sits just before the refusal, so the film shows what sirpi can do and then where it stops.
- **Real footage only:**
  - Every product state is a capture of sirpi on Halden. The overdue invoices, stock bars, contact blur and CSV export come from real Claude Haiku output; the refusal comes from sirpi's own checks and shows the friendly line users get ("Sorry, I can't make that change. Changes here have a few limits that keep your data safe.").
  - The payoff rows are Halden's own table rebuilt at their real positions so they can move. The sirpi panel around them is the real capture.

## How it got here (hill-climb)
Each round was a render followed by snapshot sheets and an independent reviewer that saw only the brief and the frames.

| Round | Reviewer | CLEAR | ENGAGING | MODERN | Main changes after it |
| --- | --- | --- | --- | --- | --- |
| v2 r1 (80 s) | A | — | — | — | Install-first beat; the button gets a push-in; sirpi named earlier; no dark section; speaker names; non-sirpi leftovers in the backlog |
| v2 r2 (61 s) | B | 7 | 5 | 6 | Payoff kept in the real app; the stray ring fixed; one caption system |
| v2 r3 (55 s) | C | 6 | 5 | 6 | 2× payoff push; "Alice's / Bob's Halden"; diagonal wipes; the refusal pops in; editor/app crossfade removed |
| v2 r4 (53 s) | C (same) | **8** | **7** | **7** | Button centred; caption off the totals; crop and cursor cleanups |

Reviewer C's previous P0s were confirmed fixed in r4. A final polish pass (52 s) applied C's remaining P1s and some P2s and was checked by snapshot only. The API beat, the "What if she built the feature herself?" line and the backlog alignment fix came later and were also checked by snapshot only; the scores above are for the 53 s cut.

## Measured
- `npx hyperframes check`: ok, with no errors and no warnings beyond the expected `font_face_local_only` and `duplicate_media_discovery_risk`.
- Seam strips at every cut, plus phone-width sheets.
- Render: 1920×1080, 30 fps, H.264 + AAC, 58.45 s.
- Loudness: −16.4 LUFS integrated, −2.4 dB true peak, no clipping. That was measured, not listened to.

## Known limits
- **No music bed.** HeyGen isn't signed in and there is no local music model; the film has effects only. To add music, run `heygen auth login --oauth`, then `npx hyperframes media-use resolve --type bgm --intent "calm modern pulse, 100 bpm" --project video` and add it as an `<audio>` in `index.html`.
- **Local fonts.** Iowan Old Style and Avenir Next load with `local()`, so this renders exactly only on a Mac that has them.
- **Call to action.** It defaults to "Add one script tag". Set the `cta` variable (in Studio, or in `index.html`) to the repo URL once there is one.
- **Weakest shot.** The backlog beat is still a near-static layout for about 3 s. With more time, Alice's request card would grow out of her cursor.

## Rebuild
1. `bun video/capture.ts` (needs `bun run demo` with `LLM_*` in `.env`).
2. `bun video/capture.ts wishes`, then `reject` (against the mock model) and `nobubble`.
   `api` needs a fresh demo so order #1047 is still Packed, and `reject` needs the mock model. A throwaway demo does both without touching `sirpi.db`: `PORT=3200 DEMO_PORT=4200 SIRPI_DB=/tmp/film.db bun demo/run.ts` (add `LLM_BASE_URL=` for the mock), then `DEMO_URL=http://localhost:4200 bun video/capture.ts api`.
3. `python3 video/build-scenes.py`.
4. `npx hyperframes render --quality delivery`.
