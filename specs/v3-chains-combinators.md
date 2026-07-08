# es6pledges v3 — Chain and Combinator Release Semantics (Scoped Release)

## TL;DR

* A pact may only release what it OWNS. `release()` affects only the pact it is called on, plus at most one owned child: an in-flight releasable returned by the stage's own handler.
* Upstream propagation does not exist. Releasing a derived pact never settles, rejects, or otherwise affects an ancestor; ancestors run to natural completion and their other consumers are unaffected.
* A derived pact released before its parent settles: settles now by the standard pipeline; its stage handler is deterministically skipped when the parent later settles.
* The cancellation idiom: cancel a pipeline at its SOURCE. Release the base pact you hold; cancellation flows DOWNSTREAM as ordinary settlement.
* Ownership is recognized by capability duck-typing (thenable + `release`), not `instanceof` — pacts from other `fclassReleasable` factories (e.g. a Pact inside a Pledge chain) are owned children too.
* Combinator members are caller-supplied and possibly shared — not owned. Releasing a combined pact settles the combined pact only and touches no member.
* Tracking is fully deterministic; v2's "assume any child that settled during release was caused by the release" heuristic remains banned.

This document extends `specs/v3-core.md`. Terminology, pipeline steps, and dispatch rules are defined there.

## Purpose

Define which pacts a `release()` call may affect: the released pact itself and, at most, the one child its own stage created.

## Ownership Principle

Ancestors are not owned — they may have other consumers, so releasing a derived pact must never affect an ancestor. Work created inside a pact's own stage IS owned: a releasable returned by the stage's handler exists only because this stage ran, and this stage is its sole adopter.

## Rules

### 1. release() affects only the pact it is called on

The standard core pipeline runs on the released pact: its own policy is consulted (for derived pacts, see rule 2), and on consent it settles by type dispatch. No ancestor is consulted, settled, or detached.

### 2. Derived pacts have the default policy

Pacts produced by `then` / `catch` / `finally` are releasable with no cleanup (core pipeline step 5), unless their stage owns in-flight work (rule 3).

Releasing a derived pact BEFORE its parent settles:

* The derived pact settles NOW by type dispatch (pipeline as usual; `release()` fulfills with the settlement record per the core contract).
* When the parent later settles, the stage's handler is SKIPPED — deterministically unregistered, implemented as the handler wrapper checking the derived pact's settlement before invoking the user handler. Running it could only produce a discarded side effect (the derived pact's capabilities are already spent).
* Documented edge, not engineered around: if the parent later REJECTS and the released derived pact was its only consumer, the platform may emit an unhandled-rejection warning. Note it in the README; consumers who care can attach their own no-op catch to the parent.

### 3. The one owned child

If the stage's handler already ran and returned an in-flight releasable (`#pactSub`, recorded at the moment the handler returns — never inferred), releasing the derived pact releases that child THROUGH THE CHILD'S OWN PIPELINE:

* Child consent → the child settles per its own pipeline; the derived pact settles by ordinary adoption of the child's settlement; the caller's `release()` fulfills with the derived pact's settlement record, ordered per the core contract.
* Child REFUSAL → the caller's `release()` rejects with the child's refusal reason; the derived pact and the child are untouched. The core precedence rule applies: if the derived pact settled anyway during the await, `release()` fulfills with the record.
* Exactly ONE level of delegation from the caller's perspective; if the child is itself a derived pact with its own owned child, that is the child's pipeline recursing under the same rule, each level owning the next.
* A handler that returned a PLAIN promise (fails the ownership predicate below) owns nothing releasable: the default policy applies, the derived pact settles by dispatch, and the plain promise's later settlement is discarded (capabilities are one-shot). Non-releasable work is uncancellable; the release is honest about it (contrast v2 defect 6's silent escape).

#### Cross-factory ownership (ruling: duck-typed)

