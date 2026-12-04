// v2 continuity suite, ported per specs/v3-v2compat.md from
// /Users/jsd/@aios/tmp/v2ref/es6pledges/test/Pledge.test.js
// (read-only reference). Disposition: 7 PORT, 7 ADAPT, 2 DROP.
//
// PORT (mechanical API edits only): "simple resolve"; the duplicate
// "simple resolve" renamed "simple reject"; "simple then release";
// "any resolve"; "any but all rejected"; "allSettled resolve/reject";
// "delayed cancel resolve".
//
// ADAPT (assertions preserved verbatim): "simple catch reject",
// "then chains all release", "simple then/catch reject" re-express
// release-the-chain-tail as hold-and-release-the-SOURCE
// (specs/v3-chains-combinators.md, rule 4); "all resolve",
// "all reject", "race resolve", "race reject" release MEMBERS
// (specs/v3-chains-combinators.md, Combinators).
//
// DROP: "allSettled resolve" and "allSettled reject" asserted the
// synthesized released-fulfilled / released-rejected pseudo-records,
// DELETED per specs/v3-chains-combinators.md (Combinators, allSettled
// bullet) and specs/v3-migration.md (Breaking Changes, "allSettled
// release"). Replacement-rule coverage, green in the v3 suites:
// test/regressions.test.js "Defect 3 — allSettled, re-derived" and
// the ownership and settlement matrix in test/combinators.test.js.
//
// The setTimeout shim below unrefs timers so the pinned 10-second
// timers left running by these compatibility cases do not stall
// jest's process exit; unref never changes when a timer fires during
// the run.

const Pledge = require( "../src/es6pledges.js" );

const fxTimeoutGlobal = global.setTimeout;

beforeAll(() => {
	global.setTimeout = ( f, dtm, ...vxArg ) => {
		const timeout = fxTimeoutGlobal( f, dtm, ...vxArg );
		timeout.unref?.();
		return timeout;
	};
});

afterAll(() => {
	global.setTimeout = fxTimeoutGlobal;
});

function fpPledgeDelay( dtm ){
	return new Pledge(( fResolve, fReject ) => {
		const timeout = setTimeout(() => { fResolve( "finishedPledge" ); }, dtm );
		return () => clearTimeout( timeout );
	});
}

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

// --------------------------------------------
// @proves s-7hqmb0@3e63bf7
/* {#t-3gefrc} */ test( "simple resolve", async () => {
	const p1 = fpPledgeDelay( 10000 );
	p1.resolve("faster");
	const s = await	p1;
	expect( s ).toBe( "faster" );
});

// --------------------------------------------
// @proves s-7hqmb0@3e63bf7
/* {#t-yl7qa9} */ test( "simple reject", async () => {
	const p1 = fpPledgeDelay( 10000 );
	p1.reject( "faster" );
	let s;
	try {
		s = await	p1;
	}
	catch( err ){
		s = err;
	}
	expect( s ).toBe( "faster" );
});

// --------------------------------------------
// @proves s-nt8kv5@466c2f1
/* {#t-l7jf2i} */ test( "simple then release", async () => {
	const p1 = fpPledgeDelay( 10000 );

	p1.resolve("faster");

	const s = await	p1.then( x => "resolved1" + x );

	expect( s ).toBe( "resolved1faster" );
});

// --------------------------------------------
// @proves s-nt8kv5@466c2f1
/* {#t-aq2ola} */ test( "simple catch reject", async () => {
	const p0 = fpPledgeDelay( 10000 );
	const p1 = p0
		.catch( x => "first catch runs "+ x );

	p0.reject("faster");

	const p2 = p1.catch( x => "later catch does not run " + x );
	const s = await p2;

	expect( s ).toBe( "first catch runs faster" );
});

// --------------------------------------------
// @proves s-l4jorl@f026eec
/* {#t-2rdwbt} */ test( "then chains all release", async () => {
	const p0 = fpPledgeDelay( 10000 );
	const p1 = p0
		.then( x => "first then, " + x );

	p0.resolve("faster");

	const s = await	p1.then( x => "second then, " + x );

	expect( s ).toBe( "second then, first then, faster" );
});


// --------------------------------------------
// @proves s-l4jorl@f026eec
/* {#t-46j8a3} */ test( "simple then/catch reject", async () => {
	const p0 = fpPledgeDelay( 10000 );
	const p1 = p0
		.then( x => "resolved1"+ x )
		.catch( x => "first catch runs "+ x );

	p0.reject("faster");

	const p2 = p1.catch( x => "later catch does not run " + x );
	const s = await p2;

	expect( s ).toBe( "first catch runs faster" );
});

