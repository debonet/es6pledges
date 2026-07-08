"use strict";

const Pledge = require( "../src/es6pledges.js" );
const fclassReleasable = require( "../src/fclassReleasable.js" );

const fpTick = () => new Promise(( fOk ) => setTimeout( fOk, 0 ));

test( "ancestor untouched, sibling consumer", async () => {
	const vsLog = [];
	let fResolveWork;
	const p1 = new Pledge(( fResolve ) => {
		fResolveWork = fResolve;
		return ( xReason ) => { vsLog.push( "policy1:" + xReason ); };
	});
	p1.then(( x ) => { vsLog.push( "done1:" + x ); });
	const p2 = p1.then(( x ) => "f:" + x );
	const a = await p2.release( "x" );
	expect( a ).toEqual({ sStatus: "resolved", x: "x" });
	await expect( p2 ).resolves.toBe( "x" );
	await fpTick();
	expect( vsLog ).toEqual([]);
	fResolveWork( "v" );
	await expect( p1 ).resolves.toBe( "v" );
	expect( vsLog ).toEqual([ "done1:v" ]);
});

test( "released derived pact skips its then handler", async () => {
	let bRan = false;
	let fResolveWork;
	const p1 = new Pledge(( fResolve ) => { fResolveWork = fResolve; });
	const p2 = p1.then(() => { bRan = true; });
	await p2.release( "x" );
	fResolveWork( "v" );
	await expect( p1 ).resolves.toBe( "v" );
	await fpTick();
	expect( bRan ).toBe( false );
	await expect( p2 ).resolves.toBe( "x" );
});

test( "released derived pact skips its catch handler", async () => {
	let bRan = false;
	let fRejectWork;
	const errWork = new Error( "boom" );
	const p1 = new Pledge(( fResolve, fReject ) => {
		fRejectWork = fReject;
	});
	const p2 = p1.catch(() => { bRan = true; });
	await p2.release( "x" );
	fRejectWork( errWork );
	await expect( p1 ).rejects.toBe( errWork );
	await fpTick();
	expect( bRan ).toBe( false );
	await expect( p2 ).resolves.toBe( "x" );
});

test( "owned child: release delegates to the child pipeline", async () => {
	const vsLog = [];
	let pactChild;
	const p1 = new Pledge(( fResolve ) => { fResolve( "v" ); });
	const p2 = p1.then(() => {
		pactChild = new Pledge(() => {
			return ( xReason ) => { vsLog.push( "child:" + xReason ); };
		});
		return pactChild;
	});
	await p1;
	await fpTick();
	const a = await p2.release( "stop" );
	expect( vsLog ).toEqual([ "child:stop" ]);
	expect( a ).toEqual({ sStatus: "resolved", x: "stop" });
	await expect( pactChild ).resolves.toBe( "stop" );
	await expect( p2 ).resolves.toBe( "stop" );
});

test( "owned child refusal propagates to the caller only", async () => {
	let pactChild;
	let fResolveChild;
	const p1 = new Pledge(( fResolve ) => { fResolve( "v" ); });
	const p2 = p1.then(() => {
		pactChild = new Pledge(( fResolve ) => {
			fResolveChild = fResolve;
			return () => { throw new Error( "child busy" ); };
		});
		return pactChild;
	});
	await p1;
	await fpTick();
	await expect( p2.release( "stop" )).rejects.toThrow( "child busy" );
	fResolveChild( "done" );
	await expect( pactChild ).resolves.toBe( "done" );
	await expect( p2 ).resolves.toBe( "done" );
});

test( "cross-factory owned child: delegated, refusal propagates", async () => {
	const Pact = fclassReleasable( Promise );
	const vsLog = [];
	let pactChild;
	let fResolveChild;
	const p1 = new Pledge(( fResolve ) => { fResolve( "v" ); });
	const p2 = p1.then(() => {
		pactChild = new Pact(( fResolve ) => {
			fResolveChild = fResolve;
			return ( xReason ) => {
				vsLog.push( "child:" + xReason );
				throw new Error( "child busy" );
			};
		});
		return pactChild;
	});
	await p1;
	await fpTick();
	await expect( p2.release( "stop" )).rejects.toThrow( "child busy" );
	expect( vsLog ).toEqual([ "child:stop" ]);
	fResolveChild( "done" );
	await expect( pactChild ).resolves.toBe( "done" );
	await expect( p2 ).resolves.toBe( "done" );
});

test( "cross-factory owned child consent settles by adoption", async () => {
	const Pact = fclassReleasable( Promise );
	const vsLog = [];
	let pactChild;
	const p1 = new Pledge(( fResolve ) => { fResolve( "v" ); });
	const p2 = p1.then(() => {
		pactChild = new Pact(() => {
			return ( xReason ) => { vsLog.push( "child:" + xReason ); };
		});
		return pactChild;
	});
	await p1;
	await fpTick();
	const a = await p2.release( "stop" );
	expect( vsLog ).toEqual([ "child:stop" ]);
	expect( a ).toEqual({ sStatus: "resolved", x: "stop" });
	await expect( pactChild ).resolves.toBe( "stop" );
	await expect( p2 ).resolves.toBe( "stop" );
});