Ownership is a matter of PROVENANCE (the value was returned by this stage's handler), not of which factory built its class. Every call to `fclassReleasable( ... )` produces a distinct class, so `instanceof Releasable` against the local class fails for pacts from any other factory product — e.g. a Pact (es6pacts, `fclassReleasable( Task )`) returned by a handler inside a Pledge chain. Mixed chains are a first-class supported composition; orphaning those children would silently reintroduce defect-6-style escapes. `instanceof` is therefore NOT used.

The ownership predicate, applied to the handler's return value `x` at the moment the handler returns:

```javascript
fbReleasable = ( x ) =>
	x != null
	&& ( typeof x == "object" || typeof x == "function" )
	&& typeof x.then == "function"
	&& typeof x.release == "function";
```

* Delegation calls `x.release( xReason )` and normalizes the result via `Promise.resolve( ... )`: fulfillment → consent (the derived pact settles by adoption); rejection → refusal (propagated as the caller's `release()` rejection per rule 3).
* False-positive posture: a thenable exposing a `release` method is treated as CLAIMING the release contract, and will be invoked. A thenable carrying an unrelated `release` method may be called spuriously — accepted. The name-plus-thenable combination is the contract signal; the alternative (per-factory `instanceof`) orphans genuine pacts in realistic mixed chains, which is strictly worse. A misbehaving foreign `release` cannot corrupt the derived pact's pipeline, but its two failure shapes differ: a THROW or a rejected return surfaces as a refusal via the `Promise.resolve` normalization, while a garbage (non-thenable) return value FULFILLS under that same normalization and therefore counts as consent — consistent with the core rule that a handler's fulfillment value is discarded.
* Test-plan addition (recorded in `specs/v3-test-plan.md`, Chain Cases): cross-factory owned child — a pact built by a DIFFERENT `fclassReleasable` class returned inside a chain is recognized, delegated to, and its refusal propagates; a plain thenable exposing `release` is likewise delegated to.

### 4. Upstream propagation: never

The v2 documented behavior "releasing a chain releases all of its .then() clauses" is REMOVED. The idiom that replaces it — state it loudly in the migration spec and README:

Cancel a pipeline at its SOURCE. Hold the base pact, release it, and cancellation flows DOWNSTREAM as ordinary settlement:

* A reject-flavored release of the source rejects the source; the rejection skips downstream then-handlers natively and reaches every descendant's catch.
* A resolve-flavored release of the source runs downstream then-handlers with the early value — ordinary promise semantics, and correct: the consumer asked for an early result, and the pipeline processes it as it would any result.

```javascript
const pactSource = fpactFetch( sUrl );
const pactDone = pactSource.then( fParse ).then( fRender );
pactSource.release( new Error( "navigated away" ));
```

## Deterministic Tracking

Each pact carries exactly this bookkeeping, recorded at well-defined moments — never inferred from timing:

* `#pactSub` — set when the stage's wrapped handler returns a value satisfying the ownership predicate `fbReleasable` (rule 3); recorded at the moment the handler returns.
* `#aSettlement` — the settlement record, observed at engine level (see core spec, including the mandatory Symbol.species override to Promise and the capability layer).
* Root pacts (constructor-created) hold `#pxPolicy`, the (possibly pending) policy. Derived pacts have no policy slot; their behavior is rules 2 and 3.

There is no `#pactSource`, no detachment flag, no ancestor walk, and no shared-consultation machinery. v2's per-instance `Object.defineProperty( this, 'release', ... )` is removed; `release` is an ordinary prototype method. (This also removes v2 defect 2, the dead `this.this.#aSettled.pSub.release` typo, by deleting the code path.)

### Interception point

`then( fThen, fCatch, ...vxExtra )` is the single interception point:

* Handlers are wrapped to (a) skip the user handler when the derived pact is already settled (rule 2) and (b) record `#pactSub` when the user handler returns a value satisfying `fbReleasable` (rule 3); wrapped handlers otherwise pass values through untouched.
* `super.then( ... )` is called with the wrapped handlers AND all extra arguments (`...vxExtra`). The pass-through is generic future-proofing for wrapped classes whose `then` takes extra parameters; Task v3's `then` is standard 2-arg (see es6tasks `specs/v3-reporting.md`), so no current extra argument is consumed.
* **Explicit construction of the derived pact (species interaction, implementation requirement).** Because Symbol.species is overridden to Promise (core spec, Settlement tracking), `super.then( ... )` does NOT return a Releasable — it returns a plain intermediate promise (or, for a wrapped class that explicitly constructs its derived instances, that class's instance: Task under Task 3.0.0). `then()` MUST therefore construct the derived Releasable explicitly, adopting the intermediate: `new this.constructor(( fResolve, fReject, ...vxExtra ) => { pIntermediate.then( fResolve, fReject ); ... })`. Without this, derived pacts silently stop being Releasable (no `release`, no `progress`); do not "fix" the explicit construction back to species reliance.
* **Wrapped-class stream re-attachment.** Adoption transfers settlement only; any stream the wrapped class attaches to ITS derived instances must be re-attached to the outer Releasable. Concretely for Task: the intermediate returned by `Task.prototype.then` carries the forwarded report stream, so the adopting executor forwards it into the derived pact's own report capability. DUCK-GUARDED ON BOTH SIDES (as implemented): wire `pIntermediate.progress( fReport )` only when the intermediate exposes a `.progress` function AND the executor received a report parameter (first element of `...vxExtra`); generic wrapped classes with neither need no re-attachment and no special casing.
* `catch` routes through `then` per Promise and Task semantics and needs no separate wiring. `finally` MUST be overridden to wrap the user handler for rule 2 and rule 3, because the engine's internal onFinally wrapper would otherwise hide a releasable returned by the user handler. Tests must verify pacts derived via `catch` and `finally` behave per rules 2 and 3.

## Combinators

Members are caller-supplied, possibly shared — NOT owned by the combined pact. Releasing the combined pact settles the combined pact only, via the standard pipeline with the default policy, and touches no member. Members keep running to their real settlements, which are then discarded by the combined pact's spent capabilities.

* The mixin defines NO combinator statics for release purposes. The inherited statics construct the combined pact via `this` (promise-capability creation in `Promise.all` and the other combinators uses the class itself, NOT species, so the species-to-Promise override does not affect them), which gives the combined pact the default policy — exactly the required behavior. v2's overrides (`#ffReleaseGroup`, the `race` sentinel member, `allSettled`'s parallel `pReleaser` pact) are all DELETED. There is no group-release policy, no partial-release mechanism, and no `AggregateError` refusal aggregation.
* The idiom for stopping members you hold, documented in the README: `vp.forEach( pact => pact.release( xReason ));` — each member's own pipeline, each refusal individually visible on its own `release()` promise.
* `allSettled` specifically: releasing the combined pact settles the AGGREGATE directly per dispatch. No synthesized `released-*` member records exist. What survives of the v2 defect-3 regression: a released `allSettled` aggregate settles per dispatch while members keep running to their real settlements (v2 instead fabricated member records and misread a private field through a public name).
* `race([])` and other never-settling combinations are unremarkable: the combined pact is releasable with no cleanup, so release settles it by dispatch; nothing hangs.
* A combined pact in a chain is an ordinary parent; rules 1–4 apply unchanged.

## Test Locations

* Tests: `test/chains.test.js`, `test/combinators.test.js` under `/Users/jsd/@aios/tmp/es6pledges/test/`; v2 continuity in `test/v2compat.test.js` per `specs/v3-v2compat.md`.
* Framework: jest (`npm test`).
* Required cases: `specs/v3-test-plan.md`.

## Dependencies

* `specs/v3-core.md` — pipeline, dispatch, wrappers, release contract, Symbol.species requirement, capability layer.
* es6tasks `specs/v3-reporting.md` — 2-arg `then`; Implementation Requirements (species override precedent, verified in Task 3.0.0).

## Error Handling

* The only chain-related rejection of a `release()` promise is an owned child's refusal (rule 3), carrying the child's refusal reason unchanged (a foreign duck-typed child's THROW or rejection normalizes to a refusal via `Promise.resolve`; a garbage non-thenable return fulfills and counts as consent).
* No release-related error ever settles or otherwise affects a pact outside the released pact and its owned child.
