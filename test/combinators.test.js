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
	test( sCombine + ": borrowed members untouched, resolve dispatch", async () => {
		const vsLog = [];
		const aWork1 = faWork( vsLog, "m1" );
		const aWork2 = faWork( vsLog, "m2" );
		const pactBatch = Pledge[ sCombine ]([
			Pledge.borrowed( aWork1.pact ),
			Pledge.borrowed( aWork2.pact )
		]);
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
		const pactBatch = Pledge[ sCombine ]([ Pledge.borrowed( aWork1.pact ) ]);
		const a = await pactBatch.release( errStop );
		expect( a ).toEqual({ sStatus: "rejected", x: errStop });
		await expect( pactBatch ).rejects.toBe( errStop );
		await fpTick();
		expect( vsLog ).toEqual([]);
		expect( aWork1.bSettled ).toBe( false );
	});
}

test( "releasing a combinator releases owned members", async () => {
	const vsLog = [];
	const aWork1 = faWork( vsLog, "m1" );
	const aWork2 = faWork( vsLog, "m2" );
	const pactBatch = Pledge.all([ aWork1.pact, aWork2.pact ]);
	const a = await pactBatch.release( "stop" );
	expect( a ).toEqual({ sStatus: "resolved", x: [ "stop", "stop" ] });
	await expect( pactBatch ).resolves.toEqual([ "stop", "stop" ]);
	await expect( aWork1.pact ).resolves.toBe( "stop" );
	await expect( aWork2.pact ).resolves.toBe( "stop" );
	expect( vsLog ).toEqual([ "policy:m1", "policy:m2" ]);
});

test( "race winner releases the other pending owned members", async () => {
	const vsLog = [];
	const aWinner = faWork( vsLog, "winner" );
	const aLoser = faWork( vsLog, "loser" );
	const pactRace = Pledge.race([ aWinner.pact, aLoser.pact ]);
	aWinner.fResolve( "won" );
	await expect( pactRace ).resolves.toBe( "won" );
	await expect( aLoser.pact ).resolves.toBe( "race settled" );
	expect( vsLog ).toEqual([ "policy:loser" ]);
});

test( "borrowed race members are not released when another member wins", async () => {
	const vsLog = [];
	const aWinner = faWork( vsLog, "winner" );
	const aBorrowed = faWork( vsLog, "borrowed" );
	const pactRace = Pledge.race([
		aWinner.pact,
		Pledge.borrowed( aBorrowed.pact )
	]);
	aWinner.fResolve( "won" );
	await expect( pactRace ).resolves.toBe( "won" );
	expect( vsLog ).toEqual([]);
	expect( aBorrowed.bSettled ).toBe( false );
	aBorrowed.fResolve( "still running" );
	await expect( aBorrowed.pact ).resolves.toBe( "still running" );
});

test( "native Promise members are not cancelled by aggregate release", async () => {
	let fResolve;
	let bSettled = false;
	const pNative = new Promise(( fOk ) => { fResolve = fOk; });
	pNative.then(() => { bSettled = true; });
	const pactBatch = Pledge.all([ pNative ]);
	await pactBatch.release( "stop aggregate" );
	expect( bSettled ).toBe( false );
	fResolve( "natural completion" );
	await expect( pNative ).resolves.toBe( "natural completion" );
	expect( bSettled ).toBe( true );
});

const vaOwnership = [ "no-borrowed", "borrowed", "mixed-borrowed" ];
const vaSettlement = [ "resolved", "rejected", "released-resolved", "released-rejected" ];

