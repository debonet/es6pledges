# Chains and Combinators

Statement ids: complete

## Purpose

* {#s-ketkpl <arch} Pledge chains and combinators release only the work they own.

## Observable Behaviour

* {#s-l4jorl <arch} `then`, `catch`, and `finally` MUST return derived pledges that retain the releasable Promise API.
* {#s-ub2aq2 <arch} The releasable-class `then` method MUST pass extra arguments through to the wrapped Promise-compatible class after its fulfillment and rejection handlers.
* {#s-1kik9e <arch} Releasing a derived pledge MUST settle only that pledge and MUST NOT release or settle an ancestor.
* {#s-boc7om <arch} A derived pledge MUST have no cleanup policy unless its own handler returns an in-flight releasable child.
* {#s-wq83md <arch} Releasing a derived pledge before its parent settles MUST settle the derived pledge by dispatching its reason and MUST cause that stage's handler to be skipped when the parent later settles.
* {#s-sqtjr1 <arch} Releasing a derived pledge after its stage handler returns an in-flight releasable pledge MUST request release from that child through the child's own release pipeline.
* {#s-574h4a <arch} When an owned child consents, its settlement MUST flow into the derived pledge and the caller's release promise MUST fulfill with the derived settlement record.
* {#s-w102oc <arch} When an owned child refuses, the caller's release promise MUST reject with the child's refusal while leaving the still-pending child and derived pledge untouched; if the derived pledge settles during the wait, its settlement record MUST take precedence.
* {#s-i09s0p <arch} A releasable child MUST be recognized across releasable-class factories, and any thenable with a release function MUST participate in the same child-release contract.
* {#s-madwyp <arch} A thenable child's release rejection or throw MUST refuse the derived release; a non-thenable return from that child's release method MUST count as consent.
* {#s-0u4i0w <arch} A stage handler that returns a plain Promise MUST NOT create releasable child ownership; releasing the derived pledge MUST leave that Promise running and discard its later result from the derived settlement.
* {#s-0zntn8 <arch} Releasing a source pledge MUST flow downstream as ordinary Promise settlement: a resolved source runs downstream fulfillment handlers, and a rejected source skips them and reaches downstream rejection handlers.
* {#s-nt8kv5 <arch} `then`, `catch`, and `finally` derived pledges MUST follow the same scoped-release and owned-child rules.
* {#m-jbygun} USER: "means do pact, if it times out, do alternate1, if it timesout do alternate ;" Context: for `pact.timeout( dtm, fAlternate1 ).timeout( dtm, fAlternate2 )`, run the original Pact, then each alternate only if the preceding action times out.
* {#m-4i95n0} USER: "Not an ordered queue, just a set of listeners who get notified when the alternate is started" Context: chained timeout calls register independent listeners for the alternate started by the preceding timeout.
* {#s-6j43fn <m-jbygun@c66a26f,m-4i95n0@ceed1af} A timeout wrapper waiting on a timeout-derived pledge MUST subscribe to that pledge's alternate-start events rather than start its deadline immediately.
* {#s-dt7q2k <m-4i95n0@ceed1af} Every timeout listener MUST start an independent deadline when the watched alternate starts, and one listener's registration MUST NOT consume or remove another listener.
* {#m-w31ca6} USER: "I think what happens is the release just releases the timeout, and nothing happens to pac0, pact1 and pact2b" Context: in the branch example where `pact2a` and `pact2b` both watch `pact1`, explicitly releasing `pact2a` should affect only its timeout.
* {#s-auq0eh <m-w31ca6@ed437e1} Releasing a timeout wrapper before its watched alternate starts MUST stop only that wrapper's timer and listener and MUST NOT release or settle its watched pledge or sibling timeout wrappers.
* {#s-gx7sgs <arch} Releasing a timeout wrapper MUST follow the existing derived-pledge release rules if its alternate has already returned an in-flight releasable child.
* {#s-qpspxy <arch} `then` and `catch` applied to a timeout-derived pledge MUST preserve ordinary derived-pledge settlement and release behavior.
* {#s-4mok44 <arch} `all`, `any`, `race`, and `allSettled` MUST collect members with their ordinary Promise result semantics.
* {#s-th1w4w <arch} A report-capable aggregate from the releasable-class factory MUST forward reports from progress-capable members as `{ task: n, report: x }` and MUST stop reporting after the aggregate settles.
* {#s-gaumrj <arch} Releasing an aggregate MUST request release from each pending releasable member it owns by default.
* {#s-wp3g6u <arch} `Pledge.borrowed( pledge )` MUST be unwrapped before collection and MUST include the pledge in aggregate results without transferring release ownership to the aggregate.
* {#s-o9htps <arch} Aggregate release MUST leave native Promise members running.
* {#s-fqoi9k <arch} A `race` MUST request release from its other pending owned members with reason `"race settled"` after its first member fulfills or rejects, and a cleanup refusal MUST NOT change the winner or escape as an unhandled rejection.
* {#s-wbk5vb <arch} An owned member's ordinary settlement MUST be allowed to settle its aggregate before aggregate release dispatch completes.
* {#s-8u7mja <arch} Aggregate release MUST await its owned members' release outcomes and, if any refusal occurs while the aggregate remains pending, MUST refuse with a member's refusal reason.
* {#s-ovfi4i <arch} `allSettled` MUST report actual member outcomes and MUST NOT synthesize release-status records.
* {#s-v1h4og <arch} Empty or never-settling aggregates MUST settle through the aggregate's own release pipeline without hanging.

## Error Handling

* {#s-2sl2fv <arch} Each pending owned member MUST receive an aggregate release request even when another member refuses.
* {#s-jdhywv <arch} A combined pledge in a chain MUST follow the same parent and derived-pledge release rules as any other pledge.

## Dependencies

* {#s-zljn1w <arch} Chain and aggregate behavior MUST use the release contract defined by the Pledge specification.
