# es6pledges v4 — Migration from v3

## Breaking change: combinator member ownership

`Pledge.all`, `any`, `race`, and `allSettled` now own releasable members by default. Releasing an aggregate requests release from each pending owned member. If a member's release policy refuses, the aggregate release rejects with that refusal unless the aggregate settles while the release requests are in flight.

Use `Pledge.borrowed( pledge )` when a member is shared or must remain under caller control. The wrapper is removed before collection, so the member still contributes to results and reports. Native Promises have no release contract and are never cancelled.

```javascript
const pledgeResult = Pledge.all([
	Pledge.borrowed( pledgeShared ),
	pledgeOwned
]);
```

`Pact.borrowed( pact )` provides the same opt-out for es6pacts.

## Race cleanup

When the first `race` member fulfills or rejects, the race requests release from its other pending owned members with the reason `"race settled"`. A refusal during this cleanup does not change the winner. Borrowed members are left running.

## Aggregate release results

Owned members settle through their own release pipelines. Their settlements flow through the collector using ordinary Promise semantics and can settle the aggregate before its own release dispatch. The aggregate's `release()` promise reports whichever settlement actually wins. For example, releasing two owned members in an `all` aggregate with a resolve-flavored reason normally produces the `all` result array; borrowed pending members may leave the aggregate pending until its own dispatch.

No synthetic `released-fulfilled` or `released-rejected` records are introduced by `allSettled`; its records describe actual member outcomes.

## Release notes

* Both packages move from `3.x` to `4.0.0` because the default ownership behavior can change whether caller-supplied releasable work continues after aggregate release.
* es6pacts 4.x depends on es6pledges `^4.0.0` for this behavior.
