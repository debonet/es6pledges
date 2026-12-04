"use strict";

// @implements s-oidpub@1307a87
// @tested-by #t-n14mr5
const { version: sVersion } = require( "../package.json" );

if( process.env.GITHUB_REF_TYPE !== "tag"
	|| process.env.GITHUB_REF_NAME !== `v${ sVersion }` ){
	process.stderr.write( "Release tag must match the package version.\n" );
	process.exitCode = 1;
}
