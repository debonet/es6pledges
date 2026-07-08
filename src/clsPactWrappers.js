"use strict";

class PactResolve extends Error {
	constructor( x ){
		super( "pact resolved", { cause: x });
	}
}

class PactReject extends Error {
	constructor( x ){
		super( "pact rejected", { cause: x });
	}
}

module.exports = { PactResolve, PactReject };