for( const sCombine of [ "all", "any", "race", "allSettled" ]){
	for( const sOwnership of vaOwnership ){
		for( const sSettlement of vaSettlement ){
			test( `${sCombine}: ${sOwnership} members ${sSettlement}`, async () => {
				const vsRelease = [];
				const vWork = [ 0, 1 ].map(( n ) => {
					const aWork = {};
					aWork.pact = new Pledge(( fResolve, fReject ) => {
						aWork.fResolve = fResolve;
						aWork.fReject = fReject;
						return ( xReason ) => { vsRelease.push([ n, xReason ]); };
					});
					return aWork;
				});
				const vpact = vWork.map(( aWork, n ) => {
					const bBorrowed = sOwnership === "borrowed"
						|| ( sOwnership === "mixed-borrowed" && n === 0 );
					return bBorrowed ? Pledge.borrowed( aWork.pact ) : aWork.pact;
				});
				const pactCombined = Pledge[ sCombine ]( vpact );
				const err = new Error( "member rejected" );
				const xValue = "member resolved";
				const fSettle = ( aWork ) => {
					if( sSettlement === "resolved" ){
						aWork.fResolve( xValue );
					}
					else if( sSettlement === "rejected" ){
						aWork.fReject( err );
					}
					else if( sSettlement === "released-resolved" ){
						return aWork.pact.resolve( xValue );
					}
					else{
						return aWork.pact.reject( err );
					}
				};
				const bResolved = sSettlement.endsWith( "resolved" );
				const pExpected = ( async () => {
					if( sCombine === "all" ){
						if( bResolved ){
							await expect( pactCombined ).resolves.toEqual([ xValue, xValue ]);
						}
						else{
							await expect( pactCombined ).rejects.toBe( err );
						}
					}
					else if( sCombine === "any" ){
						if( bResolved ){
							await expect( pactCombined ).resolves.toBe( xValue );
						}
						else{
							await expect( pactCombined ).rejects.toBeInstanceOf( AggregateError );
						}
					}
					else if( sCombine === "allSettled" ){
						await expect( pactCombined ).resolves.toEqual([
							bResolved
								? { status : "fulfilled", value : xValue }
								: { status : "rejected", reason : err },
							bResolved
								? { status : "fulfilled", value : xValue }
								: { status : "rejected", reason : err }
						]);
					}
					else if( bResolved ){
						await expect( pactCombined ).resolves.toBe( xValue );
					}
					else{
						await expect( pactCombined ).rejects.toBe( err );
					}
			})();
				if( sCombine === "race" ){
					await fSettle( vWork[ 0 ]);
				}
				else{
					await Promise.all( vWork.map( fSettle ));
				}
				await pExpected;
				if( sCombine === "race" && sOwnership !== "borrowed" ){
					await vWork[ 1 ].pact;
				}
				const bLoserOwned = sCombine === "race"
					&& sOwnership !== "borrowed";
				const nExpectedReleaseCalls = sCombine === "race"
					? Number( sSettlement.startsWith( "released-" ))
						+ Number( bLoserOwned )
					: ( sSettlement.startsWith( "released-" ) ? 2 : 0 );
				expect( vsRelease ).toHaveLength( nExpectedReleaseCalls );
			});
		}
	}
}

for( const sCombine of [ "all", "any", "race", "allSettled" ]){
	for( const sOwnership of [ "no-borrowed", "borrowed", "mixed-borrowed" ]){
		for( const sRelease of [ "released-resolved", "released-rejected" ]){
			test( `${sCombine}: aggregate ${sOwnership} ${sRelease}`, async () => {
				const vsRelease = [];
				const vWork = [ 0, 1 ].map(( n ) => {
					const aWork = {};
					aWork.pact = new Pledge(() => ( xReason ) => {
						vsRelease.push([ n, xReason ]);
					});
					return aWork;
				});
				const vpact = vWork.map(( aWork, n ) => {
					const bBorrowed = sOwnership === "borrowed"
						|| ( sOwnership === "mixed-borrowed" && n === 0 );
					return bBorrowed ? Pledge.borrowed( aWork.pact ) : aWork.pact;
				});
				const pactCombined = Pledge[ sCombine ]( vpact );
				const err = new Error( "aggregate release" );
				const xValue = "aggregate release";
				const xReason = sRelease === "released-resolved"
					? new Pledge.PactResolve( xValue )
					: new Pledge.PactReject( err );
				const bAllOwned = sOwnership === "no-borrowed";
				const pOutcome = ( async () => {
					if( sRelease === "released-resolved" ){
						if( bAllOwned && sCombine === "all" ){
							await expect( pactCombined ).resolves.toEqual([ xValue, xValue ]);
						}
						else if( bAllOwned && sCombine === "allSettled" ){
							await expect( pactCombined ).resolves.toEqual([
								{ status : "fulfilled", value : xValue },
								{ status : "fulfilled", value : xValue }
							]);
						}
						else{
							await expect( pactCombined ).resolves.toBe( xValue );
						}
					}
					else if( sCombine === "allSettled" && bAllOwned ){
						await expect( pactCombined ).resolves.toEqual([
							{ status : "rejected", reason : err },
							{ status : "rejected", reason : err }
						]);
					}
					else if( sCombine === "any" && bAllOwned ){
						await expect( pactCombined ).rejects.toBeInstanceOf( AggregateError );
					}
					else{
						await expect( pactCombined ).rejects.toBe( err );
					}
				})();
				const aRelease = await pactCombined.release( xReason );
				await pOutcome;
				const xExpected = sRelease === "released-resolved"
					? ( bAllOwned && sCombine === "all" ? [ xValue, xValue ]
						: bAllOwned && sCombine === "allSettled"
							? [
								{ status : "fulfilled", value : xValue },
								{ status : "fulfilled", value : xValue }
							]
							: xValue )
					: sCombine === "allSettled" && bAllOwned
						? [
							{ status : "rejected", reason : err },
							{ status : "rejected", reason : err }
						]
						: sCombine === "any" && bAllOwned
							? expect.anything()
							: err;
				if( sCombine === "any" && sRelease === "released-rejected" && bAllOwned ){
					expect( aRelease.sStatus ).toBe( "rejected" );
					expect( aRelease.x ).toBeInstanceOf( AggregateError );
				}
				else{
					expect( aRelease ).toEqual({
						sStatus : sRelease === "released-rejected"
							&& !( sCombine === "allSettled" && bAllOwned )
							? "rejected" : "resolved",
						x : xExpected
					});
				}
				const nOwned = sOwnership === "no-borrowed" ? 2
					: sOwnership === "mixed-borrowed" ? 1 : 0;
				expect( vsRelease ).toHaveLength( nOwned );
				for( let n = 0; n < vWork.length; n++ ){
					const bOwned = sOwnership === "no-borrowed"
						|| ( sOwnership === "mixed-borrowed" && n === 1 );
					if( bOwned ){
						if( sRelease === "released-resolved" ){
							await expect( vWork[ n ].pact ).resolves.toBe( xValue );
						}
						else{
							await expect( vWork[ n ].pact ).rejects.toBe( err );
						}
					}
					else{
						const xState = await Promise.race([
							vWork[ n ].pact.then(() => "settled", () => "settled"),
							fpTick().then(() => "pending")
						]);
						expect( xState ).toBe( "pending" );
					}
				}
			});
		}
	}
}

