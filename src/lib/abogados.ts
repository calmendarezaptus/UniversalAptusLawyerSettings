import { API_BASE } from './api'

// Configuración de abogados en Aptus (ReportesSandbox) vía aptus_settings_services: nivel, activo,
// tarifa propia por moneda, enlace con su usuario de Books y si puede ser responsable.
// No escribe en Books ni crea usuarios de Books.
export interface Option { ID: string; display: string; secondary?: string; fotoUrl?: string }

export const MONEDAS = ['MXN', 'USD', 'EUR'] as const
export type Moneda = typeof MONEDAS[number]
export type TipoResponsable = 'facturacion' | 'cobranza' | 'general'
export const TIPO_RESPONSABLE_LABEL: Record<TipoResponsable, string> = { facturacion: 'Facturación', cobranza: 'Cobranza', general: 'General (ambos)' }

export interface TarifaBase { tarifa: number; nivel: string; nivel_etiqueta?: string }
export interface Abogado {
  id: number; nombre: string; tipo_id: number | null; tipo_nombre?: string | null; activo: number; status?: string
  tarifas_propias?: Partial<Record<Moneda, number | null>>; tarifas_base?: Partial<Record<Moneda, TarifaBase | null>>; avisos_tarifa?: string[]
  zoho_user_id?: string | null; zoho_user_nombre?: string | null; zoho_user_email?: string | null; zoho_user_status?: string | null
  email?: string | null; foto_url?: string | null; responsable?: TipoResponsable | null
}
export interface Nivel { id: number; nombre: string; tarifas?: Partial<Record<Moneda, number | null>> }
export interface UsuarioBooks { zoho_id: string; nombre: string; email?: string; status?: string; foto_url?: string; rol?: string }

type Uncertain = Error & { uncertain?: boolean }
const fail = (message: string, uncertain: boolean) => Object.assign(new Error(message), { uncertain }) as Uncertain
const url = (org: string, path: string) => `${API_BASE}/${encodeURIComponent(org)}/${path}`

async function read<T>(org: string, path: string, signal?: AbortSignal): Promise<T> {
  const response = await fetch(url(org, path), { signal })
  const data = await response.json().catch(() => null)
  if (!response.ok || data === null) throw new Error(data?.error || `No se pudo cargar ${path.split('?')[0]}.`)
  return data as T
}

// Red caída o respuesta sin id = resultado incierto (como en las capturas).
async function write<T>(org: string, method: 'POST' | 'PATCH', path: string, body?: unknown, expectId = true): Promise<T> {
  let response: Response
  try {
    response = await fetch(url(org, path), { method, headers: body ? { 'Content-Type': 'application/json' } : undefined, body: body ? JSON.stringify(body) : undefined, signal: AbortSignal.timeout(60000) })
  } catch {
    throw fail('Se perdió la respuesta. Recarga para comprobar si el cambio se guardó.', true)
  }
  const data = await response.json().catch(() => null)
  if (!response.ok && !data && response.status >= 400 && response.status < 500) {
    throw fail(response.status === 404 ? 'La función de Catalyst no tiene esta ruta (HTTP 404). Despliega la versión actual de aptus_settings_services.' : `El servidor rechazó la petición (HTTP ${response.status}).`, false)
  }
  if (!response.ok) {
    const uncertain = data?.outcome_unknown === true || !data?.stage
    throw fail(`${data?.error || 'No se pudo confirmar el cambio.'}${uncertain ? ' Recarga para comprobar si se guardó.' : ''}`, uncertain)
  }
  if (expectId && !Number.isInteger(data?.id)) throw fail('No se pudo confirmar el cambio. Recarga para comprobar si se guardó.', true)
  return data as T
}

export const getAbogados = (org: string, signal?: AbortSignal) => read<Abogado[]>(org, 'abogados', signal)
export const getNiveles = (org: string, signal?: AbortSignal) => read<Nivel[]>(org, 'tipos-abogado', signal)
export const getUsuariosBooks = (org: string, signal?: AbortSignal) => read<UsuarioBooks[]>(org, 'usuarios-books', signal)
export const updateAbogado = (org: string, id: number, patch: AbogadoPatch) => write<Abogado>(org, 'PATCH', `abogados/${id}`, patch)
export const sincronizarAbogado = (org: string, id: number) => write<Partial<Abogado>>(org, 'POST', `abogados/${id}/sincronizar-books`, undefined, false)

export const nombreDe = (a: Abogado) => a.zoho_user_nombre || a.nombre
export const isActivo = (a: Abogado) => Number(a.activo) === 1

// Montos: "1,234.5" → 1234.5; máximo 2 decimales; vacío = sin tarifa propia.
export function parseTarifa(value: string): number | null {
  const clean = value.trim().replace(/,/g, '')
  if (!clean) return null
  if (!/^\d+(\.\d{1,2})?$/.test(clean)) throw new Error('Escribe una tarifa válida con hasta 2 decimales.')
  return Number(clean)
}

export interface AbogadoForm { tipo_id: string; activo: boolean; tarifas: Record<Moneda, string>; zoho_user_id: string }
export interface AbogadoPatch {
  tipo_id?: number; activo?: boolean; tarifas_propias?: Partial<Record<Moneda, number | null>>; zoho_user_id?: string; responsable?: TipoResponsable | null
}

const money = (n: number | null | undefined) => n == null ? '' : Number(n).toFixed(2)
export const formFromAbogado = (a: Abogado): AbogadoForm => ({
  tipo_id: a.tipo_id == null ? '' : String(a.tipo_id), activo: isActivo(a),
  tarifas: { MXN: money(a.tarifas_propias?.MXN), USD: money(a.tarifas_propias?.USD), EUR: money(a.tarifas_propias?.EUR) },
  zoho_user_id: a.zoho_user_id || '',
})

// Solo se manda lo que cambió.
export function buildPatch(a: Abogado, f: AbogadoForm): AbogadoPatch {
  const patch: AbogadoPatch = {}
  if (f.tipo_id && f.tipo_id !== String(a.tipo_id ?? '')) patch.tipo_id = Number(f.tipo_id)
  if (!f.tipo_id && a.tipo_id != null) throw new Error('Elige el nivel del abogado.')
  if (f.activo !== isActivo(a)) patch.activo = f.activo
  const tarifas: Partial<Record<Moneda, number | null>> = {}
  for (const m of MONEDAS) {
    let value: number | null
    try { value = parseTarifa(f.tarifas[m]) } catch { throw new Error(`Tarifa propia en ${m}: escribe un monto válido con hasta 2 decimales, o déjala vacía.`) }
    const before = a.tarifas_propias?.[m] ?? null
    if (value !== (before == null ? null : Number(before))) tarifas[m] = value
  }
  if (Object.keys(tarifas).length) patch.tarifas_propias = tarifas
  if (f.zoho_user_id !== (a.zoho_user_id || '')) patch.zoho_user_id = f.zoho_user_id
  return patch
}

export const formatMoney = (value: number, moneda = '') => new Intl.NumberFormat('es-MX', { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(value) + (moneda ? ' ' + moneda : '')

// Qué abogados ya usan ese usuario de Books (para avisar antes de enlazar dos al mismo).
export const otrosConUsuario = (abogados: Abogado[], self: Abogado, zohoUserId: string) =>
  zohoUserId ? abogados.filter(a => a.id !== self.id && a.zoho_user_id === zohoUserId) : []
