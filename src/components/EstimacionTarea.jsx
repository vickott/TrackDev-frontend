import { useEffect, useState } from 'react'
import { obtenerEstimacion, crearEstimacion, actualizarEstimacion, eliminarEstimacion, obtenerSugerencia } from '../api/estimaciones'
import { listarPerfiles } from '../api/perfiles'
import { listarUsuarios } from '../api/usuarios'
import { listarRegistrosPorTarea } from '../api/registros'
import { obtenerDesvioTarea } from '../api/reportes'
import { plata, porcentaje, colorBarra } from '../utils/formato'
import { useConfirmacion } from './Confirmacion'

const formVacio = { perfilEstimadoId: '', horasEstimadas: '' }

function EstimacionTarea({ tarea, soloLectura, onCerrar, onCambio }) {
  // undefined = todavía cargando · null = la tarea no tiene estimación
  const [estimacion, setEstimacion] = useState(undefined)
  const [confirmar, ventanaConfirmacion] = useConfirmacion()
  const [perfiles, setPerfiles] = useState([])
  const [form, setForm] = useState(formVacio)
  const [error, setError] = useState('')
  const [exito, setExito] = useState('')
  // true = se muestra el formulario para cargar o editar la estimación
  const [editando, setEditando] = useState(false)
  const [registros, setRegistros] = useState([])
  const [desvio, setDesvio] = useState(null)
  // Sugerencia según el historial del perfil
  const [sugerencia, setSugerencia] = useState(null)
  const [sugerenciaAplicada, setSugerenciaAplicada] = useState(false)
  // Perfil del operador asignado: si la tarea ya tiene a alguien, se estima con su perfil
  const [perfilDelAsignado, setPerfilDelAsignado] = useState(null)

  function cargarEstimacion() {
    obtenerEstimacion(tarea.id)
      .then((est) => {
        setEstimacion(est)
        setEditando(false)
        obtenerDesvioTarea(tarea.id)
          .then(setDesvio)
          .catch(() => setDesvio(null))
      })
      .catch((err) => {
        // 404 = la tarea todavía no tiene estimación (no es un error)
        if (err.response?.status === 404) {
          setEstimacion(null)
          setDesvio(null)
          setForm(formVacio)
          // En un proyecto cerrado no se abre el formulario
          setEditando(!soloLectura)
        } else {
          setError('No se pudo cargar la estimación')
        }
      })
  }

  function cargarRegistros() {
    listarRegistrosPorTarea(tarea.id)
      .then(setRegistros)
      .catch(() => setError('No se pudieron cargar las horas de la tarea'))
  }

  useEffect(() => {
    setError('')
    setExito('')
    cargarEstimacion()
    cargarRegistros()
    listarPerfiles()
      .then((lista) => setPerfiles(lista.filter((p) => p.activo)))
      .catch(() => setError('No se pudieron cargar los perfiles'))
    setPerfilDelAsignado(null)
    if (tarea.asignadoA) {
      listarUsuarios()
        .then((lista) => setPerfilDelAsignado(lista.find((u) => u.id === tarea.asignadoA.id)?.perfil || null))
        .catch(() => setPerfilDelAsignado(null))
    }
  }, [tarea.id])

  // Con la tarea asignada, el perfil de la estimación queda fijo en el del operador
  useEffect(() => {
    if (editando && perfilDelAsignado && String(form.perfilEstimadoId) !== String(perfilDelAsignado.id)) {
      setForm((f) => ({ ...f, perfilEstimadoId: perfilDelAsignado.id }))
    }
  }, [editando, perfilDelAsignado, form.perfilEstimadoId])

  // Pide la sugerencia cuando cambian el perfil o las horas (espera un poco mientras se escribe)
  useEffect(() => {
    if (!editando || !form.perfilEstimadoId || sugerenciaAplicada) {
      setSugerencia(null)
      return
    }
    const horas = Number(form.horasEstimadas) > 0 ? Number(form.horasEstimadas) : undefined
    const espera = setTimeout(() => {
      obtenerSugerencia(form.perfilEstimadoId, horas)
        .then(setSugerencia)
        .catch(() => setSugerencia(null))
    }, 400)
    return () => clearTimeout(espera)
  }, [form.perfilEstimadoId, form.horasEstimadas, editando, sugerenciaAplicada])

  function manejarCambio(e) {
    setForm({ ...form, [e.target.name]: e.target.value })
    setSugerenciaAplicada(false)
  }

  function usarSugerencia() {
    setForm({ ...form, horasEstimadas: Math.ceil(Number(sugerencia.horasSugeridas)) })
    setSugerenciaAplicada(true)
  }

  function empezarEdicion() {
    setError('')
    setExito('')
    setForm({ perfilEstimadoId: estimacion.perfilEstimado.id, horasEstimadas: estimacion.horasEstimadas })
    setSugerenciaAplicada(false)
    setEditando(true)
  }

  function cancelarEdicion() {
    setError('')
    setEditando(false)
  }

  async function manejarSubmit(e) {
    e.preventDefault()
    setError('')
    setExito('')
    const datos = {
      perfilEstimadoId: Number(form.perfilEstimadoId),
      horasEstimadas: Number(form.horasEstimadas),
    }
    try {
      if (estimacion) {
        await actualizarEstimacion(tarea.id, datos)
        setExito('Estimación actualizada')
      } else {
        await crearEstimacion(tarea.id, datos)
        setExito('Estimación cargada')
      }
      setSugerenciaAplicada(false)
      cargarEstimacion()
      // Avisa a la pantalla de tareas para que actualice la columna "Estimado"
      if (onCambio) onCambio()
    } catch (err) {
      setError(err.response?.data?.message || 'No se pudo guardar la estimación')
    }
  }

  async function eliminar() {
    const seguir = await confirmar({
      titulo: 'Eliminar estimación',
      mensaje: <>¿Eliminar la estimación de la tarea <strong>{tarea.nombre}</strong>?</>,
      textoAceptar: 'Sí, eliminar',
    })
    if (!seguir) return
    setError('')
    setExito('')
    try {
      await eliminarEstimacion(tarea.id)
      cargarEstimacion()
      if (onCambio) onCambio()
    } catch (err) {
      setError(err.response?.data?.message || 'No se pudo eliminar la estimación')
    }
  }

  // Mientras no haya horas cargadas, el desvío no tiene sentido: se muestra "—"
  const sinHoras = !desvio || Number(desvio.horasReales) === 0

  // La estimación se puede tocar si el proyecto está abierto y la tarea todavía no tiene horas
  const tieneHoras = registros.length > 0
  const puedeModificar = !soloLectura && !tieneHoras

  return (
    <div className="card shadow-sm mt-4 border-dark">
      {ventanaConfirmacion}
      <div className="card-header d-flex justify-content-between align-items-center">
        <h5 className="mb-0">Tarea: {tarea.nombre}</h5>
        <button type="button" className="btn-close" aria-label="Cerrar" onClick={onCerrar}></button>
      </div>
      <div className="card-body">
        {error && <div className="alert alert-danger">{error}</div>}
        {exito && <div className="alert alert-success py-2">{exito}</div>}

        <div className="row g-4">
          {/* Izquierda: estimación */}
          <div className="col-md-5">
            <h6 className="text-muted text-uppercase small">Estimación</h6>

            {/* Vista de solo lectura: hay estimación y no se está editando */}
            {estimacion && !editando && (
              <>
                <p className="mb-3">
                  <strong>{estimacion.horasEstimadas} h</strong> de perfil <strong>{estimacion.perfilEstimado.nombre}</strong>
                  <br />
                  Costo estimado: <strong>{plata(estimacion.costoEstimado)}</strong>
                  <br />
                  <span className="text-muted small">
                    Cargada por {estimacion.creadoPor?.nombre} {estimacion.creadoPor?.apellido}
                  </span>
                </p>
                {puedeModificar ? (
                  <>
                    <button type="button" className="btn btn-outline-primary btn-sm" onClick={empezarEdicion}>
                      <i className="bi bi-pencil me-1"></i>Editar estimación
                    </button>
                    <button type="button" className="btn btn-outline-danger btn-sm ms-2" onClick={eliminar}>
                      Eliminar
                    </button>
                  </>
                ) : (
                  <p className="text-muted small mb-0">
                    <i className="bi bi-lock me-1"></i>
                    {soloLectura
                      ? 'El proyecto no admite cambios.'
                      : 'No se puede modificar: la tarea ya tiene horas cargadas.'}
                  </p>
                )}
              </>
            )}

            {/* Sin estimación y en un proyecto cerrado: solo se informa */}
            {estimacion === null && !editando && (
              <p className="text-muted">Esta tarea no tiene estimación.</p>
            )}

            {/* Formulario: para cargar (si no hay) o editar (si se tocó "Editar") */}
            {editando && (
              <>
                {!estimacion && <p className="text-muted">Esta tarea todavía no tiene estimación.</p>}
                <form onSubmit={manejarSubmit}>
                  <div className="mb-2">
                    <label htmlFor="perfilEstimadoId" className="form-label">Perfil *</label>
                    <select id="perfilEstimadoId" name="perfilEstimadoId" className="form-select" value={form.perfilEstimadoId} onChange={manejarCambio} required disabled={!!perfilDelAsignado}>
                      <option value="">-- Elegí un perfil --</option>
                      {perfiles.map((p) => (
                        <option key={p.id} value={p.id}>{p.nombre} ({plata(p.costoHora)}/h)</option>
                      ))}
                      {/* Si el perfil del asignado está desactivado, igual se muestra */}
                      {perfilDelAsignado && !perfiles.some((p) => p.id === perfilDelAsignado.id) && (
                        <option value={perfilDelAsignado.id}>{perfilDelAsignado.nombre} (inactivo)</option>
                      )}
                    </select>
                    {perfilDelAsignado && (
                      <div className="form-text">
                        <i className="bi bi-lock me-1"></i>
                        Asignada a {tarea.asignadoA.nombre} {tarea.asignadoA.apellido}: se estima con su perfil.
                      </div>
                    )}
                  </div>
                  <div className="mb-3">
                    <label htmlFor="horasEstimadas" className="form-label">Horas estimadas *</label>
                    <input id="horasEstimadas" type="number" step="0.01" min="0.01" name="horasEstimadas" className="form-control" value={form.horasEstimadas} onChange={manejarCambio} required />
                  </div>

                  {/* Sugerencia según el historial del perfil */}
                  {sugerencia && sugerencia.historialSuficiente && (
                    <div className="alert alert-info py-2 small">
                      <i className="bi bi-lightbulb me-1"></i>
                      En <strong>{sugerencia.tareasFinalizadasConsideradas}</strong> tareas finalizadas, el perfil {sugerencia.perfilNombre} usó
                      en promedio un <strong>{porcentaje(Math.abs(sugerencia.porcentajeDesvioPromedio))}</strong>
                      {Number(sugerencia.porcentajeDesvioPromedio) >= 0 ? ' más' : ' menos'} de lo estimado.
                      {Number(sugerencia.horasSugeridas) > 0 && (
                        <div className="mt-2">
                          Sugerido: <strong>{Math.ceil(Number(sugerencia.horasSugeridas))} h</strong>
                          <button type="button" className="btn btn-sm btn-primary ms-2" onClick={usarSugerencia}>
                            Usar {Math.ceil(Number(sugerencia.horasSugeridas))} h
                          </button>
                        </div>
                      )}
                    </div>
                  )}
                  {sugerencia && !sugerencia.historialSuficiente && (
                    <p className="text-muted small">
                      <i className="bi bi-info-circle me-1"></i>{sugerencia.mensaje}
                    </p>
                  )}
                  {sugerenciaAplicada && (
                    <p className="text-success small">
                      <i className="bi bi-check-circle me-1"></i>Se aplicó la sugerencia del historial.
                    </p>
                  )}

                  <button type="submit" className="btn btn-primary btn-sm">
                    {estimacion ? 'Guardar cambios' : 'Cargar estimación'}
                  </button>
                  {estimacion && (
                    <button type="button" className="btn btn-outline-secondary btn-sm ms-2" onClick={cancelarEdicion}>
                      Cancelar
                    </button>
                  )}
                </form>
              </>
            )}
          </div>

          {/* Derecha: estimado vs. real */}
          <div className="col-md-7">
            <h6 className="text-muted text-uppercase small">Estimado vs. real</h6>
            {desvio ? (
              <>
                <table className="table table-sm align-middle">
                  <thead>
                    <tr>
                      <th></th>
                      <th>Estimado</th>
                      <th>Real</th>
                      <th>Desvío</th>
                      <th style={{ width: '30%' }}>Consumido</th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr>
                      <td>Horas</td>
                      <td>{desvio.horasEstimadas} h</td>
                      <td>{desvio.horasReales} h</td>
                      <td>{sinHoras ? '—' : `${desvio.desvioHoras} h`}</td>
                      <td>
                        <div className="progress" style={{ height: '18px' }}>
                          <div className={`progress-bar ${colorBarra(desvio.porcentajeConsumidoHoras)}`} style={{ width: `${Math.min(desvio.porcentajeConsumidoHoras, 100)}%` }}>
                            {porcentaje(desvio.porcentajeConsumidoHoras)}
                          </div>
                        </div>
                      </td>
                    </tr>
                    <tr>
                      <td>Costo</td>
                      <td>{plata(desvio.costoEstimado)}</td>
                      <td>{plata(desvio.costoReal)}</td>
                      <td>{sinHoras ? '—' : plata(desvio.desvioCosto)}</td>
                      <td>
                        <div className="progress" style={{ height: '18px' }}>
                          <div className={`progress-bar ${colorBarra(desvio.porcentajeConsumidoCosto)}`} style={{ width: `${Math.min(desvio.porcentajeConsumidoCosto, 100)}%` }}>
                            {porcentaje(desvio.porcentajeConsumidoCosto)}
                          </div>
                        </div>
                      </td>
                    </tr>
                  </tbody>
                </table>
                {sinHoras && <p className="text-muted small mb-0">Todavía no se cargaron horas: el desvío se calcula a partir de la primera carga.</p>}
              </>
            ) : (
              <p className="text-muted">Sin estimación no hay contra qué comparar.</p>
            )}
          </div>
        </div>

        {/* Abajo: horas cargadas */}
        <h6 className="text-muted text-uppercase small mt-4">Horas cargadas</h6>
        <table className="table table-sm table-hover align-middle mb-0">
          <thead>
            <tr>
              <th>Fecha</th>
              <th>Usuario</th>
              <th>Horas</th>
              <th>Costo/hora</th>
              <th>Costo real</th>
              <th>Descripción</th>
            </tr>
          </thead>
          <tbody>
            {registros.length === 0 && (
              <tr><td colSpan="6" className="text-center text-muted">Todavía no se cargaron horas en esta tarea</td></tr>
            )}
            {registros.map((r) => (
              <tr key={r.id}>
                <td>{r.fecha}</td>
                <td>{r.usuario?.nombre} {r.usuario?.apellido}</td>
                <td>{r.horasTrabajadas}</td>
                <td>{plata(r.costoHoraAplicado)}</td>
                <td>{plata(r.costoReal)}</td>
                <td>{r.descripcion}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  )
}

export default EstimacionTarea