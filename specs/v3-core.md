# es6pledges v3 — Core Release Semantics

## TL;DR

* v3 removes v2's second constructor argument. `new Pledge( fxExecutor )` takes one argument, exactly like Promise. The executor's RETURN VALUE is the release policy.
* `release( xReason )` runs a consent pipeline: the policy may clean up and consent, or refuse. Type dispatch on `xReason` decides settle direction. No forced settlement exists anywhere.
* `resolve()` / `reject()` / `fulfill()` are sugar over `release()` via the `PactResolve` / `PactReject` wrappers, and are refusable like any release.
* `releaseOn( signal )` is the only place AbortSignal appears in the public API.
* This document owns the shared v3 semantics for es6pledges, the release side of es6pacts, and (by reference) es6tasks. Chain and combinator semantics: `specs/v3-chains-combinators.md`. Migration: `specs/v3-migration.md`. Tests: `specs/v3-test-plan.md`.

## Purpose

`fclassReleasable( classPromise )` produces a subclass of any Promise-compatible class whose instances can be released from their obligation through a consent-based release pipeline.

## Standards

* All code follows `~/.claude/coding_standards.md` and `~/.claude/SemanticHungarian.md`.
* New Semantic Hungarian prefix defined by this project: `pact` — an instance of a class produced by `fclassReleasable` (a releasable promise). Used across all three repos. Examples: `pactDelay`, `#pactSource`, `vpactMember`, `fpactWork`.
* Other recurring names: `fxExecutor` (executor, returns the policy), `xPolicy` (release policy value), `fpRelease` (release handler; promise-shaped even when written sync), `xReason` (release reason), `aSettlement` (settlement record `{ sStatus, x }`), `fbError` (the shared realm-robust Error predicate, below).

## Module Layout

* `src/fclassReleasable.js` — the mixin factory. Exports `( classPromise ) => Releasable`. Full rewrite for v3.
* `src/clsPactWrappers.js` — new file. Exports `{ PactResolve, PactReject }`.
* `src/es6pledges.js` — unchanged shape: exports `fclassReleasable( Promise )` as Pledge.
* Every class produced by `fclassReleasable` carries `PactResolve` and `PactReject` as static properties (so `Pledge.PactResolve`, `Pact.PactResolve` work without extra imports). `package.json` `exports` additionally maps `"./wrappers"` to `src/clsPactWrappers.js`, and keeps the existing `"."`, `"./makereleasable"`, and `"./fclassReleasable"` entries.

## Constructor and Executor

`new Releasable( fxExecutor )` — single argument. The v2 second argument (release function) is removed.

