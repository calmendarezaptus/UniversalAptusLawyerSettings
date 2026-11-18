import { useEffect, useMemo, useRef, useState } from 'react'
import 'animate.css'
import { Toaster, toast } from 'sonner'
import { AlertTriangle, BadgeDollarSign, Link2, Link2Off, Pencil, RefreshCw, Search, ShieldCheck, User, Users } from 'lucide-react'
import { Card } from '@/components/ui/card'
import { Label } from '@/components/ui/label'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Switch } from '@/components/ui/switch'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { StatusModal, type StatusModalType } from '@/components/StatusModal'
import { SearchSelect } from '@/components/SearchSelect'
import { ThemeMenu } from '@/components/ThemeMenu'
import { cn } from '@/lib/utils'
import { CALENDAR_URL } from '@/lib/api'
import { cardCls, gradientBtnCls, inputCls, labelCls, sectionIconCls, sectionTitleCls, useTheme } from '@/lib/ui'
import {
  buildPatch, formatMoney, formFromAbogado, getAbogados, getNiveles, getUsuariosBooks, isActivo, MONEDAS, nombreDe, otrosConUsuario,
  sincronizarAbogado, TIPO_RESPONSABLE_LABEL, updateAbogado,
  type Abogado, type AbogadoForm, type Nivel, type Option, type TipoResponsable, type UsuarioBooks,
} from '@/lib/abogados'
import { MenuButton } from '@/components/MenuButton'

type Modal = { isOpen: boolean; type: StatusModalType; title: string; message: string }
const uncertainOf = (error: unknown) => error instanceof Error && 'uncertain' in error && (error as { uncertain?: boolean }).uncertain === true

function Avatar({ url }: { url?: string | null }) {
  const [broken, setBroken] = useState(false)
  return url && !broken
    ? <img src={url} alt="" onError={() => setBroken(true)} className="w-9 h-9 rounded-full object-cover shrink-0 border border-slate-200" />
    : <div className="w-9 h-9 rounded-full bg-theme-light text-theme-text flex items-center justify-center shrink-0"><User className="w-4 h-4" /></div>
}

