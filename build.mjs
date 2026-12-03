import {build} from 'esbuild';
await build({entryPoints: ['webapp/index.jsx'], bundle: true, outfile: 'dist/webapp/main.js', minify: true, target: ['es2020']});
