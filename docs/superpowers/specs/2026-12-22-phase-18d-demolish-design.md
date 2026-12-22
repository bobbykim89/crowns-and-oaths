# Phase 18d: Demolishing buildings (short design)

Agreed with the developer on 2026-12-22. This is one more play-test revision, a fourth PR after the
[Phase 18 spec](2026-12-21-phase-18-playtest-revisions-design.md)'s three. Doc 05 has long listed demolishing as
"waits for later phases".

## Intent

The developer runs out of building slots, or conquers a province whose buildings the AI chose, and wants to
replace them. Today a building, once finished, stays for good unless an event destroys it.

## Decided

- **Free and instant** (the developer). Demolishing costs nothing and refunds nothing, and the building is gone
  the moment it is ordered.
- **Workers move to other jobs of the same kind in the province** (the developer). The other jobs must need the
  same education: low-wage, middle or elite.
  - For each job kind, the demolished building's workers fill the open jobs of that kind in the province's other
    buildings, oldest building first.
  - Only buildings that work where they stand count (a palace outside the capital doesn't hire).
  - Slaves stay slaves. They take open low-wage jobs first, as hiring does.
  - Everyone left over becomes a serf. Leftover slaves stay slaves, without work.
- **A player command**, `demolish`, naming a province and which building in it (by its place in the province's
  list, since some buildings may stand more than once).
  - It is checked and applied at once, even while paused.
  - It is refused, with a reason, when the province isn't the player's, is in revolt or occupied (the same
    rules as building), or has no building there.
- **The slot frees at once.** The player can start a new building the same moment.
- **Its effects end at once,** as when an event destroys the building.
- **Interface:**
  - A small Demolish button beside each finished building in the province panel's buildings list, only in
    the player's own province.
  - It opens a confirm pop-up that holds the clock while open, as cancelling an integration does.
  - The pop-up names the building and says where its people go, for example "1,500 move to other middle jobs,
    500 become serfs".
  - A refused demolish shows the reason, as a refused build does.
- **Docs:**
  - A Demolishing section in the `buildings` wiki article, linking `social-classes`.
  - Doc 05 gets "As built in Phase 18d" and drops "demolishing waits for later phases".
  - The roadmap's Phase 18 row gains "18d demolishing buildings".

## Calls I made (the developer approved the design with them)

- **Every finished building can be demolished, the palace included;** the confirm pop-up guards against
  mistakes.
- **Not in this phase:**
  - cancelling a building under construction;
  - the AI demolishing anything (AI countries keep what they build).

## Approaches

There was one sensible way.

- **Releasing the workers to serfs and leaving monthly hiring to take them back** was set aside. It costs a
  middle or elite worker months to find work again (hiring takes 10% or 5% of jobs a month), and the developer
  asked for the move to happen at once.
- **Moving them to the next building the player builds** was also set aside: that building may take months,
  and may need a different kind of worker.

## Anti-goals

- People lost or made up: free people, slaves and every staff count must add up before and after, as the
  class helpers in `src/sim/classes.ts` keep them.
- A demolish that costs or refunds gold or goods, or that waits for the next day or the 1st.
- The AI starting to demolish.

## Completion criteria

- Demolishing a building in the player's province removes it and moves its workers as above.
  - A sim test with two buildings sharing a job kind checks the counts, and the slaves.
  - A test checks the refusals.
- The province panel shows the button, the confirm pop-up shows the numbers, and confirming removes the
  building. Unit tests cover both.
- An e2e test demolishes a building in the real game.
- Every visible string goes through a localization key, and the wiki article passes the base-pack link check.
- The full ready check (`format:check`, `lint`, `typecheck`, `test`, `build`, `build:e2e`, `test:e2e`) and
  `pnpm test:soak` pass.

## Left to the builder

- The command's name and shape, the button's look, and how the pop-up words its numbers (through localization).
- Whether the transfer reuses or extends `removeBuilding` in `src/sim/classes.ts`.