function App() {
  const [theme, setTheme] = useTheme()
  const [organizationId, setOrganizationId] = useState<string | null>(null)
  const [statusModal, setStatusModal] = useState<Modal>({ isOpen: false, type: 'info', title: '', message: '' })
  const showError = (title: string, error: unknown) => setStatusModal({ isOpen: true, type: 'error', title: uncertainOf(error) ? 'Resultado por verificar' : title, message: error instanceof Error ? error.message : 'Error.' })

  useEffect(() => {
    const orgId = new URLSearchParams(window.location.search).get('organization_id')
    if (!orgId) setStatusModal({ isOpen: true, type: 'error', title: 'Error de Inicialización', message: 'No se detectó la organización relacionada. Es necesario incluir el parámetro "organization_id" en la URL.' })
    else setOrganizationId(orgId)
  }, [])

  // ── Datos ──────────────────────────────────────────────────────────────
  const [abogados, setAbogados] = useState<Abogado[]>([])
  const [niveles, setNiveles] = useState<Nivel[]>([])
  const [usuarios, setUsuarios] = useState<{ rows: UsuarioBooks[]; error: string; loading: boolean }>({ rows: [], error: '', loading: false })
  const [loading, setLoading] = useState(false)
  const [loadError, setLoadError] = useState('')
  const load = async () => {
    if (!organizationId) return
    setLoading(true); setLoadError('')
    try {
      const [a, n] = await Promise.all([getAbogados(organizationId), getNiveles(organizationId)])
      setAbogados(a); setNiveles(n)
    } catch (error) { setLoadError(error instanceof Error ? error.message : 'No se pudieron cargar los abogados.') }
    finally { setLoading(false) }
  }
  useEffect(() => { void load() }, [organizationId]) // eslint-disable-line react-hooks/exhaustive-deps
  const loadUsuarios = async () => {
    if (!organizationId) return
    setUsuarios(s => ({ ...s, loading: true, error: '' }))
    try { setUsuarios({ rows: await getUsuariosBooks(organizationId), error: '', loading: false }) }
    catch (error) { setUsuarios({ rows: [], error: error instanceof Error ? error.message : 'No se pudieron cargar los usuarios de Books.', loading: false }) }
  }
  const replace = (saved: Abogado) => setAbogados(list => list.map(a => a.id === saved.id ? { ...a, ...saved } : a))

  const [saving, setSaving] = useState(false)
  const busy = useRef(false)
  async function run(action: () => Promise<void>, errorTitle: string) {
    if (busy.current) return
    busy.current = true; setSaving(true)
    try { await action() } catch (error) { showError(errorTitle, error) } finally { busy.current = false; setSaving(false) }
  }

  // ── Lista ──────────────────────────────────────────────────────────────
  const [filtro, setFiltro] = useState('')
  const [verInactivos, setVerInactivos] = useState(false)
  const visibles = useMemo(() => {
    const q = filtro.trim().toLowerCase()
    return abogados
      .filter(a => verInactivos || isActivo(a))
      .filter(a => !q || nombreDe(a).toLowerCase().includes(q) || a.nombre.toLowerCase().includes(q) || (a.tipo_nombre || '').toLowerCase().includes(q))
      .sort((x, y) => Number(isActivo(y)) - Number(isActivo(x)) || nombreDe(x).localeCompare(nombreDe(y), 'es'))
  }, [abogados, filtro, verInactivos])
  const inactivos = abogados.filter(a => !isActivo(a)).length

  const changeResponsable = (a: Abogado, tipo: TipoResponsable | null) => run(async () => {
    if (!organizationId) return
    const saved = await updateAbogado(organizationId, a.id, { responsable: tipo })
    replace({ ...saved, responsable: saved.responsable ?? tipo })
    toast.success(tipo ? `${nombreDe(a)}: responsable de ${TIPO_RESPONSABLE_LABEL[tipo].toLowerCase()}.` : `${nombreDe(a)} ya no puede ser responsable.`)
  }, 'No se guardó el cambio')

  // ── Editar un abogado ──────────────────────────────────────────────────
  const [editing, setEditing] = useState<Abogado | null>(null)
  const [form, setForm] = useState<AbogadoForm | null>(null)
  const openEdit = (a: Abogado) => { setEditing(a); setForm(formFromAbogado(a)); if (!usuarios.rows.length && !usuarios.loading) void loadUsuarios() }
  const closeEdit = () => { if (!saving) { setEditing(null); setForm(null) } }
  const preview = useMemo(() => {
    if (!editing || !form) return { patch: {}, error: '' }
    try { return { patch: buildPatch(editing, form), error: '' } } catch (e) { return { patch: {}, error: e instanceof Error ? e.message : 'Datos inválidos.' } }
  }, [editing, form])
  const dirty = Object.keys(preview.patch).length > 0
  const usuarioOptions: Option[] = useMemo(() => {
    const options: Option[] = usuarios.rows.map(u => ({
      ID: String(u.zoho_id), display: u.nombre, secondary: [u.email, u.status === 'active' ? null : u.status].filter(Boolean).join(' · '), fotoUrl: u.foto_url,
    }))
    // El enlace actual se muestra aunque la lista de Books no haya cargado.
    if (editing?.zoho_user_id && !options.some(o => o.ID === editing.zoho_user_id)) {
      options.unshift({ ID: editing.zoho_user_id, display: editing.zoho_user_nombre || 'Usuario enlazado', secondary: editing.zoho_user_email || undefined, fotoUrl: editing.foto_url || undefined })
    }
    return options
  }, [usuarios.rows, editing])
  const compartido = editing && form ? otrosConUsuario(abogados, editing, form.zoho_user_id) : []

  const saveEdit = () => run(async () => {
    if (!organizationId || !editing || !form) return
    const patch = buildPatch(editing, form)
    if (!Object.keys(patch).length) return
    if (patch.activo === false && !window.confirm(`¿Desactivar a ${nombreDe(editing)}?\n\nYa no aparecerá en las capturas. Sus tiempos y asignaciones no se borran.`)) return
    const saved = await updateAbogado(organizationId, editing.id, patch)
    replace(saved); setEditing(null); setForm(null)
    toast.success('Abogado actualizado.')
    void load() // tarifas base y avisos se recalculan en Aptus
  }, 'No se guardaron los cambios')

  const sincronizar = () => run(async () => {
    if (!organizationId || !editing) return
    await sincronizarAbogado(organizationId, editing.id)
    const fresh = (await getAbogados(organizationId)).find(x => x.id === editing.id)
    if (fresh) { replace(fresh); setEditing(e => e ? { ...e, ...fresh } : e) }
    toast.success('Foto, nombre y correo actualizados desde Books.')
  }, 'No se pudo sincronizar con Books')

  function handleCancel() {
    const params = new URLSearchParams(window.location.search)
    const org = organizationId || params.get('organization_id') || ''
    try {
      const target = new URL(params.get('origin') || CALENDAR_URL)
      if (!target.searchParams.get('organization_id') && org) target.searchParams.set('organization_id', org)
      target.searchParams.set('_t', Date.now().toString())
      window.location.href = target.toString()
    } catch {
      window.location.href = `${CALENDAR_URL}?organization_id=${encodeURIComponent(org)}&_t=${Date.now()}`
    }
  }

  const setF = <K extends keyof AbogadoForm>(key: K, value: AbogadoForm[K]) => setForm(f => f ? { ...f, [key]: value } : f)
  const nivelDe = (id: string) => niveles.find(n => String(n.id) === id)

  return (
    <div className="min-h-screen bg-slate-50/50 p-2 sm:p-4 lg:p-8 flex justify-center items-start font-sans w-full">
      <Toaster position="top-center" richColors />
      <Card className="w-full bg-gradient-to-b from-[#F6FBF8] to-white border border-slate-200 rounded-[20px] overflow-hidden p-3 sm:p-5 lg:p-8 relative animate__animated animate__fadeIn animate__faster">
        <div className="absolute top-[-10%] left-[-10%] w-[500px] h-[500px] bg-theme-from/5 rounded-full blur-[80px] animate-blob pointer-events-none z-0"></div>
        <div className="absolute top-0 left-0 right-0 h-15 bg-gradient-to-b from-theme-light to-transparent pointer-events-none z-0"></div>

        {/* ── ENCABEZADO ─────────────────────────────────────────────────── */}
        <div className="flex flex-col lg:flex-row justify-between items-start lg:items-center mb-5 lg:mb-8 gap-0 relative z-10">
          <div className="flex items-center gap-4">
            <div className="w-14 h-14 rounded-2xl bg-gradient-to-br from-theme-from to-theme-to flex items-center justify-center shrink-0 shadow-sm border border-black/5 text-white">
              <Users className="w-7 h-7" />
            </div>
            <div>
              <div className="flex items-center gap-3">
                <h1 className="text-2xl font-bold text-slate-900 tracking-tight">Configuración de abogados</h1>
                <ThemeMenu theme={theme} setTheme={setTheme} />
                <MenuButton />
              </div>
              <p className="text-slate-500 text-sm mt-0.5">Nivel, tarifa propia, enlace con Books y quién puede ser responsable</p>
            </div>
          </div>
          <div className="flex gap-3 mt-4 lg:mt-0 w-full lg:w-auto">
            <Button variant="outline" type="button" onClick={handleCancel}
              className="flex-1 lg:flex-none h-11 sm:h-12 px-6 rounded-lg border-slate-200 text-slate-700 hover:bg-slate-50 hover:text-slate-900 font-medium">
              Regresar
            </Button>
          </div>
        </div>

        <div className={cn(cardCls, 'relative z-10')} inert={saving && !editing}>
          <div className="flex flex-wrap items-center justify-between gap-3 mb-3">
            <div className="flex items-center gap-2">
              <Users className={sectionIconCls} />
              <span className={sectionTitleCls}>Abogados</span>
              {!loading && <span className="text-xs text-slate-400">{abogados.length - inactivos} activos{inactivos ? ` · ${inactivos} inactivos` : ''}</span>}
            </div>
            <div className="flex flex-wrap items-center gap-3">
              <div className="relative w-64 max-w-full">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <Input value={filtro} onChange={e => setFiltro(e.target.value)} placeholder="Buscar abogado o nivel..." className={cn(inputCls, 'pl-8')} />
              </div>
              <label className="flex items-center gap-2 text-xs text-slate-600">
                <Switch checked={verInactivos} onCheckedChange={(v: boolean) => setVerInactivos(v)} className="data-[state=checked]:bg-theme-from" />
                Mostrar inactivos
              </label>
              <button type="button" onClick={() => void load()} disabled={loading} aria-label="Actualizar abogados"
                className="w-8 h-8 rounded-full border border-slate-200 bg-white flex items-center justify-center hover:bg-slate-50 disabled:opacity-50">
                <RefreshCw className={cn('w-3.5 h-3.5 text-slate-500', loading && 'animate-spin')} />
              </button>
            </div>
          </div>
          <p className="text-xs text-slate-500 mb-3 flex items-start gap-1.5">
            <ShieldCheck className="w-3.5 h-3.5 shrink-0 mt-0.5 text-theme-text" />
            <span>Solo los abogados marcados como responsables se pueden asignar en los proyectos. <b>General</b> cubre facturación y cobranza. Quitar la marca no quita las asignaciones que ya tenga.</span>
          </p>
          {loadError && <p role="alert" className="text-xs text-red-700 mb-3 rounded-lg border border-red-200 bg-red-50 p-2">{loadError}</p>}

          {loading && !abogados.length ? <p className="text-xs text-slate-500">Cargando abogados…</p> : (
            <ul className="divide-y divide-slate-100">
              {visibles.map(a => {
                const actual = a.responsable ?? null
                const activo = isActivo(a)
                return (
                  <li key={a.id} className={cn('flex flex-col xl:flex-row xl:items-center justify-between gap-3 py-3', !activo && 'opacity-60')}>
                    <div className="flex items-center gap-3 min-w-0">
                      <Avatar url={a.foto_url} />
                      <div className="min-w-0">
                        <p className="text-sm font-medium text-slate-800 truncate">
                          {nombreDe(a)}
                          {!activo && <span className="ml-2 text-[10px] font-semibold text-slate-600 bg-slate-100 border border-slate-200 rounded px-1.5 py-0.5">Inactivo</span>}
                        </p>
                        <p className="text-[11px] text-slate-500 flex flex-wrap items-center gap-x-2">
                          <span>{a.tipo_nombre || 'Sin nivel'}</span>
                          <span className="text-slate-300">·</span>
                          {MONEDAS.filter(m => a.tarifas_base?.[m]).map(m => (
                            <span key={m} title={a.tarifas_base![m]!.nivel_etiqueta}>{formatMoney(a.tarifas_base![m]!.tarifa, m)}{a.tarifas_base![m]!.nivel === 'abogado' ? ' (propia)' : ''}</span>
                          ))}
                          <span className="text-slate-300">·</span>
                          {a.zoho_user_id
                            ? <span className="inline-flex items-center gap-1"><Link2 className="w-3 h-3" />Books{a.zoho_user_status && a.zoho_user_status !== 'active' ? ` (${a.zoho_user_status})` : ''}</span>
                            : <span className="inline-flex items-center gap-1 text-amber-700"><Link2Off className="w-3 h-3" />Sin usuario de Books</span>}
                        </p>
                        {!!a.avisos_tarifa?.length && activo && (
                          <p className="text-[11px] text-amber-700 flex items-center gap-1 mt-0.5"><AlertTriangle className="w-3 h-3 shrink-0" />{a.avisos_tarifa.join(' · ')}</p>
                        )}
                      </div>
                    </div>
                    <div className="flex flex-wrap items-center gap-2 xl:justify-end">
                      <div className="flex flex-wrap bg-slate-50 p-1 rounded-lg border border-slate-200" role="group" aria-label={`Responsable: ${nombreDe(a)}`}>
                        {([null, 'facturacion', 'cobranza', 'general'] as const).map(t => (
                          <button key={t ?? 'no'} type="button" disabled={saving} aria-pressed={actual === t} onClick={() => { if (actual !== t) void changeResponsable(a, t) }}
                            className={cn('px-2.5 py-1.5 text-xs font-semibold rounded-md disabled:opacity-60', actual === t
                              ? (t ? 'bg-gradient-to-r from-theme-from to-theme-to text-white shadow-sm' : 'bg-white text-slate-700 shadow-sm border border-slate-200')
                              : 'text-slate-500 hover:bg-theme-light')}>
                            {t ? TIPO_RESPONSABLE_LABEL[t] : 'No responsable'}
                          </button>
                        ))}
                      </div>
                      <Button variant="outline" size="sm" onClick={() => openEdit(a)} className="h-9 gap-1.5 border-slate-200 text-slate-700">
                        <Pencil className="w-3.5 h-3.5" />Editar
                      </Button>
                    </div>
                  </li>
                )
              })}
              {!visibles.length && <li className="py-3 text-xs text-slate-500">No se encontraron abogados.</li>}
            </ul>
          )}
          <p className="mt-3 text-[11px] text-slate-500">Todo se guarda en Aptus. Nombre, foto y correo salen del usuario de Books; aquí no se crean usuarios de Books.</p>
        </div>
      </Card>

      {/* ── Editar ─────────────────────────────────────────────────────── */}
      <Dialog open={!!editing} onOpenChange={open => { if (!open) closeEdit() }}>
        <DialogContent className="sm:max-w-xl max-h-[90vh] overflow-y-auto">
          {editing && form && (
            <div inert={saving}>
              <DialogHeader>
                <DialogTitle className="flex items-center gap-3"><Avatar url={editing.foto_url} />{nombreDe(editing)}</DialogTitle>
                <DialogDescription>{editing.nombre !== nombreDe(editing) ? `En Aptus: ${editing.nombre}. ` : ''}{editing.email || ''}</DialogDescription>
              </DialogHeader>

              <div className="space-y-5 mt-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <Label className={labelCls}>Nivel *</Label>
                    <Select value={form.tipo_id} onValueChange={v => setF('tipo_id', v)}>
                      <SelectTrigger className="h-9"><SelectValue placeholder="Elegir nivel" /></SelectTrigger>
                      <SelectContent>{niveles.map(n => <SelectItem key={n.id} value={String(n.id)}>{n.nombre}</SelectItem>)}</SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-2">
                    <Label className={labelCls}>Activo</Label>
                    <div className="flex items-center gap-2 h-9">
                      <Switch checked={form.activo} onCheckedChange={(v: boolean) => setF('activo', v)} className="data-[state=checked]:bg-theme-from" />
                      <span className="text-sm text-slate-600">{form.activo ? 'Puede capturar' : 'Inactivo: no aparece en las capturas'}</span>
                    </div>
                  </div>
                </div>

                <div>
                  <p className={cn(labelCls, 'flex items-center gap-1.5 mb-2')}><BadgeDollarSign className="w-3.5 h-3.5" />Tarifa propia por hora</p>
                  <div className="grid grid-cols-3 gap-3">
                    {MONEDAS.map(m => {
                      const delNivel = nivelDe(form.tipo_id)?.tarifas?.[m]
                      return (
                        <div key={m} className="space-y-1">
                          <Label htmlFor={`tarifa-${m}`} className="text-[11px] text-slate-500">{m}</Label>
                          <Input id={`tarifa-${m}`} inputMode="decimal" value={form.tarifas[m]} placeholder="De su nivel"
                            onChange={e => setF('tarifas', { ...form.tarifas, [m]: e.target.value })} className={inputCls} />
                          <p className="text-[10px] text-slate-400">Nivel: {delNivel == null ? '—' : formatMoney(delNivel)}</p>
                        </div>
                      )
                    })}
                  </div>
                  <p className="mt-1 text-[11px] text-slate-500">Vacía = usa la de su nivel. Gana a la de su nivel, pero no a las tarifas de cliente o proyecto. No cambia los tiempos ya capturados.</p>
                </div>

                <div>
                  <SearchSelect label="Usuario de Books" icon={<Link2 className="w-3.5 h-3.5 text-slate-400" />} options={usuarioOptions} value={form.zoho_user_id}
                    onChange={id => setF('zoho_user_id', id)} loading={usuarios.loading} placeholder="Sin enlazar" searchPlaceholder="Buscar usuario de Books..."
                    emptyText="No se encontraron usuarios." onRefresh={() => void loadUsuarios()} withAvatar />
                  {usuarios.error && <p role="alert" className="mt-1 text-[11px] text-red-700">{usuarios.error}</p>}
                  {!!compartido.length && <p className="mt-1 text-[11px] text-amber-700">Ese usuario ya está enlazado a {compartido.map(nombreDe).join(', ')}.</p>}
                  <div className="mt-2 flex flex-wrap items-center gap-2">
                    {form.zoho_user_id && <Button type="button" variant="outline" size="sm" className="h-8 gap-1.5" onClick={() => setF('zoho_user_id', '')}><Link2Off className="w-3.5 h-3.5" />Desenlazar</Button>}
                    {editing.zoho_user_id && form.zoho_user_id === editing.zoho_user_id && (
                      <Button type="button" variant="outline" size="sm" className="h-8 gap-1.5" disabled={saving} onClick={() => void sincronizar()}><RefreshCw className="w-3.5 h-3.5" />Traer foto, nombre y correo de Books</Button>
                    )}
                  </div>
                  <p className="mt-1 text-[11px] text-slate-500">Para capturar tiempo, el abogado necesita un usuario activo de Books. Solo se enlaza a uno que ya existe.</p>
                </div>

                {preview.error && <p role="alert" className="text-xs text-red-700">{preview.error}</p>}
              </div>

              <DialogFooter className="mt-6 gap-2">
                <Button variant="outline" onClick={closeEdit} disabled={saving}>Cancelar</Button>
                <Button onClick={() => void saveEdit()} disabled={!dirty || !!preview.error || saving} className={cn('border-0 disabled:opacity-50', gradientBtnCls)}>
                  {saving ? 'Guardando…' : 'Guardar cambios'}
                </Button>
              </DialogFooter>
            </div>
          )}
        </DialogContent>
      </Dialog>

      <StatusModal
        isOpen={statusModal.isOpen}
        onClose={statusModal.type === 'error' && !organizationId ? undefined : () => setStatusModal(prev => ({ ...prev, isOpen: false }))}
        type={statusModal.type} title={statusModal.title} message={statusModal.message}
      />
    </div>
  )
}

export default App
