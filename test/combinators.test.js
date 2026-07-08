"use strict";

const Pledge = require( "../src/es6pledges.js" );

const fpTick = () => new Promise(( fOk ) => setTimeout( fOk, 0 ));

const faWork = ( vsLog, sName ) => {
	const aWork = { bSettled: false };
	aWork.pact = new Pledge(( fResolve, fReject ) => {
		aWork.fResolve = fResolve;
		aWork.fReject = fReject;
		return () => { vsLog.push( "policy:" + sName ); };
	});
	aWork.pact.then(
		() => { aWork.bSettled = true; },
		() => { aWork.bSettled = true; }
	);
	return aWork;
};

for( const sCombine of [ "all", "any", "race", "allSettled" ]){
	test( sCombine + ": members untouched, resolve dispatch", async () => {
		const vsLog = [];
		const aWork1 = faWork( vsLog, "m1" );
		const aWork2 = faWork( vsLog, "m2" );
		const pactBatch = Pledge[ sCombine ]([ aWork1.pact, aWork2.pact ]);
		const a = await pactBatch.release( "x" );
		expect( a ).toEqual({ sStatus: "resolved", x: "x" });
		await expect( pactBatch ).resolves.toBe( "x" );
		await fpTick();
		expect( vsLog ).toEqual([]);
		expect( aWork1.bSettled ).toBe( false );
		expect( aWork2.bSettled ).toBe( false );
		aWork1.fResolve( "v1" );
		aWork2.fResolve( "v2" );
		await expect( aWork1.pact ).resolves.toBe( "v1" );
		await expect( aWork2.pact ).resolves.toBe( "v2" );
		await fpTick();
		expect( aWork1.bSettled ).toBe( true );
		expect( aWork2.bSettled ).toBe( true );
		expect( vsLog ).toEqual([]);
	});

	test( sCombine + ": reject dispatch on the combined pact", async () => {
		const vsLog = [];
		const aWork1 = faWork( vsLog, "m1" );
		const errStop = new Error( "stop" );
		const pactBatch = Pledge[ sCombine ]([ aWork1.pact ]);
		const a = await pactBatch.release( errStop );
		expect( a ).toEqual({ sStatus: "rejected", x: errStop });
		await expect( pactBatch ).rejects.toBe( errStop );
		await fpTick();
		expect( vsLog ).toEqual([]);
		expect( aWork1.bSettled ).toBe( false );
	});
}

test( "member-release idiom releases each member individually", async () => {
	const vsLog = [];
	const pactOk1 = new Pledge(() => {
		return () => { vsLog.push( "ok1" ); };
	});
	const pactBusy = new Pledge(() => {
		return () => { throw new Error( "busy" ); };
	});
	const pactOk2 = new Pledge(() => {
		return () => { vsLog.push( "ok2" ); };
	});
	const vpact = [ pactOk1, pactBusy, pactOk2 ];
	const vpaRelease = vpact.map(( pact ) => pact.release( "x" ));
	await expect( vpaRelease[ 1 ]).rejects.toThrow( "busy" );
	expect( await vpaRelease[ 0 ]).toEqual({ sStatus: "resolved", x: "x" });
	expect( await vpaRelease[ 2 ]).toEqual({ sStatus: "resolved", x: "x" });
	expect( vsLog ).toEqual([ "ok1", "ok2" ]);
	await expect( pactOk1 ).resolves.toBe( "x" );
	await expect( pactOk2 ).resolves.toBe( "x" );
});

test( "race([]) releases without hanging", async () => {
	const pactBatch = Pledge.race([]);
	const a = await pactBatch.release( "x" );
	expect( a ).toEqual({ sStatus: "resolved", x: "x" });
	await expect( pactBatch ).resolves.toBe( "x" );
});

test( "all([]) is already settled", async () => {
	const pactBatch = Pledge.all([]);
	await pactBatch;
	const a = await pactBatch.release( "x" );
	expect( a ).toEqual({ sStatus: "resolved", x: [] });
});

test( "combined pact is an ordinary parent in a chain", async () => {
	const vsLog = [];
	let bSettledBatch = false;
	const aWork1 = faWork( vsLog, "m1" );
	const pactBatch = Pledge.all([ aWork1.pact ]);
	pactBatch.then(
		() => { bSettledBatch = true; },
		() => { bSettledBatch = true; }
	);
	const pactDerived = pactBatch.then(( vx ) => vx );
	const a = await pactDerived.release( "x" );
	expect( a ).toEqual({ sStatus: "resolved", x: "x" });
	await expect( pactDerived ).resolves.toBe( "x" );
	await fpTick();
	expect( vsLog ).toEqual([]);
	expect( bSettledBatch ).toBe( false );
	expect( aWork1.bSettled ).toBe( false );
	aWork1.fResolve( "v" );
	await expect( pactBatch ).resolves.toEqual([ "v" ]);
	expect( vsLog ).toEqual([]);
});
