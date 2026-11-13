import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import ts from 'typescript'

const toModule = source => 'data:text/javascript;base64,' + Buffer.from(ts.transpileModule(source, { compilerOptions: { target: ts.ScriptTarget.ES2023, module: ts.ModuleKind.ESNext } }).outputText).toString('base64')
const read = file => fs.readFileSync(new URL(file, import.meta.url), 'utf8')
const api = read('../src/lib/api.ts').replace('import.meta.env.DEV', 'true').replace('import.meta.env.VITE_API_BASE_URL', 'undefined').replace('import.meta.env.VITE_CALENDAR_URL', 'undefined')
const lib = await import(toModule(read('../src/lib/abogados.ts').replace("from './api'", `from '${toModule(api)}'`)))

const ana = { id: 3, nombre: 'Ana Ruiz QA', zoho_user_nombre: 'Carolina Litter', tipo_id: 3, activo: 1, tarifas_propias: { MXN: 900, USD: 50, EUR: null }, zoho_user_id: '446794000000231041', responsable: null }

test('sin cambios no manda nada; solo lo que cambió', () => {
  const form = lib.formFromAbogado(ana)
  assert.deepEqual(form.tarifas, { MXN: '900.00', USD: '50.00', EUR: '' })
  assert.deepEqual(lib.buildPatch(ana, form), {})
  assert.deepEqual(lib.buildPatch(ana, { ...form, tipo_id: '4', activo: false }), { tipo_id: 4, activo: false })
  assert.deepEqual(lib.buildPatch(ana, { ...form, tarifas: { MXN: '1,200', USD: '', EUR: '60.5' } }), { tarifas_propias: { MXN: 1200, USD: null, EUR: 60.5 } })
  assert.deepEqual(lib.buildPatch(ana, { ...form, zoho_user_id: '' }), { zoho_user_id: '' })
})

test('tarifas inválidas y nivel vacío se rechazan', () => {
  const form = lib.formFromAbogado(ana)
  assert.throws(() => lib.buildPatch(ana, { ...form, tarifas: { ...form.tarifas, MXN: '9.999' } }), /MXN/)
  assert.throws(() => lib.buildPatch(ana, { ...form, tarifas: { ...form.tarifas, USD: '-5' } }), /USD/)
  assert.throws(() => lib.buildPatch(ana, { ...form, tipo_id: '' }), /nivel/)
})

test('nombre que se muestra y aviso de usuario de Books compartido', () => {
  assert.equal(lib.nombreDe(ana), 'Carolina Litter')
  assert.equal(lib.nombreDe({ ...ana, zoho_user_nombre: null }), 'Ana Ruiz QA')
  const otro = { ...ana, id: 7 }
  assert.deepEqual(lib.otrosConUsuario([ana, otro, { ...ana, id: 8, zoho_user_id: null }], ana, ana.zoho_user_id).map(a => a.id), [7])
  assert.deepEqual(lib.otrosConUsuario([ana, otro], ana, ''), [])
})