// --------------------------------------------
// @proves s-4mok44@1bfbf3b
/* {#t-z52u60} */ test( "all resolve", async () => {
	const p1 = fpPledgeDelay( 10000 );
	const p2 = fpPledgeDelay( 10000 );
	const pBatch = Pledge.all([ p1, p2 ])
		.then( x => { return { resolvedBatch : x }})
		.catch( x => { return { rejectedBatch : x }})

	p1.resolve("faster");
	p2.resolve("faster");
	const s = await	pBatch;

	expect( s ).toStrictEqual({ resolvedBatch : [ "faster" , "faster" ]});
});

// --------------------------------------------
// @proves s-4mok44@1bfbf3b
/* {#t-rvb7jr} */ test( "all reject", async () => {
	const p1 = fpPledgeDelay( 10000 );
	const p2 = fpPledgeDelay( 10000 );
	const pBatch = Pledge.all([ p1, p2 ])
		.then( x => { return { resolvedBatch : x }})
		.catch( x => { return { rejectedBatch : x }})

	p1.reject("faster");
	const s = await	pBatch.catch( x => x );

	expect( s ).toStrictEqual({ rejectedBatch : "faster" });
});

// --------------------------------------------
// @proves s-4mok44@1bfbf3b
/* {#t-4tewfo} */ test( "any resolve", async () => {
	const p1 = fpPledgeDelay( 10000 );
	const p2 = fpPledgeDelay( 10000 );
	const pBatch = Pledge.any([ p1, p2 ])
		.then( x => { return { resolvedBatch : x }})
		.catch( x => { return { rejectedBatch : x }})

	p1.resolve("faster");

	const s = await	pBatch;

	expect( s ).toStrictEqual({ resolvedBatch : "faster" });

});

// --------------------------------------------
// @proves s-4mok44@1bfbf3b
/* {#t-j4ai5s} */ test( "any but all rejected", async () => {
	const p1 = fpPledgeDelay( 10000 );
	const p2 = fpPledgeDelay( 10000 );
	const pBatch = Pledge.any([ p1, p2 ])
		.then( x => "resolvedBatch:"+ x )
		.catch( x => "rejectedBatch:"+ x );

	p2.reject("faster");
	p1.reject("faster");
	const s = await	pBatch;

	expect( s ).toBe( "rejectedBatch:AggregateError: All promises were rejected" );
});

// --------------------------------------------
// @proves s-4mok44@1bfbf3b
/* {#t-wa80c7} */ test( "race resolve", async () => {
	const p1 = fpPledgeDelay( 10000 );
	const p2 = fpPledgeDelay( 10000 );
	const pBatch = Pledge.race([ p1, p2 ])
		.then( x => { return { resolvedBatch : x }})
		.catch( x => { return { rejectedBatch : x }})

	p1.resolve("faster");
	const s = await	pBatch;

	expect( s ).toStrictEqual({ resolvedBatch : "faster" });
});

// --------------------------------------------
// @proves s-4mok44@1bfbf3b
/* {#t-7q0xrv} */ test( "race reject", async () => {
	const p1 = fpPledgeDelay( 10000 );
	const p2 = fpPledgeDelay( 10000 );
	const pBatch = Pledge.race([ p1, p2 ])
		.then( x => { return { resolvedBatch : x }})
		.catch( x => { return { rejectedBatch : x }})

	p1.reject("faster");
	const s = await	pBatch;

	expect( s ).toStrictEqual({ rejectedBatch : "faster" });
});

// --------------------------------------------
// @proves s-4mok44@1bfbf3b
// @proves s-ovfi4i@2e20a03
/* {#t-1zmc9v} */ test( "allSettled resolve/reject", async () => {
	const p1 = fpPledgeDelay( 10000 );
	const p2 = fpPledgeDelay( 10000 );
	const pBatch = Pledge.allSettled([ p1, p2 ])

	p1.reject("faster");
	p2.resolve("faster");
	const x = await	pBatch;

	expect( x ).toStrictEqual([
    {
      "status": "rejected",
      "reason": "faster",
    },
    {
      "status": "fulfilled",
      "value": "faster",
		}
	]);
});


// --------------------------------------------
// @proves s-idx8x6@032ad4f
/* {#t-25s53a} */ test( "delayed cancel resolve", async () => {
	const p1 = fpPledgeDelayWithDelayedCancel( 10000, "delayed" );
	p1.resolve("faster");
	const s = await	p1;
	expect( s ).toBe( "delayedfaster" );
});
