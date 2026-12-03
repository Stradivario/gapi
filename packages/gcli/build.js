const path = require('path');

/**
 * Old dependencies that call `url.parse()` (DEP0169 warning on every
 * `gcli login` request) get src/shims/legacy-url.ts instead of Node's
 * `url` - the same object shape, built with the WHATWG URL API.
 */
const LEGACY_URL_IMPORTERS = /node_modules[\\/](xmlhttprequest|form-data)[\\/]/;
const legacyUrlShim = {
  name: 'legacy-url-shim',
  setup(build) {
    build.onResolve({ filter: /^(node:)?url$/ }, (args) =>
      LEGACY_URL_IMPORTERS.test(args.importer)
        ? { path: path.join(__dirname, 'src/shims/legacy-url.ts') }
        : undefined,
    );
  },
};

require('esbuild')
  .build({
    entryPoints: ['./src/main.ts'],
    bundle: true,
    platform: 'node',
    target: 'node24',
    outfile: './release/index.js',
    // `gcli --version` reads it (src/main.ts)
    define: {
      __GCLI_VERSION__: JSON.stringify(require('./package.json').version),
    },
    external: process.env.BINARY_BUILD ? [] : ["esbuild"],
    plugins: [legacyUrlShim],
  })
  .then((data) => console.log('SUCCESS', data))
  .catch((e) => {
    console.error(e);
    process.exit(1);
  });