test( "plain thenable with release: fulfillment consents", async () => {
	const vsLog = [];
	let fOkChild;
	const xChild = {
		then: ( fOk ) => { fOkChild = fOk; },
		release: ( xReason ) => {
			vsLog.push( "release:" + xReason );
			fOkChild( "stopped" );
		}
	};
	const p1 = new Pledge(( fResolve ) => { fResolve( "v" ); });
	const p2 = p1.then(() => xChild );
	await p1;
	await fpTick();
	const a = await p2.release( "stop" );
	expect( vsLog ).toEqual([ "release:stop" ]);
	expect( a ).toEqual({ sStatus: "resolved", x: "stopped" });
	await expect( p2 ).resolves.toBe( "stopped" );
});

test( "plain thenable with release: rejection refuses", async () => {
	const errBusy = new Error( "busy" );
	let fOkChild;
	const xChild = {
		then: ( fOk ) => { fOkChild = fOk; },
		release: () => Promise.reject( errBusy )
	};
	const p1 = new Pledge(( fResolve ) => { fResolve( "v" ); });
	const p2 = p1.then(() => xChild );
	await p1;
	await fpTick();
	await expect( p2.release( "stop" )).rejects.toBe( errBusy );
	fOkChild( "late" );
	await expect( p2 ).resolves.toBe( "late" );
});

test( "plain promise child is orphaned", async () => {
	let fOkPlain;
	const p1 = new Pledge(( fResolve ) => { fResolve( "v" ); });
	const p2 = p1.then(() => new Promise(( fOk ) => { fOkPlain = fOk; }));
	await p1;
	await fpTick();
	const a = await p2.release( "x" );
	expect( a ).toEqual({ sStatus: "resolved", x: "x" });
	fOkPlain( "late" );
	await fpTick();
	await expect( p2 ).resolves.toBe( "x" );
});

test( "source release, reject flavor flows downstream", async () => {
	const vsLog = [];
	const pactSource = new Pledge(() => {});
	const pactDone = pactSource
		.then(( x ) => {
			vsLog.push( "then:" + x );
			return x;
		})
		.catch(( x ) => {
			vsLog.push( "catch:" + x.message );
			return "handled";
		});
	const a = await pactSource.release( new Error( "navigated away" ));
	expect( a.sStatus ).toBe( "rejected" );
	await expect( pactDone ).resolves.toBe( "handled" );
	expect( vsLog ).toEqual([ "catch:navigated away" ]);
});

test( "source release, resolve flavor flows downstream", async () => {
	const vsLog = [];
	const pactSource = new Pledge(() => {});
	const pactDone = pactSource.then(( x ) => {
		vsLog.push( "then:" + x );
		return x + "!";
	});
	await pactSource.release( "early" );
	await expect( pactDone ).resolves.toBe( "early!" );
	expect( vsLog ).toEqual([ "then:early" ]);
});

test( "catch-derived pact captures an owned child", async () => {
	const vsLog = [];
	let pactChild;
	const p1 = new Pledge(( fResolve, fReject ) => {
		fReject( new Error( "e" ));
	});
	const p2 = p1.catch(() => {
		pactChild = new Pledge(() => {
			return ( xReason ) => { vsLog.push( "child:" + xReason ); };
		});
		return pactChild;
	});
	await fpTick();
	const a = await p2.release( "stop" );
	expect( vsLog ).toEqual([ "child:stop" ]);
	expect( a ).toEqual({ sStatus: "resolved", x: "stop" });
	await expect( p2 ).resolves.toBe( "stop" );
});

test( "released finally-derived pact skips its handler", async () => {
	let bRan = false;
	let fResolveWork;
	const p1 = new Pledge(( fResolve ) => { fResolveWork = fResolve; });
	const p2 = p1.finally(() => { bRan = true; });
	await p2.release( "x" );
	fResolveWork( "v" );
	await expect( p1 ).resolves.toBe( "v" );
	await fpTick();
	expect( bRan ).toBe( false );
	await expect( p2 ).resolves.toBe( "x" );
});

test( "finally-derived pact captures an owned child", async () => {
	const vsLog = [];
	let pactChild;
	const p1 = new Pledge(( fResolve ) => { fResolve( "v" ); });
	const p2 = p1.finally(() => {
		pactChild = new Pledge(() => {
			return ( xReason ) => { vsLog.push( "child:" + xReason ); };
		});
		return pactChild;
	});
	await p1;
	await fpTick();
	const a = await p2.release( "stop" );
	expect( vsLog ).toEqual([ "child:stop" ]);
	expect( a ).toEqual({ sStatus: "resolved", x: "v" });
	await expect( p2 ).resolves.toBe( "v" );
	await expect( pactChild ).resolves.toBe( "stop" );
});

test( "root policy runs only when the root is released", async () => {
	const vsLog = [];
	const p1 = new Pledge(() => {
		return ( xReason ) => { vsLog.push( "root:" + xReason ); };
	});
	const p2 = p1.then(( x ) => x );
	await p2.release( "x" );
	expect( vsLog ).toEqual([]);
	await p1.release( "y" );
	expect( vsLog ).toEqual([ "root:y" ]);
});
