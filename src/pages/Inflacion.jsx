import { useEffect, useState } from 'react'
import { listarIndices, crearIndice, actualizarIndice, eliminarIndice } from '../api/inflacion'
import { useConfirmacion } from '../components/Confirmacion'

const MESES = ['Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio', 'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre']

const hoy = new Date()
const formVacio = { anio: hoy.getFullYear(), mes: hoy.getMonth() + 1, porcentajeInflacionMensual: '' }

function Inflacion() {
  const [indices, setIndices] = useState([])
  const [confirmar, ventanaConfirmacion] = useConfirmacion()
  const [form, setForm] = useState(formVacio)
  const [editandoId, setEditandoId] = useState(null)
  const [mostrarFormulario, setMostrarFormulario] = useState(false)
  const [error, setError] = useState('')

  function cargarIndices() {
    listarIndices()
      // El back los manda del más viejo al más nuevo; los mostramos al revés
      .then((lista) => setIndices([...lista].reverse()))
      .catch(() => setError('No se pudieron cargar los índices'))
  }

  useEffect(() => {
    cargarIndices()
  }, [])

  function manejarCambio(e) {
    setForm({ ...form, [e.target.name]: e.target.value })
  }

  async function manejarSubmit(e) {
    e.preventDefault()
    setError('')
    const datos = {
      anio: Number(form.anio),
      mes: Number(form.mes),
      porcentajeInflacionMensual: Number(form.porcentajeInflacionMensual),
    }
    try {
      if (editandoId) {
        await actualizarIndice(editandoId, datos)
      } else {
        await crearIndice(datos)
      }
      cerrarFormulario()
      cargarIndices()
    } catch (err) {
      setError(err.response?.data?.message || 'No se pudo guardar el índice')
    }
  }

  function nuevoIndice() {
    setEditandoId(null)
    setForm(formVacio)
    setMostrarFormulario(true)
  }

  function editar(indice) {
    setEditandoId(indice.id)
    setForm({ anio: indice.anio, mes: indice.mes, porcentajeInflacionMensual: indice.porcentajeInflacionMensual })
    setMostrarFormulario(true)
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  function cerrarFormulario() {
    setForm(formVacio)
    setEditandoId(null)
    setMostrarFormulario(false)
  }

  async function eliminar(indice) {
    const seguir = await confirmar({
      titulo: 'Eliminar índice',
      mensaje: (
        <>
          <p>¿Eliminar el índice de <strong>{MESES[indice.mes - 1]} {indice.anio}</strong>?</p>
          <p className="small text-muted mb-0">La rentabilidad ajustada de los proyectos va a calcular ese mes como 0%.</p>
        </>
      ),
      textoAceptar: 'Sí, eliminar',
    })
    if (!seguir) return
    setError('')
    try {
      await eliminarIndice(indice.id)
      cargarIndices()
    } catch (err) {
      setError(err.response?.data?.message || 'No se pudo eliminar el índice')
    }
  }

  return (
    <div>
      {ventanaConfirmacion}

      <h2 className="mb-1">Inflación</h2>
      <p className="text-muted mb-4">
        Índices mensuales que se usan para calcular la rentabilidad ajustada de cada proyecto.
        Si falta un mes, se calcula como 0%.
      </p>

      {!mostrarFormulario && (
        <div className="d-flex justify-content-end mb-3">
          <button className="btn btn-primary" onClick={nuevoIndice}>
            <i className="bi bi-plus-lg me-1"></i>Cargar índice
          </button>
        </div>
      )}

      {mostrarFormulario && (
        <div className="card shadow-sm mb-4">
          <div className="card-body">
            <div className="d-flex justify-content-between align-items-center mb-3">
              <h5 className="card-title mb-0">{editandoId ? 'Editar índice' : 'Cargar índice'}</h5>
              <button type="button" className="btn-close" aria-label="Cerrar" onClick={cerrarFormulario}></button>
            </div>
            <form onSubmit={manejarSubmit}>
              <div className="row g-3">
                <div className="col-md-4">
                  <label htmlFor="mes" className="form-label">Mes *</label>
                  <select id="mes" name="mes" className="form-select" value={form.mes} onChange={manejarCambio} required>
                    {MESES.map((nombre, i) => (
                      <option key={i + 1} value={i + 1}>{nombre}</option>
                    ))}
                  </select>
                </div>
                <div className="col-md-4">
                  <label htmlFor="anio" className="form-label">Año *</label>
                  <input id="anio" type="number" min="2000" max="2100" name="anio" className="form-control" value={form.anio} onChange={manejarCambio} required />
                </div>
                <div className="col-md-4">
                  <label htmlFor="porcentajeInflacionMensual" className="form-label">Inflación del mes *</label>
                  <div className="input-group">
                    <input id="porcentajeInflacionMensual" type="number" step="0.01" min="-20" max="50" name="porcentajeInflacionMensual" className="form-control" value={form.porcentajeInflacionMensual} onChange={manejarCambio} required />
                    <span className="input-group-text">%</span>
                  </div>
                </div>
              </div>
              <div className="mt-3">
                <button type="submit" className="btn btn-primary">{editandoId ? 'Guardar cambios' : 'Cargar índice'}</button>
                <button type="button" className="btn btn-secondary ms-2" onClick={cerrarFormulario}>Cancelar</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {error && <div className="alert alert-danger">{error}</div>}

      <div className="card shadow-sm">
        <div className="card-body">
          <table className="table table-hover align-middle mb-0">
            <thead>
              <tr>
                <th>Período</th>
                <th>Inflación mensual</th>
                <th className="text-end">Acciones</th>
              </tr>
            </thead>
            <tbody>
              {indices.length === 0 && (
                <tr><td colSpan="3" className="text-center text-muted">No hay índices cargados</td></tr>
              )}
              {indices.map((ind) => (
                <tr key={ind.id}>
                  <td className="fw-semibold">{MESES[ind.mes - 1]} {ind.anio}</td>
                  <td>{Number(ind.porcentajeInflacionMensual).toFixed(2).replace('.', ',')} %</td>
                  <td className="text-end">
                    <button className="btn btn-sm btn-outline-primary" onClick={() => editar(ind)}>Editar</button>
                    <button className="btn btn-sm btn-outline-danger ms-2" onClick={() => eliminar(ind)}>Eliminar</button>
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

export default Inflacion