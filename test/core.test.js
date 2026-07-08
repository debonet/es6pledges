"use strict";

const Pledge = require( "../src/es6pledges.js" );
const { PactResolve, PactReject } = require( "../src/clsPactWrappers.js" );
const fclassReleasable = require( "../src/fclassReleasable.js" );

const fpTick = () => new Promise(( fOk ) => setTimeout( fOk, 0 ));

test( "refusal: pact stays pending and work settles it", async () => {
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

test( "refusal via rejecting handler: pact stays pending", async () => {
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

test( "refusal precedence: settlement during the await wins", async () => {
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

test( "ordering: prior handlers fire before release fulfills", async () => {
	const vsLog = [];
	const pact = new Pledge(() => {});
	pact.then(() => { vsLog.push( "here1" ); });
	await pact.release( "x" ).then(() => { vsLog.push( "here2" ); });
	expect( vsLog ).toEqual([ "here1", "here2" ]);
});

test( "already settled: record returned, cleanup not invoked", async () => {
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

test( "release immediately after synchronous settle", async () => {
	let cCleanup = 0;
	const pact = new Pledge(( fResolve ) => {
		fResolve( "v" );
		return () => { cCleanup += 1; };
	});
	const a = await pact.release( "x" );
	expect( a ).toEqual({ sStatus: "resolved", x: "v" });
	expect( cCleanup ).toBe( 0 );
});

test( "async executor: release waits for the policy", async () => {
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

test( "error policy: every release rejects, pact untouched", async () => {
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

test( "error policy: cross-realm host DOMException refuses", async () => {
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

test( "non-function policy values mean no cleanup", async () => {
	for( const xPolicy of [ 42, "policy", { a: 1 }]){
		const pact = new Pledge(() => xPolicy );
		const a = await pact.release( "x" );
		expect( a ).toEqual({ sStatus: "resolved", x: "x" });
		await expect( pact ).resolves.toBe( "x" );
	}
});

test( "handler-settled: no dispatch", async () => {
	const errStop = new Error( "stopped" );
	const pact = new Pledge(( fResolve, fReject ) => {
		return () => { fReject( errStop ); };
	});
	const a = await pact.release( "x" );
	expect( a ).toEqual({ sStatus: "rejected", x: errStop });
});

test( "handler-settled via fResolve: no dispatch", async () => {
	const pact = new Pledge(( fResolve ) => {
		return () => { fResolve( "done" ); };
	});
	const a = await pact.release( "x" );
	expect( a ).toEqual({ sStatus: "resolved", x: "done" });
	await expect( pact ).resolves.toBe( "done" );
});

test( "cleanup-only handler: dispatch; return value discarded", async () => {
	const pact = new Pledge(() => {
		return () => "ignored";
	});
	const a = await pact.release( "x" );
	expect( a ).toEqual({ sStatus: "resolved", x: "x" });
	await expect( pact ).resolves.toBe( "x" );
});

test( "sync and async handlers behave identically", async () => {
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

test( "type dispatch", async () => {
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

test( "type dispatch: cross-realm host DOMException rejects", async () => {
	const controller = new AbortController();
	controller.abort();
	const xHostError = controller.signal.reason;
	expect( xHostError instanceof Error ).toBe( false );
	const a = await new Pledge(() => {}).release( xHostError );
	expect( a ).toEqual({ sStatus: "rejected", x: xHostError });
});

test( "wrappers precede bare Error; unwrap exactly once", async () => {
	const errWork = new Error( "boom" );
	expect( await new Pledge(() => {}).release( new PactResolve( errWork )))
		.toEqual({ sStatus: "resolved", x: errWork });
	const xInner = new PactReject( 1 );
	expect( await new Pledge(() => {}).release( new PactResolve( xInner )))
		.toEqual({ sStatus: "resolved", x: xInner });
});

test( "wrapper statics on the class", () => {
	expect( Pledge.PactResolve ).toBe( PactResolve );
	expect( Pledge.PactReject ).toBe( PactReject );
});

test( "verbs are sugar over release", async () => {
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

test( "all three verbs are refusable", async () => {
	const fxExecutorBusy = () => () => { throw new Error( "busy" ); };
	const pact1 = new Pledge( fxExecutorBusy );
	await expect( pact1.resolve( "v" )).rejects.toThrow( "busy" );
	const pact2 = new Pledge( fxExecutorBusy );
	await expect( pact2.reject( "e" )).rejects.toThrow( "busy" );
	const pact3 = new Pledge( fxExecutorBusy );
	await expect( pact3.fulfill( "v" )).rejects.toThrow( "busy" );
});

test( "concurrent release joins the in-flight pipeline", async () => {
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

test( "concurrent release joins an in-flight refusal", async () => {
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

test( "fresh pipeline after a refusal completes", async () => {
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

test( "releaseOn: bare abort rejects with the AbortError", async () => {
	const controller = new AbortController();
	const pact = new Pledge(() => {}).releaseOn( controller.signal );
	controller.abort();
	await expect( pact ).rejects.toMatchObject({ name: "AbortError" });
});

test( "releaseOn: abort with a value resolves", async () => {
	const controller = new AbortController();
	const pact = new Pledge(() => {}).releaseOn( controller.signal );
	controller.abort( "v" );
	await expect( pact ).resolves.toBe( "v" );
});

test( "releaseOn: AbortSignal.timeout rejects with TimeoutError", async () => {
	const pact = new Pledge(() => {}).releaseOn( AbortSignal.timeout( 5 ));
	await expect( pact ).rejects.toMatchObject({ name: "TimeoutError" });
});

test( "releaseOn: refusal leaves the pact pending", async () => {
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

test( "releaseOn: refused abort request escapes nothing", async () => {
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

test( "executor extra parameters pass through", () => {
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

test( "detachable orphans the foreign promise", async () => {
	let fOkForeign;
	const pForeign = new Promise(( fOk ) => { fOkForeign = fOk; });
	const pact = Pledge.detachable( pForeign );
	const a = await pact.release( "x" );
	expect( a ).toEqual({ sStatus: "resolved", x: "x" });
	fOkForeign( "late" );
	await fpTick();
	await expect( pact ).resolves.toBe( "x" );
});
