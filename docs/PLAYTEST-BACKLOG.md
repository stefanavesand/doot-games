# Playtest backlog

## Open

### PT-001 — Deck owners cannot delete a saved deck

A failed import left an empty deck alongside a successful import with the
same name. The owner could not delete the empty copy from the deck library
or editor.

**Proposed fix**

Add a **Delete deck** button to the editor for owners. Use the existing
`DELETE /api/decks/:id` endpoint.

**Acceptance criteria**

- The confirmation dialog shows the deck name and row count and warns that deletion is permanent.
- Cancelling leaves both decks intact.
- Confirming removes only the selected deck and returns the owner to the library.
- If deletion fails, the editor stays open and displays an error.

### PT-002 — Reveal Image looks empty when linked to a deck

In Edit Game, the Reveal Image field looks empty even when it pulls an
image from the deck. The link is visible only under **Pull from a deck**,
so creators may think the reveal image is missing.

**Proposed fix**

Show the deck and column next to the field, for example **Linked to
portraits.original**. Where possible, show a preview labelled as a sample.

**Acceptance criteria**

- Opening a saved game shows the current link beside Reveal Image.
- Changing the deck or column updates the label and any sample preview immediately.
- Removing the link restores the standard image input and clears the sample.
- Saving and reopening preserves the link without storing the sample as a fixed image.

### PT-003 — Run a whole game night from a phone with TV Mode

Opening a private game on Google TV currently involves entering a URL,
signing in, picking a game and operating small controls with the remote.
A player can already drive some rounds, but that starts too late.

**Acceptance criteria**

- Open one bookmark on the TV. Pair, sign in if needed, choose a game and
  manage the lobby from the phone. Keep account credentials off the TV.
- Host with or without playing. Complete every registered game, including
  game-specific actions and results, without a TV pointer or keyboard.
- Replay or change games without losing the group. Recover from a phone
  disconnect without giving control to the next player. If the TV loses the
  run, let the paired host start any game from the phone once the TV returns.
  Restoring the interrupted round is optional.
- Verify on physical Google TV hardware. Record any required local audio
  gesture as a gap against the hands-free goal.

See the [UX, proposed architecture and game coverage](tv-mode.md).

### PT-004 — Fit every host screen on the TV without scrolling

In BrowseHere on a 1080p Google TV emulator, the third player pushed
**Start game** below the fold. After the first photo reveal, the standings
and **Next round** extended past the bottom of the visible screen.

**Acceptance criteria**

- Every game fits the visible TV viewport during setup, lobby, play, reveal
  and results, including when browser controls are visible.
- No vertical or horizontal scrolling is required, including inside panels.
  Keep the current action visible and reachable with the directional pad.
- Keep prompts, answers and photos readable from the sofa. Paginate long
  lists and galleries with remote and phone controls. Show the page count.
- Test at 720p and 1080p with three players, a full room, long names and
  portrait and landscape images. Verify on physical Google TV hardware.
