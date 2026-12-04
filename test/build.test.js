const aPackage = require( "../package.json" );
const { readFileSync: fsReadFileSync } = require( "node:fs" );
const {
	chmodSync: fChmodSync,
	existsSync: fbExistsSync,
	mkdirSync: fMkdirSync,
	mkdtempSync: fMkdtempSync,
	rmSync: fRmSync,
	writeFileSync: fWriteFileSync
} = require( "node:fs" );
const { execFileSync: fExecFileSync } = require( "node:child_process" );
const { delimiter: sPathDelimiter, join: fPathJoin, resolve: fPathResolve }
	= require( "node:path" );
const Pledge = require( "../src/es6pledges.js" );

// @proves s-gxw5wi@140b3b2
// @proves s-rawd50@32bb211
// @proves s-6m8f4x@e4344b8
// @proves s-ncw6hn@d3263d5
// @proves s-77wuaf@8c02e33
// @proves s-xn7s8f@8fabe31
// @proves s-7xyd3j@c2aca53
// @proves s-rmmkkb@34764f0
// @proves s-mwx0rt@c71b3f7
// @proves s-f9qp8s@695d05b
/* {#t-xwq615} */ test( "package declares its supported commands and hook", () => {
	expect( aPackage.scripts.test ).toBe( "jest" );
	expect( aPackage.scripts.diagnostics )
		.toBe( "concord diagnostics" );
	expect( aPackage.scripts.validate ).toBe( "concord validate" );
	expect( aPackage.scripts[ "spec-coverage" ] )
		.toBe( "concord spec-coverage" );
	expect( aPackage.scripts.build ).toBeUndefined();
	expect( aPackage.main ).toBe( "./src/es6pledges.js" );
	expect( aPackage.dependencies ).toBeUndefined();
	expect( require( "@debonet/es6pledges" )).toBe( Pledge );
	expect( Pledge.PactResolve ).toBe(
		require( "../src/clsPactWrappers.js" ).PactResolve
	);
	expect( Pledge.PactReject ).toBe(
		require( "../src/clsPactWrappers.js" ).PactReject
	);
	expect( require( "@debonet/es6pledges/makereleasable" ))
		.toBe( require( "../src/fclassReleasable.js" ));
	expect( require( "@debonet/es6pledges/fclassReleasable" ))
		.toBe( require( "../src/fclassReleasable.js" ));
	expect( require( "@debonet/es6pledges/wrappers" ))
		.toEqual( require( "../src/clsPactWrappers.js" ));
	const aWrappers = require( "@debonet/es6pledges/wrappers" );
	const aResolve = new aWrappers.PactResolve( "resolved" );
	const aReject = new aWrappers.PactReject( "rejected" );
	expect( aResolve ).toBeInstanceOf( Error );
	expect( aReject ).toBeInstanceOf( Error );
	expect( aResolve.message ).toBe( "pact resolved" );
	expect( aReject.message ).toBe( "pact rejected" );
	fMkdirSync( "./tmp", { recursive : true });
	const sTemp = fMkdtempSync( "./tmp/concord-hook-" );
	const sTempAbsolute = fPathResolve( sTemp );
	const sConcord = fPathJoin( sTempAbsolute, "concord" );
	const sCallLog = fPathJoin( sTempAbsolute, "called-with" );
	fWriteFileSync( sConcord, "#!/bin/sh\nprintf '%s\\n' \"$*\" > \"$CONCORD_HOOK_LOG\"\nexit 1\n" );
	fChmodSync( sConcord, 0o755 );
	let xFailure;
	let sCalledWith;
	try{
		fExecFileSync(
			"bash",
			[ fPathResolve( ".githooks/pre-commit" )],
			{
				cwd : sTemp,
				env : {
					...process.env,
				PATH : sTempAbsolute + sPathDelimiter + process.env.PATH,
					CONCORD_HOOK_LOG : sCallLog
				},
				stdio : "ignore"
			}
		);
	}
	catch( xError ){
		xFailure = xError;
		sCalledWith = fbExistsSync( sCallLog )
			? fsReadFileSync( sCallLog, "utf8" ).trim()
			: undefined;
	}
	finally{
		fRmSync( sTemp, { recursive : true, force : true });
	}
	expect( xFailure?.status ).toBe( 1 );
	expect( sCalledWith ).toBe( "validate" );
});

// @proves s-oidpub@1307a87
/* {#t-n14mr5} */ test( "publish workflow uses GitHub OIDC without a long-lived npm token", () => {
	const sWorkflow = fsReadFileSync(
		fPathResolve( ".github/workflows/publish.yml" ), "utf8"
	);
	expect( sWorkflow ).toContain( 'tags:\n      - "v*"' );
	expect( sWorkflow ).toContain( "id-token: write" );
	expect( sWorkflow ).toContain( "node-version: 24" );
	expect( sWorkflow ).toContain( "npm ci" );
	expect( sWorkflow ).toContain( "npm test" );
	expect( sWorkflow ).toContain( "npm publish --access public" );
	expect( sWorkflow ).not.toContain( "NPM_TOKEN" );
	expect(() => fExecFileSync( "node", [
		fPathResolve( "scripts/verify-release-tag.js" )
	], {
		env : {
			...process.env,
			GITHUB_REF_TYPE : "tag",
			GITHUB_REF_NAME : `v${ aPackage.version }`
		}
	})).not.toThrow();
	expect(() => fExecFileSync( "node", [
		fPathResolve( "scripts/verify-release-tag.js" )
	], {
		env : {
			...process.env,
			GITHUB_REF_TYPE : "tag",
			GITHUB_REF_NAME : "v0.0.0"
		},
		stdio : "ignore"
	})).toThrow();
});
