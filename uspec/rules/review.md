# Review protocol

The author agent and the independent advisor work in rounds.

1. The author agent produces a draft and calls the helper `advisor` command to count the round (the cap is 3).
2. The `uspec-advisor` agent receives only the artifact path, the rules for its type and the source artifact. It returns
   numbered remarks with a severity (`blocker`, `major`, `minor`) and never edits anything.
3. The author fixes every remark it agrees with, and reports remarks it rejects with a reason.
4. After the third round, stop looping: show the human the unresolved remarks and let them decide.
5. After the advisor, hand the draft to the human for review. Apply the human's remarks, then repeat from step 1 only
   if the human asks for another independent review.

The human is the final reviewer. The advisor lowers the human's load; it does not replace it.
