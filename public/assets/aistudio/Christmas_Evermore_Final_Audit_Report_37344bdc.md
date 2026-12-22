# CHRISTMAS EVERMORE

## Final Gameplay Audit & Implementation Blueprint

**Evidence-based production-readiness review**  
**Audit date:** 22 December 2026  
**Primary evidence:** `evermore.mp4` (12:03.669; 682 × 320; 30 fps video stream; stereo AAC audio)  
**Reporting specification:** `Christmas_Evermore_Final_Audit_Master_Prompt_EN.txt`  
**Overall status:** **NOT READY FOR RELEASE** — the build has substantial playable content, but camera/occlusion defects recur across the world, and important movement, train, persistence, multiplayer, security, and performance claims remain unverified.

---

## Audit scope and evidence limits

This report covers the complete available recording from 00:00.000 to 12:03.669. A visual review pass sampled the video at two-second intervals across its full duration (362 sampled frames), followed by closer inspection of selected interaction sequences and stills. Timestamps below are approximate to within about one second. This is full-duration temporal coverage, **not** a frame-by-frame review of all 30 frames per second; brief events between samples may have been missed.

The uploaded video is low-resolution (682 × 320). Fine UI text, animation contact points, and small geometry defects therefore cannot always be resolved. The recording contains an audio stream, but the sound was not audibly evaluated or transcribed in this review. The report can confirm that music/audio settings and track-selection interfaces are visible; it cannot judge the current soundtrack's emotional quality, NPC voice differentiation, dialogue performance, or actual mix balance.

No source repository, project archive, runnable build, logs, database schema, API definitions, automated test results, or performance captures were attached. Consequently, this is a **video-grounded gameplay and UX audit**, not a source-code, penetration, or runtime certification. Any technical cause below is explicitly a hypothesis or a verification requirement, never a claim about unseen code. No code was changed and no runtime test was executed as part of this audit.

## SECTION 1 — EXECUTIVE SUMMARY

### Current state

Christmas Evermore is no longer an empty environment prototype. The footage demonstrates a substantial set of connected locations and interactions: a snow-globe opening, a central Christmas square, a village map and directory, a café ordering flow, a fireplace room, sealed letters/private-inbox UI, gift customization, a railway timetable and carriage interaction, a frozen pond with emotes, a wishing machine, a music-selection interface, a dance hall, a winter conservatory, a postcard booth, a snowman-making activity, a cinema, an NPC gift presentation, an avatar wardrobe, and a settings panel with camera and atmosphere controls.

The strongest quality is the coherent Christmas mood: warm window light, snow-covered roofs, evergreen trees, burgundy/cream/green accents, a prominent central tree, and small activities that give the village a reason to explore. The snow globe is a strong opening device, and the gift creator is a real, visible piece of product functionality rather than a purely decorative prop.

The dominant weakness is **camera reliability**. Across multiple independent areas, the camera enters or is blocked by walls, awnings, tree canopies, signs, building edges, carriage-side geometry, and large foreground props. This repeatedly removes the player's view of the world. The issue is not isolated to one interior or one object. The large map modal also interrupts the world view frequently, and the current evidence does not establish that player collision, pathfinding, or train travel are reliable.

### Ten highest-impact issues

1. **Recurring camera penetration and occlusion — Major, confirmed.** Visible around 01:40–01:50, 02:40–05:00, 08:20–09:00, 10:50–11:00, and 11:05–12:03. The view becomes dominated by walls, foliage, signs, or foreground geometry.
2. **Player collision and navigation are not validated.** Camera penetration is confirmed; avatar-through-wall or pathfinding failure is not. A systematic collision/navigation pass is still required before release.
3. **The map is a large modal that repeatedly replaces the play space.** It is useful and visually attractive, but often covers nearly the entire game view during ordinary exploration.
4. **Train travel is not demonstrated end to end.** The timetable, boarding prompt, carriage panel, and carriage model are visible, but a complete moving circuit, smooth elevation changes, and clearance are not proven by this clip.
5. **The central routes and several interaction edges lack comfortable clearance.** Trees, signs, stalls, awnings, the carriage, and the reindeer/conservatory area repeatedly intersect the camera's view and make navigation feel constrained.
6. **The gift creator is ahead of the visible delivery system.** The Workshop allows detailed personalization, but the footage does not show selecting another player, sending a gift, recipient delivery, inbox receipt, opening, claiming, or gift history.
7. **Private mail security is unknown.** A private-inbox/passphrase interface is visible, but there is no evidence about server-side authentication, ownership checks, rate limits, or data isolation.
8. **The written art-direction brief and the visible camera direction conflict.** The brief says “Isometric”; the footage exposes Third-Person and First-Person camera modes and uses perspective 3D framing. This must be made one explicit product decision.
9. **NPC animation and audio quality are not fully verifiable.** Several NPCs hold presentation/raised-arm poses across multiple samples; this may be intentional. The soundtrack and voices were not audibly evaluated.
10. **The HUD and interaction layers compete for limited screen space.** A persistent bottom interaction card and key-hint strip, top navigation buttons, floating prompts, and large modals are often all visible together.

### Ten strongest opportunities

1. Fix camera collision/occlusion once at the camera-system level, then validate every interior and exterior route.
2. Keep the current world footprint initially; improve clearance and camera corridors before enlarging the map.
3. Preserve the parchment map, but add compact waypoint/compass guidance so the player does not need to open a full-screen directory for every destination change.
4. Turn the many activities into one calm, repeatable loop: discover a place, complete a short interaction, receive a meaningful keepsake/progress cue, and optionally share it.
5. Extend the visible gift creator into a secure player-to-player gift flow without replacing its existing templates and wrapping options.
6. Preserve the railway, timetable, and carriage work, but validate a complete route before adding stations or decorative complexity.
7. Keep the music selection feature and improve independent music/SFX/ambience/voice controls after an actual audio review.
8. Give NPCs clearer individual identities through distinct idle behavior, gestures, dialogue timing, and (where appropriate) licensed/original voices.
9. Separate player comfort settings from world-authoring/debug controls.
10. Add measurable QA gates and performance telemetry before calling the build release-ready.

### Release readiness

**NOT READY FOR RELEASE.** This does not mean the build lacks value; it means that release-critical confidence is absent. The camera visibly fails in repeated, high-visibility situations. Movement collision and navigation have not been tested systematically. The railway has not been observed completing a continuous journey. The gift and private-mail features cannot be approved for real users until server-side authorization, privacy, durability, and duplicate protection are tested. Frame rate, memory, load behavior, and reconnect behavior are unknown.

### Important areas not verified

- Actual avatar collision volumes, controller implementation, pathfinding implementation, and obstacle avoidance.
- Full train movement, track height continuity, carriage coupling, wheel contact, and train/player collision.
- NPC voice identity, dialogue repetition, audio synchronization, music quality, and actual sound mix.
- Gift and mail API contracts, database persistence, authorization, privacy, and transaction safety.
- Multiplayer/presence behavior; the clip does not establish a second authenticated player session.
- Save/reconnect/re-entry behavior, inventory durability, and session recovery.
- Runtime FPS, GPU/CPU cost, memory, draw calls, asset sizes, network latency, and long-session stability.

## SECTION 2 — FULL VIDEO TIMELINE AND EVIDENCE LOG

The table covers the complete recording in consecutive segments. “Observed” refers only to visible footage. A lack of a visible defect in a segment is not a pass result for untested behavior.

