# Grilling protocol
Interview the user relentlessly until you reach a shared understanding.

Map the artifact as a **design tree**: every decision you made while writing it, branches into the decisions that hang off it.

> The user cannot scroll long output, so use the "ask user questions" tool up to 4 questions per round, each with your recommended answer. When the frontier is wider than 4, split it into consecutive rounds.

Work the tree in **rounds**. The **frontier** is every decision whose prerequisites are already settled: the questions you can ask now without guessing at answers you have not heard yet. Ask the whole frontier in one round.
A question whose answer depends on another question still open in this round belongs to a later round, not this one.

Finding **facts** is your job, never the user's. The**decisions** are the user's: put each to them and wait for the answers before the next round.

Each round of answers reshapes the tree: settled decisions push the frontier outward. Apply every answer that changes the artifact immediately, then recompute the frontier and ask the next round.

The session is done when the frontier is empty: every branch of the design tree visited, nothing left silently assumed. Do not act on it until the user confirms you have reached a shared understanding.