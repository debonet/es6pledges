"use strict";
const Pledge = require( "../src/es6pledges.js" );
const { PactResolve, PactReject } = require( "../src/clsPactWrappers.js" );
const fclassReleasable = require( "../src/fclassReleasable.js" );

const fpTick = () => new Promise(( fOk ) => setTimeout( fOk, 0 ));

// @proves s-w3t1e7@7c84835
// @proves s-54ppy0@ad1bc6a
// @proves s-ufa8eo@14b3539
// @proves s-3rlwg7@dd0b6fd
// @proves s-wwh5bl@2a13a52
// @proves s-an6o0r@40e294c
// @proves s-zljn1w@3a33e67
// @proves s-kpfv9n@6edcb83
// @proves s-an6o0r@40e294c
// @proves s-i6z7hw@f1906bc
// @proves s-3rlwg7@dd0b6fd
/* {#t-re6t46} */ test( "refusal: pact stays pending and work settles it", async () => {
	const vsLog = [];
	let fResolveWork;
	const pact = new Pledge(( fResolve ) => {
		fResolveWork = fResolve;
		return () => { throw new Error( "busy" ); };
	});
	pact.then(( x ) => { vsLog.push( "settled:" + x ); });
	await expect( pact.release( "x" )).rejects.toThrow( "busy" );
	expect( vsLog ).toEqual([]);
	fResolveWork( "done" );
	await expect( pact ).resolves.toBe( "done" );
	expect( vsLog ).toEqual([ "settled:done" ]);
});

// @proves s-54ppy0@ad1bc6a
// @proves s-kl16co@cbc4fe5
/* {#t-yhis2d} */ test( "refusal via rejecting handler: pact stays pending", async () => {
	const vsLog = [];
	const errBusy = new Error( "busy" );
	let fResolveWork;
	const pact = new Pledge(( fResolve ) => {
		fResolveWork = fResolve;
		return () => Promise.reject( errBusy );
	});
	pact.then(( x ) => { vsLog.push( "settled:" + x ); });
	await expect( pact.release( "x" )).rejects.toBe( errBusy );
	expect( vsLog ).toEqual([]);
	fResolveWork( "done" );
	await expect( pact ).resolves.toBe( "done" );
	expect( vsLog ).toEqual([ "settled:done" ]);
});

// @proves s-kl16co@cbc4fe5
// @proves s-54ppy0@ad1bc6a
/* {#t-23wxch} */ test( "refusal precedence: settlement during the await wins", async () => {
	const pact = new Pledge(( fResolve ) => {
		return () => {
			fResolve( "done" );
			throw new Error( "refused" );
		};
	});
	const a = await pact.release( "x" );
	expect( a ).toEqual({ sStatus: "resolved", x: "done" });

	const errWork = new Error( "boom" );
	const pact2 = new Pledge(( fResolve, fReject ) => {
		return async () => {
			fReject( errWork );
			throw new Error( "refused" );
		};
	});
	const a2 = await pact2.release( "x" );
	expect( a2 ).toEqual({ sStatus: "rejected", x: errWork });
});

// @proves s-xw1leu@3510438
/* {#t-0b8i0o} */ test( "ordering: prior handlers fire before release fulfills", async () => {
	const vsLog = [];
	const pact = new Pledge(() => {});
	pact.then(() => { vsLog.push( "here1" ); });
	await pact.release( "x" ).then(() => { vsLog.push( "here2" ); });
	expect( vsLog ).toEqual([ "here1", "here2" ]);
});

// @proves s-8d8ukc@2ec4135
/* {#t-923ww4} */ test( "already settled: record returned, cleanup not invoked", async () => {
	let cCleanup = 0;
	const pact = new Pledge(( fResolve ) => {
		fResolve( "v" );
		return () => { cCleanup += 1; };
	});
	await pact;
	const a = await pact.release( "x" );
	expect( a ).toEqual({ sStatus: "resolved", x: "v" });
	const a2 = await pact.release( "y" );
	expect( a2 ).toEqual({ sStatus: "resolved", x: "v" });
	expect( cCleanup ).toBe( 0 );
});

// @proves s-i6z7hw@f1906bc
/* {#t-omudmc} */ test( "release immediately after synchronous settle", async () => {
	let cCleanup = 0;
	const pact = new Pledge(( fResolve ) => {
		fResolve( "v" );
		return () => { cCleanup += 1; };
	});
	const a = await pact.release( "x" );
	expect( a ).toEqual({ sStatus: "resolved", x: "v" });
	expect( cCleanup ).toBe( 0 );
});