* Executor signature for a plain Pledge: `( fResolve, fReject ) => xPolicy`.
* The mixin's internal executor wrapper MUST pass through all executor parameters beyond `fResolve` / `fReject` from the wrapped class: `( fResolve, fReject, ...vxExtra )`. This is how Task's `fReport` reaches a Pact executor: `( fResolve, fReject, fReport ) => xPolicy`.
* The capabilities captured for the release pipeline are the ones the wrapped class passes into the executor (so any wrapping the superclass does, e.g. Task's state bookkeeping, is preserved).
* Native Promise ignores executor return values, so the return-value channel is free for the release policy.

### Settlement tracking (implementation requirement)

Settlement status MUST be observed at engine level, via an internal settlement observer registered immediately after `super()`, recording `#aSettlement = { sStatus, x }` with `sStatus` in `"resolved" | "rejected"`.

**Symbol.species must be overridden to Promise.** `static get [ Symbol.species ](){ return Promise; }` on the Releasable class is mandatory. The naive observer form `Promise.prototype.then.call( this, ... )` recurses infinitely on a Promise subclass: with the default species (Releasable), every internal `then()` constructs another Releasable, whose constructor registers another settlement observer, which calls `then()` again, forever. With species = Promise, internal `then()` calls produce plain promises and the recursion cannot start. Consequences the implementation must uphold:

* `then()` must construct derived pacts EXPLICITLY, by adopting a plain intermediate promise — it cannot rely on species to produce a Releasable. See the Interception point section of `specs/v3-chains-combinators.md`.
* Statics are unaffected: `Promise.all` and the other combinators (and `Promise.resolve` / `reject` capability creation) construct via `this`, not species.
* Do not "fix" this back to default species or to bare species-driven `then()` observation; the infinite recursion is immediate and total. Same requirement, same mechanism, already verified in Task 3.0.0 (es6tasks `specs/v3-reporting.md`, Implementation Requirements).

Settlement MUST NOT be stamped at capability-call time. v2 marked the pact settled the moment `fResolve` was called, even with a PENDING thenable argument, which made `release()` a silent no-op while work continued (v2 defect 1, root cause of most chain bugs). Calling `fResolve( pxPending )` leaves the pact UNSETTLED until `pxPending` settles.

There is an unavoidable one-microtask lag between engine settlement and the observer firing. This is harmless: capabilities are one-shot, so a duplicate settle attempt during the lag is a no-op. The observer is registered before any user handler, so it fires first.

### Capability layer (implementation requirement)

The executor does NOT receive the raw engine capabilities. It receives once-wrapping capabilities that adopt thenable arguments via a SIDE CHANNEL instead of locking the engine capability on them. The raw engine capabilities are reserved for release dispatch.

This is required jointly by two contracts and must not be "simplified" away:

* Defect-1 semantics: after the executor calls `fResolve( pxPending )`, the pact is unsettled and `release()` must still be able to settle it by dispatch. If `pxPending` had been handed to the raw engine capability, the promise would be locked to it and dispatch would be a permanent no-op.
* The scoped chain rules (`specs/v3-chains-combinators.md`): released pacts must be able to sever from in-flight adoptions deterministically, which the side channel provides (first real settlement wins; the loser is discarded).

## The Release Policy

The executor's return value is the release policy `xPolicy`:

* **A function** `( xReason ) => ...` — the release handler `fpRelease`. Its signature is `( xReason )` ONLY; it closes over `fResolve` / `fReject` / `fReport` and all executor locals. This is the useEffect-cleanup idiom.
* **An Error-shaped value** — per the shared realm-robust predicate `fbError` (`instanceof Error || instanceof DOMException`, guarded; same predicate as type dispatch) — unconditional refusal: every `release()` rejects with it; the pact is untouched.
* **`undefined` or any other value** — releasable with no cleanup: release settles the pact via type dispatch (below). This includes accidental non-function returns (a number, a string, an object): they are NOT errors; they mean "no cleanup".
* **Async executor** — the policy arrives when the executor's returned promise resolves. A `release()` requested before then WAITS for executor completion: you cannot release before the executor finishes. Documentation caution (must appear in the README): async executors should acquire-and-return; doing the whole work inside the executor's await chain makes the pact unreleasable in practice.
* **External / shared release policies** need no special support — wrap in scope: `return ( xReason ) => fExternal( fResolve, fReject, xReason );`.

## The Release Pipeline

`pact.release( xReason )` proceeds:

1. **Already settled** → the returned promise fulfills with the settlement record (trivial success).
2. **Wait for the policy** (the async-executor gap).
3. **Policy is Error-shaped** (`fbError`, the same realm-robust predicate as type dispatch) → `release()`'s promise rejects with it; the pact is untouched. Ruling: symmetry with dispatch — executors routinely return host-produced values as policies (e.g. `return signal.reason`, a host error from a failed acquire), so in-realm authorship is not guaranteed, and a bare `instanceof Error` would silently invert a cross-realm refusal into "releasable, no cleanup"; one shared predicate also prevents the two Error notions from drifting.
4. **Policy is a function** → invoke `fpRelease( xReason )` and AWAIT its return unconditionally. The await normalizes synchronous returns; there is exactly ONE handler flavor, promise-semantics — per Semantic Hungarian the handler is `fpRelease`-shaped even when written sync.
   * **Handler fulfills** → release SUCCEEDED. If the handler already settled the pact (via closured `fResolve` / `fReject`), done. Otherwise auto-settle-unless-settled: settle by type dispatch on `xReason`. The handler's fulfillment VALUE is discarded — there is no return-value protocol.
   * **Handler rejects or throws** → release REFUSED: the pact is untouched, all handlers stay attached, and `release()`'s promise rejects with the handler's reason. Precedence rule: if the pact settled anyway during the await (the work finished mid-refusal), `release()`'s promise fulfills with the settlement record — refusal after settlement is moot.
5. **Policy is any other value** → auto-settle by type dispatch directly.
6. An `fpRelease` that never settles stalls the pipeline. The spec states "must settle" as an author obligation — the same trust extended to an executor that never resolves.

## Type Dispatch

The direction of auto-settle is decided by what `xReason` IS. v2's `bResolve` boolean flag is removed.

* `xReason instanceof PactResolve` → `fResolve( xReason.cause )`
* `xReason instanceof PactReject` → `fReject( xReason.cause )`
* `fbError( xReason )` — i.e. `xReason instanceof Error || xReason instanceof DOMException` → `fReject( xReason )`
* anything else → `fResolve( xReason )`

Rules:

* The wrapper checks MUST precede the error check — the wrappers extend Error.
* The `DOMException` clause is realm-robustness, guarded for environments where `DOMException` is undefined (implementation requirement). Under vm-context realms (jest, embedders), host-created AbortError / TimeoutError DOMExceptions fail bare `instanceof Error`, which would invert the mandated reject-on-abort into a resolve. Same intent as the bare-Error rule; do not "simplify" the clause away. `fbError` is the ONE Error predicate for the whole module: type dispatch here and the Error-policy check (pipeline step 3) MUST use the same function.
* Unwrap exactly ONCE. No recursion: `new PactResolve( new PactReject( x ))` resolves with the inner `PactReject` instance.
* A bare foreign `controller.abort()` produces an AbortError DOMException, which is `instanceof Error` in modern same-realm engines → rejects, matching platform semantics. `controller.abort( "value" )` passes the raw value → resolves. `AbortSignal.timeout()`'s reason is a TimeoutError → rejects. (All three verified empirically on Node.)

## Wrappers

Exported from `src/clsPactWrappers.js` and attached as statics on every produced class:

```javascript
class PactResolve extends Error {
	constructor( x ){
		super( "pact resolved", { cause: x });
	}
}

class PactReject extends Error {
	constructor( x ){
		super( "pact rejected", { cause: x });
	}
}
```

They extend Error deliberately: stack capture at the release call site (debugging "who cancelled me"), and they are exception-shaped if they leak to foreign signal consumers. They exist for direction-forcing through an untyped channel: rejecting with a non-Error, resolving with an Error, and any release intent that must travel through a signal.

## release() Return Contract

`release( xReason )` returns a promise that:

* **FULFILLS** with a settlement record `{ sStatus, x }` (`sStatus` is `"resolved"` or `"rejected"`, `x` the value or reason) AFTER the pact settles, ordered after handlers registered before the `release()` call. Implement the ordering by chaining off the pact at call time: `release()` registers its settlement observer on the pact when called, so all previously registered handlers fire first. It never rejects because the pact rejected (allSettled-style) — releasing means you caused the outcome; you should not be forced to catch it.
* **REJECTS** only on refusal while the pact was still pending.

Guaranteed ordering example that must hold and be tested:

```javascript
p.then(() => log( "here1" ));
p.release( "x" ).then(() => log( "here2" ));
```

Always logs `here1` then `here2`.

### Repeat and concurrent release

Idempotency is required. First pipeline wins; later `release()` calls made while a pipeline is in flight JOIN the in-flight outcome: they return promises that settle identically to the first call's promise (same fulfillment record, or same refusal rejection). Their `xReason` is discarded — flagged as a design choice for review; the alternative (queueing) would let a refused release be followed by a queued retry, which callers can do themselves. After a refusal completes, the in-flight slot clears and a NEW `release()` starts a fresh pipeline (refusal is not permanent unless the policy is an Error). After a success, the pact is settled and later calls take pipeline step 1.

## Settle Verbs

Sugar through the SAME pipeline — no forced settlement exists anywhere:

* `pact.resolve( x )` ≡ `pact.release( new PactResolve( x ))`
* `pact.reject( e )` ≡ `pact.release( new PactReject( e ))`
* `pact.fulfill( x )` — alias of `resolve( x )`, kept for v2 continuity.

Both are refusable like any release. Design principle (must appear in the README): settlement is a REPORT that the obligation ended; nothing may emit it without the release handler's consent. This is the "robot arm" principle — settling while the physical work continues makes the promise lie to its consumers. Callers who want to stop caring do not need settlement: abandonment is not awaiting, or a consumer-side `Promise.race`.

The instance `resolve` / `reject` remain distinct from the inherited statics `Releasable.resolve` / `Releasable.reject` (already-settled construction). Document the collision as v2's README did.

## Inbound Cancellation Adapter

The ONLY place AbortSignal appears in the public API:

```javascript
releaseOn( signal ){
	signal.addEventListener(
		"abort",
		() => { this.release( signal.reason ); },
		{ once: true }
	);
	return this;
}
```

* The listener body DISCARDS the release promise (statement body, no return; implementation requirement). Node's EventTarget treats a rejected promise returned from a listener as an uncaught exception, so returning it would crash the process whenever an abort request is REFUSED. Refusal stays observable only on a `release()` promise a caller actually holds.
* A TimeoutError from `AbortSignal.timeout()` then rejects via type dispatch with zero timeout-specific code.
* README note: this is a refusable REQUEST; a consumer needing an unconditional deadline races at the consumer layer.
* Outbound cancellation needs no API: the producer creates an AbortController inside the executor and returns `( x ) => controller.abort( x )`.

## Statics

* `Releasable.resolve( x )` / `Releasable.reject( e )` — inherited already-settled construction; a subsequent `release()` takes pipeline step 1.
* `Releasable.detachable( p )` — kept from v2: wraps a foreign promise in a releasable-with-no-cleanup pact (`new Releasable(( fResolve, fReject ) => { p.then( fResolve, fReject ); })`). Releasing it orphans `p` (its settlement is discarded; capabilities are one-shot).
* Combinators `all` / `any` / `race` / `allSettled`: see `specs/v3-chains-combinators.md`.

## Build and Test

Interpreted-language project; no build step.

* Test runner: jest, upgraded to `^29` in `devDependencies`.
* Test command: `npm test` (script: `jest`).
* Tests: `test/*.test.js` per `specs/v3-test-plan.md`; v2 continuity per `specs/v3-v2compat.md`.
* Package version: `3.0.0` (breaking; see `specs/v3-migration.md`).

## Dependencies

None at runtime (dependency-free is a published feature of this package).

## Error Handling

* Refusals surface exclusively as rejections of the `release()` promise; a refused `releaseOn` abort request surfaces NOWHERE (the listener discards it by design).
* The pact's own rejection surfaces only through its then/catch chain, never through `release()`'s promise.
* Throwing executors behave as in native Promise (the pact rejects); an executor that throws before returning a policy leaves the pact settled, so `release()` takes step 1.