| Timestamp / range | What happens | Confirmed observation | Issue or opportunity | Player impact | Priority / further testing |
|---|---|---|---|---|---|
| 00:00–00:29 | Snow-globe title and entry | The Evermore title sits above an ornate snow globe; the miniature village is visible inside. The camera pushes toward the miniature and transitions into the central square. The map is opened soon after arrival. | Strong opening and recognizable world premise. Verify globe shake/snow response separately; it is not demonstrated clearly here. | Positive first impression; map opening quickly may interrupt orientation. | P2 preserve opening; test transition, input lock, and globe interactions. |
| 00:30–00:59 | Central square and café entry | The camera circles the oversized central tree and nearby shops/signposts, then approaches the Sugarplum Café, opens the door, and enters the counter area. | Branches and nearby props occupy a large portion of the view at close range. The path around the tree should have protected camera clearance. | Reduced sightlines and cramped movement near the main landmark. | P1 adjust clearance; run route/camera tests. |
| 01:00–01:29 | Café ordering | A café menu modal shows drink categories and item cards with prices/order buttons. A drink appears in the foreground after ordering; the player moves toward the seating area and an NPC dialogue bubble appears. | Good activity structure. Confirm the held-drink visual, order feedback, payment, and cancellation states; the capture does not show a complete error/retry path. | The order feels tangible, but unclear item attachment or camera presentation could weaken feedback. | P2 retain; test order success/failure, item attachment, and repeated orders. |
| 01:30–01:59 | Café exit and The Hearth | The player leaves the café, crosses the square, opens The Hearth, and approaches the fireplace and seating. | The camera is very close to room boundaries and furniture. A wall/door transition around 01:40–01:50 exposes wall/interior geometry in an obstructive way. | Immersion break; player may lose orientation while exiting. | P1 camera collision and door-transition tests. |
| 02:00–02:29 | Secret Post Office and Santa's Workshop | The Secret Post Office opens a sealed-letter form and a private-inbox/passphrase panel. The Workshop opens a long gift customization panel. | Letter and gift creation are visible; player-to-player gift delivery is not. Protect private inbox content server-side. | Strong feature promise, but user trust depends on delivery reliability and privacy. | P0 verify mail/gift security before real-user release; P2 finish the product flow. |
| 02:30–02:59 | Gift wrap result and Central Station | The gift customization form remains open across several frames; wrapped gifts are visible in the Workshop. The player moves to the station/track area and opens an Alpine Express timetable. | The train exists as a clear destination, but this segment does not show a complete train journey. Camera is extremely close to walls and carriage geometry. | The player can find the railway, but the ride's reliability remains uncertain. | P1 validate train and camera; P2 preserve gift customization. |
| 03:00–03:29 | Carriage and track-side movement | The carriage exterior and interior are viewed from close range; trees and buildings repeatedly fill the camera. The player returns toward a snowman/pond area. | Clear recurring camera occlusion near the carriage, trees, and nearby building edges. Track clearance is not proven. | Severe loss of view during a key transportation feature. | P1 camera and train swept-envelope tests. |
| 03:30–03:59 | Frozen Pond and emotes | The player meets an NPC/character at the pond; an emote/reaction panel is opened. The scene includes a wide frozen surface and nearby snowmen. | The pond provides useful open space. The interaction/emote panel should have clear target, cancel, and timing feedback. | A calmer area creates visual breathing room and supports social play. | P2 preserve; test gestures and interruption/restart. |
| 04:00–04:29 | Wishing area and gramophone | An Antique Wishing Machine modal appears; the player then opens The Holly Gramophone, which shows six music choices and playback/audio controls. | Music selection is a valuable feature. The capture shows controls, not audible music quality. | Potential for a more personal, place-specific atmosphere. | P2 retain; conduct an actual audio listening and mix review. |
| 04:30–04:59 | Wish & Wonder Gift Machine | A gift-machine modal offers Small, Medium, and Large Gift Box options with availability/dispensing feedback. A subsequent NPC interaction is shown close to camera. | This is a reward dispenser, distinct from the visible personalized gift creator. It does not prove player-to-player gift sending. | Reward feedback can support a core loop, but unclear currencies/eligibility could confuse users. | P2 clarify economy and state transitions; test duplicate dispensing. |
| 05:00–05:29 | Dance hall and Winter Conservatory | The player opens an Evergreen Dance Hall modal and dance/emote options, then moves toward the Winter Conservatory and reindeer area. | Camera passes very near pillars/overhangs and the reindeer team; antlers and props crowd the foreground. | Charming set pieces become obstacles to readable movement. | P1 improve clearances; P2 preserve dances and conservatory interaction. |
| 05:30–05:59 | Reindeer area, Photo Atelier | The camera becomes blocked by a red wall/structure. The Photo Atelier Postcard Booth opens with greeting, background, pose, and keepsake-save controls. | Strong postcard feature; severe camera obstruction persists in the same part of the route. | Loss of control/view followed by a useful creative activity. | P1 camera; P2 retain postcard feature and verify saving. |
| 06:00–06:29 | Snowman-making and cinema | The Snowman-Making Garden interface offers customization choices; the player approaches a snowman, opens the map, then enters the Cinema Auditorium. | Activity variety is strong. The actual persistence of a created snowman is not proven by the clip. | Exploration feels rewarding when the activity outcome is visible and saved. | P2 test persistence; verify cinema selection/playback. |
| 06:30–06:59 | Cinema and Old Hall & Wishes | The cinema shows a selected visual program on its screen. The player moves to Old Hall & Wishes where an NPC presents a wrapped gift. A private mailbox modal appears near the end. | The presentation is atmospheric, but the clip does not prove media licensing, playback resilience, or private mailbox authorization. | Memorable storybook moment; trust risk if private content is not protected. | P0 mail privacy gate; P2 media/animation checks. |
| 07:00–07:23.7 | Wardrobe and settings | Avatar Wardrobe displays character/outfit/color options and saved outfits. Settings exposes TPP/FPP modes, camera and sensitivity sliders, world atmosphere/time/snow controls, and audio/radio controls. The clip ends while the camera remains very close to a large foreground object. | Many useful options exist, but the settings panel mixes player comfort with world-authoring controls. End view is obstructed and there is no clean exit/re-entry demonstration. | Customization is appealing; too many controls can overwhelm players and obscure the game. | P1 clean camera and settings hierarchy; P2 verify settings persistence. |

## SECTION 3 — BUG AND ISSUE REGISTER

The register separates confirmed visual evidence from suspected issues and unverified release risks. No internal cause is asserted without source-code evidence.

