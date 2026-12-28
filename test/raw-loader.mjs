import { readFileSync } from 'node:fs'
import { registerHooks } from 'node:module'
import { fileURLToPath } from 'node:url'

registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier.endsWith('?raw')) {
      const clean = specifier.slice(0, -4)
      const resolved = nextResolve(clean, context)
      return { ...resolved, url: resolved.url + '?raw', shortCircuit: true }
    }
    return nextResolve(specifier, context)
  },
  load(url, context, nextLoad) {
    if (url.endsWith('?raw')) {
      const path = fileURLToPath(url.slice(0, -4))
      const text = readFileSync(path, 'utf8')
      return { format: 'module', source: `export default ${JSON.stringify(text)}`, shortCircuit: true }
    }
    return nextLoad(url, context)
  },
})
