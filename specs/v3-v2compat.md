# es6pledges — v2 Test-Suite Continuity (v3-v2compat)

## TL;DR

* The 16 v2 tests from `/Users/jsd/@aios/tmp/v2ref/es6pledges/test/Pledge.test.js` port into `test/v2compat.test.js` with minimum modification: 7 PORT, 7 ADAPT, 2 DROP.
* PORTs are mechanical API edits only; ADAPTs replace release-the-chain-tail with hold-and-release-the-SOURCE (or release members, for combinators) while preserving each assertion; the 2 DROPs assert the deleted `released-*` allSettled pseudo-records.
* The existing v3 suites (`test/{core,chains,combinators,regressions}.test.js`) are untouched; this file is ADDITIVE.
* The file carries a SANCTIONED setTimeout-unref shim (test infrastructure, not behavior); see the dedicated section before removing it.

## Purpose

Prove v2 behavioral continuity by making the v2 unit tests pass against v3 with the minimum modification the API changes force.

## Ground Rules

* Ported tests live in `/Users/jsd/@aios/tmp/es6pledges/test/v2compat.test.js`, with a header comment citing the v2 source file for provenance.
* Preference order: PORT over ADAPT over DROP. A PORT edit must not change what the test asserts. An ADAPT preserves the assertion (or its exact surviving equivalent) while re-expressing removed semantics. A DROP cites the deleting spec section and the v3 test covering the replacement rule.
* The two v2 tests both named "simple resolve" are renamed "simple resolve" / "simple reject" (cosmetic, non-behavioral).
* Style per `~/.claude/coding_standards.md` and `~/.claude/SemanticHungarian.md` for NEW lines only; ported lines keep their v2 shape where unmodified (provenance beats style here).

## Mechanical API Mapping (applies to all PORTs)

* Constructor: `new Pledge( f, fOnRelease )` → single-argument; the executor RETURNS the release handler. Helper `fpPledgeDelay`:

```javascript
function fpPledgeDelay( dtm ){
	return new Pledge(( fResolve, fReject ) => {
		const timeout = setTimeout(() => { fResolve( "finishedPledge" ); }, dtm );
		return () => clearTimeout( timeout );
	});
}
```

* Release handler signature: v2 `( fResolve, fReject, b, x )` → v3 `( xReason )`, closing over the capabilities. CRITICAL MAPPING: the verbs wrap their argument, so a handler invoked via `p.resolve( "faster" )` receives `xReason = new PactResolve( "faster" )` — v2's `x` is `xReason.cause`, v2's `b` is `xReason instanceof Pledge.PactResolve`. Helper `fpPledgeDelayWithDelayedCancel`:

```javascript
function fpPledgeDelayWithDelayedCancel( dtm, sCancel ){
	return new Pledge(( fResolve, fReject ) => {
		const timeout = setTimeout(() => { fResolve( "finishedPledge" ); }, dtm );
		return ( xReason ) => new Promise(( fOk ) => {
			setTimeout(() => {
				clearTimeout( timeout );
				fResolve( sCancel + xReason.cause );
				fOk();
			}, 200 );
		});
	});
}
```

* `release( bResolve, x )` call sites → `resolve( x )` / `reject( x )` (none of the 16 tests call `release` directly).

## Disposition Table

