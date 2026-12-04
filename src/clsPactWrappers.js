"use strict";

// @implements s-rmmkkb@34764f0
// @tested-by #t-ba9eo5
// @tested-by #t-xwq615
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
