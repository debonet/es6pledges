"use strict";

const { PactResolve, PactReject } = require( "./clsPactWrappers.js" );

const wmTimeout = new WeakMap();
const symTimeout = Symbol.for( "@debonet/es6pledges/timeout" );
const fnNow = () => (
	globalThis.performance?.now?.() ?? Date.now()
);

module.exports = ( classPromise ) => {
	const fpxThenEngine = ( p, fOk, fErr ) =>
		Promise.prototype.then.call( p, fOk, fErr );

	const fbThenable = ( x ) => (
		x !== null
			&& ( typeof x === "object" || typeof x === "function" )
			&& typeof x.then === "function"
	);

	const fbReleasable = ( x ) => (
		fbThenable( x )
			&& typeof x.release === "function"
	);

	const fxUnborrow = ( x ) => (
		x && x[ Symbol.for( "@debonet/es6pledges/borrowed" ) ]
			? x.pact
			: x
	);

	const fbBorrowed = ( x ) => !!(
		x && x[ Symbol.for( "@debonet/es6pledges/borrowed" ) ]
	);

	const fbError = ( x ) => (
		x instanceof Error
			|| ( typeof DOMException !== "undefined"
				&& x instanceof DOMException )
	);

	const Releasable = class extends classPromise {
		#aSettlement;
		#pxPolicy;
		#pactSub;
		#paRelease;
		#fResolveEngine;
		#fRejectEngine;

		static get [ Symbol.species ](){
			return Promise;
		}

		// @implements s-an6o0r@40e294c
		// @implements s-dnhuew@868da9f
		// @implements s-b5i9df@300beec
		// @implements s-p1gq59@b3828f6
		// @implements s-vupy6j@127a6cb
		// @implements s-rnwwny@d7e9cf9
		// @implements s-59wkpw@34b7f8d
		// @implements s-vb4fdr@40c4f3f
		// @implements s-2sr8v5@af21c16
		// @tested-by #t-owpp5c
		// @tested-by #t-9ly406
		// @tested-by #t-i650qj
		// @tested-by #t-bcyucu
		// @tested-by #t-re6t46
		// @tested-by #t-99fnuh
		// @tested-by #t-7wua21
		// @tested-by #t-4sxpzg
		// @tested-by #t-mb5uyy
		constructor( fxExecutor ){
			let fResolveEngine;
			let fRejectEngine;
			let xPolicy;
			super(( fResolve, fReject, ...vxExtra ) => {
				fResolveEngine = fResolve;
				fRejectEngine = fReject;
				let bSpent = false;
				const fResolveOnce = ( x ) => {
					if( bSpent ){
						return;
					}
					bSpent = true;
					if( fbThenable( x )){
						Promise.resolve( x ).then( fResolve, fReject );
					}
					else{
						fResolve( x );
					}
				};
				const fRejectOnce = ( x ) => {
					if( bSpent ){
						return;
					}
					bSpent = true;
					fReject( x );
				};
				xPolicy = fxExecutor( fResolveOnce, fRejectOnce, ...vxExtra );
			});
			this.#fResolveEngine = fResolveEngine;
			this.#fRejectEngine = fRejectEngine;
			fpxThenEngine(
				this,
				( x ) => { this.#aSettlement = { sStatus: "resolved", x }; },
				( x ) => { this.#aSettlement = { sStatus: "rejected", x }; }
			);
			this.#pxPolicy = Promise.resolve( xPolicy );
			fpxThenEngine( this.#pxPolicy, undefined, () => undefined );
		}

		// @implements s-w3t1e7@7c84835
		// @implements s-8d8ukc@2ec4135
		// @implements s-x3djtu@ef325c1
		// @implements s-3rlwg7@dd0b6fd
		// @implements s-eu39cg@17db68d
		// @tested-by #t-ogebv7
		// @tested-by #t-923ww4
		// @tested-by #t-hyyx66
		// @tested-by #t-158h9m
		// @tested-by #t-ix377i
		release( xReason ){
			if( this.#aSettlement ){
				return Promise.resolve( this.#aSettlement );
			}
			if( this.#paRelease ){
				return this.#paRelease;
			}
			const paSettlement = this.#fpaSettlement();
			const paRelease = this.#fpaPipeline( xReason, paSettlement );
			const fClear = () => { this.#paRelease = undefined; };
			this.#paRelease = paRelease;
			fpxThenEngine( paRelease, fClear, fClear );
			return paRelease;
		}

		#fpaSettlement(){
			return new Promise(( fOk ) => {
				fpxThenEngine(
					this,
					( x ) => fOk({ sStatus: "resolved", x }),
					( x ) => fOk({ sStatus: "rejected", x })
				);
			});
		}

		// @implements s-2s1vq2@7d8fefe
		// @implements s-54ppy0@ad1bc6a
		// @implements s-ao340i@d43d653
		// @implements s-nayp4j@2b2105a
		// @implements s-i6z7hw@f1906bc
		// @implements s-idx8x6@032ad4f
		// @implements s-p0mc6c@cf78fe1
		// @implements s-ufa8eo@14b3539
		// @implements s-xw1leu@3510438
		// @implements s-bnexf4@5112807
		// @implements s-kl16co@cbc4fe5
		// @tested-by #t-re6t46
		// @tested-by #t-yhis2d
		// @tested-by #t-23wxch
		// @tested-by #t-zlqj28
		// @tested-by #t-y10ap3
		// @tested-by #t-0j89xp
		// @tested-by #t-wxhlxf
		// @tested-by #t-vvy8mb
		// @tested-by #t-6u18e2
		// @tested-by #t-0b8i0o
		async #fpaPipeline( xReason, paSettlement ){
			if( this.#pactSub ){
				return this.#fpaDelegate( xReason, paSettlement );
			}
			const xPolicy = await this.#pxPolicy;
			if( this.#aSettlement ){
				return paSettlement;
			}
			if( fbError( xPolicy )){
				throw xPolicy;
			}
			if( typeof xPolicy === "function" ){
				try{
					await xPolicy( xReason );
				}
				catch( xRefusal ){
					return this.#fpaRefusal( xRefusal, paSettlement );
				}
			}
			if( !this.#aSettlement ){
				this.#fSettle( xReason );
			}
			return paSettlement;
		}

		// @implements s-sqtjr1@0694b52
		// @implements s-574h4a@faa380f
		// @implements s-w102oc@ad987ff
		// @implements s-i09s0p@5282ed3
		// @implements s-madwyp@6b579a9
		// @tested-by #t-m2wxkj
		// @tested-by #t-a9cbwi
		// @tested-by #t-7z9d0e
		// @tested-by #t-bfa0v7
		// @tested-by #t-468wvg
		// @tested-by #t-akfe6d
		async #fpaDelegate( xReason, paSettlement ){
			try{
				await Promise.resolve( this.#pactSub.release( xReason ));
			}
			catch( xRefusal ){
				return this.#fpaRefusal( xRefusal, paSettlement );
			}
			return paSettlement;
		}

		// @implements s-kl16co@cbc4fe5
		// @tested-by #t-yhis2d
		// @tested-by #t-23wxch
		async #fpaRefusal( xRefusal, paSettlement ){
			await null;
			if( this.#aSettlement ){
				return paSettlement;
			}
			throw xRefusal;
		}

		// @implements s-idx8x6@032ad4f
		// @implements s-6ffcnt@ae107c2
		// @implements s-p0mc6c@cf78fe1
		// @tested-by #t-6u18e2
		// @tested-by #t-693399
		#fSettle( xReason ){
			if( xReason instanceof PactResolve ){
				this.#fResolveEngine( xReason.cause );
			}
			else if( xReason instanceof PactReject ){
				this.#fRejectEngine( xReason.cause );
			}
			else if( fbError( xReason )){
				this.#fRejectEngine( xReason );
			}
			else{
				this.#fResolveEngine( xReason );
			}
		}

		// @implements s-zsnr6j@0fb93dd
		// @implements s-7hqmb0@3e63bf7
		// @tested-by #t-kt45lf
		// @tested-by #t-hlkq62
		resolve( x ){
			return this.release( new PactResolve( x ));
		}

		reject( x ){
			return this.release( new PactReject( x ));
		}

		fulfill( x ){
			return this.resolve( x );
		}

		// @implements s-uhtkex@fdb17eb
		// @implements s-cuoht3@fac40d9
		// @tested-by #t-oglzvh
		// @tested-by #t-w0dw8d
		timeout( dtm, fAlt ){
			return this[ symTimeout ]( dtm, fAlt, 0, ( x ) => x, false );
		}

		// @implements s-ai7uc2@7e94fc2
		// @tested-by #t-ded001
		deadline( dtm, fAlt ){
			return this[ symTimeout ]( dtm, fAlt, 0, ( x ) => x, true );
		}

		// @implements s-3o6ws3@f67f545
		// @implements s-h2fxv0@ed4e087
		// @implements s-e16bpc@3fc93d2
		// @implements s-mfpdgz@a8b9bd0
		// @implements s-kcugyp@c2867bb
		// @implements s-a1ubn2@c4a35dc
		// @implements s-lnn30s@06ac428
		// @implements s-ryufug@954d50e
		// @implements s-e8qgov@c6bad85
		// @implements s-phzwev@d3ca79b
		// @implements s-6j43fn@a268aad
		// @implements s-dt7q2k@ebd9ee6
		// @implements s-auq0eh@2e83823
		// @implements s-gx7sgs@052aff6
		// @implements s-qpspxy@f988cae
		// @implements s-07ytsz@8a67c18
		// @tested-by #t-oglzvh
		// @tested-by #t-jchnwi
		// @tested-by #t-ded001
		// @tested-by #t-ded002
		// @tested-by #t-gfy0ed
		// @tested-by #t-xhjdz7
		// @tested-by #t-x4o0x9
		// @tested-by #t-zu5syw
		// @tested-by #t-wak951
		// @tested-by #t-9sy2y5
		// @tested-by #t-bypm24
		// @tested-by #t-clbf85
		// @tested-by #t-51by23
		// @tested-by #t-efkl7c
		// @tested-by #t-x05t98
		// @tested-by #t-l8pioa
		// @tested-by #t-0i039o
		// @tested-by #t-8njt32
		[ symTimeout ]( dtm, fAlt, dtmProgress = 0, fFormatProgress = ( x ) => x, bDeadline = false ){
			const pactSource = this;
			const aSourceTimeout = wmTimeout.get( pactSource );
			let fResolveTimeout;
			let fRejectTimeout;
			let fReportTimeout;
			let xActive = pactSource;
			let xAlternate;
			let nTimer;
			let nProgress;
			let nStarted;
			let bSettled = false;
			let bTimedOut = false;
			let bReleased = false;
			let fUnsubscribe = () => {};
			const aTimeoutState = {
				bSettled : false,
				bHasAlternate : false,
				xAlternate : undefined,
				vfListener : new Set()
			};
			const fClearTimers = () => {
				clearTimeout( nTimer );
				clearInterval( nProgress );
				nTimer = undefined;
				nProgress = undefined;
			};
			const fElapsed = () => Math.max( 0, fnNow() - nStarted );
			const fEmitProgress = () => {
				if( dtmProgress <= 0
					|| typeof fReportTimeout !== "function"
				){
					return true;
				}
				try{
					fReportTimeout( fFormatProgress( fElapsed() ));
					return true;
				}
				catch( xError ){
					bSettled = true;
					fClearTimers();
					fUnsubscribe();
					fRejectTimeout( xError );
					return false;
				}
			};
			const fNotifyAlternate = ( xNext ) => {
				aTimeoutState.bHasAlternate = true;
				aTimeoutState.xAlternate = xNext;
				for( const fListener of [ ...aTimeoutState.vfListener ] ){
					fListener( xNext );
				}
			};
			const fStartTimer = ( xStage ) => {
				const fScheduleTimeout = () => {
					if( bSettled || bTimedOut || bReleased ){
						return;
					}
					nTimer = setTimeout( fFireTimeout, 0 );
				};
				xActive = xStage;
				nStarted = fnNow();
				nTimer = setTimeout( fScheduleTimeout, dtm );
				if( dtmProgress > 0
					&& typeof fReportTimeout === "function"
				){
					nProgress = setInterval(() => {
						if( fElapsed() < dtm ){
							fEmitProgress();
						}
					}, dtmProgress );
				}
			};
			const fStartAlternate = () => {
				let xNext;
				try{
					xNext = fAlt();
				}
				catch( xError ){
					bSettled = true;
					fRejectTimeout( xError );
					return;
				}
				xAlternate = xNext;
				fNotifyAlternate( xNext );
				if( typeof xNext?.progress === "function"
					&& typeof fReportTimeout === "function"
				){
					xNext.progress( fReportTimeout );
				}
				Promise.resolve( xNext ).then(
					( x ) => {
						if( !bSettled ){
							bSettled = true;
							fResolveTimeout( x );
						}
					},
					( xError ) => {
						if( !bSettled ){
							bSettled = true;
							fRejectTimeout( xError );
						}
					}
				);
			};
			const fFireTimeout = async () => {
				if( bSettled || bTimedOut || bReleased ){
					return;
				}
				bTimedOut = true;
				fClearTimers();
				fUnsubscribe();
				if( bDeadline && typeof xActive?.release === "function" ){
					const xReason = typeof DOMException === "function"
						? new DOMException( "The operation timed out", "TimeoutError" )
						: Object.assign( new Error( "The operation timed out" ), {
							name : "TimeoutError"
						});
					try{
						Promise.resolve( xActive.release( xReason )).catch(
							() => undefined
						);
					}
					catch( xError ){
						void xError;
					}
				}
				if( !fEmitProgress() ){
					return;
				}
				if( typeof fReportTimeout === "function" ){
					await new Promise(( fResolve ) => queueMicrotask( fResolve ));
				}
				if( bReleased || bSettled ){
					return;
				}
				fStartAlternate();
			};
			const pactTimeout = new this.constructor(
				( fResolve, fReject, ...vxCapability ) => {
					fResolveTimeout = fResolve;
					fRejectTimeout = fReject;
					fReportTimeout = vxCapability[ 0 ];
					if( typeof pactSource.progress === "function"
						&& typeof fReportTimeout === "function"
					){
						pactSource.progress( fReportTimeout );
					}
					Promise.prototype.then.call(
						pactSource,
						( x ) => {
							if( !bTimedOut && !bReleased && !bSettled ){
								bSettled = true;
								fClearTimers();
								fUnsubscribe();
								fResolve( x );
							}
						},
						( xError ) => {
							if( !bTimedOut && !bReleased && !bSettled ){
								bSettled = true;
								fClearTimers();
								fUnsubscribe();
								fReject( xError );
							}
						}
					);
					if( aSourceTimeout ){
						const fOnAlternate = ( xStage ) => {
							fStartTimer( xStage );
						};
						aSourceTimeout.vfListener.add( fOnAlternate );
						fUnsubscribe = () => {
							aSourceTimeout.vfListener.delete( fOnAlternate );
						};
						if( aSourceTimeout.bHasAlternate
							&& !aSourceTimeout.bSettled
						){
							fOnAlternate( aSourceTimeout.xAlternate );
						}
					}
					else{
						fStartTimer( pactSource );
					}
					return async ( xReason ) => {
						bReleased = true;
						fClearTimers();
						fUnsubscribe();
						if( typeof xAlternate?.release === "function" ){
							try{
								await xAlternate.release( xReason );
							}
							catch( xError ){
								bReleased = false;
								throw xError;
							}
						}
					};
				}
			);
			wmTimeout.set( pactTimeout, aTimeoutState );
			Promise.prototype.then.call(
				pactTimeout,
				() => {
					aTimeoutState.bSettled = true;
					fClearTimers();
					fUnsubscribe();
				},
				() => {
					aTimeoutState.bSettled = true;
					fClearTimers();
					fUnsubscribe();
				}
			);
			return pactTimeout;
		}

		// @implements s-9db0qy@e6c1b85
		// @implements s-l23x4k@15a23b0
		// @implements s-m4id0k@7dcf5fe
		// @tested-by #t-sk4xpv
		// @tested-by #t-5slojh
		// @tested-by #t-rzl9wg
		// @tested-by #t-5bjiap
		// @tested-by #t-y1o3zy
		releaseOn( signal ){
			signal.addEventListener(
				"abort",
				() => { this.release( signal.reason ); },
				{ once: true }
			);
			return this;
		}

		// @implements s-wp3g6u@8b13050
		// @tested-by #t-myraie
		static borrowed( pact ){
			return Object.freeze({
				[ Symbol.for( "@debonet/es6pledges/borrowed" ) ] : true,
				pact
			});
		}

		// @implements s-4mok44@1bfbf3b
		// @implements s-ketkpl@1b53d87
		// @implements s-gaumrj@24a2153
		// @implements s-wp3g6u@8b13050
		// @implements s-o9htps@4525468
		// @implements s-fqoi9k@b8c65ef
		// @implements s-wbk5vb@eaf1d3e
		// @implements s-8u7mja@1e8cff9
		// @implements s-ovfi4i@2e20a03
		// @implements s-v1h4og@fba8fb0
		// @implements s-2sl2fv@8c111b2
		// @implements s-jdhywv@4dda9f9
		// @implements s-zljn1w@3a33e67
		// @implements s-th1w4w@80e7bc1
		// @tested-by #t-o29jxn
		// @tested-by #t-kqru2j
		// @tested-by #t-myraie
		// @tested-by #t-szfz65
		// @tested-by #t-4xtnu2
		// @tested-by #t-eefpmq
		// @tested-by #t-1kceio
		// @tested-by #t-tfii2w
		// @tested-by #t-5sjfdx
		// @tested-by #t-kesnxi
		// @tested-by #t-p2twas
		// @tested-by #t-tzrajl
		// @tested-by #t-dfiokk
		// @tested-by #t-rp9htc
		static #fCombine( sMethod, vpactInput ){
			const vpactInputArray = Array.from( vpactInput );
			const vpact = vpactInputArray.map( fxUnborrow );
			const vpactOwned = vpactInputArray
				.filter(( x ) => !fbBorrowed( x ) && fbReleasable( x ));
			let bRaceCleanup = false;
			const fpaReleaseMembers = async ( xReason ) => {
				const vaResult = await Promise.allSettled(
					vpactOwned.map(( pact ) => Promise.resolve().then(
						() => pact.release( xReason )
					))
				);
				const aRefusal = vaResult.find(( a ) => a.status === "rejected" );
				if( aRefusal ){
					throw aRefusal.reason;
				}
			};
			const pactCombined = new this(( fResolve, fReject, fReport ) => {
				const pCombined = Promise[ sMethod ]( vpact );
				if( typeof fReport === "function" ){
					vpact.forEach(( pact, n ) => {
						if( typeof pact?.progress === "function" ){
							pact.progress(( x ) => fReport({ task : n, report : x }));
						}
					});
				}
				pCombined.then(
					( x ) => {
						fResolve( x );
						if( sMethod === "race" && !bRaceCleanup ){
							bRaceCleanup = true;
							fpaReleaseMembers( "race settled" ).catch(() => undefined );
						}
					},
					( x ) => {
						fReject( x );
						if( sMethod === "race" && !bRaceCleanup ){
							bRaceCleanup = true;
							fpaReleaseMembers( "race settled" ).catch(() => undefined );
						}
					}
				);
				return fpaReleaseMembers;
			});
			return pactCombined;
		}

		static all( vpact ){ return Releasable.#fCombine.call( this, "all", vpact ); }
		static any( vpact ){ return Releasable.#fCombine.call( this, "any", vpact ); }
		static race( vpact ){ return Releasable.#fCombine.call( this, "race", vpact ); }
		static allSettled( vpact ){ return Releasable.#fCombine.call( this, "allSettled", vpact ); }

		// @implements s-l4jorl@f026eec
		// @implements s-dq5q4u@43a730b
		// @tested-by #t-nr1ed8
		// @tested-by #t-s8xoz4
		// @tested-by #t-0j7tds
		// @tested-by #t-gyswev
		#fpactAdopt( pIntermediate ){
			return new this.constructor(
				( fResolve, fReject, ...vxCapability ) => {
					pIntermediate.then( fResolve, fReject );
					if( typeof pIntermediate.progress === "function"
						&& typeof vxCapability[ 0 ] === "function"
					){
						pIntermediate.progress( vxCapability[ 0 ]);
					}
				}
			);
		}

		// @implements s-l4jorl@f026eec
		// @implements s-ub2aq2@2dde4b1
		// @implements s-1kik9e@26f7041
		// @implements s-boc7om@c8d2307
		// @implements s-wq83md@414a907
		// @implements s-0u4i0w@f152635
		// @implements s-0zntn8@39c0140
		// @implements s-nt8kv5@466c2f1
		// @implements s-zljn1w@3a33e67
		// @tested-by #t-z43rxo
		// @tested-by #t-nr1ed8
		// @tested-by #t-s8xoz4
		// @tested-by #t-5e7rhe
		// @tested-by #t-r58ozf
		// @tested-by #t-jrcq36
		// @tested-by #t-w2q3w1
		then( fxThen, fxCatch, ...vxExtra ){
			let pactDerived;
			const ffxWrap = ( fx ) => {
				if( typeof fx !== "function" ){
					return fx;
				}
				return ( x ) => {
					if( pactDerived.#aSettlement ){
						return undefined;
					}
					const xOut = fx( x );
					if( fbReleasable( xOut )){
						pactDerived.#pactSub = xOut;
					}
					return xOut;
				};
			};
			const pIntermediate = super.then(
				ffxWrap( fxThen ),
				ffxWrap( fxCatch ),
				...vxExtra
			);
			pactDerived = this.#fpactAdopt( pIntermediate );
			return pactDerived;
		}

		// @implements s-l4jorl@f026eec
		// @implements s-boc7om@c8d2307
		// @implements s-wq83md@414a907
		// @implements s-nt8kv5@466c2f1
		// @tested-by #t-tk85o8
		// @tested-by #t-0ui30y
		finally( fxFinally, ...vxExtra ){
			if( typeof fxFinally !== "function" ){
				return super.finally( fxFinally, ...vxExtra );
			}
			let pactDerived;
			const ffxWrap = ( fxPass ) => {
				return ( x ) => {
					if( pactDerived.#aSettlement ){
						return undefined;
					}
					const xOut = fxFinally();
					if( fbReleasable( xOut )){
						pactDerived.#pactSub = xOut;
					}
					return fpxThenEngine(
						Promise.resolve( xOut ),
						() => fxPass( x )
					);
				};
			};
			const pIntermediate = super.then(
				ffxWrap(( x ) => x ),
				ffxWrap(( x ) => { throw x; })
			);
			pactDerived = this.#fpactAdopt( pIntermediate );
			return pactDerived;
		}

		// @implements s-v72cic@db1c914
		// @implements s-cshc3i@f357971
		// @tested-by #t-bxk7tn
		static detachable( p ){
			return new Releasable(( fResolve, fReject ) => {
				p.then( fResolve, fReject );
			});
		}
	};

	// @implements s-mwx0rt@c71b3f7
	// @implements s-rmmkkb@34764f0
	// @tested-by #t-ba9eo5
	// @tested-by #t-xwq615
	Releasable.PactResolve = PactResolve;
	Releasable.PactReject = PactReject;

	// @implements s-kpfv9n@6edcb83
	// @implements s-wwh5bl@2a13a52
	// @tested-by #t-re6t46
	return Releasable;
};

// @implements s-07ytsz@8a67c18
// @tested-by #t-efkl7c
// @tested-by #t-x05t98
// @tested-by #t-l8pioa
// @tested-by #t-0i039o
module.exports.timeoutSymbol = symTimeout;
