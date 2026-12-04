# Spec Coverage Review

## Findings for the architect

* src/fclassReleasable.js:72-72 8ed8527 unspecified — A repeated executor resolve call is ignored after its first call; no current Pledge statement specifies repeated executor callback behavior.
* src/fclassReleasable.js:84-84 8ed8527 unspecified — A repeated executor reject call is ignored after its first call; no current Pledge statement specifies repeated executor callback behavior.
* src/fclassReleasable.js:323-325 4bcce57 unspecified — Aggregate combinators forward progress reports to progress-capable members; Pact-style progress reporting is outside the current Pledge specifications.
* src/fclassReleasable.js:366-366 3f2bbab unspecified — Derived pledges forward progress only when the wrapped promise and executor expose progress APIs; this Pact integration behavior is not specified by Pledge.
