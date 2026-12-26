# TV Mode

[PT-003](PLAYTEST-BACKLOG.md#pt-003--run-a-whole-game-night-from-a-phone-with-tv-mode) · Design proposal · Source review at `cce1b3b` · Partial prototype (see below)

**Goal** — Once Doot is open on the TV, put down the remote for the whole evening. The phone handles account access, game selection and every host action. Players join once. The host can play on equal terms or just run the show.

The observed friction starts before the first round. Entering an address, signing in and finding a private game all require TV input today. A missing original photo at reveal was also reported on Google TV. Desktop testing showed all 14 originals. The TV issue remains unconfirmed and needs a separate reproduction.

## Agreed goals and acceptance criteria

A host should be able to run an evening from one phone. After opening Doot on the TV or selecting a receiver, the remote control can stay on the sofa.

- **Start.** Open a short URL or bookmark on a TV browser, or select a supported Cast target. Detect TV browsers where possible and keep `/tv` available manually. Avoid mandatory app installation, TV login, further typing, pointer use and scrolling.
- **Pair once.** Use a host QR or a trusted sender handoff. Reuse the phone's authenticated session. If login is needed, return to pairing afterwards. Keep account credentials on the phone and distinguish the player QR from the host QR.
- **Play and host.** Offer host-only and host-as-player modes. Keep answers and host actions in one mobile tab. Opening controls must preserve unfinished answers. Support every registered game where feasible and document exceptions by game and device.
- **Watch.** Show only shared game content, readable from the sofa at 720p and 1080p. Keep private prompts and administrative controls off the TV. Verify images, original-photo reveals, sound, video and animation. Measure action-to-display delay against the existing host view.
- **Recover.** When the TV is available again, the paired host can choose and start a fresh game from the phone, including a different title. Restoring a lost round, votes, scores, roles or timers is optional. Never silently replace a live run.
- **Continue or end.** Replay and switch games without pairing again. Keep the group together where the next game's rules allow it. Support explicit disconnect, revocation and idle expiry.
- **Deliver upstream.** Work in the fork. Keep code, tests and documentation in English. Preserve existing hosting and joining. Avoid site-specific configuration in source, private fixtures, secrets and mandatory local infrastructure. Document dependencies, operational cost, automated coverage and physical-device results before opening a PR.

## Architecture assessment and next experiment

The shared flow begins once the screen is available. Entry capabilities differ by device. Keep pairing, host authorization, game selection, room lifecycle and recovery independent of the entry method.

| Entry | Evidence and limits | Next check |
| --- | --- | --- |
| BrowseHere | The emulator opened the TV page and reattached during voting after a browser restart. The local renderer remained alive. | Repeat on a physical TV with an already signed-in iPhone, then test sleep and reconnect. |
| Google Cast | A [Custom Web Receiver](https://developers.google.com/cast/docs/web_receiver) can load the Doot display. Emulator messaging worked with a test sender. The [Web Sender SDK](https://developers.google.com/cast/docs/web_sender) excludes Chrome on iOS. | Test discovery and launch from a supported sender on real hardware. Route the receiver into the same pairing and recovery flow. Keep the receiver unpublished during local testing. |
| Web Video Cast for iPhone | The [developer's App Store description](https://apps.apple.com/us/app/web-video-cast-browser-to-tv/id1400866497) describes extracting media URLs and explicitly excludes mirroring. There is no verified handoff for an interactive Doot page. | Treat as optional. Check whether a supported media stream can meet the latency and privacy requirements before investing in an adapter. Keep QR pairing available independently. |

**Decision.** Run the game engine on the TV in both browser and Cast modes. The phone owns the account and controls the show. Keep Chromium as a local comparison only. Native rendering avoids a server browser per game and supports the existing media views. Verify device performance and audio activation on hardware.

**Next experiment.** Interrupt Guess during voting and reveal, Faker after role assignment and Pit Party mid-race. Reload the TV, then launch a different game from the paired phone. Verify a fresh run ID, no stale actions or private content, and no TV input. Separately test phone sleep while the TV continues running. No per-game checkpoints are required.

### Native rendering baseline

Run `node scripts/tv-native-smoke.mjs` against a Cast-enabled server (default `http://127.0.0.1:3100`, override with `BASE_URL`). At 1280 × 720, desktop Chromium rendered Guess → Faker → Pit Party → Guess across reloads, including the race HUD with a keyboard driver. The test simulates the Cast framework and launch response. It bypasses phone authorization. In a separate trace each load requested a new pairing code. The current receiver still needs a persistent pairing independent of the run. Physical TV performance, audio, phone recovery and mid-round voting and role tests remain unverified.

## Native browser pairing prototype

Set `DOOT_TV_NATIVE=1` before starting Nuxt. This takes precedence over the local renderer for `/tv`. Scan the host QR, sign in and choose a game. The paired display receives the selected composition once and runs HostRoom locally. If the TV reloads or delivery fails, use **Choose another game → End game** on the phone and select a title. No second scan is needed while the lease and display credentials remain valid. The pairing lives in one server process and ends on server restart, expiry or disconnect. A lost run is never relaunched automatically.

The shared host publishes the room code, a primary action label and a revision. The actual handler stays on the TV. The phone sends the run ID and revision. The server queues one action for up to five seconds and the TV consumes it only while that revision is current. The next revision acknowledges consumption. The TV polls every 500 ms during play and the phone every 1.1 s. This adds latency and roughly 175 requests per minute per pair against a shared 300 per minute IP limit. No explicit execution error acknowledgement is implemented yet.

Run these tests only against a disposable native development server at `http://127.0.0.1:3167` with that public origin, a working relay and a separate SQLite database. Each creates a test account.

- `TV_NATIVE=1 node scripts/tv-remote-smoke.mjs` passed in desktop Chromium and with `WEBKIT=1`. Guess ran three rounds with the host playing, preserved an unfinished answer across the controls drawer, showed results and replayed in the same room.
- `node scripts/tv-reconnect-smoke.mjs` passed in Chromium. Reload both devices after starting Guess, wait for the outdated action to disappear, switch to Faker, reject a stale stop, disconnect and verify a fresh QR.

- `node scripts/tv-switch-smoke.mjs` passed in Chromium and with `WEBKIT=1`. A playing host and a separate player voted in Guess, switched to Poll, voted again and entered the Faker lobby. The room code stayed the same, the host player iframe stayed mounted and Faker waited for a third player.

**Switching games.** Open **TV controls → Keep group and switch**, select the next game and confirm **Switch game**. The TV keeps the host connection and mounts the new game in a clean lobby. The engine clears the previous inputs, roles, scores, team assignments and timer. Confirm the roster and choose **Start game**. Minimum player counts and player caps apply before starting. **Start a new room** drops the group. Only games using the shared host are offered for a group switch. A registry test checks the dedicated host exclusions. This covers host lifecycle compatibility only, not the availability of every block control.

The shared host hides lobby settings, delegation and phase buttons on TV. Guess also hides its tally toggle. Dedicated hosts, custom block controls, seat selection for capped games, Cast integration and physical hardware remain unverified or incomplete.

## Local BrowseHere implementation

The opt-in local renderer keeps the host alive in a dedicated Chromium process on the Mac. The TV displays the latest JPEG frame and the paired phone can send taps, scroll, text and supported primary actions. The renderer uses the standard HostRoom and the configured CLASP relay. It has no account session. A display refresh or browser restart reattaches to the same live instance, including component-local and hidden state. Restarting the server or losing Chromium ends the game. This is a single-process setup for a trusted home network. Keep both the web origin and the relay restricted.

1. Install the workspace dependencies and run `pnpm exec playwright install chromium --only-shell`. Use a recent Node 22 or 24 and run commands from the repository root.
2. In the ignored `apps/web/.env`, set `DOOT_TV_RENDERER=1`, a random `SESSION_PASSWORD` of at least 32 characters, `PUBLIC_BASE_URL` and `NUXT_PUBLIC_BASE_URL` to the same phone-reachable HTTPS origin and `NUXT_PUBLIC_RELAY_URL` to its WSS relay. Keep the existing database and storage settings. Cast is optional.
3. Build with `pnpm --filter @doot-games/web build` and run `node scripts/tv-local.mjs`. Default listener is loopback port 3100. Use the same HTTPS origin on all devices. The renderer must also reach it. Keep the Mac awake.
4. Open the home page in BrowseHere. Recognized TV browsers redirect to `/tv`. Bookmark that path if the browser reports a generic user agent. The QR opens `/remote` with a two-minute code in the fragment. The phone removes the fragment before login. Alternatively type the TV code on the remote. Sign in, choose an owned game or any catalog type, then tap the preview or primary action. Choose **Join as player** to play in the same tab. The primary host action stays below the game. Open **TV controls** for the preview and extra actions, then **Back to game** to resume without losing the current answer. Other players scan the room QR.
5. Choose another game to end the current room and keep the pairing. Players join the next room separately. Disconnect to revoke the controller and clear the display. `/tv?cast=1` still uses the separate Cast prototype and its original recovery limits.

The one-year HttpOnly cookie identifies a display. For WebViews that drop cookies on fetch, a separate display-only token lives in local storage and travels in the request body or a header. Neither grants host control. The authenticated phone has its own HttpOnly token bound to the account. Only controller actions renew the 12-hour idle lease. The server holds at most 256 screen records and three live renderers. Only the current frame is held, with private no-store responses. Pair trusted displays only. There is no general Internet deployment or shared persistent state.

### Local test handover (macOS)

Start at the fork root. Check `git status -sb` and preserve uncommitted work. The existing account, games and decks live in `apps/web/.data/doot.sqlite`. Keep that file and the ignored `apps/web/.env` and `.env.cloudflared` private. Never print the tunnel token. Rotate it in Cloudflare after testing and update the ignored file.

**Check first.** Reuse running services. Restarting the web server ends live rooms and clears pairings. Run the following in a terminal to load only the public addresses and check the stack.

```sh
web=$(sed -n 's/^PUBLIC_BASE_URL=//p' apps/web/.env)
relay=$(sed -n 's/^NUXT_PUBLIC_RELAY_URL=wss:/https:/p' apps/web/.env)
docker ps --filter name=doot-tv-relay
for url in http://127.0.0.1:3100/tv http://127.0.0.1:7330/ http://127.0.0.1:24983/ready "$web/tv" "$relay/"; do
  curl -sS --max-time 5 -o /dev/null -w '%{http_code} %{url_effective}\n' "$url"
done
```

**Cold start.** Start Docker Desktop and wait for `docker info` to succeed. Run only missing services. Keep the web server and tunnel in separate foreground terminals. Reuse the existing build unless a rebuild is needed.

```sh
docker run -d --rm --name doot-tv-relay -p 127.0.0.1:7330:7330 \
  ghcr.io/lumencanvas/clasp-relay:5.0.0 --ws-port 7330 --health-port 7360
DOOT_REQUIRE_EXISTING_DB=1 node scripts/tv-local.mjs
```

Before starting the tunnel, verify the Cloudflare **Doot – Home network only** rule covers both hosts and the current home IPv4 and IPv6 range. The existing tunnel maps the web host to `http://127.0.0.1:3100` and the relay host to `http://127.0.0.1:7330`. Keep the token out of command arguments.

```sh
(set -a && . ./.env.cloudflared && set +a && exec cloudflared tunnel --no-autoupdate --metrics 127.0.0.1:24983 run)
```

**BrowseHere.** Use the terminal with `web` set above. Run the emulator command in a separate terminal only if the AVD is offline. If several devices are connected, use `adb -s SERIAL` for the TV.

```sh
adb="$HOME/Library/Android/sdk/platform-tools/adb"
"$adb" devices
# Only when needed, in a separate terminal
"$HOME/Library/Android/sdk/emulator/emulator" -avd Doot_Google_TV_API_33 -no-snapshot-save
# Once Android has booted, in the original terminal
"$adb" shell am start -a android.intent.action.VIEW -d "$web/" com.tcl.browser
```

Expect HTTP 200 on all five checks from home and Cloudflare 403 on both public hosts over cellular. Relay HTTP 200 only checks reachability. Join a game to verify WebSockets. The optional Cast receiver uses `$web/tv?cast=1` and the local `CAST_APP_ID`. ADB forwarding to port 8009 supports direct sender tests but does not enable discovery.

**Stop after testing.** Stop the tunnel first with Ctrl+C, then the web server and `docker stop doot-tv-relay`. The disposable relay container is removed automatically. Leave the database and emulator data intact.

### Test coverage and limits

- Test launch, room identity, frame delivery and switching across the catalog. For a live saved photo game run `BASE_URL=https://your-host ROOM=ABCD node scripts/tv-players-smoke.mjs`, substituting the origin and live code. Start the game from the remote, open voting, reload the TV, confirm both names and the round, then lock and reveal.
- The display transmits images without sound. Frame rate depends on the network and renderer. Timing-sensitive races, voice, custom controls and Retro Arcade need separate gameplay checks. The file input accepts up to 16 MB. Remote media is limited to the configured origins in the renderer.
- The remaining design sections describe the broader proposal. In particular, execution on the TV, seamless roster transfer and dedicated per-game phone controls are not implemented by this local renderer.

## The evening, screen by screen

| Moment | TV | Host phone | Other phones |
| --- | --- | --- | --- |
| Open | A bookmarked `/tv` opens directly to “Scan to control this TV”. Large QR, short-lived pairing code, no menus. | Scan with the camera or enter the code at `/pair`. Confirm the matching screen label. | No player room yet. |
| Choose | “Connected · Choosing a game”. Hide the pairing QR immediately. | Browse built-ins as a guest or sign in for My Games, decks and playlists. Choose **Host & play** or **Host only**, then **Play on TV**. | No view of the host's library. |
| Lobby | “Scan to join the game”, a fresh player QR, room code and roster. | Show player count, name, teams, game settings and start requirements. Host can remove a player or adjust settings. | Join by code or QR. Choose name and team where applicable. |
| Play | Prompt, media, timer and progress fill the screen. No administrative controls or private answers. | Personal answer area above a distinct host bar. Show the next action, pending count and round number. | Use the game's existing player UI. |
| Results | Reveal, standings or the game's own finale. | Step through results, replay, choose another game or end the night. | Remain connected during selection. Show a waiting screen. |
| Disconnect | Clear the screen and return to a fresh pairing QR. | Confirm **End night**, forget the TV connection and keep the phone signed in. | Show that the evening ended. |

### Example handoff for a photo round

```text
TV                                   HOST PHONE
Round 3 of 14                        Playing · Round 3 of 14
[large transformed portrait]         Your answer
A             B             C        [ A ]  [ B ]  [ C ]  [ Lock it in ]
7 of 9 answered                      ───────── Host controls ─────────
                                     7 of 9 answered    [ Lock voting ]
```

With two answers pending, ask “Close voting with 2 players left?” If everyone finishes, follow the engine directly to **Reveal**. Never reuse a pending tap for the next action. When revealed, replace the portrait with the original from the same row. Show **Retry image** on the phone if TV decoding fails. Continue to **Next round** even when an asset fails.

- Keep host controls outside the answer form, reachable with a thumb and clear of the mobile keyboard. Use large labelled targets, visible focus, screen-reader status and text alongside colour. Put destructive actions in a separate menu.
- Host-only mode has no player identity, seat, turn, vote or score. In play mode count the host once. A host who is still answering sees no secret state. Explain when a game requires an impartial adjudicator.
- Show a single primary action for sequential phases. Use a form for Call It, transport controls for a slideshow and a controller for a race. Never replace a time-critical player input with a host button.
- Design for a sofa viewing distance. Keep the QR and short code within safe margins, fit images without cropping, and test 720p and 1080p with browser chrome visible. No fullscreen dependency.

## What exists today

[GameHost](../packages/games/src/runtime/GameHost.vue) and [GamePlayer](../packages/games/src/runtime/GamePlayer.vue) already support a selected player driving start, open, lock, reveal, start vote, next and finish. The editor can save “Let the first to join drive”. That does not establish ownership of a screen, select a private game or support a non-playing controller.

[SessionHostRoom](../apps/web/app/components/SessionHostRoom.client.vue) selects flagship plugins without a custom Host. Its engine reset alone cannot clean up game-specific state. [HostRoom](../apps/web/app/components/HostRoom.client.vue) and [useHostedGame](../apps/web/app/composables/useHostedGame.ts) are the starting points for loading and resuming a game. The existing watch route serves Retro Arcade. It is not a general TV receiver.

## Proposed architecture

**Execution on the TV is agreed.** The TV runs the existing host runtime and renders the show. A sleeping phone should not stop a countdown, performance or race. The phone owns the account and sends explicit actions. This avoids streaming the phone display with private answers, notifications and host controls. It does mean trusting the paired TV with the selected game's in-memory content and testing its performance.

1. **Pair the screen.** A new TV shell requests a single-use challenge. The QR opens the phone controller with a high-entropy secret in the URL fragment. Offer a rate-limited manual code with short expiry and matching screen label. Claim atomically, erase the secret from history and rotate on timeout. A player join code never authorizes control. Anyone who can see an unclaimed QR might scan first. Provide a visible local reset and test this race.
2. **Separate control from play.** Propose a small authenticated pairing service with expiring, revocable screen and controller grants. Use HTTPS/WSS, established session libraries and a private channel with role checks. Keep challenge and lease records transient, shared across instances when needed. This is a new operational dependency. Keep live gameplay on CLASP and out of the database. Do not rely on a display name, player ID or the existing driver nonce for authorization. Disable first-join delegation during a paired session.
3. **Load only the chosen game.** Authorize the phone against the existing library and deck permissions. Exchange a single-use launch grant for one game revision on the paired TV. Reuse [deck resolution](../apps/web/server/utils/games-repo.ts) and seeded [round expansion](../packages/games/src/runtime/decks.ts). Never send the account cookie, library listing or raw answer keys to players. Keep the host payload in memory. Apply existing redaction before publishing and release reveal assets only at the appropriate phase. Clear private data on game change and expiry. A displayed remote image URL may still require network access.
4. **Expose actions from the source of truth.** Have the active host component declare available actions and execute the same validated handlers as its desktop controls. Standard blocks inherit defaults. Blocks, results and bespoke hosts can contribute actions, forms and restrictions. Keep game IDs out of the phone shell. Render a fixed set of safe UI components. Never execute arbitrary markup or code received from a plugin.
5. **Keep one group.** Separate the evening's roster and pairing from each game's run ID. On switch, stop timers, audio, streams and subscriptions, clear old inputs, reset roles and mount the next plugin on TV and phones. Preserve names and the room code. Recheck caps, team rules, audience and minimum players before start. Ask who takes limited seats. Leave others connected as spectators where supported or waiting otherwise. Keep scores per game by default. Allow cumulative scores only with compatible scoring rules.

### Control contract

| Direction | Example fields | Rule |
| --- | --- | --- |
| TV → controller | run ID, phase revision, round, progress, permitted action IDs, labels, enabled state, input schema | Send only the state needed for the controls. Refresh after every transition. |
| Controller → TV | request ID, run ID, expected revision, action ID, validated payload | Check the active lease, role, current phase and payload on receipt. Reject stale actions and deduplicate retries. |
| TV → controller | request ID, applied or rejected, current state | Disable pending actions until acknowledged. On timeout resync before retrying. |

For Call It, send a selected outcome ID or an explicit void action. For a standard guess, send a lock request with the current revision. If the last player already triggered auto-lock, return the locked state without revealing. High-frequency gamepad input stays on the game's existing player transport.

### Recovery and limits

- Phone sleeps or Wi-Fi drops — continue the current game under its existing timer rules. Display “Controller reconnecting” and hold at the next manual step. Restore the authorized phone from a fresh snapshot. Never give control to a random player. Allow an explicit handover and revoke the previous lease.
- TV reloads or restarts — reconnect the display to its valid pairing independently of game state. If the run was lost, tell the phone and offer **Choose a game**. Wait for an explicit launch. Reject commands from the previous run. If the pairing expired or was revoked, require pairing again.
- Media — probe audio, speech, canvas and streaming capabilities before start. Some browsers require a local gesture for sound. Offer one focused **Enable sound** action at entry if required, or silent captions and phone audio where feasible. Treat a mandatory TV action as an unmet target. Never silently omit a sound-dependent prompt.
- Local development — generate both QR links from a phone-reachable origin. Check relay and asset reachability independently. The earlier test displayed a loopback join URL on the TV even though a LAN link worked. Use a trusted secure origin for testing features that require one.

## Coverage by registered game

Source inventory from [registry.ts](../packages/games/src/registry.ts), [game definitions and custom hosts](../packages/games/src/games) and [block views](../packages/games/src/blocks). These are proposed controls and test cases based on code inspection. No physical TV compatibility is implied. Every row also requires pairing, start, completion, replay, switching and cleanup in both host roles.

### 30 games using the shared host

The default path is open → lock or auto-lock → reveal → next → results. Skip inapplicable states. Reuse the current game rules for scoring, timers and answer eligibility. Each row names the additional behaviour to verify.

| Plugin ID | Game | Phone action and TV acceptance check |
| --- | --- | --- |
| `guess` | Guess | Offer optional tally preview. Verify image, audio and original-image reveal from the same row. |
| `rate` | Rate | Close ratings and show the breakdown for every category. |
| `poll` | Poll | Reveal totals without implying a correct answer. |
| `rank` | Rank | Wait for complete rankings, then page through the aggregate order. |
| `draw` | Draw | Show submission progress and display the gallery. Test late image uploads. |
| `buzzer` | Buzzer | Open the race once. Preserve existing timing and first-correct scoring across retries. |
| `votebox` | VoteBox | Follow the current Guess or Rate block. Change controls at each transition. |
| `quip-clash` | Quip Clash | Collect text, start the vote, optionally perform answers, reveal the winner. |
| `mad-libs` | Mad Libs | Collect blanks, present assembled stories and run the vote without leaking the template early. |
| `split-room` | Split the Room | Collect endings, run yes/no votes and show the split for the correct author. |
| `fib-finder` | Fib Finder | Collect decoys, open guessing and withhold the truth through the vote. |
| `sketch-spot` | Sketch & Spot | Collect drawings, open gallery voting, control tally visibility and reveal. |
| `what-you-didnt-know` | What, You Didn't Know That? | Pace buzzer questions. Preserve rising stakes and hidden answers. |
| `backronym` | Backronym | Collect expansions, start voting, control performance playback and reveal. |
| `hivemind` | Hivemind | Close text entry before showing matching answer clusters. |
| `most-likely` | Most Likely To | Vote from the eligible roster. Exclude a host-only phone. |
| `ballpark` | Ballpark | Accept numeric guesses and reveal the target and closest guess. |
| `faker` | Faker | Keep roles private, collect clues, open accusations and reveal the faker last. |
| `type-the-answer` | Type the Answer | Close typed answers, apply accepted variants and reveal the answer. |
| `would-you-rather` | Would You Rather | Open the two choices, then reveal the distribution. |
| `tier-list` | Tier List | The block runs its own sequence. Expose pause/resume, reveal item and next item. Allow round advance only after the last item. |
| `over-under` | Over / Under | Open the two sides, hide the answer and reveal the correct side. |
| `categories` | Categories | Keep the letter and categories visible. Close entries and show unique-answer scoring. |
| `survey` | Survey | Preserve the guess limit and reveal the ranked board. |
| `spectrum` | Spectrum | Collect positions and reveal the distribution on the same scale. |
| `wager` | Wager | Keep stake and answer together. Reveal bankroll changes once. |
| `story-chain` | Story Chain | Advance writing turns only after handoff. Make the full story readable from the sofa with phone paging. |
| `doodle-chain` | Doodle Chain | Alternate drawing and describing. Expose results show/grid, back, play/pause, next, replay and zoom/close. |
| `wavelength` | Wavelength | Give the secret target only to the clue-giver. Keep the clue and guessing steps distinct. |
| `custom` | Custom | Resolve controls per block, including title/slide advance, photo collection, photo vote, live tally and derived rounds. Test mixed and deck-backed games. |

### Eight games with dedicated host components

| Plugin ID | Game | Current difference and required phone controls |
| --- | --- | --- |
| `bingo` | Bingo | Choose pack and board size, start, call next, end and replay. Deduplicate calls and preserve individual boards. |
| `call-it` | Call It | Compose a question and options on the phone, use presets, open, lock, select outcome or void, then next call or end. Require confirmation before scoring. |
| `circuit-cypher` | Circuit Cypher | Adapt the existing custom drive path. Set arena, voice, live/robot mode and mute. Open/lock writing, skip performance, resolve vote and advance matchups. |
| `open-mic` | Open Mic | Extend existing primary drive. Choose voice, mute, skip intro, collect and lock jokes, start or skip a set, reveal funniest, advance and finish. |
| `quiz-or-die` | Quiz or Die | Existing delegated start covers only part of the show. Offer voice, mute, skip and replay. Respect automatic pacing and frozen contestant list. |
| `truth-or-share` | Truth or Share | Choose intensity, begin, skip a turn, end reactions, advance or start fresh. Keep personal decisions on the spotlight player's phone. |
| `pit-party` | Pit Party | Choose course, laps and cup, start, next race, rematch or return to lobby. Use phones for driving. Keep optional keyboard participation separate. Test frame rate and input latency. |
| `retro-arcade` | Retro Arcade | Select console and user-provided compatible file on the phone, transfer privately to TV, boot, share join link and swap. Preserve existing controllers and spectator stream. Test file size, browser memory, audio and stream teardown. |

For the last two games, validate TV performance before promising device support. Retro Arcade needs a new bounded, temporary file transfer path with explicit cleanup. Never put file bytes or private source URLs on the public gameplay relay. If local execution is unsupported, explain why before starting and offer another screen. A fallback alone does not count as passing TV Mode.

### Future plugins

Require each new plugin to inherit shared controls or declare a dedicated host adapter. Require explicit coverage for interactive block views and result views too. Validate at registration and in CI. A missing adapter should fail the coverage check and show a clear availability message before pairing or launch. Keep the existing desktop host available.

## Delivery and verification proposal

1. **Prove the risky parts early.** On the actual Google TV browser, test pairing, a private deck launch, audio activation, file transfer and rendering performance. Record TV model, browser/version, viewport, connection and any local gestures. Decide whether the TV can run the heaviest games before claiming device support.
2. **Build the shared path.** Pairing, role separation, action acknowledgements, phone recovery, game switching and standard phases. Exercise Guess, Custom, Quip Clash, Tier List and Doodle Chain first. Add block and results actions for the entire shared group.
3. **Complete dedicated hosts.** Migrate all eight using the same controller contract. Add lifecycle hooks for entry, suspend, resume and disposal. Validate mixed evenings such as Custom → Bingo → Pit Party → Poll without a second player scan.
4. **Gate release on coverage.** Compare the matrix against the registry in CI. For each game, run a TV, a controller and enough independent players for its minimum. Test both host roles, early lock, automatic transition, duplicate taps, dropped connections, stale commands after switching, replay and revocation. Include a spectator and a late join where supported. Verify no private fields reach players before reveal. Run a physical TV pass alongside browser automation.

**Success measures** — Record time from opening the bookmark to a playable lobby, TV keystrokes, pointer clicks, additional TV gestures, unexpected player rejoins and failed reveals. Target zero TV interactions after opening the bookmark, zero duplicate advances and zero required rejoins during a normal switch.

**Decisions still open** — Where to host the temporary pairing service, how long to retain a disconnected session, whether to allow guest controllers on shared displays, and what device capability floor to support for audio and arcade games. Confirm the TV browser and test with real hardware before setting compatibility claims.

## Opening Doot on Google TV

**Today.** On compatible devices, open Google Home on the phone, select the TV and open the virtual remote. Focus the TV browser's address field and type with the phone keyboard. Google also documents pairing through the Google TV app on Android. Availability depends on the device and whether the browser exposes a compatible text field. See [Google's remote instructions](https://support.google.com/chromecast/answer/11221499?hl=en).

Save a bookmark in the browser so typing is a one-time task. If the installed app is [Browser by browser-app.com](https://play.google.com/store/apps/details?id=com.internet.tvbrowser), its listing mentions PIN-protected bookmarks. The exact app and support for sending an arbitrary URL directly from a phone remain unverified. For local testing, use a reachable LAN address and validate both the join link and relay on a second device. A loopback address on a TV points to the TV itself.

**Proposed.** Give the home page a prominent **TV Mode** entry reachable by directional pad and OK. Offer a stable, short `/tv` bookmark that never contains credentials or room codes. Keep this page alive across games. Consider a dedicated Cast receiver later if launching from the phone without opening a browser is important. [Google Cast](https://developers.google.com/cast/docs/overview) has separate sender and receiver responsibilities. Treat this as a separate integration. [Chrome's autoplay policy](https://developer.chrome.com/blog/autoplay/) motivates an audio preflight, but does not establish how the installed TV browser behaves.