| ID / classification | Severity / frequency | Evidence and current behavior | Reproduction / expected behavior | Proposed fix / acceptance criteria | Dependencies |
|---|---|---|---|---|---|
| **CE-CAM-001 — Camera enters or is blocked by world geometry** (confirmed visual defect) | **Major**; recurring across several locations | 01:40–01:50 (interior wall/door), 02:40–05:00 (carriage, trees, buildings), 08:20–09:00 (signs/awnings), 10:50–11:00 (red wall), 11:05–12:03 (large near-camera prop). View becomes dominated by a surface or object instead of the play space. | Move/turn camera while close to every wall, doorway, tree, kiosk, awning, carriage, and large prop. Expected: camera remains outside solid geometry, smoothly shortens distance or fades only the occluder, and restores the preferred view without snapping. | Add a camera collision sweep/raycast from target to desired camera position; use a camera-only blocker mask; apply smooth collision response; fade eligible occluders; set a minimum distance and prevent abrupt zoom oscillation. **Pass:** 100% of the defined route tests keep the player and next target readable; zero camera penetration lasting more than one frame; no abrupt jump over 10% of target distance in one frame. | Camera controller, collision layers, scene geometry, camera-mode settings. |
| **CE-LEVEL-002 — Insufficient clearance around high-traffic props** (confirmed presentation issue; exact collider state unknown) | **Major**; repeated in central square, station, conservatory/reindeer, and narrow interior edges | Tree branches, signs, awnings, pillars, reindeer antlers, carriage side, and large props repeatedly occupy the camera foreground. | Traverse the central tree loop, café-to-Hearth route, station approach, carriage perimeter, conservatory/reindeer route, and post-office lane. Expected: two-way walking routes stay visually clear and interactable objects do not occupy the camera's movement corridor. | Keep the map footprint initially. Relocate/scale props near primary routes; widen bottlenecks; reserve a swept-volume clearance around the train; remove tall signage from camera-critical sightlines. **Pass:** player can pass each critical route without camera occlusion and without clipping against decorative props. | Level layout, environment colliders, camera test route. |
| **CE-UX-003 — Full-screen map repeatedly interrupts exploration** (confirmed UX friction) | **Major**; opened many times throughout the clip | Map modal covers most of the world at approximately 00:22–00:38, 02:00, 03:00, 05:00, 06:00, and elsewhere. It is visually coherent but behaves as a repeated scene replacement. | Explore 3–4 locations using the directory. Expected: player can identify destinations and maintain orientation without repeatedly losing the live view. | Keep the parchment map as a full map on demand; add a compact compass/mini-map/waypoint state, visible route direction, and a one-action close/return. Do not auto-open it for ordinary movement. **Pass:** a new player reaches three destinations with no more than one full-map opening after initial orientation. | UX layout, map data, waypoint/navigation state. |
| **CE-UI-004 — Persistent interaction and hint layers compete for space** (confirmed UI issue) | **Minor–Major**; persistent | Bottom contextual card, bottom key-hint strip, top navigation buttons, floating interaction labels, and modal content can coexist. At the capture resolution, fine text is difficult to read. | Stand near several interactables and open/close menu/map/wardrobe in quick succession. Expected: only the relevant prompt is dominant; secondary hints do not overlap gameplay or each other. | Use one contextual prompt at a time; collapse the hint strip after onboarding; group top controls; add consistent modal close/back behavior and input focus. **Pass:** no overlap at target desktop resolutions and 100–125% browser zoom; prompt clearly identifies object/action/key. | UI component system, input focus and priority rules. |
| **CE-DESIGN-005 — Written “Isometric” direction conflicts with visible perspective modes** (design decision, not a bug) | **Major product decision** | The supplied brief names the visual style “Isometric”; the video uses perspective 3D framing and the settings panel visibly offers Third-Person and First-Person modes. | Compare the release brief, target screenshots, and intended camera. Expected: one consistent framing and control standard across all locations. | Decide the canonical product direction. Based on this footage, the lowest-risk route is to declare stylized perspective 3D with optional TPP/FPP and update the outdated “isometric” line; do not combine incompatible camera expectations. **Pass:** title, camera defaults, screenshots, controls, and design brief all describe the same experience. | Product owner/art direction. |
| **CE-TRAIN-006 — Complete train behavior remains unverified** (risk) | **Major release gate for the railway feature** | Timetable, boarding quest, carriage panel/model, and track-side views are visible around 02:30–05:00. A complete moving route and continuous elevation are not demonstrated; camera occlusion is prominent around the carriage. | Board at one station; ride through every curve/elevation change; observe front and rear carriages; disembark at each stop. Expected: continuous wheel/track contact, tangent-aligned carriage orientation, no jumps, no prop intersections, and predictable doors/stops. | Do not rewrite the railway without code evidence. Inspect the current path representation; if segment-based elevation causes discontinuity, evaluate a continuous spline with arc-length sampling and tangent orientation. **Pass:** full circuit completes 20 consecutive times without derail-like jumps, visible intersections, or missed stations. | Train controller, track representation, station triggers, collision. |
| **CE-MOVE-007 — Character collision, pathfinding, and obstacle avoidance not proven** (unverified) | **Major release gate** | The footage shows movement through multiple areas, but not controlled tests at every wall/tree/rail/barrier or narrow passage. Camera clipping alone does not prove avatar collision failure. | Execute the QA route and deliberate obstacle approaches in all movement directions and camera modes. Expected: character remains on walkable surfaces, stops at blockers, and does not path through solid geometry. | Inspect the actual controller/collision/navigation implementation. Add reproducible route tests; align collision shapes to visible geometry; ensure train and player collision layers are intentional. **Pass:** zero unintended traversal through blockers; no stuck state requiring refresh on the defined route. | Character controller, colliders, navigation and input system. |
| **CE-GIFT-008 — Player-to-player gift lifecycle not demonstrated** (feature gap in evidence) | **Major**; current creator is visible, delivery is not | Workshop shows item templates, wrapping paper, ribbons, decorations, and a message field. The CTA is “Wrap & Hold Gift Box.” A separate gift machine dispenses box sizes. No recipient selection/send/inbox/open/claim flow is shown. | Create a gift and attempt a complete send to a second account (including offline recipient), then receive/open/claim it. Expected: a single durable transaction with clear sender/recipient and state. | Extend the existing creator; add recipient selection, preview, confirm-send, server-side delivery, private inbox, open/claim, history, retry/idempotency. Keep NPC/event gifts separate from player gifts. **Pass:** end-to-end sender-to-recipient flow survives refresh and duplicate requests. | Account identity, database, API, inventory/keepsake rules, UI. |
| **CE-SEC-009 — Private inbox/mail authorization unverified** (security release gate; no confirmed vulnerability) | **Critical release gate if private letters/gifts are enabled** | Private inbox and passphrase UI appear around 02:00 and 11:05. The footage cannot establish whether the passphrase is an additional lock or the only access control. | Attempt to open another account's inbox by changing IDs, handles, client state, or requests. Expected: server derives the current user from authenticated session and denies all non-owner access. | Require server-side authentication and ownership checks on every private-mail/gift read/write. Use the passphrase only as an optional extra lock, never as a substitute for authorization. Rate-limit unlock attempts; avoid exposing private content in public scene payloads/logs. **Pass:** IDOR/tampering tests return 403/404 and reveal no metadata or content. | Auth middleware, inbox/gift routes, persistence and audit logs. |
| **CE-NPC-010 — NPC gesture/idle state may be held or repetitive** (suspected) | **Minor**; requires animation review | Some presentation/raised-arm poses remain similar across several sampled seconds, including around 06:00–06:15 and 10:30–10:50. This could be a valid interaction hold rather than a frozen animation. | Trigger greeting, wave, gift presentation, and goodbye; vary player approach angle and interruption timing. Expected: correct facing/target, sensible duration, smooth transition back to idle. | Inspect actual clips and state transitions. Use target-facing/IK only where needed; add interruption-safe transitions and dialogue/gesture synchronization. **Pass:** no backwards gesture, limb intersection, or pose lock after interaction ends. | NPC state machine, rig/animation clips, interaction target. |
| **CE-AUDIO-011 — Music/voice quality and control separation not verified** (unverified) | **Major polish item** | Holly Gramophone shows track selection and Music/Ambience/Mute All controls; Settings shows an Audio & Radio area. The clip's audio was not audibly reviewed, and exact independent volume mapping is not legible. | Listen to the full soundtrack and test simultaneous music, SFX, ambience, and NPC voice. Expected: intentional mood, consistent loudness, voices remain audible when music is muted, and settings persist. | Conduct an audio-only review; provide independent Music, SFX, Ambience, Voice sliders and mute toggles; ensure original/licensed assets only. **Pass:** each bus changes independently and survives scene changes/re-entry. | Audio mixer, track metadata, UI settings persistence, licenses. |
| **CE-PERF-012 — Runtime performance and long-session stability unknown** (unverified) | **Major release gate** | Source video is encoded at 30 fps; this is not evidence that the game itself sustained 30 fps. No profiler/logs are attached. | Profile normal square, dense tree area, train, snow, and all interiors for 20 minutes at target hardware/resolutions. Expected: stable frame time, bounded memory, no leaks or severe stutter. | Capture in-game frame time, draw calls, GPU/CPU, memory, asset loads, and network metrics. Optimize measured hotspots only. **Pass:** meet the chosen device-tier frame-time and memory budgets for a 20-minute run. | Runtime build, profiler, target hardware, asset pipeline. |
| **CE-STATE-013 — Persistence, reconnect, and multiplayer behavior unverified** (unverified) | **Critical for any social/private feature** | The video does not demonstrate refresh, disconnect, re-entry, a second authenticated player, or cross-session state. | Create a letter/gift/keepsake, refresh/disconnect, rejoin from another session, and inspect owner/recipient state. Expected: durable, correctly scoped state and no duplicate rewards. | Define authoritative server state and idempotent retry behavior; test WebSocket notifications as hints only, not as the source of truth. **Pass:** no data loss, cross-account exposure, or duplicate claim after 50 repeat/reconnect cycles. | Auth, persistence, WebSocket events, state model. |

## SECTION 4 — PLAYER EXPERIENCE REVIEW

### Entry: first 5, 30, and 120 seconds

- **First 5 seconds:** The title and ornate globe are a strong signature. The miniature village is visible through the glass and the globe reads as a distinct object, not just a generic background image.
- **First 30 seconds:** The camera zooms into the miniature and arrives in the central square. The large tree, warm buildings, stalls, and snow immediately establish the setting. The map opens early, however, before the player has had much time to understand the hub visually.
- **First 120 seconds:** The player discovers a functional café with menu/order feedback and enters The Hearth. The variety is promising, but repeated context cards and camera proximity to architecture interfere with the sense of a smooth continuous journey.

![Opening snow globe and miniature village](report_assets/01_snow_globe.jpg)

*Figure 1. Opening globe: the world miniature is visible and the camera transition is a strength to preserve.*

### What works

- The world has a recognizable Christmas identity and a warm, inviting light palette.
- The central tree is an obvious landmark and the pond gives the map a useful open counterpoint to the dense square.
- The activities are varied and legible at a concept level: ordering, writing, wrapping, riding, wishing, dancing, composing a postcard, making a snowman, watching a cinema program, and changing the avatar.
- The map directory gives the player a structured inventory of places.
- The gift creator offers real personalization controls.
- Quest-complete notifications provide a first layer of activity feedback.

### Frustrating or confusing moments

- The full map repeatedly covers the scene. The player appears to rely on it frequently to move between destinations.
- The camera loses the world behind large nearby geometry in several areas. This is the most damaging immersion break because it undermines a basic promise: the player should always be able to see where they are going.
- Interactions often leave the player with multiple UI layers: the location card, floating prompt, top buttons, and bottom key hints. The player needs one primary action and one clear way to cancel.
- Some activities show configuration screens, but their final reward/state is not consistently demonstrated in the recording. The game should make the outcome visible and persistent.
- The capture ends in a settings/prop close-up rather than a clear return to the hub or exit flow.

### Recommended core loop

Use one calm loop rather than adding more activities:

**Notice a place or character → approach and understand the invitation → complete a short interaction → receive a visible result/keepsake/progress cue → optionally share it → return to the village hub.**

A café drink can grant a warmth moment or a small memory; the postcard booth can save a postcard; the snowman garden can save a creation; the Workshop can create a personalized gift; the cinema can record a watched title. Rewards should be emotional or collectible, not grind-based. Limit simultaneous “active invitations” so the world feels welcoming rather than checklist-driven.

## SECTION 5 — MAP AND WORLD REDESIGN BLUEPRINT

### Map diagnosis

The map interface shows a circular village organization with a clear central landmark, a surrounding network of buildings/locations, an outer route, and a pond area. This is a useful organizational basis. The footage does **not** prove that the footprint itself is too small. Enlarging the entire world now would increase asset, collision, camera, and performance work before the main usability issue is fixed.

**Recommendation: keep the current footprint for the next pass. Improve clearances, route hierarchy, and camera-critical spacing first.**

![Enchanted Village Map](report_assets/02_village_map.jpg)

*Figure 2. The parchment map is a strong navigational asset; the issue is how often it occupies the full play view, not its overall visual concept.*

### Zone-by-zone direction