// @proves s-p1gq59@b3828f6
/* {#t-i650qj} */ test( "async executor: release waits for the policy", async () => {
	const vsLog = [];
	let fOkGate;
	const pGate = new Promise(( fOk ) => { fOkGate = fOk; });
	const pact = new Pledge( async () => {
		await pGate;
		vsLog.push( "acquired" );
		return ( xReason ) => { vsLog.push( "cleanup:" + xReason ); };
	});
	const pDone = pact.release( "x" ).then(( a ) => {
		vsLog.push( "released:" + a.sStatus + ":" + a.x );
	});
	await fpTick();
	expect( vsLog ).toEqual([]);
	fOkGate();
	await pDone;
	expect( vsLog ).toEqual([
		"acquired", "cleanup:x", "released:resolved:x"
	]);
});

// @proves s-bnexf4@5112807
// @proves s-3rlwg7@dd0b6fd
/* {#t-zlqj28} */ test( "error policy: every release rejects, pact untouched", async () => {
	const errPolicy = new Error( "unreleasable" );
	let fResolveWork;
	const pact = new Pledge(( fResolve ) => {
		fResolveWork = fResolve;
		return errPolicy;
	});
	await expect( pact.release( "x" )).rejects.toBe( errPolicy );
	await expect( pact.release( "y" )).rejects.toBe( errPolicy );
	fResolveWork( "done" );
	await expect( pact ).resolves.toBe( "done" );
});

// @proves s-bnexf4@5112807
/* {#t-y10ap3} */ test( "error policy: cross-realm host DOMException refuses", async () => {
	const controller = new AbortController();
	controller.abort();
	const xPolicy = controller.signal.reason;
	expect( xPolicy instanceof Error ).toBe( false );
	let fResolveWork;
	const pact = new Pledge(( fResolve ) => {
		fResolveWork = fResolve;
		return xPolicy;
	});
	await expect( pact.release( "x" )).rejects.toBe( xPolicy );
	fResolveWork( "done" );
	await expect( pact ).resolves.toBe( "done" );
});

// @proves s-b5i9df@300beec
/* {#t-9ly406} */ test( "non-function policy values mean no cleanup", async () => {
	for( const xPolicy of [ 42, "policy", { a: 1 }]){
		const pact = new Pledge(() => xPolicy );
		const a = await pact.release( "x" );
		expect( a ).toEqual({ sStatus: "resolved", x: "x" });
		await expect( pact ).resolves.toBe( "x" );
	}
});

// @proves s-ao340i@d43d653
// @proves s-nayp4j@2b2105a
// @proves s-2s1vq2@7d8fefe
/* {#t-0j89xp} */ test( "handler-settled: no dispatch", async () => {
	const errStop = new Error( "stopped" );
	const pact = new Pledge(( fResolve, fReject ) => {
		return () => { fReject( errStop ); };
	});
	const a = await pact.release( "x" );
	expect( a ).toEqual({ sStatus: "rejected", x: errStop });
});

// @proves s-ao340i@d43d653
/* {#t-2cq3ha} */ test( "handler-settled via fResolve: no dispatch", async () => {
	const pact = new Pledge(( fResolve ) => {
		return () => { fResolve( "done" ); };
	});
	const a = await pact.release( "x" );
	expect( a ).toEqual({ sStatus: "resolved", x: "done" });
	await expect( pact ).resolves.toBe( "done" );
});

// @proves s-nayp4j@2b2105a
/* {#t-wxhlxf} */ test( "cleanup-only handler: dispatch; return value discarded", async () => {
	const pact = new Pledge(() => {
		return () => "ignored";
	});
	const a = await pact.release( "x" );
	expect( a ).toEqual({ sStatus: "resolved", x: "x" });
	await expect( pact ).resolves.toBe( "x" );
});

// @proves s-ao340i@d43d653
/* {#t-vvy8mb} */ test( "sync and async handlers behave identically", async () => {
	const vsLog = [];
	const pactSync = new Pledge(() => {
		return ( xReason ) => { vsLog.push( "sync:" + xReason ); };
	});
	const pactAsync = new Pledge(() => {
		return async ( xReason ) => { vsLog.push( "async:" + xReason ); };
	});
	expect( await pactSync.release( "x" ))
		.toEqual({ sStatus: "resolved", x: "x" });
	expect( await pactAsync.release( "x" ))
		.toEqual({ sStatus: "resolved", x: "x" });
	expect( vsLog ).toEqual([ "sync:x", "async:x" ]);
});

// @proves s-idx8x6@032ad4f
// @proves s-p0mc6c@cf78fe1
/* {#t-6u18e2} */ test( "type dispatch", async () => {
	const errWork = new Error( "boom" );
	expect( await new Pledge(() => {}).release( "v" ))
		.toEqual({ sStatus: "resolved", x: "v" });
	expect( await new Pledge(() => {}).release( errWork ))
		.toEqual({ sStatus: "rejected", x: errWork });
	expect( await new Pledge(() => {}).release( new PactResolve( "v" )))
		.toEqual({ sStatus: "resolved", x: "v" });
	expect( await new Pledge(() => {}).release( new PactReject( "e" )))
		.toEqual({ sStatus: "rejected", x: "e" });
});