for( const sCombine of [ "all", "any", "race", "allSettled" ]){
	for( const sOwnership of [ "no-borrowed", "borrowed", "mixed-borrowed" ]){
		test( `${sCombine}: ${sOwnership} member refusal`, async () => {
			const vsRelease = [];
			const errBusy = new Error( "busy" );
			const vWork = [ 0, 1 ].map(( n ) => {
				const aWork = {};
				aWork.pact = new Pledge(() => {
					return () => {
						vsRelease.push( n );
						if( n === ( sOwnership === "mixed-borrowed" ? 1 : 0 )){
							throw errBusy;
						}
					};
				});
				return aWork;
			});
			const vpact = vWork.map(( aWork, n ) => {
				const bBorrowed = sOwnership === "borrowed"
					|| ( sOwnership === "mixed-borrowed" && n === 0 );
				return bBorrowed ? Pledge.borrowed( aWork.pact ) : aWork.pact;
			});
			const pactCombined = Pledge[ sCombine ]( vpact );
			const bNoOwned = sOwnership === "borrowed";
			const bCollectorWins = sOwnership === "no-borrowed"
				&& ( sCombine === "any" || sCombine === "race" );
			if( bNoOwned ){
				const aRelease = await pactCombined.release( "stop" );
				expect( aRelease ).toEqual({ sStatus : "resolved", x : "stop" });
			}
			else if( bCollectorWins ){
				const aRelease = await pactCombined.release( "stop" );
				expect( aRelease ).toEqual({ sStatus : "resolved", x : "stop" });
			}
			else{
				await expect( pactCombined.release( "stop" )).rejects.toBe( errBusy );
			}
			const nExpectedAttempts = bNoOwned ? 0
				: sCombine === "race" && sOwnership === "no-borrowed" ? 3
					: sOwnership === "mixed-borrowed" ? 1 : 2;
			expect( vsRelease ).toHaveLength( nExpectedAttempts );
		});
	}
}

test( "a synchronous foreign release throw does not skip later owned members", async () => {
	const vsLog = [];
	const errForeign = new Error( "foreign refusal" );
	let fResolveDuck;
	const aDuck = {
		then( fResolve ){
			fResolveDuck = fResolve;
		},
		release(){
			vsLog.push( "duck" );
			throw errForeign;
		}
	};
	const pactSibling = new Pledge(() => () => { vsLog.push( "sibling" ); });
	const pactCombined = Pledge.all([ aDuck, pactSibling ]);
	const pAggregate = expect( pactCombined ).resolves.toEqual([ "natural", "stop" ]);
	await expect( pactCombined.release( "stop" )).rejects.toBe( errForeign );
	expect( vsLog ).toEqual([ "duck", "sibling" ]);
	fResolveDuck( "natural" );
	await pAggregate;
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