| Zone | Preserve | Change / verify | Player and camera benefit |
|---|---|---|---|
| Central Christmas Square / tree | Large central tree, warm stalls, landmark readability, festive lighting | Protect a clear walking ring around the tree; keep low ornaments and branches out of the primary camera corridor; reduce overlapping signposts | Easier orientation and safer movement around the main hub. |
| Café / Hearth cluster | Recognizable entrances, warm interiors, specific activities | Give doors and seating a camera approach lane; avoid pushing the camera into tables, fireplace surrounds, or wall corners | Interactions feel deliberate instead of cramped. |
| Post Office / Workshop | Strong themed interiors and different interaction purposes | Make the entrance-to-counter path wide enough for turning; keep the gift workbench clear of door traffic; protect private-mail interaction from public view | Better usability and more trustworthy private interactions. |
| Central Station / railway | Timetable, carriage identity, train as a living landmark | Establish a swept-volume clearance envelope around track and carriage; move trees, roofs, walls, and props outside it; keep pedestrian crossing points deliberate | Train can move continuously without collision or camera obstruction. |
| Frozen Pond / snowman garden | Open ice area, snowmen, social/emote space | Preserve open visual rest space; keep signs, benches, and snow piles at edges rather than in the center | Supports social moments and readable character silhouettes. |
| Conservatory / reindeer area | Reindeer and seasonal set-piece | Move antlers/sleigh/planters away from narrow pedestrian and camera routes; provide a clear approach and exit | Keeps the magic without turning the feature into an obstacle course. |
| Photo Atelier / Cinema / Old Hall | Strong distinct destinations | Ensure each interior has an obvious entrance, camera staging point, and one unambiguous exit prompt | Fewer accidental camera transitions and less player disorientation. |

### Relative spatial rules (proposed, not measured from the footage)

- Main pedestrian routes should have at least **two character collision diameters** of usable width wherever the map permits. Door approaches and turning areas should be wider than the door opening itself.
- Keep an interaction pocket around each NPC/prop: a player should be able to approach, stop, and rotate without being pushed into another collider or the camera into a wall.
- For the railway, reserve the full train swept envelope plus a pedestrian safety margin. Decorative objects must not intrude into the envelope even if their visible mesh appears to miss the rails.
- Keep tall signs, lantern poles, branches, and awnings outside likely third-person camera paths. A route can be physically passable while still being visually unusable.
- Do not fill every empty area. Preserve the Frozen Pond and selected snow paths as quiet negative space.
- Keep environmental decoration lower near the edge of the player's camera and more elaborate in distant/background layers.

### Suggested connection logic

```text
                      [Winter Conservatory]
                               |
[Snowman Garden] --- [Frozen Pond] --- [Photo Atelier]
        |                              |
        +--------- [Village Loop] -----+
                       |
        [Grand Christmas Square]
          /       |        \
       [Cafe]  [The Hearth] [Gift Shop / Workshop]
          \       |        /
             [Post Office]
                       |
               [Central Station]
                       |
             === Perimeter Railway ===
```

This is a **relative navigation concept**, not a claim about exact current coordinates. Preserve existing points of interest and adjust connections only after the actual scene/map data is inspected.

### Structural changes versus local fixes

- **Do not begin with a full map expansion.** First test whether repositioning props, widening two or three bottlenecks, and moving camera-critical signs resolves the route.
- A structural map change is justified only if train clearance or route hierarchy cannot be fixed by moving/scaling individual objects.
- If a railway branch or station is not required for the current core loop, defer it rather than increasing complexity.

## SECTION 6 — CHARACTER, CAMERA, TRAIN, AND NPC TECHNICAL REVIEW

### Character movement and collision

**Observed:** The player traverses many locations and uses interaction cards. Keyboard/mouse hints are visible. Both TPP and FPP are exposed in Settings. The footage does not provide controlled movement tests.

**Not established:** Whether the character can pass through walls, trees, trains, bridges, or rails; whether diagonal movement is normalized; whether acceleration, braking, and pathfinding are reliable; whether collider silhouettes match visible assets.

**Verification:** Test forward/back/left/right, diagonals, fast turns, stopping, and narrow passages in both camera modes. Approach every blocker at multiple angles. Check the character capsule against actual mesh silhouettes and ensure decorative meshes do not accidentally become giant invisible blockers.

### Camera

**Confirmed:** Repeated camera obstruction/penetration. This is the highest-confidence technical issue in the recording.

**Possible causes to inspect (not diagnoses):** camera target placed too far behind a doorway; no sweep test between target and desired camera position; environment objects excluded from camera collision; camera collision radius too small; interior geometry not configured for occlusion fading; player/camera transition not coordinated during door entry; third-person distance remaining unchanged in confined spaces.

**Recommended behavior:**

1. Compute the desired camera position from target, yaw, pitch, and distance.
2. Sweep a sphere/capsule from the target toward the desired position against a dedicated camera-blocker layer.
3. Move the camera to the nearest safe position, with damped recovery when the obstruction clears.
4. Fade or hide only eligible occluders when shortening the camera alone is insufficient.
5. Keep camera blockers separate from player movement colliders so an object can block the camera without unexpectedly blocking the character.
6. Re-test both TPP and FPP. FPP still requires near-plane and wall clipping checks.

**Acceptance:** No route through the hub, building interiors, train, conservatory, and post-office lane should leave the player or active target hidden by solid geometry for more than one frame. Camera movement should not visibly snap or oscillate.

### Train and railway

**Observed:** The map/timetable identifies multiple stops; an “Alpine Express” boarding quest completes; a carriage panel/model and track-side approach are visible. The camera moves around/near the carriage and becomes obstructed by nearby trees/buildings.

**Not established:** A full train journey; continuous vertical track profile; wheel contact; coupling; speed/braking; carriage orientation at curves; train/player collision; door/boarding timing; safe stop alignment.

**Verification sequence:**

- Export or inspect the current track representation and list every segment/junction/elevation change.
- Ride a full route at normal speed and at reduced/raised debug speed.
- Record the train's position, tangent, elevation, wheel/rail contact, and carriage spacing at each curve.
- Test all station triggers, boarding, disembarking, and player standing near a moving train.
- Run the same route with trees/buildings visible and confirm the camera never loses the carriage/player.

If the current implementation uses disconnected height segments and produces visible steps, evaluate a spline/curve path with arc-length sampling and tangent-based orientation. Do not replace the implementation until the existing system is inspected.

### NPCs, dialogue, and animation

**Observed:** NPCs appear in the café, pond, shop, conservatory, and Old Hall; dialogue bubbles, gift presentation, and an emote/reaction panel are visible. Some NPCs maintain similar raised-arm/presentation poses across multiple sampled frames.

**Not established:** Whether those poses are frozen, correctly timed interaction holds, or part of a loop; whether the arms point toward the correct partner; whether voice lines exist or differ; whether dialogue interrupts cleanly.

**Verification:** Test wave, greeting, handshake, hug, gift handoff, goodbye, and idle. Rotate the player around the NPC and interrupt/restart each interaction. Verify facing direction, hand target, feet, root motion, blend transitions, clip duration, and recovery to idle. Review rig/bone axes, root motion, IK, and state transitions only after the actual rig and clips are available.

## SECTION 7 — UI/UX AND INTERACTION REDESIGN

### Global interface hierarchy

The current visual language is coherent: parchment/cream panels, burgundy actions, dark-green secondary actions, and small location labels. Preserve this identity. The issue is not that every screen needs a new visual theme; it is the stacking and density of interface layers.

**Recommended hierarchy:**

- **Primary:** one contextual interaction card or one modal flow.
- **Secondary:** a compact top bar with map, emotes, wardrobe, menu, and settings.
- **Tertiary:** a collapsible control hint, quest progress, and non-urgent notifications.
- **World-space:** one prompt above the relevant object/NPC, hidden when a modal or another high-priority prompt owns focus.

### Specific screens and flows

| Screen / interaction | Preserve | Redesign / acceptance |
|---|---|---|
| Snow-globe entry | Title, glass globe, visible miniature, cinematic zoom | Add explicit focus/skip/replay behavior; confirm globe shake/snow response and prevent double-entry while transition is running. |
| Village map | Parchment map, directory, named locations, map markers | Add compact navigation mode; full map should be on-demand, closable with one action, and should not steal controls unexpectedly. Show selected destination and route direction. |
| Context interaction card | Object name, one primary action, secondary pack/pick action where relevant | Avoid duplicate floating prompt plus bottom prompt. Use consistent action verbs and a visible close/back/cancel state. |
| Café | Menu categories, item choices, order action | Show selected item, price/affordability, pending state, success receipt, held-object attachment, and clear recovery if the order fails. |
| Hearth | Fireplace/warmth interaction | Keep the camera staging point away from the hearth/walls; show a concise “warming” progress/success result without obscuring the fireplace. |
| Secret Post Office | Sealed-letter composer and private inbox entry | Distinguish “write a letter” from “send a gift”; show recipient clearly; confirm before send; explain unread/opened state; require server-side ownership. |
| Gift Workshop | Existing templates and personalization controls | Add recipient step, preview, clear send/craft distinction, and save-draft/cancel/retry. Do not hide recipient selection behind “Wrap & Hold”. |
| Station | Timetable and boarding/disembark action | Show current stop, next stop, arrival time, boarding window, and a clear exit control. Keep the panel readable without covering the train. |
| Pond/emotes | Reaction/dance menu | Group by intent; show target and duration; close the panel after selection; ensure interaction can be safely interrupted. |
| Gramophone | Track list and music selection | Keep track names and playback state; expose independent Music/Ambience/SFX/Voice controls and persist selections. |
| Gift machine | Box size, stock/availability, dispense feedback | State the exact cost/reward and whether a box is consumable, placeable, or giftable. Disable repeated clicks while a transaction is pending. |
| Postcard booth | Greeting, background, pose, postcard preview/save | Add a large preview, edit/back state, save confirmation, and a visible album destination. |
| Snowman garden | Snowman customization | Show live preview and final creation before commit; save once; allow edit/remove only if the feature rules support it. |
| Cinema | Program selection and playback panel | Show play/pause, volume, exit, subtitle setting, loading/error fallback, and permitted/licensed content status. |
| Wardrobe | Avatar preview, color choices, saved outfits | Group into tabs (body, outfit, palette, accessories); keep a clear preview and “Apply/Save” distinction; avoid an excessively long single panel. |
| Settings | Camera mode, sensitivity, FOV, audio, atmosphere | Separate player preferences from world controls. Hide creator/debug options from normal players unless they are an intentional world-wide feature. |

