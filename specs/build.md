# Build and Validation

Statement ids: complete

## Observable Behaviour

* {#s-gxw5wi <arch} The package MUST provide `npm test` to run its complete Jest test suite.
* {#s-rawd50 <m-do5j53@7981260} The package MUST provide `npm run diagnostics`, which runs `concord diagnostics` from the package root.
* {#s-6m8f4x <m-do5j53@7981260} The package MUST provide `npm run validate`, which runs `concord validate` from the package root.
* {#s-ncw6hn <m-do5j53@7981260} The package MUST provide `npm run spec-coverage`, which runs `concord spec-coverage` from the package root.
* {#s-77wuaf <m-do5j53@7981260} The committed pre-commit hook MUST run `concord validate` and refuse a commit when validation fails.
* {#s-oidpub <arch} A pushed `v<package version>` tag MUST run GitHub Actions, verify the tag matches `package.json`, run `npm test`, and publish the public package to npm using trusted publishing with OIDC; the workflow MUST NOT use a long-lived npm publish token.
* {#s-xn7s8f <arch} The package MUST have no separate compilation or bundling step; its CommonJS entry point is consumed directly by Node.js.
