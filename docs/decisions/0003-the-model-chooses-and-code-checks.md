# 3. The model chooses, code checks

**Context.** Language models are good at "somewhere quiet, then something spicy". They are unreliable at walking times, opening hours and budgets, and they invent places.

**Decision.** Claude never searches and never does the arithmetic that matters.

1. SQL and a plain ranking make a shortlist of at most 40 real, open places.
2. A beam search without a model looks for any plan that works. If there is none, the visitor gets concrete changes that would help, and no money is spent.
3. Claude picks from the shortlist by reference number, in a fixed JSON shape, and writes the reasons.
4. The same code that checks every plan recomputes walks, hours and spending. A plan that breaks a rule goes back to Claude once, with the exact reasons.
5. If that fails too, the beam search's plan is shown and labelled as such.

**Consequences.**

- An invented place or a closed kitchen cannot reach the page, whichever model is used.
- The basic planner is also the free mode, the fallback and the baseline of the [evaluation](../../eval/RESULTS.md).
- The shortlist limits quality: Claude cannot pick what the search did not find. The evaluation reports that separately.
- Places without published hours use typical hours for their kind, and the plan says so.