### Interaction state standard

Every meaningful interaction should have the same states:

**Idle → Available prompt → Active → Success or Error → Return to Idle.**

Every modal flow must support close/back, cancel, loading, disabled, retry, and successful completion. The escape/back action must not accidentally discard a gift/letter draft without confirmation. While a modal is open, gameplay input should be deliberately locked or routed to the UI; it should not continue moving the character unexpectedly.

## SECTION 8 — ART DIRECTION, AUDIO, AND ATMOSPHERE

### Preserve

- The ornate globe and miniature town reveal.
- The warm, lit windows and cozy evening palette.
- The central tree as the primary landmark.
- Snow-covered roofs, conifers, snowmen, festive shopfronts, and distinct themed interiors.
- The parchment map and burgundy/cream/green interaction palette.
- Activity-specific visual identity (café menu, gift wrapping, postcard, cinema, wardrobe).

### Improve or simplify

- Remove/reposition objects that sit in the camera corridor, especially signs, tree branches, awnings, poles, oversized foreground props, reindeer antlers, and train-side trees.
- Give interiors clearer visual depth and a camera-safe staging area. The Hearth's low/dominant ceiling plane and close furniture should be checked from both camera modes.
- Ensure snow particles do not cover the player's target, interaction cards, or small text. Keep different snow layers subtle and use density presets only when visibility remains good.
- Use selective window glow, chimney smoke, and ambient particles rather than turning every surface into an equally bright effect.
- Check the café and Hearth interior exposure. Preserve warmth but avoid highlights that wash out pale walls and UI.

### Audio direction and verification

A gramophone interface visibly offers multiple tracks (including a music-box option, a square waltz, piano, café jazz, dance swing, and woodland music) and controls for Music, Ambience, and Mute All. A Settings/Audio area is also visible. These are strengths to preserve.

The actual audio was not listened to in this audit, so no claim is made that any track is good or bad. The next review must audition the full clip and each available area/track. Recommended direction: original or properly licensed, gentle, place-sensitive music; use silence or ambience-only moments where that improves intimacy; keep voice intelligibility above music; avoid a single loud loop across every interior.

Provide independent sliders/toggles for:

- Music
- Sound effects
- Ambience
- NPC voice/dialogue

Include mute controls, sensible defaults, and persistence across sessions where supported. Music-off must not mute NPC voices or interaction SFX. Dialogue/instructions must have a visual subtitle alternative. All music/media assets must be original, licensed, or explicitly permitted for redistribution.

## SECTION 9 — PERSONALIZED GIFTS: COMPLETE FEATURE SPECIFICATION

### 9.1 Product goal and evidence-based starting point

The goal is to make giving a gift personal, emotionally meaningful, secure, and durable. The current visible Workshop already supports meaningful customization. Build on that implementation rather than replacing it with a new unrelated editor.

**Visible existing functionality:**

- Four displayed keepsake templates: Painted Wooden Train, Pocket Snow Globe, Scarf Teddy Bear, and Starlight Music Box.
- Multiple wrapping-paper choices.
- Multiple silk-ribbon choices.
- Finishing decorations such as a bow, holly/berry sprig, small bell, and wax seal.
- A gift-tag message field.
- A “Wrap & Hold Gift Box” action.
- A separate Wish & Wonder Gift Machine with Small/Medium/Large gift-box choices and dispense/availability feedback.
- A separate Secret Post Office sealed-letter/private-inbox interface.
- An NPC gift-presentation moment at Old Hall & Wishes.

![Current gift customization interface](report_assets/03_gift_creator.jpg)

*Figure 3. Existing Workshop gift creator: templates and wrapping choices are already visible.*

**Not demonstrated / cannot be assumed implemented:** recipient selection for player gifts; gift preview/confirmation; sending to another authenticated player; offline delivery; recipient inbox state; opened/claimed state; gift history; cancellation; server-authoritative ownership; anti-duplication; durable inventory/keepsake claim; privacy controls.

The Wish & Wonder Gift Machine should remain a separate system for dispensing a village reward. It should not be treated as evidence that the personalized player-to-player gift lifecycle already exists. The sealed-letter system is also a separate product flow; a letter is not a gift transaction.

### 9.2 Roles and permissions

| Role | Allowed actions | Restrictions |
|---|---|---|
| Authenticated player (sender) | Create/edit own draft; select an eligible recipient; preview; send; view own sent history; cancel only when the gift is still cancellable | Cannot change sender ID, recipient after delivery, item ownership, or authoritative state from the client. |
| Authenticated player (recipient) | View gifts addressed to them; read message; open; claim eligible contents; view own received history | Cannot view another player's gifts or modify sender/content/state. |
| NPC/event service | Create defined non-player gifts or quest rewards under a server-side rule | Must not impersonate a player; event gifts are clearly labeled. |
| Moderator/support role (optional) | Review abuse reports or resolve exceptional delivery issues | No routine browsing of private gift messages; access must be audited and limited. |

For the MVP, support one player recipient per gift. Disallow self-gifting unless the product owner explicitly wants it. Apply block/privacy settings to recipient search and delivery. Keep NPC/event gifts as a distinct sender type so they cannot bypass player authorization rules.

### 9.3 User stories

- As a sender, I can choose a person, customize a keepsake, add a note, preview it, and send it once.
- As a recipient, I can see a private notification, open my inbox, and reveal the gift without losing it if I refresh or disconnect.
- As either party, I can see clear delivery/opened status without exposing the message to other players.
- As a player who is offline, I can receive the gift later because delivery is persisted on the server.
- As the system, I can reject invalid recipients, duplicate requests, tampered ownership, and repeated claims.

### 9.4 Complete user flow

1. **Choose recipient.** Search/select one eligible account. Show display name and avatar; confirm recipient before entering customization.
2. **Choose keepsake.** Reuse the four visible templates. Show a short description and a clear indication of whether the content is decorative or claimable.
3. **Customize wrapping.** Reuse wrapping paper, ribbon, and decoration options. Keep a live preview; do not require a separate modal for each small choice.
4. **Write a note.** Use plain text with a practical length limit (recommended MVP maximum: 280 characters). Show remaining characters and block unsafe markup/URLs if those are not supported.
5. **Preview.** Show gift, recipient, wrapping, and message exactly as the recipient will see them.
6. **Confirm.** Show a final “Send to [recipient]” action and a clear warning that delivery cannot be recalled after it is accepted by the recipient inbox.
7. **Send.** Submit once with an idempotency key. The server validates, persists, and assigns the authoritative state.
8. **Notify.** Create an inbox item and send a best-effort real-time notification. Notification failure must not undo the gift.
9. **Receive.** Recipient sees unread gift in a private inbox/mailbox UI. Offline gifts remain available.
10. **Open.** Recipient opens a reveal animation; message appears with sender identity and gift details.
11. **Claim.** If the template grants an inventory item/keepsake, claim it exactly once. If it is cosmetic-only, mark it opened without inventing inventory rewards.
12. **History.** Sender sees sent/delivered/opened; recipient sees received/opened/claimed.

**Cancel/back/retry:** drafts can be edited or abandoned; unsent drafts may be deleted. Once sent, cancellation is allowed only if the gift has not been delivered/accepted and the server can atomically reverse it. A timeout after send must show “Checking delivery…” and query the server before allowing a second send. Refreshing or disconnecting must not erase a saved draft or create a duplicate gift.

### 9.5 Delivery and states

Use one durable inbox record per gift. The inbox should show sender, date, unread status, and a small gift preview; the message body and contents load only for the recipient. No gift payload should be broadcast to the public world state.

Recommended MVP state machine:

```text
Draft -> Ready -> Sent -> Delivered -> Opened -> Claimed
  |        |        |
  +------> Cancelled (only before an irreversible delivery point)
```

- **Draft:** editable by sender only.
- **Ready:** validated preview; not yet sent.
- **Sent:** server accepted the send transaction and recorded sender/recipient/item/customization.
- **Delivered:** gift is present in recipient inbox. Notification delivery is separate and best-effort.
- **Opened:** recipient opened the reveal; state is server-authoritative.
- **Claimed:** eligible content was atomically added to inventory/collection.
- **Cancelled:** only valid before the delivery cutoff. Do not add Expired unless the product has a genuine expiry rule.

