"use strict";

const Pledge = require( "../src/es6pledges.js" );

const fpTick = () => new Promise(( fOk ) => setTimeout( fOk, 0 ));

test( "defect 1: release works after fResolve of a pending thenable",
	async () => {
		const vsLog = [];
		const pxNever = new Promise(() => {});
		const pact = new Pledge(( fResolve ) => {
			fResolve( pxNever );
			return ( xReason ) => { vsLog.push( "cleanup:" + xReason ); };
		});
		const a = await pact.release( "x" );
		expect( vsLog ).toEqual([ "cleanup:x" ]);
		expect( a ).toEqual({ sStatus: "resolved", x: "x" });
		await expect( pact ).resolves.toBe( "x" );
});

test( "defect 2: owned child policy is reachable", async () => {
	const vsLog = [];
	const p1 = new Pledge(( fResolve ) => { fResolve( "v" ); });
	const p2 = p1.then(() => new Pledge(() => {
		return ( xReason ) => { vsLog.push( "child:" + xReason ); };
	}));
	await p1;
	await fpTick();
	await p2.release( "stop" );
	expect( vsLog ).toEqual([ "child:stop" ]);
});

test( "defect 3: allSettled aggregate releases owned pending members", async () => {
	const vsLog = [];
	const errWork = new Error( "e" );
	const pactResolved = new Pledge(( fResolve ) => { fResolve( "ok" ); });
	const pactRejected = new Pledge(( fResolve, fReject ) => {
		fReject( errWork );
	});
	let fResolvePending;
	const pactPending = new Pledge(( fResolve ) => {
		fResolvePending = fResolve;
		return ( xReason ) => { vsLog.push( "pending:" + xReason ); };
	});
	const pactBatch = Pledge.allSettled([
		pactResolved, pactRejected, pactPending
	]);
	const a = await pactBatch.release( "x" );
	expect( a ).toEqual({ sStatus: "resolved", x: [
		{ status : "fulfilled", value : "ok" },
		{ status : "rejected", reason : errWork },
		{ status : "fulfilled", value : "x" }
	] });
	await expect( pactBatch ).resolves.toEqual( a.x );
	expect( vsLog ).toEqual([ "pending:x" ]);
	await expect( pactResolved ).resolves.toBe( "ok" );
	await expect( pactRejected ).rejects.toBe( errWork );
	await expect( pactPending ).resolves.toBe( "x" );
});

test( "defect 4: release always returns a promise of a record", async () => {
	const pactSettled = new Pledge(( fResolve ) => { fResolve( "v" ); });
	await pactSettled;
	const pa1 = pactSettled.release( "x" );
	expect( pa1 ).toBeInstanceOf( Promise );
	expect( await pa1 ).toEqual({ sStatus: "resolved", x: "v" });

	const pactBusy = new Pledge(() => {
		return () => { throw new Error( "busy" ); };
	});
	const pa2 = pactBusy.release( "x" );
	expect( pa2 ).toBeInstanceOf( Promise );
	await expect( pa2 ).rejects.toThrow( "busy" );

	const pactPlain = new Pledge(() => {});
	const pa3 = pactPlain.release( "x" );
	expect( pa3 ).toBeInstanceOf( Promise );
	expect( await pa3 ).toEqual({ sStatus: "resolved", x: "x" });

	const pactParent = new Pledge(( fResolve ) => { fResolve( "v" ); });
	const pactDerived = pactParent.then(( x ) => x );
	const pa4 = pactDerived.release( "x" );
	expect( pa4 ).toBeInstanceOf( Promise );
	expect( await pa4 ).toEqual({ sStatus: "resolved", x: "x" });

	const pactBatch = Pledge.all([ new Pledge(() => {})]);
	const pa5 = pactBatch.release( "x" );
	expect( pa5 ).toBeInstanceOf( Promise );
	expect( await pa5 ).toEqual({ sStatus: "resolved", x: [ "x" ] });
});

test( "defect 5: combined release releases owned members", async () => {
	const vsLog = [];
	let bSettled1 = false;
	let bSettled2 = false;
	const pact1 = new Pledge(() => {
		return () => { vsLog.push( "p1" ); };
	});
	const pact2 = new Pledge(() => {
		return () => { vsLog.push( "p2" ); };
	});
	pact1.then(() => { bSettled1 = true; }, () => { bSettled1 = true; });
	pact2.then(() => { bSettled2 = true; }, () => { bSettled2 = true; });
	const pactBatch = Pledge.all([ pact1, pact2 ]);
	const a = await pactBatch.release( "x" );
	expect( a ).toEqual({ sStatus: "resolved", x: [ "x", "x" ] });
	await fpTick();
	expect( vsLog ).toEqual([ "p1", "p2" ]);
	expect( bSettled1 ).toBe( true );
	expect( bSettled2 ).toBe( true );
});

test( "defect 6: releasing a derived pact runs no handler", async () => {
	const vsLog = [];
	let bSettled1 = false;
	let fResolveWork;
	const p1 = new Pledge(( fResolve ) => {
		fResolveWork = fResolve;
		return () => { vsLog.push( "policy1" ); };
	});
	const p2 = p1.then(( x ) => { vsLog.push( "then:" + x ); });
	p1.then(() => { bSettled1 = true; });
	await p2.release( "x" );
	await fpTick();
	expect( vsLog ).toEqual([]);
	expect( bSettled1 ).toBe( false );
	fResolveWork( "v" );
	await expect( p1 ).resolves.toBe( "v" );
	await fpTick();
	expect( vsLog ).toEqual([]);
	expect( bSettled1 ).toBe( true );

	let fOkPlain;
	const p3 = new Pledge(( fResolve ) => { fResolve( "v" ); });
	const p4 = p3.then(() => new Promise(( fOk ) => { fOkPlain = fOk; }));
	await p3;
	await fpTick();
	expect( await p4.release( "x" ))
		.toEqual({ sStatus: "resolved", x: "x" });
	fOkPlain( "late" );
	await fpTick();
	await expect( p4 ).resolves.toBe( "x" );
});
