"use strict";

const Pledge = require( "../src/es6pledges.js" );
const fclassReleasable = require( "../src/fclassReleasable.js" );

const fpWait = ( dtm ) => new Promise(( fResolve ) => setTimeout( fResolve, dtm ));

class ReportingPromise extends Promise{
	#vfProgress = [];
	#bSettled = false;

	static get [ Symbol.species ](){ return Promise; }

	constructor( fxExecutor ){
		let fResolvePromise;
		let fRejectPromise;
		super(( fResolve, fReject ) => {
			fResolvePromise = fResolve;
			fRejectPromise = fReject;
		});
		Promise.prototype.then.call( this,
			() => { this.#bSettled = true; },
			() => { this.#bSettled = true; }
		);
		try{
			fxExecutor(
				fResolvePromise,
				fRejectPromise,
				( x ) => queueMicrotask(() => {
					if( !this.#bSettled ){
						for( const fProgress of this.#vfProgress ){
							fProgress( x );
						}
					}
				})
			);
		}
		catch( xError ){
			fRejectPromise( xError );
		}
	}

	then( fxOk, fxErr ){
		let pactChild;
		const p = Promise.prototype.then.call(
			this,
			typeof fxOk === "function"
				? ( x ) => this.#fChain( pactChild, fxOk, x )
				: undefined,
			typeof fxErr === "function"
				? ( x ) => this.#fChain( pactChild, fxErr, x )
				: undefined
		);
		pactChild = new ReportingPromise(( fResolve, fReject ) => {
			p.then( fResolve, fReject );
		});
		this.progress(( x ) => pactChild.#fEmit( x ));
		return pactChild;
	}

	#fChain( pactChild, fHandler, x ){
		const xOut = fHandler( x );
		if( typeof xOut?.progress === "function" ){
			xOut.progress(( xReport ) => pactChild.#fEmit( xReport ));
		}
		return xOut;
	}

	#fEmit( x ){
		queueMicrotask(() => {
			if( !this.#bSettled ){
				for( const fProgress of this.#vfProgress ){
					fProgress( x );
				}
			}
		});
	}

	progress( fProgress ){
		this.#vfProgress.push( fProgress );
		return this;
	}
}

const ReportingPact = fclassReleasable( ReportingPromise );
ReportingPact.prototype.timeout = function timeout(
	dtm,
	fAlt,
	dtmProgress = 0,
	fFormatProgress = ( x ) => x
){
	return this[ fclassReleasable.timeoutSymbol ](
		dtm,
		fAlt,
		dtmProgress,
		fFormatProgress
	);
};

// @proves s-uhtkex@fdb17eb
// @proves s-h2fxv0@ed4e087
// @proves s-lnn30s@06ac428
// @proves s-qpspxy@f988cae
/* {#t-oglzvh} */ test( "timeout returns the same class and adopts early settlement through then", async () => {
	let bAlternate = false;
	const pact = new Pledge(( fResolve ) => {
		setTimeout(() => fResolve( "source" ), 5 );
	});
	const pactTimeout = pact.timeout( 40, () => {
		bAlternate = true;
		return "alternate";
	});

	expect( pactTimeout ).toBeInstanceOf( Pledge );
	await expect( pactTimeout.then(( x ) => x + " done" ))
		.resolves.toBe( "source done" );
	expect( bAlternate ).toBe( false );
	await fpWait( 45 );
	expect( bAlternate ).toBe( false );
});

// @proves s-cuoht3@fac40d9
/* {#t-w0dw8d} */ test( "Pledge timeout has no progress reporting options", async () => {
	let bFormatCalled = false;
	const pactTimeout = new Pledge(() => {}).timeout(
		5,
		() => "alternate",
		1,
		() => { bFormatCalled = true; }
	);

	expect( Pledge.prototype.timeout ).not.toBe( ReportingPact.prototype.timeout );
	expect( Pledge.prototype.timeout.length ).toBe( 2 );
	await expect( pactTimeout ).resolves.toBe( "alternate" );
	expect( bFormatCalled ).toBe( false );
});

// @proves s-vb4fdr@40c4f3f
/* {#t-4sxpzg} */ test( "an executor resolve callback is honored only once", async () => {
	const pact = new Pledge(( fResolve ) => {
		fResolve( "first" );
		fResolve( "second" );
	});
	await expect( pact ).resolves.toBe( "first" );
});

// @proves s-2sr8v5@af21c16
/* {#t-mb5uyy} */ test( "an executor reject callback is honored only once", async () => {
	const errFirst = new Error( "first" );
	const errSecond = new Error( "second" );
	const pact = new Pledge(( fResolve, fReject ) => {
		fReject( errFirst );
		fReject( errSecond );
	});
	await expect( pact ).rejects.toBe( errFirst );
});

// @proves s-e16bpc@3fc93d2
/* {#t-8njt32} */ test( "the parent wins when it settles at the timeout boundary", async () => {
	jest.useFakeTimers();
	let fResolveSource;
	let bAlternate = false;
	const pactSource = new Pledge(( fResolve ) => {
		fResolveSource = fResolve;
	});
	const pactTimeout = pactSource.timeout( 10, () => {
		bAlternate = true;
		return "alternate";
	});
	const fClearTimeout = jest.spyOn( global, "clearTimeout" )
		.mockImplementation(() => {});
	setTimeout(() => fResolveSource( "parent" ), 10 );
	try{
		await jest.advanceTimersByTimeAsync( 10 );
		await jest.advanceTimersByTimeAsync( 0 );
		await expect( pactTimeout ).resolves.toBe( "parent" );
		expect( bAlternate ).toBe( false );
	}
	finally{
		fClearTimeout.mockRestore();
		jest.useRealTimers();
	}
});

// @proves s-lnn30s@06ac428
// @proves s-3o6ws3@f67f545
// @proves s-kcugyp@c2867bb
/* {#t-jchnwi} */ test( "timeout falls back without releasing its parent and adopts alternate rejection", async () => {
	const vsReason = [];
	const errAlternate = new Error( "alternate failed" );
	let fResolveParent;
	const pact = new Pledge(( fResolve ) => {
		fResolveParent = fResolve;
		return ( xReason ) => {
		vsReason.push( xReason );
		};
	});
	const pactTimeout = pact.timeout( 5, () => Promise.reject( errAlternate ));

	await expect( pactTimeout.catch(( xError ) => xError.message ))
		.resolves.toBe( "alternate failed" );
	expect( vsReason ).toHaveLength( 0 );
	fResolveParent( "parent kept running" );
	await expect( pact ).resolves.toBe( "parent kept running" );
});

// @proves s-ai7uc2@7e94fc2
// @proves s-mfpdgz@a8b9bd0
// @proves s-a1ubn2@c4a35dc
/* {#t-ded001} */ test( "deadline requests consent-based parent release and runs its alternate", async () => {
	const pact = new Pledge(() => () => {});
	const pParentOutcome = pact.catch(( xError ) => xError.name );
	const pactDeadline = pact.deadline( 5, () => "alternate" );

	await expect( pactDeadline ).resolves.toBe( "alternate" );
	await expect( pParentOutcome ).resolves.toBe( "TimeoutError" );
});

// @proves s-a1ubn2@c4a35dc
/* {#t-ded002} */ test( "deadline preserves a parent's release refusal", async () => {
	let fResolveParent;
	let bRejected = false;
	const pact = new Pledge(( fResolve ) => {
		fResolveParent = fResolve;
		return () => { throw new Error( "release refused" ); };
	});
	pact.catch(() => { bRejected = true; });
	const pactDeadline = pact.deadline( 5, () => "alternate" );

	await expect( pactDeadline ).resolves.toBe( "alternate" );
	expect( bRejected ).toBe( false );
	fResolveParent( "still running" );
	await expect( pact ).resolves.toBe( "still running" );
});

// @proves s-lnn30s@06ac428
/* {#t-xhjdz7} */ test( "a synchronous alternate throw rejects the timeout pledge", async () => {
	const errAlternate = new Error( "alternate threw" );
	const pactTimeout = new Pledge(() => {}).timeout( 5, () => {
		throw errAlternate;
	});
	await expect( pactTimeout ).rejects.toBe( errAlternate );
});

// @proves s-mfpdgz@a8b9bd0
/* {#t-gfy0ed} */ test( "a synchronous release refusal does not block the alternate", async () => {
	const pact = new Pledge(() => {});
	pact.release = () => { throw new Error( "sync release failure" ); };
	await expect( pact.deadline( 5, () => "alternate" ))
		.resolves.toBe( "alternate" );
});

// @proves s-e8qgov@c6bad85
/* {#t-x4o0x9} */ test( "a timeout added after an alternate starts begins timing that active alternate", async () => {
	const pact0 = new Pledge(() => {});
	let fSignalAlternateStarted;
	const pAlternateStarted = new Promise(( fResolve ) => {
		fSignalAlternateStarted = fResolve;
	});
	const pact1 = pact0.timeout( 5, () => {
		fSignalAlternateStarted();
		return new Promise(() => {});
	});
	await pAlternateStarted;
	const pact2 = pact1.timeout( 5, () => "late alternate" );
	await expect( pact2 ).resolves.toBe( "late alternate" );
});

// @proves s-6j43fn@a268aad
// @proves s-dt7q2k@ebd9ee6
// @proves s-ryufug@954d50e
// @proves s-h2fxv0@ed4e087
// @proves s-lnn30s@06ac428
/* {#t-zu5syw} */ test( "timeout listeners start independently when their shared alternate starts", async () => {
	let fResolveSource;
	let fSignalAlternateStarted;
	const pAlternateStarted = new Promise(( fResolve ) => {
		fSignalAlternateStarted = fResolve;
	});
	let nAlt1 = 0;
	let nAlt2a = 0;
	let nAlt2b = 0;
	const pact0 = new Pledge(( fResolve ) => { fResolveSource = fResolve; });
	const pact1 = pact0.timeout( 5, () => {
		nAlt1++;
		fSignalAlternateStarted();
		return new Promise(() => {});
	});
	const pact2a = pact1.timeout( 20, () => {
		nAlt2a++;
		return "alternate2a";
	});
	const pact2b = pact1.timeout( 45, () => {
		nAlt2b++;
		return "alternate2b";
	});

	await pAlternateStarted;
	fResolveSource( "start" );
	await expect( pact2a ).resolves.toBe( "alternate2a" );
	await expect( pact2b ).resolves.toBe( "alternate2b" );
	expect([ nAlt1, nAlt2a, nAlt2b ]).toEqual([ 1, 1, 1 ]);
});

// @proves s-auq0eh@2e83823
// @proves s-phzwev@d3ca79b
// @proves s-h2fxv0@ed4e087
/* {#t-wak951} */ test( "releasing a timeout removes only its timer and listener", async () => {
	let fResolveSource;
	let fSignalAlternateStarted;
	const pAlternateStarted = new Promise(( fResolve ) => {
		fSignalAlternateStarted = fResolve;
	});
	let nAlt1 = 0;
	let nAlt2a = 0;
	let nAlt2b = 0;
	const pact0 = new Pledge(( fResolve ) => { fResolveSource = fResolve; });
	const pact1 = pact0.timeout( 8, () => {
		nAlt1++;
		fSignalAlternateStarted();
		return new Promise(() => {});
	});
	const pact2a = pact1.timeout( 10, () => { nAlt2a++; return "a"; });
	const pact2b = pact1.timeout( 40, () => { nAlt2b++; return "b"; });

	await expect( pact2a.release( "stop timeout" )).resolves.toEqual({
		sStatus : "resolved",
		x : "stop timeout"
	});
	expect( nAlt1 ).toBe( 0 );
	expect( nAlt2a ).toBe( 0 );
	await pAlternateStarted;
	fResolveSource( "start" );
	await expect( pact2b ).resolves.toBe( "b" );
	expect([ nAlt1, nAlt2a, nAlt2b ]).toEqual([ 1, 0, 1 ]);
});

// @proves s-phzwev@d3ca79b
/* {#t-9sy2y5} */ test( "queued timeout callbacks are ignored after release", async () => {
	jest.useFakeTimers();
	let bAlternate = false;
	const pactTimeout = new Pledge(() => {}).timeout( 10, () => {
		bAlternate = true;
		return "unused";
	});
	const fSetTimeoutNative = global.setTimeout;
	let fFireQueuedTimeout;
	const fSetTimeout = jest.spyOn( global, "setTimeout" )
		.mockImplementation(( fCallback, dtm, ...vxArg ) => {
			if( dtm === 0 ){
				fFireQueuedTimeout = fCallback;
				return 0;
			}
			return fSetTimeoutNative( fCallback, dtm, ...vxArg );
		});
	const fClearTimeout = jest.spyOn( global, "clearTimeout" )
		.mockImplementation(() => {});
	try{
		await expect( pactTimeout.release( "stop" )).resolves.toEqual({
			sStatus : "resolved",
			x : "stop"
		});
		await jest.advanceTimersByTimeAsync( 10 );
		const pactQueuedTimeout = new Pledge(() => {}).timeout( 10, () => {
			bAlternate = true;
			return "unused";
		});
		await jest.advanceTimersByTimeAsync( 10 );
		await expect( pactQueuedTimeout.release( "stop queued" ))
			.resolves.toEqual({ sStatus : "resolved", x : "stop queued" });
		await fFireQueuedTimeout();
		expect( bAlternate ).toBe( false );
	}
	finally{
		fClearTimeout.mockRestore();
		fSetTimeout.mockRestore();
		jest.useRealTimers();
	}
});

// @proves s-gx7sgs@052aff6
// @proves s-phzwev@d3ca79b
/* {#t-bypm24} */ test( "releasing after an alternate starts delegates to that branch child", async () => {
	const vsReason = [];
	let fSignalAlternateStarted;
	const pAlternateStarted = new Promise(( fResolve ) => {
		fSignalAlternateStarted = fResolve;
	});
	const pact0 = new Pledge(() => {});
	const pact1 = pact0.timeout( 5, () => new Promise(() => {}));
	const pact2 = pact1.timeout( 5, () => new Pledge(() => (
		fSignalAlternateStarted(),
		xReason => { vsReason.push( xReason ); }
	)));

	await pAlternateStarted;
	const aRelease = await pact2.release( "stop alternate" );
	expect( aRelease ).toEqual({
		sStatus : "resolved",
		x : "stop alternate"
	});
	expect( vsReason ).toEqual([ "stop alternate" ]);
});

// @proves s-gx7sgs@052aff6
/* {#t-clbf85} */ test( "an alternate refusal keeps the timeout branch pending", async () => {
	const errRefusal = new Error( "alternate busy" );
	let fResolveAlternate;
	let fSignalAlternateStarted;
	const pAlternateStarted = new Promise(( fResolve ) => {
		fSignalAlternateStarted = fResolve;
	});
	const pact0 = new Pledge(() => {});
	const pact1 = pact0.timeout( 5, () => new Promise(() => {}));
	const pact2 = pact1.timeout( 5, () => new Pledge(( fResolve ) => {
		fSignalAlternateStarted();
		fResolveAlternate = fResolve;
		return () => { throw errRefusal; };
	}));

	await pAlternateStarted;
	await expect( pact2.release( "stop" )).rejects.toBe( errRefusal );
	fResolveAlternate( "completed" );
	await expect( pact2 ).resolves.toBe( "completed" );
});

// @proves s-gx7sgs@052aff6
// @proves s-qpspxy@f988cae
/* {#t-51by23} */ test( "then and catch keep timeout-derived release and settlement behavior", async () => {
	const errSource = new Error( "source failed" );
	const pactSource = new Pledge(( fResolve, fReject ) => fReject( errSource ));
	const pactCaught = pactSource.timeout( 40, () => "unused" )
		.catch(( xError ) => xError.message );
	await expect( pactCaught ).resolves.toBe( "source failed" );

	let fResolveSource;
	const pactPending = new Pledge(( fResolve ) => { fResolveSource = fResolve; });
	const pactTimed = pactPending.timeout( 50, () => "unused" );
	const pactThen = pactTimed.then(( x ) => x + " then" );
	await expect( pactThen.release( "stop derived" )).resolves.toEqual({
		sStatus : "resolved",
		x : "stop derived"
	});
	fResolveSource( "source" );
	await expect( pactTimed ).resolves.toBe( "source" );
	await expect( pactThen ).resolves.toBe( "stop derived" );
});

// @proves s-07ytsz@8a67c18
/* {#t-efkl7c} */ test( "the releasable factory lets a derived class add timeout progress reporting", async () => {
	const vaEvent = [];
	let fReportSource;
	const pact = new ReportingPact(( fResolve, fReject, fReport ) => {
		fReportSource = fReport;
	});
	const pactTimeout = pact.timeout( 35, () => {
		vaEvent.push( "alternate" );
		return "done";
	}, 10, ( nElapsed ) => Math.round( nElapsed ));
	pactTimeout.progress(( x ) => vaEvent.push( x ));
	fReportSource( "source" );

	await expect( pactTimeout ).resolves.toBe( "done" );
	await Promise.resolve();
	expect( vaEvent ).toContain( "source" );
	expect( vaEvent.at( -1 )).toBe( "alternate" );
	const nAlternate = vaEvent.lastIndexOf( "alternate" );
	const vaElapsed = vaEvent.slice( vaEvent.indexOf( "source" ) + 1, nAlternate );
	expect( vaElapsed.length ).toBeGreaterThan( 0 );
	expect( vaElapsed.every(( x ) => typeof x === "number" )).toBe( true );
	expect( new Set( vaElapsed ).size ).toBe( vaElapsed.length );

	let bReportedByDefault = false;
	const pactDefault = new ReportingPact(() => {}).timeout( 8, () => "done" )
		.progress(() => { bReportedByDefault = true; });
	await pactDefault;
	await Promise.resolve();
	expect( bReportedByDefault ).toBe( false );
});

// @proves s-07ytsz@8a67c18
/* {#t-x05t98} */ test( "a throwing timeout progress formatter rejects and suppresses fallback", async () => {
	const errFormat = new Error( "bad progress formatter" );
	let bAlternate = false;
	const pactTimeout = new ReportingPact(() => {}).timeout( 25, () => {
		bAlternate = true;
		return "unused";
	}, 40, () => { throw errFormat; });

	await expect( pactTimeout ).rejects.toBe( errFormat );
	expect( bAlternate ).toBe( false );
});

// @proves s-07ytsz@8a67c18
/* {#t-l8pioa} */ test( "timeout reporting follows the active alternate and excludes siblings", async () => {
	const vaReport = [];
	let fReportSource;
	let nAlt2b = 0;
	const pact0 = new ReportingPact(( fResolve, fReject, fReport ) => {
		fReportSource = fReport;
	});
	const pact1 = pact0.timeout( 5, () => new ReportingPact(( fResolve, fReject, fReport ) => {
		fReport( "alt1" );
	}));
	const pact2a = pact1.timeout( 50, () => new ReportingPact(( fResolve, fReject, fReport ) => {
		fReport( "alt2a" );
		fResolve( "done" );
	}));
	const pact2b = pact1.timeout( 80, () => new ReportingPact(( fResolve, fReject, fReport ) => {
		nAlt2b++;
		fReport( "alt2b" );
		fResolve( "other" );
	}));
	pact2a.progress(( x ) => vaReport.push( x ));

	fReportSource( "source" );
	await expect( pact2a ).resolves.toBe( "done" );
	await expect( pact2b ).resolves.toBe( "other" );
	await Promise.resolve();
	expect( vaReport ).toContain( "source" );
	expect( vaReport ).toContain( "alt1" );
	expect( vaReport ).toContain( "alt2a" );
	expect( vaReport ).not.toContain( "alt2b" );
	expect( nAlt2b ).toBe( 1 );
});

// @proves s-07ytsz@8a67c18
/* {#t-0i039o} */ test( "release during final timeout progress stops its alternate", async () => {
	let bAlternate = false;
	const pactTimeout = new ReportingPact(() => {}).timeout( 8, () => {
		bAlternate = true;
		return "unused";
	}, 20 );
	const pRelease = new Promise(( fResolve ) => {
		pactTimeout.progress(() => {
			pactTimeout.release( "stop before alternate" ).then( fResolve );
		});
	});
	await expect( pRelease ).resolves.toEqual({
		sStatus : "resolved",
		x : "stop before alternate"
	});
	await expect( pactTimeout ).resolves.toBe( "stop before alternate" );
	await Promise.resolve();
	expect( bAlternate ).toBe( false );
});

// @proves s-dq5q4u@43a730b
/* {#t-gyswev} */ test( "derived instances forward their parent's progress reports", async () => {
	const vaReport = [];
	let fReportSource;
	let fResolveSource;
	const pactSource = new ReportingPact(( fResolve, fReject, fReport ) => {
		fReportSource = fReport;
		fResolveSource = fResolve;
	});
	const pactDerived = pactSource.then(( x ) => x );
	pactDerived.progress(( x ) => vaReport.push( x ));
	fReportSource( "source report" );
	fResolveSource( "done" );

	await expect( pactDerived ).resolves.toBe( "done" );
	await fpWait( 0 );
	expect( vaReport ).toContain( "source report" );
});

// @proves s-th1w4w@80e7bc1
/* {#t-kesnxi} */ test( "aggregate progress is indexed and stops after a race settles", async () => {
	const vaReport = [];
	let fResolveWinner;
	let fReportLoser;
	const pactWinner = new ReportingPact(( fResolve ) => {
		fResolveWinner = fResolve;
	});
	const pactLoser = new ReportingPact(( fResolve, fReject, fReport ) => {
		fReportLoser = fReport;
		return () => { throw new Error( "release refused" ); };
	});
	const pactRace = ReportingPact.race([ pactWinner, pactLoser ]);
	pactRace.progress(( x ) => vaReport.push( x ));
	fReportLoser( "before" );
	await fpWait( 0 );
	fResolveWinner( "winner" );
	await expect( pactRace ).resolves.toBe( "winner" );
	await fpWait( 0 );
	fReportLoser( "after" );
	await fpWait( 0 );

	expect( vaReport ).toEqual([{ task : 1, report : "before" }]);
});
