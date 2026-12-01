"use strict";

const { PactResolve, PactReject } = require( "./clsPactWrappers.js" );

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

		async #fpaDelegate( xReason, paSettlement ){
			try{
				await Promise.resolve( this.#pactSub.release( xReason ));
			}
			catch( xRefusal ){
				return this.#fpaRefusal( xRefusal, paSettlement );
			}
			return paSettlement;
		}

		async #fpaRefusal( xRefusal, paSettlement ){
			await null;
			if( this.#aSettlement ){
				return paSettlement;
			}
			throw xRefusal;
		}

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

		resolve( x ){
			return this.release( new PactResolve( x ));
		}

		reject( x ){
			return this.release( new PactReject( x ));
		}

		fulfill( x ){
			return this.resolve( x );
		}

		releaseOn( signal ){
			signal.addEventListener(
				"abort",
				() => { this.release( signal.reason ); },
				{ once: true }
			);
			return this;
		}

		static borrowed( pact ){
			return Object.freeze({
				[ Symbol.for( "@debonet/es6pledges/borrowed" ) ] : true,
				pact
			});
		}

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

		static detachable( p ){
			return new Releasable(( fResolve, fReject ) => {
				p.then( fResolve, fReject );
			});
		}
	};

	Releasable.PactResolve = PactResolve;
	Releasable.PactReject = PactReject;

	return Releasable;
};
