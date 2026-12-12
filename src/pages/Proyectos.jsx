import { useEffect, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { listarProyectos, crearProyecto, actualizarProyecto, cancelarProyecto, reactivarProyecto } from '../api/proyectos'
import { listarClientes } from '../api/clientes'
import { listarModulos } from '../api/modulos'
import { listarTareas } from '../api/tareas'
import { useConfirmacion } from '../components/Confirmacion'
import { plata } from '../utils/formato'

const formVacio = {
  nombre: '',
  descripcion: '',
  clienteId: '',
  fechaInicio: '',
  fechaFinEstimada: '',
  fechaFinReal: '',
  estado: 'PLANIFICADO',
  presupuestoVenta: '',
}

const ESTADOS = ['PLANIFICADO', 'EN_CURSO', 'FINALIZADO', 'CANCELADO']

const COLOR_ESTADO = {
  PLANIFICADO: 'bg-secondary',
  EN_CURSO: 'bg-primary',
  FINALIZADO: 'bg-success',
  CANCELADO: 'bg-danger',
}

const FILTROS = [
  { valor: 'ACTIVOS', texto: 'Activos' },
  { valor: 'PLANIFICADO', texto: 'Planificados' },
  { valor: 'EN_CURSO', texto: 'En curso' },
  { valor: 'FINALIZADO', texto: 'Finalizados' },
  { valor: 'CANCELADO', texto: 'Cancelados' },
  { valor: 'TODOS', texto: 'Todos' },
]

// ¿El proyecto entra en el filtro elegido?
function cumpleFiltro(proyecto, filtro) {
  if (filtro === 'TODOS') return true
  if (filtro === 'ACTIVOS') return proyecto.estado === 'PLANIFICADO' || proyecto.estado === 'EN_CURSO'
  return proyecto.estado === filtro
}

// Un proyecto cancelado o finalizado ya no se puede modificar
function esEditable(proyecto) {
  return proyecto.estado !== 'CANCELADO' && proyecto.estado !== 'FINALIZADO'
}

// Fecha de hoy como "2026-12-12" (hora local, no UTC)
function hoyTexto() {
  return new Date().toLocaleDateString('en-CA')
}

function Proyectos() {
  const [proyectos, setProyectos] = useState([])
  const [todosLosClientes, setTodosLosClientes] = useState([])
  const [form, setForm] = useState(formVacio)
  const [editandoId, setEditandoId] = useState(null)
  const [mostrarFormulario, setMostrarFormulario] = useState(false)
  const [error, setError] = useState('')
  const [filtro, setFiltro] = useState('ACTIVOS')
  const navigate = useNavigate()
  const [confirmar, ventanaConfirmacion] = useConfirmacion()

  // Lee el "?cliente=1" de la dirección (si vinimos desde Clientes)
  const [parametros, setParametros] = useSearchParams()
  const clienteFiltro = parametros.get('cliente')

  // En el formulario solo se ofrecen los clientes activos
  const clientesActivos = todosLosClientes.filter((c) => c.activo)

  const finalizando = form.estado === 'FINALIZADO'

  function cargarProyectos() {
    listarProyectos()
      .then(setProyectos)
      .catch(() => setError('No se pudieron cargar los proyectos'))
  }

  useEffect(() => {
    cargarProyectos()
    listarClientes()
      .then(setTodosLosClientes)
      .catch(() => setError('No se pudieron cargar los clientes'))
  }, [])

  function manejarCambio(e) {
    setForm({ ...form, [e.target.name]: e.target.value })
  }

  async function manejarSubmit(e) {
    e.preventDefault()
    setError('')

    if (finalizando) {
      if (form.fechaFinReal && form.fechaFinReal < form.fechaInicio) {
        setError('La fecha de fin real no puede ser anterior a la fecha de inicio')
        return
      }
      if (form.fechaFinReal && form.fechaFinReal > hoyTexto()) {
        setError('La fecha de fin real no puede ser posterior a hoy')
        return
      }
      // Si al proyecto le quedan tareas sin terminar, se avisa cuántas
      const pendientes = editandoId ? await contarTareasSinFinalizar(editandoId) : 0
      const seguir = await confirmar({
        titulo: 'Finalizar proyecto',
        mensaje: (
          <>
            {pendientes > 0 && (
              <p className="fw-semibold text-danger">
                Tiene {pendientes} {pendientes === 1 ? 'tarea' : 'tareas'} sin finalizar.
              </p>
            )}
            <p className="mb-0">Un proyecto FINALIZADO ya no se puede editar. ¿Guardar igual?</p>
          </>
        ),
        textoAceptar: 'Sí, finalizar',
      })
      if (!seguir) return
    }

        // Elegir CANCELADO en el formulario es lo mismo que el botón "Cancelar proyecto": también se confirma
    if (editandoId && form.estado === 'CANCELADO') {
      const seguir = await confirmar({
        titulo: 'Cancelar proyecto',
        mensaje: <>¿Cancelar el proyecto <strong>{form.nombre}</strong>? Va a dejar de admitir cambios y cargas de horas.</>,
        textoAceptar: 'Sí, cancelar',
      })
      if (!seguir) return
    }
    
    // Convertimos los datos al formato que espera el back
    const datos = {
      nombre: form.nombre.trim(),
      descripcion: form.descripcion.trim() || null,
      clienteId: Number(form.clienteId),
      fechaInicio: form.fechaInicio,
      fechaFinEstimada: form.fechaFinEstimada || null,
      // Solo tiene sentido si se finaliza; vacío = el back pone la fecha de hoy
      fechaFinReal: finalizando ? (form.fechaFinReal || null) : null,
      estado: form.estado,
      presupuestoVenta: form.presupuestoVenta === '' ? null : Number(form.presupuestoVenta),
    }
    try {
      if (editandoId) {
        await actualizarProyecto(editandoId, datos)
      } else {
        await crearProyecto(datos)
      }
      limpiarFormulario()
      cargarProyectos()
    } catch (err) {
      setError(err.response?.data?.message || 'No se pudo guardar el proyecto')
    }
  }

  // Cuenta las tareas del proyecto que todavía no están FINALIZADAS
  async function contarTareasSinFinalizar(proyectoId) {
    try {
      const modulos = await listarModulos(proyectoId)
      const listas = await Promise.all(modulos.map((m) => listarTareas(m.id)))
      return listas.flat().filter((t) => t.estado !== 'FINALIZADA').length
    } catch {
      return 0
    }
  }

  function nuevoProyecto() {
    setEditandoId(null)
    // Si venimos filtrando por un cliente, lo dejamos elegido
    setForm({ ...formVacio, clienteId: clienteFiltro || '' })
    setMostrarFormulario(true)
  }

  function editar(proyecto) {
    setEditandoId(proyecto.id)
    setForm({
      nombre: proyecto.nombre,
      descripcion: proyecto.descripcion || '',
      clienteId: proyecto.cliente?.id || '',
      fechaInicio: proyecto.fechaInicio,
      fechaFinEstimada: proyecto.fechaFinEstimada || '',
      fechaFinReal: proyecto.fechaFinReal || '',
      estado: proyecto.estado,
      presupuestoVenta: proyecto.presupuestoVenta ?? '',
    })
    setMostrarFormulario(true)
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  function limpiarFormulario() {
    setForm(formVacio)
    setEditandoId(null)
    setMostrarFormulario(false)
  }

  async function cancelar(proyecto) {
    const seguir = await confirmar({
      titulo: 'Cancelar proyecto',
      mensaje: <>¿Cancelar el proyecto <strong>{proyecto.nombre}</strong>? Va a dejar de admitir cambios y cargas de horas.</>,
      textoAceptar: 'Sí, cancelar',
    })
    if (!seguir) return
    setError('')
    try {
      await cancelarProyecto(proyecto.id)
      cargarProyectos()
    } catch (err) {
      setError(err.response?.data?.message || 'No se pudo cancelar el proyecto')
    }
  }

  async function reactivar(proyecto) {
    const seguir = await confirmar({
      titulo: 'Reactivar proyecto',
      mensaje: <>¿Reactivar el proyecto <strong>{proyecto.nombre}</strong>? Va a quedar EN CURSO.</>,
      textoAceptar: 'Reactivar',
      tipo: 'normal',
    })
    if (!seguir) return
    setError('')
    try {
      await reactivarProyecto(proyecto.id)
      cargarProyectos()
    } catch (err) {
      setError(err.response?.data?.message || 'No se pudo reactivar el proyecto')
    }
  }

  // Primero filtramos por cliente (si vino en la dirección), después por estado
  const proyectosDelCliente = clienteFiltro
    ? proyectos.filter((p) => String(p.cliente?.id) === clienteFiltro)
    : proyectos
  const proyectosFiltrados = proyectosDelCliente.filter((p) => cumpleFiltro(p, filtro))
  const nombreCliente = todosLosClientes.find((c) => String(c.id) === clienteFiltro)?.razonSocial || 'este cliente'

  return (
    <div>
      {ventanaConfirmacion}

      <div className="d-flex justify-content-between align-items-center mb-4">
        <h2 className="mb-0">Proyectos</h2>
        {!mostrarFormulario && (
          <button className="btn btn-primary" onClick={nuevoProyecto}>
            <i className="bi bi-plus-lg me-1"></i>Nuevo proyecto
          </button>
        )}
      </div>

      {mostrarFormulario && (
        <div className="card shadow-sm mb-4">
          <div className="card-body">
            <div className="d-flex justify-content-between align-items-center mb-3">
              <h5 className="card-title mb-0">{editandoId ? 'Editar proyecto' : 'Nuevo proyecto'}</h5>
              <button type="button" className="btn-close" aria-label="Cerrar" onClick={limpiarFormulario}></button>
            </div>
            <form onSubmit={manejarSubmit}>
              <div className="row g-3">
                <div className="col-md-6">
                  <label htmlFor="nombre" className="form-label">Nombre *</label>
                  <input id="nombre" name="nombre" className="form-control" value={form.nombre} onChange={manejarCambio} required />
                </div>
                <div className="col-md-6">
                  <label htmlFor="clienteId" className="form-label">Cliente *</label>
                  <select id="clienteId" name="clienteId" className="form-select" value={form.clienteId} onChange={manejarCambio} required>
                    <option value="">-- Elegí un cliente --</option>
                    {clientesActivos.map((c) => (
                      <option key={c.id} value={c.id}>{c.razonSocial}</option>
                    ))}
                  </select>
                </div>
                <div className="col-12">
                  <label htmlFor="descripcion" className="form-label">Descripción</label>
                  <input id="descripcion" name="descripcion" className="form-control" value={form.descripcion} onChange={manejarCambio} />
                </div>
                <div className="col-md-3">
                  <label htmlFor="fechaInicio" className="form-label">Fecha de inicio *</label>
                  <input id="fechaInicio" type="date" name="fechaInicio" className="form-control" value={form.fechaInicio} onChange={manejarCambio} required />
                </div>
                  <div className="col-md-3">
                  <label htmlFor="fechaFinEstimada" className="form-label">Fecha de fin estimada *</label>
                  <input id="fechaFinEstimada" type="date" name="fechaFinEstimada" className="form-control" value={form.fechaFinEstimada} onChange={manejarCambio} min={form.fechaInicio || undefined} required />
                </div>
                <div className="col-md-3">
                  <label htmlFor="estado" className="form-label">Estado</label>
                  <select id="estado" name="estado" className="form-select" value={form.estado} onChange={manejarCambio}>
                    {/* Un proyecto nuevo solo puede arrancar PLANIFICADO o EN_CURSO */}
                    {ESTADOS.filter((estado) => editandoId || estado === 'PLANIFICADO' || estado === 'EN_CURSO').map((estado) => (
                      <option key={estado} value={estado}>{estado}</option>
                    ))}
                  </select>
                </div>
                                <div className="col-md-3">
                  <label htmlFor="presupuestoVenta" className="form-label">Presupuesto de venta *</label>
                  <div className="input-group">
                    <span className="input-group-text">$</span>
                    <input id="presupuestoVenta" type="number" step="0.01" min="0.01" name="presupuestoVenta" className="form-control" value={form.presupuestoVenta} onChange={manejarCambio} required />
                  </div>
                </div>
                {finalizando && (
                  <div className="col-md-3">
                    <label htmlFor="fechaFinReal" className="form-label">Fecha de fin real</label>
                    <input
                      id="fechaFinReal"
                      type="date"
                      name="fechaFinReal"
                      className="form-control"
                      value={form.fechaFinReal}
                      onChange={manejarCambio}
                      min={form.fechaInicio || undefined}
                      max={hoyTexto()}
                    />
                    <div className="form-text">Si la dejás vacía, se usa la fecha de hoy.</div>
                  </div>
                )}
              </div>
              <div className="mt-3">
                <button type="submit" className="btn btn-primary">{editandoId ? 'Guardar cambios' : 'Crear proyecto'}</button>
                <button type="button" className="btn btn-secondary ms-2" onClick={limpiarFormulario}>Cancelar</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {error && <div className="alert alert-danger">{error}</div>}

      {clienteFiltro && (
        <div className="alert alert-info d-flex justify-content-between align-items-center py-2">
          <span><i className="bi bi-building me-2"></i>Mostrando los proyectos de <strong>{nombreCliente}</strong></span>
          <button className="btn btn-sm btn-outline-secondary" onClick={() => setParametros({})}>
            <i className="bi bi-x-lg me-1"></i>Ver todos los clientes
          </button>
        </div>
      )}

      <div className="card shadow-sm">
        <div className="card-body">
          <div className="d-flex flex-wrap gap-2 mb-3">
            {FILTROS.map((f) => (
              <button
                key={f.valor}
                type="button"
                className={`btn btn-sm ${filtro === f.valor ? 'btn-primary' : 'btn-outline-secondary'}`}
                onClick={() => setFiltro(f.valor)}
              >
                {f.texto} <span className="badge bg-light text-dark ms-1">{proyectosDelCliente.filter((p) => cumpleFiltro(p, f.valor)).length}</span>
              </button>
            ))}
          </div>

          <table className="table table-hover align-middle mb-0">
            <thead>
              <tr>
                <th>Nombre</th>
                <th>Cliente</th>
                <th>Inicio</th>
                <th>Fin</th>
                <th>Estado</th>
                <th>Presupuesto</th>
                <th className="text-end">Acciones</th>
              </tr>
            </thead>
            <tbody>
              {proyectosFiltrados.length === 0 && (
                <tr><td colSpan="7" className="text-center text-muted">No hay proyectos en este filtro</td></tr>
              )}
              {proyectosFiltrados.map((p) => (
                <tr key={p.id}>
                  <td className="fw-semibold">{p.nombre}</td>
                  <td>{p.cliente?.razonSocial}</td>
                  <td>{p.fechaInicio}</td>
                  <td>
                    {p.fechaFinReal
                      ? <>{p.fechaFinReal} <span className="badge bg-light text-dark ms-1">real</span></>
                      : p.fechaFinEstimada}
                  </td>
                  <td><span className={`badge ${COLOR_ESTADO[p.estado]}`}>{p.estado}</span></td>
                  <td>{p.presupuestoVenta != null && plata(p.presupuestoVenta)}</td>
                  <td className="text-end text-nowrap">
                    <button className="btn btn-sm btn-primary" onClick={() => navigate(`/proyectos/${p.id}`)}>
                      <i className="bi bi-eye me-1"></i>Ver
                    </button>
                    {esEditable(p) && (
                      <>
                        <button className="btn btn-sm btn-outline-primary ms-2" onClick={() => editar(p)}>Editar</button>
                        <button className="btn btn-sm btn-outline-danger ms-2" onClick={() => cancelar(p)}>Cancelar proyecto</button>
                      </>
                    )}
                    {p.estado === 'CANCELADO' && (
                      <button className="btn btn-sm btn-outline-success ms-2" onClick={() => reactivar(p)}>
                        <i className="bi bi-arrow-counterclockwise me-1"></i>Reactivar
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  )
}

export default Proyectos