// @proves s-p0mc6c@cf78fe1
/* {#t-kbcz03} */ test( "type dispatch: cross-realm host DOMException rejects", async () => {
	const controller = new AbortController();
	controller.abort();
	const xHostError = controller.signal.reason;
	expect( xHostError instanceof Error ).toBe( false );
	const a = await new Pledge(() => {}).release( xHostError );
	expect( a ).toEqual({ sStatus: "rejected", x: xHostError });
});

// @proves s-6ffcnt@ae107c2
/* {#t-693399} */ test( "wrappers precede bare Error; unwrap exactly once", async () => {
	const errWork = new Error( "boom" );
	expect( await new Pledge(() => {}).release( new PactResolve( errWork )))
		.toEqual({ sStatus: "resolved", x: errWork });
	const xInner = new PactReject( 1 );
	expect( await new Pledge(() => {}).release( new PactResolve( xInner )))
		.toEqual({ sStatus: "resolved", x: xInner });
});

// @proves s-mwx0rt@c71b3f7
// @proves s-rmmkkb@34764f0
/* {#t-ba9eo5} */ test( "wrapper statics on the class", () => {
	expect( Pledge.PactResolve ).toBe( PactResolve );
	expect( Pledge.PactReject ).toBe( PactReject );
	const aResolve = new PactResolve( "resolved" );
	const aReject = new PactReject( "rejected" );
	expect( aResolve ).toBeInstanceOf( Error );
	expect( aReject ).toBeInstanceOf( Error );
	expect( aResolve.message ).toBe( "pact resolved" );
	expect( aReject.message ).toBe( "pact rejected" );
	expect( require( "@debonet/es6pledges/wrappers" ).PactResolve )
		.toBe( PactResolve );
});

// @proves s-zsnr6j@0fb93dd
// @proves s-7hqmb0@3e63bf7
/* {#t-kt45lf} */ test( "verbs are sugar over release", async () => {
	const pact1 = new Pledge(() => {});
	expect( await pact1.resolve( "v" ))
		.toEqual({ sStatus: "resolved", x: "v" });
	await expect( pact1 ).resolves.toBe( "v" );

	const pact2 = new Pledge(() => {});
	expect( await pact2.reject( "e" ))
		.toEqual({ sStatus: "rejected", x: "e" });
	await expect( pact2 ).rejects.toBe( "e" );

	const pact3 = new Pledge(() => {});
	expect( await pact3.fulfill( "v" ))
		.toEqual({ sStatus: "resolved", x: "v" });
});

// @proves s-zsnr6j@0fb93dd
/* {#t-hlkq62} */ test( "all three verbs are refusable", async () => {
	const fxExecutorBusy = () => () => { throw new Error( "busy" ); };
	const pact1 = new Pledge( fxExecutorBusy );
	await expect( pact1.resolve( "v" )).rejects.toThrow( "busy" );
	const pact2 = new Pledge( fxExecutorBusy );
	await expect( pact2.reject( "e" )).rejects.toThrow( "busy" );
	const pact3 = new Pledge( fxExecutorBusy );
	await expect( pact3.fulfill( "v" )).rejects.toThrow( "busy" );
});

// @proves s-x3djtu@ef325c1
/* {#t-hyyx66} */ test( "concurrent release joins the in-flight pipeline", async () => {
	const vsLog = [];
	let fOkGate;
	const pGate = new Promise(( fOk ) => { fOkGate = fOk; });
	const pact = new Pledge(() => {
		return async ( xReason ) => {
			vsLog.push( "cleanup:" + xReason );
			await pGate;
		};
	});
	const pa1 = pact.release( "a" );
	const pa2 = pact.release( "b" );
	fOkGate();
	const a1 = await pa1;
	const a2 = await pa2;
	expect( a1 ).toEqual({ sStatus: "resolved", x: "a" });
	expect( a2 ).toBe( a1 );
	expect( vsLog ).toEqual([ "cleanup:a" ]);
});

// @proves s-x3djtu@ef325c1
/* {#t-158h9m} */ test( "concurrent release joins an in-flight refusal", async () => {
	const vsLog = [];
	let fOkGate;
	const pGate = new Promise(( fOk ) => { fOkGate = fOk; });
	const errBusy = new Error( "busy" );
	const pact = new Pledge(() => {
		return async ( xReason ) => {
			vsLog.push( "cleanup:" + xReason );
			await pGate;
			throw errBusy;
		};
	});
	const pa1 = pact.release( "a" );
	const pa2 = pact.release( "b" );
	fOkGate();
	await expect( pa1 ).rejects.toBe( errBusy );
	await expect( pa2 ).rejects.toBe( errBusy );
	expect( vsLog ).toEqual([ "cleanup:a" ]);
});

