// Bundle the dependency-free Worker for Sites.
import {mkdirSync, readFileSync, writeFileSync, copyFileSync} from 'node:fs'
mkdirSync('dist/server',{recursive:true})
mkdirSync('dist/.openai',{recursive:true})
copyFileSync('.openai/hosting.json','dist/.openai/hosting.json')
const source=['docs/program.js','api.mjs','worker.mjs'].map(file=>readFileSync(file,'utf8').replace(/^import .*$/gm,'')).join('\n')
writeFileSync('dist/server/index.js',source.replace('export const events =','const seed =').replace('export async function api','async function api'))