Invalid transitions include recipient opening before delivery, sender changing the item after send, sender claiming the recipient's gift, claiming twice, and cancelling an opened/claimed gift. The server must reject them with a stable conflict response.

### 9.6 Proposed data model

These are **new design proposals**, not claims about existing tables or database schema.

| Entity | Important fields | Ownership / constraints |
|---|---|---|
| `GiftTemplate` | `template_id`, `name`, `description`, `asset_key`, `is_claimable`, `active` | Server-owned catalog; client sends IDs, not authoritative asset paths/prices. |
| `GiftDraft` | `draft_id`, `sender_user_id`, `recipient_user_id`, `template_id`, `wrap_id`, `ribbon_id`, `decoration_ids[]`, `message_text`, `version`, `updated_at` | Sender-owned; only editable while Draft. Validate every selected option against catalog. |
| `Gift` | `gift_id`, `sender_user_id`, `recipient_user_id`, `template_id`, customization snapshot, `message_text`, `state`, `created_at`, `sent_at`, `delivered_at`, `opened_at`, `claimed_at`, `version` | Server-authoritative; recipient immutable after Sent; state transitions transactional. |
| `GiftInboxEntry` | `entry_id`, `gift_id`, `recipient_user_id`, `read_at`, `archived_at` | Unique per gift/recipient; visible only to recipient. |
| `PlayerInventoryItem` | `item_id`, `owner_user_id`, `source_gift_id`, `template_id`, `claimed_at` | Unique constraint on `source_gift_id` where claim is one-time. |
| `GiftHistoryEvent` | `event_id`, `gift_id`, `actor_user_id` or system actor, `event_type`, `created_at`, non-sensitive metadata | Append-only audit trail; never store raw passwords or private authentication secrets. |
| `IdempotencyRecord` | `user_id`, `idempotency_key`, `request_hash`, `result_ref`, `created_at` | Unique per user/key; same key/same request returns same result; same key/different request is rejected. |

Use a database transaction for send, delivery creation, and claim/inventory updates. If the inventory system is separate, use a durable outbox/event workflow and idempotent consumers rather than assuming two writes always succeed together.

### 9.7 Proposed API contracts

The following routes are **proposals only**. No existing endpoint is inferred from the video.

| Method / route | Purpose and request | Response / auth / errors |
|---|---|---|
| `GET /api/gift-templates` | List active templates and allowed wrapping options. | `200 { templates, wrappingOptions }`; authenticated or public catalog as product policy allows. |
| `GET /api/players/search?q=...` | Search eligible recipients by public display identifier. | `200 { results }`; auth required; privacy/block filters applied; rate-limit searches. |
| `POST /api/gift-drafts` | Create draft: `{ recipientUserId, templateId }`. | `201 { draft }`; auth required; sender ID derived from session. |
| `PATCH /api/gift-drafts/:draftId` | Update customization/message. | `200 { draft }`; only owner and Draft state; reject invalid option IDs/oversize text. |
| `POST /api/gift-drafts/:draftId/preview` | Validate and return canonical preview data. | `200 { preview, validation }`; owner only; no state transition to Sent. |
| `POST /api/gift-drafts/:draftId/send` | Send with `Idempotency-Key`; body may include a final version check. | `201 { giftId, state: "Delivered" }` or stable pending state; owner only; conflicts return `409`. |
| `GET /api/me/gifts/received?cursor=...` | List current user's received gifts. | `200 { items, nextCursor }`; authenticated; recipient filter enforced server-side. |
| `GET /api/me/gifts/sent?cursor=...` | List gifts sent by current user. | `200 { items, nextCursor }`; authenticated; sender filter enforced server-side. |
| `GET /api/gifts/:giftId` | Get one gift's authorized detail. | `200 { gift }`; sender/recipient access only; return `404` or `403` without leaking existence. |
| `POST /api/gifts/:giftId/open` | Mark gift opened and produce reveal result. | `200 { state: "Opened" }`; recipient only; idempotent. |
| `POST /api/gifts/:giftId/claim` | Claim eligible inventory item. | `200 { state: "Claimed", inventoryItem }`; recipient only; transactional and idempotent. |
| `POST /api/gifts/:giftId/cancel` | Cancel only before the irreversible cutoff. | `200 { state: "Cancelled" }`; sender only; otherwise `409`. |

**Common response rules:** `400` malformed input; `401` no valid session; `403` authenticated but not allowed; `404` resource absent or intentionally concealed; `409` invalid state/version/idempotency conflict; `422` valid syntax but invalid catalog/business rule; `429` rate limit; `500` generic server error with a correlation ID. Never return another player's private message or gift contents in an error response.

### 9.8 Security and privacy requirements

- Derive sender identity from the authenticated server session/token. Never trust a client-submitted sender ID.
- Check recipient ownership and access on every read, open, claim, cancel, and history request.
- Reject recipient tampering and unauthorized changes to template, message, sender, recipient, inventory contents, and state.
- Protect against IDOR by testing random/sequential IDs and cross-account requests.
- Use per-user idempotency keys and unique database constraints to prevent duplicate sends/claims.
- Make send/open/claim transitions atomic and version-checked; handle concurrent requests deterministically.
- Rate-limit recipient search, send, passphrase attempts, and message creation. Add abuse reporting/block controls if social delivery is enabled.
- Validate text length and character policy. Render as text, not raw HTML. Add moderation only to the level required by the social product design.
- Do not expose private mailbox contents, gift messages, or recipient IDs in broadcast state, public logs, analytics payloads, or scene props.
- Keep notification events minimal (e.g., “new gift received”), and fetch details only through an authorized API.
- Store no raw passwords/passphrases in gift data. A mailbox passphrase, if retained, is an additional lock and must be hashed/managed as a secret; it is not account authentication.

### 9.9 MVP versus later versions

**MVP — release-worthy and secure:**

- One sender to one eligible player recipient.
- Existing four templates and existing wrap/ribbon/decoration choices.
- One short text note.
- Live preview and final confirmation.
- Durable recipient inbox with unread/read/opened/claimed state.
- Offline delivery; idempotent send/open/claim; privacy/authorization tests.
- Simple sent/received history.

**Version 2:**

- More templates and seasonal gift collections.
- Optional physical delivery point/animated courier, provided private contents remain server-controlled.
- Saved gift presets and richer postcard-like wrapping previews.
- NPC/event gift templates with explicit “From Evermore” attribution.

**Future / defer:**

- Multi-recipient group gifts, gift trading, public gift walls, complex friendship gates, paid currency, marketplace, timed expiration, elaborate crafting trees, and player-to-player world-object trading. These add moderation, economy, privacy, and duplication risks; they should not delay the MVP.

### 9.10 Functional, edge-case, and security tests

| Test ID | Scenario | Expected pass result |
|---|---|---|
| GFT-01 | Create a draft using each of the four visible templates. | All valid templates preview correctly and preserve the selected customization. |
| GFT-02 | Select each wrapping/ribbon/decor option and save. | Preview and persisted snapshot match exactly. |
| GFT-03 | Send to an eligible online recipient. | Exactly one gift is created and appears in recipient inbox. |
| GFT-04 | Send to an eligible offline recipient. | Gift remains durable and appears after the recipient reconnects. |
| GFT-05 | Double-click Send / replay same idempotency key. | One gift only; repeat returns the same result. |
| GFT-06 | Open and claim twice. | One state transition and one inventory item only. |
| GFT-07 | Refresh/disconnect during send/open/claim. | Client recovers authoritative server state; no loss or duplication. |
| GFT-08 | Sender attempts to read recipient-only inbox. | Denied with no private metadata/content leakage. |
| GFT-09 | Change gift ID/recipient ID/owner ID in client request. | Server rejects unauthorized request. |
| GFT-10 | Two concurrent claim requests. | One claim succeeds; the other receives idempotent result or conflict; no duplicate item. |
| GFT-11 | Recipient is blocked, unavailable, or invalid. | Clear validation result; no orphan gift. |
| GFT-12 | Message is empty, oversized, malformed, or includes markup. | Validation is predictable; text is safely rendered. |
| GFT-13 | Sender cancels before/after delivery cutoff. | Pre-cutoff cancellation follows defined rule; post-cutoff cancellation is rejected. |
| GFT-14 | Inventory capacity reached. | Gift remains safely claimable or the user gets a clear, recoverable choice; no lost gift. |
| GFT-15 | Attempt to change contents after Sent. | Server rejects immutable-field tampering. |

**MVP acceptance criteria:** one online and one offline end-to-end send/receive path; no duplicate gift after 50 repeated send attempts; no duplicate claim after 50 repeated claim attempts; all cross-account read/write tests denied; every state transition recorded; refresh/disconnect never loses a delivered gift; and the recipient can identify sender, gift, note, and status without opening another player's data.

## SECTION 10 — ARCHITECTURE AND CODEBASE REVIEW

### What can be said from the supplied material

The video shows a client with a world scene, UI modals/cards, interactive locations, camera settings, a map directory, and several activity-specific panels. It does not reveal the code structure, state ownership, physics/collision implementation, database, API contracts, authentication mechanism, WebSocket behavior, or persistence layer.