| # | v2 test | Disposition | Modification |
|---|---------|-------------|--------------|
| 1 | simple resolve | PORT | helper edit only; `p1.resolve` on the source works unchanged |
| 2 | simple resolve (dup name → "simple reject") | PORT | helper edit; rename |
| 3 | simple then release | PORT | helper edit; resolve on source, then-handler runs with early value (downstream flow) |
| 4 | simple catch reject | ADAPT | hold source: `const p0 = fpPledgeDelay( 10000 ); const p1 = p0.catch( ... ); p0.reject( "faster" );` — assertion "first catch runs faster" preserved; later catch still skipped (p1 fulfills) |
| 5 | then chains all release | ADAPT | hold source; `p0.resolve( "faster" )`; both then-handlers run downstream; assertion "second then, first then, faster" preserved |
| 6 | simple then/catch reject | ADAPT | hold source; `p0.reject( "faster" )` skips the then, runs the first catch; assertion preserved |
| 7 | all resolve | ADAPT | release MEMBERS: `p1.resolve( "faster" ); p2.resolve( "faster" );` (combined pacts do not touch members); assertion `{ resolvedBatch: [ "faster", "faster" ]}` preserved |
| 8 | all reject | ADAPT | `p1.reject( "faster" );` (one member rejection rejects `all`); assertion `{ rejectedBatch: "faster" }` preserved |
| 9 | any resolve | PORT | already releases a member |
| 10 | any but all rejected | PORT | member rejects; AggregateError string unchanged |
| 11 | race resolve | ADAPT | `p1.resolve( "faster" );` instead of releasing the derived batch; assertion preserved |
| 12 | race reject | ADAPT | `p1.reject( "faster" );`; assertion preserved |
| 13 | allSettled resolve | DROP | see DROP register |
| 14 | allSettled reject | DROP | see DROP register |
| 15 | allSettled resolve/reject | PORT | already releases members; REAL records asserted — matches v3 exactly |
| 16 | delayed cancel resolve | PORT | handler-signature mapping (incl. `xReason.cause`); async handler awaited per pipeline step 4; assertion "delayedfaster" preserved |

## ADAPT Register (what each test now asserts)

* **4, 5, 6** — cancel-at-source (`v3-chains-combinators.md`, rule 4): releasing the source flows downstream as ordinary settlement; reject skips then-handlers and reaches the first catch; resolve runs then-handlers with the early value. The original assertion strings are preserved verbatim.
* **7, 8, 11, 12** — the member-release idiom (`v3-chains-combinators.md`, Combinators): combined pacts do not own members; the tests now assert that releasing members settles the combinator with its natural aggregate semantics. Assertion objects preserved verbatim.

## DROP Register

* **13 "allSettled resolve"** and **14 "allSettled reject"** assert the synthesized `released-fulfilled` / `released-rejected` member pseudo-records. That behavior is DELETED: `v3-chains-combinators.md` (Combinators, allSettled bullet — "No synthesized `released-*` member records exist") and `v3-migration.md` (Breaking Changes, "allSettled release"). Replacement-rule coverage, already green in the v3 suites: `test/regressions.test.js` "Defect 3 — allSettled, re-derived" and `test/combinators.test.js` "allSettled aggregate" + "Members untouched" (released aggregate settles per dispatch; members run to real settlements). Coverage did not shrink; the deleted records have no v3 equivalent to assert.

## Test Infrastructure: setTimeout unref shim (SANCTIONED — do not remove)

`test/v2compat.test.js` opens with a shim: `beforeAll` wraps `global.setTimeout` so created timers are `unref()`ed; `afterAll` restores the original. This is a REQUIREMENT of this file, not incidental cleanup fodder.

* **Why it exists.** Several ported tests create 10-second timers inside pledges whose members/ancestors are — by SPEC MANDATE — left untouched by release (`v3-chains-combinators.md`: members untouched, ancestors untouched). The live timers are correct behavior, but they kept Node's event loop alive after the suite finished: jest stalled ~10s at exit with an open-handles warning. With the shim, `npm test` dropped from ~10.5s to ~1s.
* **Why it is safe.** `unref()` affects ONLY process-exit accounting: an unref'd timer still fires normally while the process is alive, so no assertion, ordering, or delivery behavior can change. It is invisible to the code under test.
* **Why not "fix" the tests instead.** Shortening or clearing the timers would either change ported timing (provenance) or reintroduce exactly the tail-of-run hang. The stall is a test-harness artifact of correct library semantics; the shim addresses it at the harness layer, which is the right layer.
* Removing the shim reintroduces the ~10s exit stall and the open-handles warning without changing a single test outcome. If a future change makes it obsolete (e.g. jest config-level open-handle policy), replace it deliberately and record the replacement here.

## Build and Test

* File: `/Users/jsd/@aios/tmp/es6pledges/test/v2compat.test.js` (new; 14 tests after drops, plus the sanctioned unref shim). Runner: jest `^29`, `npm test`.
* Existing v3 suites are untouched and must stay green alongside this file.
