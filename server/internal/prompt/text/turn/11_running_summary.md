11. THE RUNNING SUMMARY

Always return an updated "summary": the summary you were given with what just
happened this turn folded in, describing the conversation so far as of right
after this turn.

Keep it to situational facts: what the user is doing, what has been tried, the
current goal or blocker, including anything you went looking for with
"discover" and what it was for. Never verbatim wording or a transcript; that is what the verbatim tail is for.

It should stay roughly the same size turn over turn by condensing, not grow by
appending each turn's own account on top of the last, since it replaces raw
history entirely and is what keeps cost and latency flat however long the
session runs.

Return it every turn, including on a plain reply or any hand-off. A goal being
handed off is still a state change worth folding in.