# hagrala (reembir.com/b/hagrala)

**Make a raffle page in a few clicks, with no sign-up.** A static site on the repo's shared Firebase.

## Raffle types
- ⚡ **First come**: the first N people to enter win right away (N = number of prizes).
- 🎲 **Draw among everyone**: everyone signs up, and the organizer draws winners. Anyone with the page open sees the draw live (a slot-machine reel and confetti).
  The organizer can give a participant **several tickets** (−/+ in the table, or in the edit window): each ticket is one chance, and the draw is weighted accordingly (each participant wins at most once). The participant sees how many tickets they have live, and the count also appears on the ticket image.
  **Automatic bonus tickets** (in the settings): "the first N to enter get X tickets" and/or "whoever signs up by [time] gets X tickets" (up to 10 rules; the highest one applies). The bonuses show as banners on the raffle page ("נשארו 3" (3 left), the time), and the participant gets a message when they win a bonus. A number the organizer sets by hand beats the rules (🎁 in the table = a bonus from a rule).
- 🎯 **Every Nth entrant wins**: every 10th person (or any number you pick) wins right away.

## What you can set
- Name, description, prizes (several kinds, a quantity for each), emoji, prize image link.
- What participants fill in: full name, phone, email, city, age, or questions of your own. Each field can be required or optional. Or nothing at all, so entering is one click.
- Blocking double entries by phone / email / name (on top of one entry per device).
- Sign-up close time, maximum participants, public winner list (first name + last initial), live counter, terms that must be accepted.
- 8 color themes.

## Draw show and video
When drawing, the organizer chooses a **draw style**: 🥇 *the first one out wins* (a slot machine that stops on each winner) or 🏝️ *the last one left wins* (all participants on screen, eliminated one at a time with a heartbeat, until the winners remain; with more than 200 they appear as dots). The organizer and everyone with the page open see the same animated show (canvas 1080×1920, `show.js`) with effects and synthesized sound. Afterwards the organizer can watch a replay and **export a video** (MP4, or WEBM in browsers without H.264) to download and share, with a choice of full names, masked names or ticket numbers only. In the raffle document: `ds` = style, `w` = winners, `el` = elimination order (first eliminated first).

## Pages
| Page | What it is |
|---|---|
| `index.html` | Home page + creation wizard (4 steps with a live preview, or "Create now ⚡" sooner) + "My raffles" (saved in the browser) |
| `r.html?i=<id>` | Participant page: form, ticket number + code, instant or live result |
| `m.html?i=<id>#<key>` | Management: link + QR code + full-screen QR, live participant table, CSV export, disqualify, draw / redraw / replace a winner, edit, close/open, delete. **Manual participant add** (even when sign-up is closed / full), **editing participant details**, and a **ticket image (PNG)** for every participant: download / share / copy |
| `admin/` | **Super admin** (Google login, rb077858@gmail.com only, enforced by `isAdmin()` in the rules): all raffles live with stats, search and filters; per raffle - entry to the full management page (via the key in `hg_keys`), management link, close/open registration, cancel results, CSV, delete everything; participants - tickets and disqualify. Uses a separate Firebase app (`hgadmin`) so the Google login doesn't replace the browser's anonymous user |

## Security (Firestore rules, `hg_*` collections)
- Every device signs in **anonymously** (no sign-up). The management key is in the link after `#`, so it is never sent to the server in the URL.
- `hg_keys/<id>` holds the key. No one can read it; the rules only compare against it. A device that opens the management link writes `mg/<uid>` with the key, and the rules check that it matches.
- Joining is a transaction that raises the counter by exactly one together with creating the entry, so the order (who was first / who was 10th) is enforced by the rules, with server time.
- Participant details: only the organizer sees them. Each participant sees only their own entry. You can't list all the raffles.
- Manual adds: entry `e/m<number>` + the counter raised by one in the same transaction (only with the management key). Editing: details only (`f`/`uk`). The number, time and code stay fixed, and changing a phone moves the duplicate-block doc.
- Bonus rules: field `bt` on the raffle (a list, up to 10). Computed on screen from the entry number and the server time, so no participant can fake them.
- Tickets: field `t` on the entry (int 1-10000, default 1). Only the organizer sets it; a participant can't set it when joining.
- Tests: `firebase/rules-test/test-hagrala.mjs`.
