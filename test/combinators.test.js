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
	// @proves s-4mok44@1bfbf3b
	// @proves s-wp3g6u@8b13050
	/* {#t-03mg6z} */ test( sCombine + ": borrowed members untouched, resolve dispatch", async () => {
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

	// @proves s-4mok44@1bfbf3b
	/* {#t-b6vje0} */ test( sCombine + ": reject dispatch on the combined pact", async () => {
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

// @proves s-gaumrj@24a2153
// @proves s-2sl2fv@8c111b2
// @proves s-ketkpl@1b53d87
/* {#t-o29jxn} */ test( "releasing a combinator releases owned members", async () => {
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

// @proves s-fqoi9k@b8c65ef
/* {#t-kqru2j} */ test( "race winner releases the other pending owned members", async () => {
	const vsLog = [];
	const aWinner = faWork( vsLog, "winner" );
	const aLoser = faWork( vsLog, "loser" );
	const pactRace = Pledge.race([ aWinner.pact, aLoser.pact ]);
	aWinner.fResolve( "won" );
	await expect( pactRace ).resolves.toBe( "won" );
	await expect( aLoser.pact ).resolves.toBe( "race settled" );
	expect( vsLog ).toEqual([ "policy:loser" ]);
});

// @proves s-wp3g6u@8b13050
/* {#t-myraie} */ test( "borrowed race members are not released when another member wins", async () => {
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

// @proves s-o9htps@4525468
/* {#t-szfz65} */ test( "native Promise members are not cancelled by aggregate release", async () => {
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
			// @proves s-4mok44@1bfbf3b
			// @proves s-gaumrj@24a2153
			// @proves s-wp3g6u@8b13050
			// @proves s-wbk5vb@eaf1d3e
			/* {#t-4xtnu2} */ test( `${sCombine}: ${sOwnership} members ${sSettlement}`, async () => {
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
			// @proves s-8u7mja@1e8cff9
			// @proves s-ovfi4i@2e20a03
			/* {#t-eefpmq} */ test( `${sCombine}: aggregate ${sOwnership} ${sRelease}`, async () => {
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
		// @proves s-2sl2fv@8c111b2
		// @proves s-8u7mja@1e8cff9
		/* {#t-1kceio} */ test( `${sCombine}: ${sOwnership} member refusal`, async () => {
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

// @proves s-2sl2fv@8c111b2
/* {#t-tfii2w} */ test( "a synchronous foreign release throw does not skip later owned members", async () => {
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

// @proves s-v1h4og@fba8fb0
/* {#t-5sjfdx} */ test( "race([]) releases without hanging", async () => {
	const pactBatch = Pledge.race([]);
	const a = await pactBatch.release( "x" );
	expect( a ).toEqual({ sStatus: "resolved", x: "x" });
	await expect( pactBatch ).resolves.toBe( "x" );
});

// @proves s-v1h4og@fba8fb0
/* {#t-p2twas} */ test( "all([]) is already settled", async () => {
	const pactBatch = Pledge.all([]);
	await pactBatch;
	const a = await pactBatch.release( "x" );
	expect( a ).toEqual({ sStatus: "resolved", x: [] });
});

// @proves s-jdhywv@4dda9f9
/* {#t-tzrajl} */ test( "combined pact is an ordinary parent in a chain", async () => {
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
