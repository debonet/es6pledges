"use strict";
const Pledge = require( "../src/es6pledges.js" );

const fpTick = () => new Promise(( fOk ) => setTimeout( fOk, 0 ));

// @proves s-rnwwny@d7e9cf9
// @proves s-kpfv9n@6edcb83
/* {#t-99fnuh} */ test( "defect 1: release works after fResolve of a pending thenable",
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

// @proves s-59wkpw@34b7f8d
/* {#t-7wua21} */ test( "the first outcome wins a pending thenable release race", async () => {
	let fResolveThenable;
	const pThenable = new Promise(( fResolve ) => {
		fResolveThenable = fResolve;
	});
	const pact = new Pledge(( fResolve ) => {
		fResolve( pThenable );
	});
	fResolveThenable( "natural" );
	await Promise.resolve();
	await expect( pact.release( "release" )).resolves.toEqual({
		sStatus: "resolved",
		x: "natural"
	});
	await expect( pact ).resolves.toBe( "natural" );
});

// @proves s-sqtjr1@0694b52
/* {#t-afaxmk} */ test( "defect 2: owned child policy is reachable", async () => {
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

// @proves s-gaumrj@24a2153
// @proves s-ovfi4i@2e20a03
/* {#t-dfiokk} */ test( "defect 3: allSettled aggregate releases owned pending members", async () => {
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

// @proves s-w3t1e7@7c84835
// @proves s-eu39cg@17db68d
// @proves s-3rlwg7@dd0b6fd
/* {#t-ogebv7} */ test( "defect 4: release always returns a promise of a record", async () => {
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

	const errRejected = new Error( "settlement" );
	const pactRejected = new Pledge(( fResolve, fReject ) => {
		fReject( errRejected );
	});
	await expect( pactRejected.release( "x" )).resolves.toEqual({
		sStatus: "rejected", x: errRejected
	});
	await expect( pactRejected ).rejects.toBe( errRejected );
});

// @proves s-gaumrj@24a2153
// @proves s-zljn1w@3a33e67
// @proves s-ketkpl@1b53d87
/* {#t-rp9htc} */ test( "defect 5: combined release releases owned members", async () => {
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

// @proves s-wq83md@414a907
/* {#t-w2q3w1} */ test( "defect 6: releasing a derived pact runs no handler", async () => {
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
