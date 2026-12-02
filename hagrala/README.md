# hagrala (reembir.com/b/hagrala)

**Make a raffle page in a few clicks, with no sign-up.** A static site on the repo's shared Firebase.

## Raffle types
- ⚡ **First come**: the first N people to enter win right away (N = number of prizes).
- 🎲 **Draw among everyone**: everyone signs up, and the organizer draws winners. Anyone with the page open sees the draw live (a slot-machine reel and confetti).
- 🎯 **Every Nth entrant wins**: every 10th person (or any number you pick) wins right away.

## What you can set
- Name, description, prizes (several kinds, a quantity for each), emoji, prize image link.
- What participants fill in: full name, phone, email, city, age, or questions of your own. Each field can be required or optional. Or nothing at all, so entering is one click.
- Blocking double entries by phone / email / name (on top of one entry per device).
- Sign-up close time, maximum participants, public winner list (first name + last initial), live counter, terms that must be accepted.
- 8 color themes.

## Pages
| Page | What it is |
|---|---|
| `index.html` | Home page + creation wizard (4 steps with a live preview, or "Create now ⚡" sooner) + "My raffles" (saved in the browser) |
| `r.html?i=<id>` | Participant page: form, ticket number + code, instant or live result |
| `m.html?i=<id>#<key>` | Management: link + QR code + full-screen QR, live participant table, CSV export, disqualify, draw / redraw / replace a winner, edit, close/open, delete. **Manual participant add** (even when sign-up is closed / full), **editing participant details**, and a **ticket image (PNG)** for manually added participants: download / share / copy |

## Security (Firestore rules, `hg_*` collections)
- Every device signs in **anonymously** (no sign-up). The management key is in the link after `#`, so it is never sent to the server in the URL.
- `hg_keys/<id>` holds the key. No one can read it; the rules only compare against it. A device that opens the management link writes `mg/<uid>` with the key, and the rules check that it matches.
- Joining is a transaction that raises the counter by exactly one together with creating the entry, so the order (who was first / who was 10th) is enforced by the rules, with server time.
- Participant details: only the organizer sees them. Each participant sees only their own entry. You can't list all the raffles.
- Manual adds: entry `e/m<number>` + the counter raised by one in the same transaction (only with the management key). Editing: details only (`f`/`uk`). The number, time and code stay fixed, and changing a phone moves the duplicate-block doc.
- Tests: `firebase/rules-test/test-hagrala.mjs`.
