import { useEffect, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { listarTareasDisponibles, listarMisTareas } from '../api/tareas'
import { listarMisRegistros, crearRegistro, actualizarRegistro, eliminarRegistro } from '../api/registros'
import { plata } from '../utils/formato'
import { useConfirmacion } from '../components/Confirmacion'

// Fecha de hoy en formato AAAA-MM-DD, en hora local
const hoy = new Date().toLocaleDateString('sv-SE')

const formVacio = { tareaId: '', fecha: hoy, horasTrabajadas: '', descripcion: '' }

function MisHoras() {
  const [tareas, setTareas] = useState([])
  const [confirmar, ventanaConfirmacion] = useConfirmacion()
  const [registros, setRegistros] = useState([])
  const [parametros] = useSearchParams()
  const [form, setForm] = useState({ ...formVacio, tareaId: parametros.get('tarea') || '' })
  const [editandoId, setEditandoId] = useState(null)
  const [error, setError] = useState('')
  // Tareas donde todavía se puede cargar (y por lo tanto editar o borrar registros)
  const [idsCargables, setIdsCargables] = useState([])
  // Proyecto y módulo de cada una de mis tareas: { idTarea: { proyectoNombre, moduloNombre } }
  const [infoTareas, setInfoTareas] = useState({})

  function cargarRegistros() {
    listarMisRegistros()
      .then(setRegistros)
      .catch(() => setError('No se pudieron cargar tus registros'))
  }

  useEffect(() => {
    cargarRegistros()
    // Solo mis tareas asignadas que además estén disponibles para cargar
    Promise.all([listarTareasDisponibles(), listarMisTareas()])
      .then(([disponibles, mias]) => {
        const idsMias = mias.map((t) => t.id)
        setTareas(disponibles.filter((t) => idsMias.includes(t.id)))
        setIdsCargables(disponibles.map((t) => t.id))
        const info = {}
        mias.forEach((t) => { info[t.id] = { proyectoNombre: t.proyectoNombre, moduloNombre: t.moduloNombre } })
        setInfoTareas(info)
      })
      .catch(() => setError('No se pudieron cargar las tareas'))
  }, [])

  function manejarCambio(e) {
    setForm({ ...form, [e.target.name]: e.target.value })
  }

  async function manejarSubmit(e) {
    e.preventDefault()
    setError('')
    const datos = {
      tareaId: Number(form.tareaId),
      fecha: form.fecha,
      horasTrabajadas: Number(form.horasTrabajadas),
      descripcion: form.descripcion.trim() || null,
    }
    try {
      if (editandoId) {
        await actualizarRegistro(editandoId, datos)
      } else {
        await crearRegistro(datos)
      }
      limpiarFormulario()
      cargarRegistros()
    } catch (err) {
      setError(err.response?.data?.message || 'No se pudo guardar el registro')
    }
  }

  function editar(registro) {
    setEditandoId(registro.id)
    setForm({
      tareaId: registro.tarea.id,
      fecha: registro.fecha,
      horasTrabajadas: registro.horasTrabajadas,
      descripcion: registro.descripcion || '',
    })
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  function limpiarFormulario() {
    setForm(formVacio)
    setEditandoId(null)
  }

  async function eliminar(registro) {
    const seguir = await confirmar({
      titulo: 'Eliminar registro',
      mensaje: <>¿Eliminar el registro del <strong>{registro.fecha}</strong> ({registro.horasTrabajadas} h en <strong>{registro.tarea?.nombre}</strong>)?</>,
      textoAceptar: 'Sí, eliminar',
    })
    if (!seguir) return
    setError('')
    try {
      await eliminarRegistro(registro.id)
      cargarRegistros()
    } catch (err) {
      setError(err.response?.data?.message || 'No se pudo eliminar el registro')
    }
  }

  // Totales para el resumen
  const totalHoras = registros.reduce((suma, r) => suma + Number(r.horasTrabajadas), 0)
  const totalCosto = registros.reduce((suma, r) => suma + Number(r.costoReal), 0)

  return (
    <div>
      {ventanaConfirmacion}
      <h2 className="mb-4">Mis horas</h2>

      <div className="card shadow-sm mb-4">
        <div className="card-body">
          <h5 className="card-title mb-3">{editandoId ? 'Editar registro' : 'Cargar horas'}</h5>
          <form onSubmit={manejarSubmit}>
            <div className="row g-3">
              <div className="col-md-6">
                <label htmlFor="tareaId" className="form-label">Tarea *</label>
                <select id="tareaId" name="tareaId" className="form-select" value={form.tareaId} onChange={manejarCambio} required disabled={editandoId !== null}>
                  <option value="">-- Elegí una tarea --</option>
                  {/* Al editar, la tarea del registro puede no estar en la lista: la agregamos para que se vea */}
                  {editandoId !== null && !tareas.some((t) => String(t.id) === String(form.tareaId)) && (
                    <option value={form.tareaId}>{registros.find((r) => r.id === editandoId)?.tarea?.nombre}</option>
                  )}
                  {tareas.map((t) => (
                    <option key={t.id} value={t.id}>{t.nombre} (módulo {t.modulo?.nombre})</option>
                  ))}
                </select>
                {tareas.length === 0 && editandoId === null && (
                  <div className="form-text">No tenés tareas asignadas con estimación donde cargar horas.</div>
                )}
              </div>
              <div className="col-md-3">
                <label htmlFor="fecha" className="form-label">Fecha *</label>
                <input id="fecha" type="date" name="fecha" className="form-control" value={form.fecha} onChange={manejarCambio} max={hoy} required />
              </div>
              <div className="col-md-3">
                <label htmlFor="horasTrabajadas" className="form-label">Horas *</label>
                <input id="horasTrabajadas" type="number" step="0.01" min="0.01" max="24" name="horasTrabajadas" className="form-control" value={form.horasTrabajadas} onChange={manejarCambio} required />
              </div>
              <div className="col-12">
                <label htmlFor="descripcion" className="form-label">Descripción</label>
                <input id="descripcion" name="descripcion" className="form-control" value={form.descripcion} onChange={manejarCambio} maxLength={300} placeholder="¿Qué hiciste? (opcional)" />
              </div>
            </div>
            <div className="mt-3">
              <button type="submit" className="btn btn-primary">{editandoId ? 'Guardar cambios' : 'Cargar'}</button>
              {editandoId && <button type="button" className="btn btn-secondary ms-2" onClick={limpiarFormulario}>Cancelar edición</button>}
            </div>
          </form>
        </div>
      </div>

      {error && <div className="alert alert-danger">{error}</div>}

      <div className="row g-3 mb-4">
        <div className="col-md-6">
          <div className="card shadow-sm text-center">
            <div className="card-body">
              <div className="text-muted small text-uppercase">Total de horas cargadas</div>
              <div className="fs-3 fw-bold">{totalHoras} h</div>
            </div>
          </div>
        </div>
        <div className="col-md-6">
          <div className="card shadow-sm text-center">
            <div className="card-body">
              <div className="text-muted small text-uppercase">Total de costo</div>
              <div className="fs-3 fw-bold">{plata(totalCosto)}</div>
            </div>
          </div>
        </div>
      </div>

      <div className="card shadow-sm">
        <div className="card-body">
          <table className="table table-hover align-middle mb-0">
            <thead>
              <tr>
                <th>Fecha</th>
                <th>Proyecto</th>
                <th>Tarea</th>
                <th>Horas</th>
                <th>Costo/hora</th>
                <th>Costo real</th>
                <th>Descripción</th>
                <th className="text-end">Acciones</th>
              </tr>
            </thead>
            <tbody>
              {registros.length === 0 && (
                <tr><td colSpan="8" className="text-center text-muted">Todavía no cargaste horas</td></tr>
              )}
              {registros.map((r) => (
                <tr key={r.id}>
                  <td className="text-nowrap">{r.fecha}</td>
                  <td>{infoTareas[r.tarea?.id]?.proyectoNombre || <span className="text-muted">—</span>}</td>
                  <td>{r.tarea?.nombre}</td>
                  <td>{r.horasTrabajadas}</td>
                  <td>{plata(r.costoHoraAplicado)}</td>
                  <td>{plata(r.costoReal)}</td>
                  <td>{r.descripcion}</td>
                  <td className="text-end text-nowrap">
                    {idsCargables.includes(r.tarea?.id) ? (
                      <>
                        <button className="btn btn-sm btn-outline-primary" onClick={() => editar(r)}>Editar</button>
                        <button className="btn btn-sm btn-outline-danger ms-2" onClick={() => eliminar(r)}>Eliminar</button>
                      </>
                    ) : (
                      <span className="text-muted small" title="La tarea está finalizada o su proyecto está cerrado">
                        <i className="bi bi-lock me-1"></i>Cerrado
                      </span>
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

export default MisHoras