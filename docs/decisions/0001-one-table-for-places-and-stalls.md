# 1. One table for places and festival stalls

**Context.** A day out can go from a café to three festival stalls to a pub. Stalls differ from places: they exist for a few days, keep their festival's hours and belong to a vendor who turns up elsewhere next month.

**Decision.** Both are rows in `spots`, told apart by `kind`. A stall also points to its event and its vendor. There is no separate festival feature: search, the map, trails, claims and the planner all work on spots.

**Consequences.**

- A trail is just a list of spots, so mixing needs no special case anywhere.
- One date rule does the rest. Stalls appear in search and plans only on days their event runs, and stay visible in old trails.
- Check constraints keep the two kinds honest. A stall must have an event, and a place cannot have one.
- The same vendor at two festivals is two spots. Ratings are per visit to a stall, and the vendor row links them ("Also seen at").
