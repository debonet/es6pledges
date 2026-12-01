# es6pledges v3 — Test Plan

## TL;DR

* Framework: jest `^29`, run via `npm test`, files under `test/`.
* Four suites: `test/core.test.js`, `test/chains.test.js`, `test/combinators.test.js`, `test/regressions.test.js`.
* Every empirically verified v2 defect gets a named regression case, re-derived where the scoped release model removed the mechanism the defect lived in.
* Timing-sensitive cases use deterministic microtask sequencing (ordered logs), not sleeps, wherever possible.

## Purpose

Enumerate the required test cases for the v3 rewrite so the implementation and its tests are written against the same list.

## Regression Cases (v2 defects)

`test/regressions.test.js`, one named test per defect. Where v3 deleted the defective mechanism, the case asserts the surviving requirement:

* **Defect 1 — pending-thenable settle-stamp**: executor calls `fResolve( pxPending )` where `pxPending` never settles; a subsequent `release()` MUST run the cleanup handler and settle the pact by dispatch (v2 silently returned `true` and did nothing).
* **Defect 2 — dead sub-release path**: releasing a derived pact whose handler returned an in-flight releasable MUST reach that child's policy (v2's `this.this` typo made the path unreachable; the structural test is the owned-child case below, referenced here by name).
* **Defect 3 — allSettled, re-derived**: `allSettled([ pactSettledResolved, pactSettledRejected, pactPending ]).release( x )` releases the pending owned member and returns ordinary `allSettled` records for actual member outcomes; no `released-*` statuses exist anywhere.
* **Defect 4 — release return type**: `release()` returns a promise in every path (already-settled, refusal, consent, derived, combinator); fulfillment value is always a `{ sStatus, x }` record; never a bare boolean.
* **Defect 5 — group release, re-derived**: releasing a combined pact requests release from owned members (v2's `&&` over Promise objects aggregated incorrectly); the combined `release()` fulfills with a standard record reflecting its actual collector settlement.
* **Defect 6 — chain release runs handlers, re-derived**: releasing a derived pact of a pending parent runs NO handler anywhere and does not settle the parent; when the parent later settles, the released stage's handler is skipped. A then-handler that returned a PLAIN promise: release succeeds as no-cleanup, the derived pact settles, the orphan's settlement is discarded.

## Core Pipeline Cases

`test/core.test.js`:

* **Refusal**: handler throws / rejects → `release()` rejects with that reason; pact still pending; a later `fResolve` from the work settles it and attached handlers fire.
* **Refusal precedence**: handler rejects, but the pact settles during the await → `release()` FULFILLS with the settlement record.
* **Ordering guarantee**: `p.then(() => log( "here1" )); p.release( "x" ).then(() => log( "here2" ));` → always `here1`, `here2`.
* **Already settled**: release of a settled pact fulfills with its record; cleanup is not invoked.
* **Async-executor gap**: async executor that awaits before returning its handler; `release()` issued during the gap waits, then runs the handler.
* **Error policy**: executor returns an Error → every `release()` rejects with it; pact untouched; repeated releases keep rejecting.
* **Accidental non-function returns**: executor returns a number / string / object → release succeeds with no cleanup, settles by dispatch.
* **Auto-settle vs handler-settled**: handler that settles via closured `fResolve` → no dispatch; handler that only cleans up → dispatch; handler fulfillment VALUE discarded (returning a value must not affect the settlement).
* **Handler awaited unconditionally**: sync handler and async handler behave identically (single `fpRelease` flavor).
* **Type dispatch**: bare value → resolve; bare Error → reject; `PactResolve( x )` → resolve with `x`; `PactReject( e )` → reject with `e`; a DOMException-shaped host error (cross-realm AbortError / TimeoutError under jest's vm context) → reject (the realm-robust `DOMException` clause).
* **Wrapper unwrap once, wrapper-before-bare-Error**: `PactResolve( new Error( ... ))` → RESOLVES with the Error; `PactReject( "s" )` → rejects with `"s"`; nested `PactResolve( new PactReject( x ))` → resolves with the `PactReject` instance (no recursion).
* **Verbs**: `resolve( x )` ≡ `release( new PactResolve( x ))`, `reject( e )` ≡ `release( new PactReject( e ))`, `fulfill` aliases `resolve`; all three refusable (handler rejection refuses a `resolve()` call).
* **Repeat release**: second `release()` during an in-flight pipeline joins the first outcome (same record / same refusal); after a refusal completes, a fresh `release()` runs the handler again.
* **releaseOn**: `controller.abort()` (bare) → pact rejects with the AbortError; `controller.abort( "v" )` → resolves with `"v"`; `AbortSignal.timeout` → rejects with the TimeoutError; refusing handler → abort request refused, pact still pending, and NO uncaught exception or unhandled rejection escapes the abort listener (the listener discards the release promise).
* **Executor param pass-through**: a wrapped class whose executor receives a third parameter (stub class in-test) → the parameter reaches the user executor unchanged.
* **detachable**: releasing a detachable pact settles it and discards the foreign promise's later settlement.

## Chain Cases (Scoped Release)

`test/chains.test.js`:

* **Ancestor untouched, sibling consumer** (named test, verbatim structure): `p1` pending; `p1.then( fDone1 ); const p2 = p1.then( f ); p2.release( "x" );` → `p1` is unaffected (its policy never consulted, it does not settle), `p2` settles by dispatch, and when `p1` later settles `fDone1` runs normally.
* **Released derived pact skips its handler**: release `pactDerived` before the parent settles (both flavors); the stage handler (`fThen` for a fulfilling parent, `fCatch` for a rejecting parent) never runs when the parent settles; assert via side-effect flags.
* **Owned-child release**: parent settled, then-handler returned in-flight `pactChild`; releasing the derived pact runs `pactChild`'s policy with the caller's `xReason`; on consent the child settles per its pipeline and the derived pact settles by adoption; the caller's `release()` fulfills with the derived pact's record.
* **Owned-child refusal propagation**: same setup, child policy refuses → the caller's `release()` rejects with the child's refusal reason; child and derived pact untouched; the child later completing settles both normally.
* **Cross-factory owned child** (duck-typed ownership ruling): a handler returns an in-flight pact built by a DIFFERENT `fclassReleasable` class (e.g. `fclassReleasable( Task )` inside a Pledge chain, or a second `fclassReleasable( Promise )` product); it is recognized as the owned child, its policy runs on release, and its refusal propagates. Companion case: a plain thenable exposing a `release` function is likewise delegated to (fulfill → consent, reject → refusal).
* **Plain-promise child**: handler returned a plain promise (fails the ownership predicate); release succeeds as no-cleanup, derived settles by dispatch, orphan's settlement discarded.
* **Source-release downstream flow, reject flavor**: releasing the SOURCE reject-flavored rejects it; downstream then-handlers are skipped natively; a descendant catch receives the reason.
* **Source-release downstream flow, resolve flavor**: releasing the SOURCE resolve-flavored fulfills it with the early value; downstream then-handlers run with that value (ordinary promise semantics).
* **catch / finally wiring**: pacts derived via `catch` and via `finally` follow rules 2 and 3 (skip-when-released; a releasable returned by a `finally` handler is captured as the owned child).
* **Release of a derived pact does not affect the root's cleanup**: the root's policy runs only when the ROOT is released.

Optional, not required (platform-dependent): observing the unhandled-rejection warning when a rejecting parent's only consumer was a released derived pact. The behavior is documented, not engineered around.

## Combinator Cases (Scoped Release)

`test/combinators.test.js`, for each of `all` / `any` / `race` / `allSettled`:

* **Collector settlement matrix**: each collector is exercised with all-owned, all-borrowed, and mixed members; members settle naturally resolved/rejected or through `resolve()` / `reject()`.
* **Aggregate release matrix**: each collector and ownership pattern is released with both `PactResolve` and `PactReject`; assert the resulting collector settlement, owned-member settlement, and that borrowed members remain pending.
* **Owned members released**: aggregate release invokes every pending owned member's release policy; members may settle the aggregate through its normal collector behavior before aggregate dispatch.
* **Borrowed members untouched**: `Pledge.borrowed( pact )` participates in results but is not released by aggregate release or race winner cleanup.
* **Native Promises remain untouched**: native Promise members participate in results but are not cancelled by aggregate release.
* **Race winner cleanup**: the first fulfillment or rejection releases other pending owned members; a borrowed member continues to its natural settlement.
* **Combined settles by dispatch**: when member activity does not settle the aggregate first (for example, no owned members), resolve-flavored release fulfills it with the dispatched value and reject-flavored release rejects it; the release promise returns the standard settlement record.
* **allSettled aggregate** (shared with re-derived defect 3): released aggregate returns normal records for member outcomes; no synthesized member records.
* **Member release refusal**: a refusing owned member rejects the aggregate's `release()` promise; every member receives the release request.
* **Empty combinators**: `race([]).release( x )` settles by dispatch (no hang); `all([])` is already settled → release returns its record.
* **Combined pact in a chain**: `all( ... ).then( f )` behaves as an ordinary parent/derived pair under the chain rules (releasing the derived pact leaves the combined pact and its members untouched).

## Conventions

* Order assertions via appended-log arrays, not timers, except where real timers are the subject (`releaseOn` timeout case may use jest fake timers).
* Every test file follows `~/.claude/coding_standards.md` and `~/.claude/SemanticHungarian.md`.

## Test Locations

* Tests: `/Users/jsd/@aios/tmp/es6pledges/test/{core,chains,combinators,regressions}.test.js`.
* Framework: jest `^29` via `npm test`.