No directory names, functions, endpoints, database tables, or module boundaries are asserted in this report. The API and data structures in Section 9 are proposals, not descriptions of the existing codebase.

### Exact materials required for a real code audit

1. The current project archive or repository access, including the lockfile and package manifest.
2. A directory tree for client, server, shared types, assets, and tests.
3. Character controller, movement, camera, collision, navigation, scene/level, train/track, NPC/animation, and interaction modules.
4. UI component/state management for map, location cards, modals, wardrobe, Settings, gift creator, mailbox, and inventory.
5. API route definitions, authentication/session middleware, authorization helpers, validation schemas, and error-handling middleware.
6. Database schema/migrations and representative non-sensitive seed data for users, gifts, inbox, inventory, quests, and settings.
7. WebSocket event names/contracts and server-side authorization for each event.
8. Asset manifest, model/texture/audio inventory, file sizes, compression settings, and licensing record.
9. Automated test suite, build logs, browser console logs, server logs, and known issue list.
10. Runtime profiling captures for the hub, snow-heavy scene, train, and interiors at supported desktop resolutions.

### Review priorities once code is available

- Trace camera target/desired position/collision sweep and FPP/TPP switching.
- Inspect movement collider and environment collider layers separately from camera blockers.
- Inspect train path representation and station-trigger logic.
- Trace UI modal ownership, input focus, and duplicate contextual prompts.
- Identify the authority boundary for gifts, mail, inventory, and saved player settings.
- Confirm WebSocket events carry minimal notifications and do not bypass API authorization.
- Review resource cleanup for scene changes, snow particles, dynamic lights, audio, and asset loading.

## SECTION 11 — PRIORITIZED IMPLEMENTATION ROADMAP

The recommended order fixes player control and trust before adding more content. “Actual files” are intentionally marked unknown until the repository is supplied.

| Task ID / priority | Description | Why it matters | Files/modules | Dependencies | Complexity / risk | Definition of done and required tests |
|---|---|---|---|---|---|---|
| **CE-IMP-001 / P0** | Agree on the canonical camera/art-direction baseline (stylized perspective 3D with TPP/FPP, or isometric). | Prevents contradictory implementation and avoidable redesign. | Unknown — product/design spec. | Product owner decision. | S / Medium | One approved camera default, target resolutions, art/camera examples, and updated design brief. |
| **CE-IMP-002 / P0** | Fix camera collision and occlusion handling globally. | Recurring camera obstruction breaks basic playability. | Unknown — camera controller, collision layers, environment. | 001; camera test route. | M / High | Pass every route in TPP and FPP; no camera penetration/oscillation; inspect all evidence hotspots. |
| **CE-IMP-003 / P0** | Run controlled player collision/navigation tests and repair blockers. | Camera evidence does not settle avatar collision. | Unknown — character controller, colliders, nav. | 001; QA route. | M / High | No traversal through blockers, no stuck states, diagonal speed normalized, clear door/rail behavior. |
| **CE-IMP-004 / P0** | Verify private mail/gift authorization and durable persistence before enabling real users. | Private messages and gifts are trust-sensitive. | Unknown — auth, API, DB, WebSocket. | Account and data model availability. | L / High | IDOR/tampering/race/reconnect suite passes; ownership server-enforced; no duplicate send/claim. |
| **CE-IMP-005 / P1** | Rework prop and route clearance around tree, train, doors, awnings, signs, reindeer, and post-office lane. | Fixes camera and movement choke points without expanding the map. | Unknown — level data and asset transforms. | 002–003. | M / Medium | Route checklist clear; train envelope protected; no camera-critical foreground prop conflicts. |
| **CE-IMP-006 / P1** | Validate the full Alpine Express route and station lifecycle. | Train is a core landmark/transport promise but end-to-end behavior is not visible. | Unknown — train controller, track, stations. | 002–003, 005. | M–L / High | 20 full circuits with no jumps, collisions, missed stops, or boarding failures. |
| **CE-IMP-007 / P1** | Redesign map/navigation hierarchy and contextual prompts. | Repeated full-screen map use interrupts exploration. | Unknown — map/directory, HUD, interaction UI. | 001; destination data. | M / Medium | Compact waypoint mode works; full map is on-demand; no prompt overlap; three destinations reached without repeated modal opens. |
| **CE-IMP-008 / P1** | Separate player settings from world-authoring controls. | The current Settings surface mixes camera comfort and world atmosphere controls. | Unknown — Settings UI/config storage. | 001. | S–M / Low | Player preferences are clear, safe, persistent, and cannot unintentionally mutate shared world state. |
| **CE-IMP-009 / P2** | Complete secure player-to-player gift MVP by extending the existing Workshop UI. | The creator is visible, but the social delivery lifecycle is not. | Unknown — Workshop UI, gift API/data, inbox. | 004; template catalog. | L / High | End-to-end online/offline tests and all GFT tests pass. |
| **CE-IMP-010 / P2** | Audit NPC gesture/dialogue timing and add distinctive voice/audio direction. | Improves emotional attachment and clarity. | Unknown — NPC state, animation clips, audio. | Animation/voice assets. | M / Medium | Gesture target/timing test passes; dialogue never overlaps unexpectedly; subtitles present. |
| **CE-IMP-011 / P2** | Complete audio-bus controls and review music per area. | Existing track-selection interface is a strength; actual quality remains unverified. | Unknown — audio mixer, Settings, gramophone. | Licensed/original audio assets. | M / Medium | Music/SFX/Ambience/Voice independently controlled and persisted; full area mix reviewed. |
| **CE-IMP-012 / P2** | Verify postcard, snowman, wardrobe, cinema, and café persistence/feedback. | Many activities are present but saved outcomes are not established. | Unknown — activity modules and persistence. | Persistence design. | M / Medium | Each activity has loading/success/error/cancel states and survives a refresh if intended to persist. |
| **CE-IMP-013 / P3** | Performance profiling and targeted optimization. | No runtime performance evidence exists. | Unknown — render/asset/audio systems. | Reproducible build and target devices. | M–L / Medium | Frame-time/memory budgets met for 20-minute sessions in dense scenes and transitions. |
| **CE-IMP-014 / P3** | Final polish: onboarding, subtitles/accessibility, visual/audio finishing. | Raises quality after reliability is stable. | Unknown — onboarding, controls, accessibility. | P0–P2 complete. | M / Low–Medium | New-player onboarding and accessibility checklist complete; no new regressions. |

### Recommended implementation order

**Phase A — Stabilize:** 001 → 002 → 003 → 004. Freeze feature expansion while camera, collision, and private-data trust are unresolved.  
**Phase B — Clear the world and transport:** 005 → 006. Reposition/resize, then prove a train circuit.  
**Phase C — Reduce friction:** 007 → 008. Clarify map, interactions, and settings.  
**Phase D — Complete social activities:** 009 → 010 → 011 → 012. Extend the existing gift creator and polish present interactions.  
**Phase E — Release quality:** 013 → 014. Profile, accessibility, and final regression.

## SECTION 12 — FINAL QA AND RELEASE CHECKLIST

Every checkbox must be marked only after the test has actually been run. This audit did not execute these tests.

### Entry, world, and camera

- [ ] Globe loads from a clean session; miniature remains visible through glass; transition cannot trigger twice.
- [ ] Globe shake/rotation/snow response is stable and does not hide controls.
- [ ] Player can enter the square and identify the first interaction without opening the full map.
- [ ] TPP and FPP are both tested at every doorway, wall, tree, sign, awning, carriage, and large prop.
- [ ] No camera penetration persists longer than one frame; no abrupt snap/oscillation during collision recovery.
- [ ] Camera keeps the target/player readable at 1280×720, 1366×768, 1920×1080, and ultrawide aspect ratio.
- [ ] Browser zoom at 100%, 110%, and 125% does not clip the HUD or modal controls.

### Movement, collision, and level

- [ ] Forward/back/left/right/diagonal movement tested; diagonal speed does not exceed the intended maximum.
- [ ] Acceleration, deceleration, turning, stopping, jump/sprint (if supported), and narrow-passage movement pass.
- [ ] Player cannot pass through walls, doors, houses, trees, fences, bridges, rails, or train cars unless explicitly intended.
- [ ] No invisible collider blocks a clearly walkable route.
- [ ] Main square, café/Hearth, post office/workshop, station, pond, conservatory, and cinema routes pass in both camera modes.
- [ ] Interactive objects can be approached and exited without overlapping a different prompt or collider.
- [ ] Reindeer, antlers, signposts, lamps, benches, and decorative branches do not intrude into primary movement/camera corridors.

### Railway

- [ ] Timetable lists the correct stations and arrival behavior.
- [ ] Boarding/disembarking succeeds at every intended station.
- [ ] Full route completes 20 consecutive times with no carriage jump, derail-like motion, track-height discontinuity, or geometry intersection.
- [ ] Carriage orientation follows track tangent on every curve.
- [ ] Train and player collision behavior is intentional and repeatable.
- [ ] Trees/buildings do not obstruct the train's swept envelope or player's camera.

### UI and activities