// @proves s-x3djtu@ef325c1
/* {#t-ix377i} */ test( "fresh pipeline after a refusal completes", async () => {
	let cCall = 0;
	const pact = new Pledge(() => {
		return () => {
			cCall += 1;
			if( cCall === 1 ){
				throw new Error( "not yet" );
			}
		};
	});
	await expect( pact.release( "x" )).rejects.toThrow( "not yet" );
	const a = await pact.release( "y" );
	expect( cCall ).toBe( 2 );
	expect( a ).toEqual({ sStatus: "resolved", x: "y" });
});

// @proves s-9db0qy@e6c1b85
// @proves s-l23x4k@15a23b0
/* {#t-sk4xpv} */ test( "releaseOn: bare abort rejects with the AbortError", async () => {
	const controller = new AbortController();
	const pact = new Pledge(() => {}).releaseOn( controller.signal );
	controller.abort();
	await expect( pact ).rejects.toMatchObject({ name: "AbortError" });
});

// @proves s-9db0qy@e6c1b85
/* {#t-5slojh} */ test( "releaseOn: abort with a value resolves", async () => {
	const controller = new AbortController();
	const pact = new Pledge(() => {}).releaseOn( controller.signal );
	controller.abort( "v" );
	await expect( pact ).resolves.toBe( "v" );
});

// @proves s-9db0qy@e6c1b85
/* {#t-rzl9wg} */ test( "releaseOn: AbortSignal.timeout rejects with TimeoutError", async () => {
	const pact = new Pledge(() => {}).releaseOn( AbortSignal.timeout( 5 ));
	await expect( pact ).rejects.toMatchObject({ name: "TimeoutError" });
});

// @proves s-m4id0k@7dcf5fe
/* {#t-5bjiap} */ test( "releaseOn: refusal leaves the pact pending", async () => {
	let bSettled = false;
	const controller = new AbortController();
	const pact = new Pledge(() => {
		return () => { throw new Error( "busy" ); };
	}).releaseOn( controller.signal );
	pact.then(
		() => { bSettled = true; },
		() => { bSettled = true; }
	);
	controller.abort();
	await fpTick();
	expect( bSettled ).toBe( false );
});

// @proves s-m4id0k@7dcf5fe
/* {#t-y1o3zy} */ test( "releaseOn: refused abort request escapes nothing", async () => {
	const vxEscape = [];
	const fCapture = ( x ) => { vxEscape.push( x ); };
	process.on( "unhandledRejection", fCapture );
	process.on( "uncaughtException", fCapture );
	const controller = new AbortController();
	const pact = new Pledge(() => {
		return () => { throw new Error( "busy" ); };
	}).releaseOn( controller.signal );
	controller.abort();
	await fpTick();
	await fpTick();
	process.off( "unhandledRejection", fCapture );
	process.off( "uncaughtException", fCapture );
	expect( vxEscape ).toEqual([]);
	await expect( pact.release( "x" )).rejects.toThrow( "busy" );
});

// @proves s-dnhuew@868da9f
// @proves s-kpfv9n@6edcb83
/* {#t-owpp5c} */ test( "executor extra parameters pass through", () => {
	class PromiseReporting extends Promise {
		constructor( fxExecutor ){
			super(( fResolve, fReject ) => {
				fxExecutor( fResolve, fReject, "report" );
			});
		}
	}
	const Pact = fclassReleasable( PromiseReporting );
	let sReport;
	const pact = new Pact(( fResolve, fReject, s ) => { sReport = s; });
	expect( sReport ).toBe( "report" );
	expect( pact ).toBeInstanceOf( PromiseReporting );
});

// @proves s-v72cic@db1c914
// @proves s-cshc3i@f357971
/* {#t-bxk7tn} */ test( "detachable orphans the foreign promise", async () => {
	let fOkForeign;
	const pForeign = new Promise(( fOk ) => { fOkForeign = fOk; });
	const pact = Pledge.detachable( pForeign );
	const a = await pact.release( "x" );
	expect( a ).toEqual({ sStatus: "resolved", x: "x" });
	fOkForeign( "late" );
	await fpTick();
	await expect( pact ).resolves.toBe( "x" );
});

// @proves s-vupy6j@127a6cb
/* {#t-bcyucu} */ test( "executor throws and rejection callbacks reject normally", async () => {
	const errThrown = new Error( "executor threw" );
	const pactThrown = new Pledge(() => { throw errThrown; });
	await expect( pactThrown ).rejects.toBe( errThrown );
	const errRejected = new Error( "executor rejected" );
	const pactRejected = new Pledge(( fResolve, fReject ) => {
		fReject( errRejected );
	});
	await expect( pactRejected ).rejects.toBe( errRejected );
});
