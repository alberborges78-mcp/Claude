import assert from 'node:assert/strict'
import {mkdir, readFile, writeFile} from 'node:fs/promises'
import {createRequire} from 'node:module'
import {dirname, posix, resolve} from 'node:path'
import {fileURLToPath} from 'node:url'

// Alternative for Windows sessions where esbuild cannot traverse ancestors.
// Resolve and read only the two Workers' local dependency graphs.
const wrangler = process.argv[2]
if (!wrangler) throw Error('Uso: node previews-isolados/build-hml.mjs <caminho para wrangler/bin/wrangler.js>')
const {build} = createRequire(resolve(dirname(wrangler), '../package.json'))('esbuild')
const project = fileURLToPath(new URL('../', import.meta.url))

for (const [name, entryPoint, exports] of [
  ['eventos', 'event-preview/nuvem/worker-web.mjs', ['EventAdministration', 'EventEdge', 'EventGuest', 'default']],
  ['coordenador', 'worker-hml.mjs', ['default']]
]) {
  const output = resolve(project, '.safety', 'hml-bundles', name)
  const result = await build({
    entryPoints: [entryPoint], bundle: true, format: 'esm', platform: 'browser',
    target: 'es2022', write: false, metafile: true,
    plugins: [{
      name: 'flashwifi-sources',
      setup(plugin) {
        plugin.onResolve({filter: /.*/}, ({kind, path, importer}) => {
          if (path === 'cloudflare:workers') return {path, external: true}
          const entry = kind === 'entry-point'
          const source = entry ? path : posix.join(posix.dirname(importer), path)
          if ((!entry && !path.startsWith('./') && !path.startsWith('../')) ||
              source.startsWith('../') || posix.isAbsolute(source) || source.includes('\\')) {
            throw Error('Import inesperado: ' + path)
          }
          return {path: source, namespace: 'flashwifi'}
        })
        plugin.onLoad({filter: /.*/, namespace: 'flashwifi'}, async ({path}) => ({
          contents: await readFile(resolve(project, path)),
          loader: path.endsWith('.html') ? 'text' : 'js'
        }))
      }
    }]
  })
  assert.deepEqual(Object.values(result.metafile.outputs)[0].exports.sort(), exports)
  await mkdir(output, {recursive: true})
  await writeFile(resolve(output, 'worker.mjs'), result.outputFiles[0].contents)
  console.log(name, Object.keys(result.metafile.inputs).length + ' fontes', result.outputFiles[0].contents.length + ' bytes')
}