- [ ] Map opens/closes reliably; full map is not forced during ordinary exploration.
- [ ] Compact waypoint guidance is clear for at least three destinations.
- [ ] Context prompt, top bar, quest notification, key hints, and modal never overlap.
- [ ] Every modal has visible close/back/cancel and a loading/error/success state where relevant.
- [ ] Café order success/failure, payment, repeat order, and held item behavior pass.
- [ ] Letter draft/send/private-inbox flow is tested with two accounts.
- [ ] Gift builder saves exact template/wrap/ribbon/decor/message selection.
- [ ] Gift send, offline receipt, open, claim, cancel cutoff, history, duplicate protection, and IDOR tests pass.
- [ ] Postcard and snowman creations persist or clearly state that they are temporary.
- [ ] Cinema load/play/pause/exit/error/subtitle behavior passes.
- [ ] Wardrobe changes preview, apply, save, and restore correctly after re-entry.

### NPC, audio, and accessibility

- [ ] Greeting, wave, handshake, hug, gift handoff, and goodbye are correctly oriented toward the target.
- [ ] Interrupt/restart NPC dialogue does not leave a frozen pose or stale bubble.
- [ ] NPC voices are distinct where intended and subtitles are synchronized/readable.
- [ ] Music, SFX, ambience, and voice sliders/mutes work independently.
- [ ] Music-off does not mute voices or SFX; settings persist after a restart.
- [ ] Audio assets are original or properly licensed.
- [ ] Key instructions are available visually; control hints can be hidden; font/contrast pass at supported resolutions.

### Security, persistence, and performance

- [ ] Server-side ownership checks deny cross-account access to private mail and gifts.
- [ ] Client-supplied user IDs cannot change sender/recipient ownership.
- [ ] Duplicate sends/claims and concurrent requests cannot duplicate items.
- [ ] Refresh, disconnect, rejoin, and repeated requests do not lose or duplicate durable state.
- [ ] WebSocket events reveal no private content and cannot mutate state without authorized server checks.
- [ ] 20-minute sessions show no unbounded memory growth, stale listeners, or orphaned scene objects.
- [ ] Frame-time, memory, load, and draw-call budgets are met on agreed target hardware.
- [ ] No critical console/server errors during the full QA route.

## SECTION 13 — OPEN QUESTIONS, UNKNOWNS, AND REQUIRED ASSETS

These questions materially affect the implementation; they are not prerequisites for fixing the confirmed camera defect.

| Question / unknown | Why it matters | Reasonable options / recommended default |
|---|---|---|
| Is the final camera/art direction isometric or perspective 3D with TPP/FPP? | The supplied blueprint and visible settings conflict. | Recommended from footage: stylized perspective 3D with TPP default and optional FPP; update the brief if approved. |
| Is the current private inbox protected by an authenticated account in addition to the passphrase? | Determines whether the inbox is safe to release. | Require authenticated account ownership; passphrase may be an extra lock only. |
| Are gifts meant to be player-to-player, NPC-to-player, or both? | Different ownership, UI, privacy, and moderation rules. | MVP player-to-player; keep NPC/event gifts as a distinct source type. |
| Does “Wrap & Hold Gift Box” produce an inventory item, a held world object, or a draft? | Determines delivery and duplication rules. | Make the result explicit in UI; server-authoritative inventory/transaction for persistent items. |
| Is the Wish & Wonder Gift Machine a currency purchase, a limited daily reward, or a free event dispenser? | The UI shows box sizes/availability but not the complete economy rules. | Avoid a complex economy in MVP; show cost and remaining availability unambiguously. |
| Does the train run continuously, on a schedule, or only when boarded? | Affects NPC, station, route, and player expectations. | Use the simplest model that can be shown reliably; disclose timetable semantics. |
| Are NPCs voice-acted, text-only, or mixed? | Affects audio scope, subtitles, and character differentiation. | Mixed text-first dialogue with optional distinct original/licensed voice cues. |
| Are time-of-day/weather settings local to the player or global to the shared world? | A player-facing control could mutate the shared environment. | Keep personal visual comfort local unless a world event explicitly grants global control. |
| Which assets are licensed/owned? | Cinema, music, voice, models, and textures carry release/IP risk. | Maintain an asset provenance register; use original or clearly licensed audio/media. |

### Required external inputs

- Current repository/project archive and a known-good build.
- Target device/browser list and supported resolutions.
- Character rigs, animation clips, and NPC voice/audio inventory (if any).
- Music/SFX/ambience source files and licenses.
- Train/track models and route data.
- Gift item models, wrapping variants, and icon inventory.
- UI fonts, localization strings, and accessibility requirements.
- Database/API/auth documentation and non-sensitive test accounts for two-account testing.
- Performance traces from the expected target device tier.

## SECTION 14 — READY-TO-IMPLEMENT HANDOFF

### Non-negotiable implementation rules

1. Start with an audit of the actual code and reproduce the camera failures before modifying systems.
2. Do not rewrite the engine, renderer, or whole world to solve a local camera/clearance problem.
3. Fix shared camera logic once, then add route-specific geometry changes only where evidence requires them.
4. Preserve the snow-globe entry, central tree, warm village art direction, café ordering, Hearth, gift customization, map directory, train identity, music selection, postcard, snowman, cinema, and wardrobe unless testing proves a specific feature harmful.
5. Do not add new locations, currencies, quests, multiplayer claims, or gift economy mechanics until the current movement, camera, and persistence paths are stable.
6. Never treat a UI form as proof that a backend transaction is implemented. Trace each send/save/claim to its authoritative server state.
7. Every change must have a reproducible test and a regression check for adjacent scenes.

### Staged implementation brief for the coding agent

**Phase 0 — Repository and behavior audit**

- Read the project structure, scripts, dependencies, and current build instructions.
- Run the current build without changing files; capture console/runtime errors and the current scene.
- Locate the camera controller, player controller, collision layers, scene transitions, railway controller, map/HUD components, and gift/mail paths using actual names from the repository.
- Reproduce the evidence hotspots listed in CE-CAM-001 before editing.
- Produce a short change plan referencing exact real files and functions. Do not invent file names.

**Phase 1 — Camera and player stability**

- Implement or repair camera collision sweeps and smooth recovery for both camera modes.
- Separate camera blockers from character collision masks.
- Verify door transitions and interior camera staging.
- Run movement/collision routes around the square, café, Hearth, post office, station, train, conservatory/reindeer, pond, and cinema.
- Deliver screenshots/video of each passing route and a regression list.

**Phase 2 — Level clearance and train validation**

- Reposition/scale only the props causing the verified choke points.
- Maintain a safe train swept envelope and pedestrian crossings.
- Test the full railway route and station interactions; inspect spline use only if the actual track implementation warrants it.
- Do not enlarge the map unless the measured clearance problem cannot be solved locally.

**Phase 3 — UX hierarchy**

- Preserve the parchment map style but add compact waypoint navigation.
- Unify contextual prompts, modal focus, cancel/back, loading/error/success states, and key hints.
- Separate player comfort settings from world-authoring controls and confirm which atmosphere controls are local versus global.

**Phase 4 — Gift and private-mail completion**

- Reuse the four existing gift templates and customization choices.
- Add recipient selection, preview, confirm, secure server send, recipient inbox, open, claim, history, offline delivery, cancellation cutoff, idempotency, and security tests.
- Treat the Post Office letter flow separately from gift delivery.
- Do not expose private gift/mail content through scene broadcasts or client-owned IDs.

**Phase 5 — NPC, audio, activity, and performance polish**

- Validate gestures and dialogue state transitions; differentiate characters where the content supports it.
- Listen to the actual soundtrack and balance Music/SFX/Ambience/Voice separately.
- Verify that postcard, snowman, wardrobe, café, and cinema outcomes persist as designed.
- Profile dense scenes and longer sessions; optimize only measured hotspots.

**Phase 6 — Release gate**

- Run the complete checklist in Section 12 on the approved device/resolution matrix.
- Attach test evidence for camera, movement, rail, gift/privacy, persistence, audio, and performance.
- Do not mark the game READY until all P0 checks pass and all remaining Major issues have an explicit accepted disposition.

### Features not to add without explicit justification

- More map area or extra stations before existing route clearance is validated.
- A new economy, paid gift tiers, trading, group gifts, or expiring gifts before the secure MVP works.
- Public display of private letters/gift messages.
- More simultaneous HUD panels, prompts, quest markers, or decorative signage.
- New high-cost particles, dynamic lights, shadows, or physics props without profiling.
- A full engine/architecture rewrite without evidence that targeted changes are inadequate.

### Final handoff verdict

The current build has enough identity and activity breadth to justify a focused finishing phase. The next step is not to add another feature. It is to make the player camera trustworthy, ensure routes and the railway are physically and visually clear, reduce navigation friction, and prove that private gifts/mail are secure and durable. Once those foundations are tested, the existing content can be polished into a coherent, memorable Christmas experience.

---

**Evidence note:** All observations in this report derive from the uploaded gameplay video and the supplied audit brief. Technical causes, API routes, data entities, and acceptance thresholds labeled “proposed” are implementation recommendations, not claims about the existing code. The report does not certify unseen source code, actual runtime performance, or private-data security.
