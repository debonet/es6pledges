# Pledge

Statement ids: complete

## Purpose

* {#s-wwh5bl <arch} Pledge adds consent-based release to Promise-compatible work.

## API

* {#s-kpfv9n <arch} `fclassReleasable( classPromise )` MUST return a Promise-compatible class with the Pledge release contract, and the exported `Pledge` MUST be the releasable form of the native Promise class.
* {#s-an6o0r <arch} `Pledge` MUST accept one executor argument, as native `Promise` does.
* {#s-dnhuew <arch} The releasable-class factory MUST pass every executor parameter supplied by the wrapped Promise-compatible class to the caller's executor.
* {#s-vb4fdr <arch} The executor's resolve callback MUST ignore every invocation after its first call.
* {#s-2sr8v5 <arch} The executor's reject callback MUST ignore every invocation after its first call.
* {#s-b5i9df <arch} The executor's return value MUST be the release policy; a returned function receives the release reason, a returned Error refuses release, and any other value means there is no cleanup policy.
* {#s-2s1vq2 <arch} The release handler MUST receive only `xReason` and MUST be able to settle its pledge through the executor's captured resolve or reject functions.
* {#s-w3t1e7 <arch} `release( xReason )` MUST return a promise that fulfills with `{ sStatus, x }`, where `sStatus` is `"resolved"` or `"rejected"`, after settlement or rejects with the refusal reason while the pledge remains pending.
* {#s-54ppy0 <arch} A release handler that fulfills MUST consent to release, while a handler that rejects or throws MUST refuse it unless the pledge settles during that handler.
* {#s-ao340i <arch} The release pipeline MUST await a release handler's return value before treating it as consent or refusal; a handler that never settles MUST leave the release request pending.
* {#s-nayp4j <arch} The release handler's fulfillment value MUST NOT choose or alter the pledge's settlement.
* {#s-zsnr6j <arch} `resolve( x )`, `reject( x )`, and `fulfill( x )` MUST request release through the same consent pipeline as `release( xReason )`.
* {#s-mwx0rt <arch} Every class produced by the releasable-class factory MUST expose `PactResolve` and `PactReject` wrappers that force resolve or reject dispatch using their `cause` values.
* {#s-rmmkkb <arch} `PactResolve` and `PactReject` MUST extend Error, expose the messages `"pact resolved"` and `"pact rejected"`, and be available as class statics and through the wrappers subpath export.
* {#s-9db0qy <arch} `releaseOn( signal )` MUST request release with `signal.reason` when the signal aborts and MUST return the pledge for chaining.
* {#s-l23x4k <arch} `releaseOn( signal )` MUST be the only public Pledge method that accepts an AbortSignal.
* {#m-5eeu3y} USER: "So the defaults are: .timeout( dtm, fAlt, dtmProgress = 0 /* means none */, dtmProgress=>dtmProgress /* just report the number */ )" Context: Pact's timeout accepts an alternate action and optional elapsed-time progress reporting.
* {#s-uhtkex <m-5eeu3y@ec33c00} `Pledge.timeout( dtm, fAlt )` MUST return a new pledge of the receiver's concrete releasable class.
* {#m-ei81mu} USER: "And that means that Pledge.timeout and Pact.timeout need to be different functions as pledge.timeout does not take the optional reporting arguments." Context: Pledge exposes the basic timeout form; Pact supplies a distinct timeout method with reporting options.
* {#s-cuoht3 <m-ei81mu@2223e1d} `Pledge.timeout` MUST be a distinct method from `Pact.timeout`, accept only the deadline and alternate parameters, and MUST NOT emit timeout progress reports.
* {#m-k89vnt} USER: "Instead of a parameter on .timeout, we add a new function called .deadline, which is identical to .timeout, except that it releases the parent pledge with a TimeoutError, so anyone else waiting on it will get a .catch()" Context: `.timeout()` runs fallback work without releasing its watched parent; `.deadline()` additionally requests parent release with a `TimeoutError`.
* {#s-ai7uc2 <m-k89vnt@3bb440d} `Pledge.deadline( dtm, fAlt )` MUST return a new pledge of the receiver's concrete releasable class and MUST have the same fallback behavior as `Pledge.timeout()`.
* {#s-kcugyp <m-k89vnt@3bb440d} When a timeout expires, `timeout()` MUST NOT request release of its watched pledge; `deadline()` MUST request release with a `TimeoutError` while preserving that pledge's release-consent policy.
* {#s-a1ubn2 <arch} If a deadline's parent consents to release with `TimeoutError`, that parent MUST reject with the timeout error; if it refuses, it MUST remain pending and MUST NOT notify downstream rejection handlers.
* {#s-07ytsz <arch} The releasable-class factory MUST expose a timeout extension hook so derived classes can add reporting options while retaining the same timeout engine and concrete result class.
* {#s-dq5q4u <arch} A derived instance from a progress-capable wrapped class MUST forward its parent's reports to its own progress channel.
* {#s-3o6ws3 <arch} A timeout applied to an active pledge MUST start its deadline when `timeout()` is called; a timeout applied to a timeout-derived pledge MUST start only when that pledge's alternate action starts.
* {#s-h2fxv0 <m-5eeu3y@ec33c00} If the active action settles before its deadline, a timeout-derived pledge MUST adopt that outcome and MUST NOT invoke its alternate.
* {#m-1ri4lh} USER: "Make the deadline race deterministic: if the original resolves at the timeout boundary, define which result wins. I don't know if this will ever actually occur, but the winner in the event of a tie should be the parent pledge" Context: The original pledge wins when it settles at the timeout deadline boundary.
* {#s-e16bpc <m-1ri4lh@6be0c98} If the original pledge settles at the timeout deadline boundary, a timeout-derived pledge MUST adopt the original outcome and MUST NOT invoke its alternate.
* {#s-mfpdgz <arch} When a timeout deadline fires, `timeout()` MUST invoke its alternate without requesting release from the active action, while `deadline()` MUST request release from that action with a `TimeoutError` and invoke its alternate without waiting for release acceptance.
* {#s-lnn30s <m-5eeu3y@ec33c00} A timeout-derived pledge MUST adopt the fulfillment or rejection of the value returned by its alternate, including thenables.
* {#s-ryufug <arch} A timed-out active action's alternate-start event MUST notify every registered timeout listener independently.
* {#s-e8qgov <arch} A timeout listener registered while its watched alternate is active MUST begin its deadline for that active alternate.
* {#s-phzwev <arch} A timeout MUST clear its timer and progress interval when its active action settles, the timeout fires, or the timeout-derived pledge is released.
* {#s-v72cic <arch} `Pledge.detachable( promise )` MUST adopt the wrapped foreign Promise's result until release, and release MUST settle the detached pledge without cancelling the foreign Promise or accepting its later result.
* {#s-7xyd3j <arch} `Pledge` MUST be exported as the default package value, and the releasable-class factory MUST be available through both its documented factory subpaths.

## Observable Behaviour

* {#s-i6z7hw <arch} A function-valued release policy MUST run before the pledge settles from that release request.
* {#s-8d8ukc <arch} A release request on an already-settled pledge MUST fulfill with its settlement record without running the release policy.
* {#s-rnwwny <arch} Calling an executor's resolve function with a pending thenable MUST leave the pledge eligible for a release request until a real settlement occurs.
* {#s-59wkpw <arch} If a pending thenable adopted by an executor capability and a release request race to settle the pledge, the first settlement MUST win and the later outcome MUST NOT change it.
* {#s-x3djtu <arch} Concurrent release requests while one pipeline is in flight MUST join the first pipeline's outcome and discard their own reasons; after refusal, a later request MUST start a new pipeline.
* {#s-idx8x6 <arch} After a release handler consents, an unsettled pledge MUST settle by dispatching the release reason: `PactResolve` resolves with its cause, `PactReject` rejects with its cause, an Error rejects with itself, and another value resolves with itself.
* {#s-6ffcnt <arch} Wrapper dispatch MUST occur before Error dispatch, and a wrapped value MUST be unwrapped exactly once.
* {#s-p0mc6c <arch} A bare Error or DOMException release reason MUST reject the pledge, including when the exception comes from another JavaScript realm.
* {#s-ufa8eo <arch} A refused release MUST leave a still-pending pledge and its registered handlers untouched.
* {#s-xw1leu <arch} Release settlement MUST follow handlers registered before the release call.
* {#s-p1gq59 <arch} An asynchronous executor's release policy MUST become available when its returned promise fulfills; a release request made earlier MUST wait for that policy.
* {#s-m4id0k <arch} A refused `releaseOn` request MUST NOT escape the abort event listener as an unhandled rejection.
* {#s-7hqmb0 <arch} Instance `resolve` and `reject` MUST request early release, while the inherited static `Pledge.resolve` and `Pledge.reject` MUST construct already-settled pledges.
* {#s-cshc3i <arch} Releasing a detached pledge MUST settle the detached pledge while allowing the wrapped foreign Promise to continue; its later result MUST NOT change the detached pledge.
* {#s-vupy6j <arch} An executor that throws or rejects MUST reject the pledge according to ordinary Promise behavior.
* {#s-bnexf4 <arch} A release policy returned as an Error or DOMException MUST refuse each release request made while the pledge remains pending, without changing the pledge.
* {#s-kl16co <arch} A release handler's refusal MUST reject `release()` with its own reason unless the pledge settles while the handler is awaited, in which case `release()` MUST fulfill with the settlement record.

## Dependencies

* {#s-f9qp8s <arch} Pledge MUST have no runtime package dependencies.

## Error Handling

* {#s-3rlwg7 <arch} Release refusal MUST be observable through rejection of the promise returned by `release()`.
* {#s-eu39cg <arch} The pledge's own rejected settlement MUST remain observable through its Promise chain and MUST NOT reject the successful settlement-record promise returned by `release()`.
