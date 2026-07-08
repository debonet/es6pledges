# es6pledges v3 — Migration from v2

## TL;DR

* v3 is breaking: version `3.0.0`.
* CHAIN-WIDE RELEASE IS REMOVED. Releasing a derived pledge no longer touches its ancestors or the rest of the chain — release is scoped to the pledge it is called on (plus a handler-returned child). Cancel a pipeline at its SOURCE.
* The second constructor argument (v2's release function) is REMOVED; the release policy is the executor's return value.
* The `bResolve` boolean flag on `release()` is REMOVED; direction comes from type dispatch on the reason.
* Veto-by-truthy-return is REMOVED; refusal is the handler rejecting or throwing.
* `release()`'s return contract changed: always a promise, fulfilling with a settlement record or rejecting on refusal — never `true` / `Promise<boolean>`.

## Purpose

Enumerate every v2 → v3 breaking change so the README rewrite and downstream consumers (es6pacts) have a single authoritative list.

## Headline: chain-wide release is gone

v2's documented behavior — "when a chain of pledges is released, ALL of the .then() clauses in the chain also get released" — is REMOVED, along with the machinery behind it. In v3, `release()` affects only the pact it is called on, and at most one owned child (an in-flight pact returned by that stage's own handler). Ancestors may have other consumers; a derived pact does not own them and cannot settle or affect them. Full semantics: `specs/v3-chains-combinators.md`.

The replacement idiom — cancel at the SOURCE:

```javascript
// v2: hold the end of the chain, release it, everything unwinds
const pledge = fpledgeFetch( sUrl ).then( fParse ).then( fRender );
pledge.reject( "navigated away" );

// v3: hold the SOURCE; cancellation flows DOWNSTREAM as ordinary settlement
const pledgeSource = fpledgeFetch( sUrl );
const pledgeDone = pledgeSource.then( fParse ).then( fRender );
pledgeSource.reject( "navigated away" );
```

A reject-flavored release of the source rejects it; the rejection skips downstream then-handlers natively and reaches every descendant. A resolve-flavored release runs downstream handlers with the early value — ordinary promise semantics. Releasing a DERIVED pledge now settles only that pledge and deterministically skips its own stage handler; it never propagates upstream.

Combinators follow the same principle: releasing a combined pledge settles the aggregate only; members are caller-supplied and are never touched. To stop members you hold: `vp.forEach( p => p.release( x ));`.

## Breaking Changes

* **Constructor**: `new Pledge( fxExecutor, fOnRelease )` → `new Pledge( fxExecutor )`. Port by moving the cleanup into the executor's return value:

```javascript
// v2
new Pledge(
	( fResolve ) => { timeout = setTimeout( fResolve, dtm ); },
	() => clearTimeout( timeout )
);

// v3
new Pledge(( fResolve ) => {
	const timeout = setTimeout( fResolve, dtm );
	return () => clearTimeout( timeout );
});
```

* **Chain release**: removed entirely; see the headline section above. v2's "subtle point" (releasing a chain resolves the parent and runs every then-handler) has no v3 equivalent.
* **Release handler signature**: v2's `( fResolve, fReject, bResolve, xStatus, ...vx )` → v3's `( xReason )` only. The handler closes over `fResolve` / `fReject` / `fReport` and executor locals.
* **`release()` arguments**: `release( bResolve, xStatus, ...vx )` → `release( xReason )`. Direction is type-dispatched (see core spec); use `PactResolve` / `PactReject` wrappers to force direction. Extra variadic release arguments are removed.
* **Veto**: v2 cancelled the release when the handler returned truthy without settling. v3 refuses by rejecting/throwing from the handler; a fulfilled handler always consents; the fulfillment value is discarded.
* **`release()` return**: v2 returned `true`, a `Promise`, or `Promise<boolean>` inconsistently (defect 4) while the README claimed boolean. v3 always returns a promise per the core spec's release contract (settlement record on success, rejection on refusal).
* **Combinator release**: v2 released every member (with broken boolean aggregation, defect 5). v3 releases the combined pledge only; no member is touched.
* **`allSettled` release**: v2 synthesized `released-fulfilled` / `released-rejected` pseudo-records and misreported already-settled members (defect 3). v3 settles the aggregate per dispatch; members run to their real settlements; no pseudo-records exist.
* **`race`**: v2 appended a hidden extra member; v3 does not.
* **New API**: `releaseOn( signal )`, `PactResolve`, `PactReject` (statics on the class and via the `"./wrappers"` export).
* **Kept**: `resolve` / `reject` / `fulfill` verbs (now sugar over `release()` with wrappers, refusable), `detachable( p )`, the instance-vs-static `resolve` / `reject` collision documentation.

## README Rewrite Requirements

The fixer implementing v3 rewrites `README.md` to describe only the v3 API:

* Every example uses the single-argument constructor with an executor-returned policy.
* The PRIMARY example is the shared cross-library example below, exactly as specified.
* State the cancel-at-source idiom LOUDLY, with the paired v2/v3 example above; make explicit that releasing a derived pledge affects only that pledge and skips its own handler.
* Document: policy forms (function / Error / other), the release pipeline, type dispatch with the wrapper-before-bare-Error ordering, the release contract and ordering guarantee, verbs as refusable sugar, `releaseOn`, the async-executor acquire-and-return caution, the robot-arm principle (all worded per `specs/v3-core.md`), and the ownership principle for chains and combinators (per `specs/v3-chains-combinators.md`), including the unhandled-rejection edge note.
* Remove the v2 "subtle point" section (its behavior no longer exists).
* Include a migration section condensing this document.
* Markdown style: `*` lists, no hyperbole, BLUF.

### Primary example (shared across the three libraries)

The three READMEs (es6pledges, es6tasks, es6pacts) share ONE running primary example — the interval delay function — so the composition is visible by inspection. The es6pacts form is the superset; each parent library's form differs from it by exactly the lines the OTHER library contributes. This repo's form is the delay WITH cleanup and WITHOUT reporting. Use this code verbatim (names and structure are pinned for line-compatibility with the sibling READMEs):

```javascript
function fpledgeDelay( dtm, dtmTick = 100 ){
	return new Pledge(( fResolve, fReject ) => {
		let dtmElapsed = 0;
		const interval = setInterval(() => {
			dtmElapsed += dtmTick;
			if ( dtmElapsed >= dtm ){
				clearInterval( interval );
				fResolve( dtm );
			}
		}, dtmTick );
		return () => clearInterval( interval );
	});
}
```

Usage (source-held, per the cancel-at-source idiom — do NOT release a derived pledge here):

```javascript
const pledgeDelay = fpledgeDelay( 10000 );

pledgeDelay.then(( x ) => console.log( "result:", x ));

setTimeout(() => { pledgeDelay.resolve( "faster" ); }, 250 );
```

Shown output:

```
result: faster
```

Diff contract (state it in the README next to the example): adding a third executor parameter `fReport` and the single body line `fReport( dtmElapsed );` yields es6tasks' `ftaskDelay` reporting lines inside es6pacts' `fpactDelay`; this form plus those two additions IS `fpactDelay` (`@debonet/es6pacts`). All other lines are identical across the three libraries.

This requirement governs only the PRIMARY example. The library-specific SECONDARY examples are kept: the cancel-at-source chain example, the acquire-and-return async-executor caution, and the here1/here2 ordering example.

## Versioning

* `package.json` version → `3.0.0`.
* `devDependencies.jest` → `^29`.
* `exports` gains `"./wrappers"`.

## Test Locations

* Regression coverage for every removed behavior: `specs/v3-test-plan.md`.
* Framework: jest (`npm test`).
