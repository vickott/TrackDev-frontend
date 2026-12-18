import { useEffect, useState } from 'react'
import { listarModulos, crearModulo, actualizarModulo, eliminarModulo } from '../api/modulos'
import { listarTareas, crearTarea, actualizarTarea, eliminarTarea } from '../api/tareas'
import { listarUsuarios } from '../api/usuarios'
import { obtenerEstimacion } from '../api/estimaciones'
import { listarRegistrosPorTarea } from '../api/registros'
import { plata } from '../utils/formato'
import EstimacionTarea from './EstimacionTarea'
import { useConfirmacion } from './Confirmacion'

const ESTADOS_TAREA = ['PENDIENTE', 'EN_CURSO', 'FINALIZADA']
const COLOR_ESTADO_TAREA = {
  PENDIENTE: 'bg-secondary',
  EN_CURSO: 'bg-primary',
  FINALIZADA: 'bg-success',
}
const formModuloVacio = { nombre: '', descripcion: '' }
const formTareaVacio = { nombre: '', descripcion: '', estado: 'PENDIENTE', usuarioAsignadoId: '' }

function ModulosYTareas({ proyectoId, soloLectura }) {
  const [modulos, setModulos] = useState([])
  const [confirmar, ventanaConfirmacion] = useConfirmacion()
  const [tareasPorModulo, setTareasPorModulo] = useState({}) // { idDelModulo: [tareas] }
  const [estimaciones, setEstimaciones] = useState({}) // { idDeLaTarea: estimación o null }
  const [operadores, setOperadores] = useState([])
  const [error, setError] = useState('')

  // Formulario de módulo
  const [formModulo, setFormModulo] = useState(formModuloVacio)
  const [editandoModuloId, setEditandoModuloId] = useState(null)

  // Formulario de tarea: se abre dentro del módulo elegido
  const [moduloDeLaTarea, setModuloDeLaTarea] = useState(null)
  const [formTarea, setFormTarea] = useState(formTareaVacio)
  const [editandoTareaId, setEditandoTareaId] = useState(null)
  // Nombre del operador desactivado al que estaba asignada la tarea que se edita
  const [avisoAsignado, setAvisoAsignado] = useState('')

  // Tarea con el panel de detalle abierto
  const [tareaDetalle, setTareaDetalle] = useState(null)

  // Trae los módulos del proyecto y, por cada uno, sus tareas
  async function cargarTodo() {
    try {
      const lista = await listarModulos(proyectoId)
      const tareas = {}
      for (const m of lista) {
        tareas[m.id] = await listarTareas(m.id)
      }
      // Estimación de cada tarea (404 = todavía no tiene, se guarda null)
      const todasLasTareas = Object.values(tareas).flat()
      const resultados = await Promise.all(
        todasLasTareas.map((t) => obtenerEstimacion(t.id).catch(() => null))
      )
      const ests = {}
      todasLasTareas.forEach((t, i) => { ests[t.id] = resultados[i] })
      setModulos(lista)
      setTareasPorModulo(tareas)
      setEstimaciones(ests)
    } catch {
      setError('No se pudieron cargar los módulos y tareas')
    }
  }

  useEffect(() => {
    cargarTodo()
    // Operadores activos, para el desplegable "Asignada a"
    listarUsuarios()
      .then((lista) => setOperadores(lista.filter((u) => u.rol === 'OPERADOR' && u.activo)))
      .catch(() => setError('No se pudieron cargar los operadores'))
  }, [proyectoId])

  // ---------- Módulos ----------
  async function guardarModulo(e) {
    e.preventDefault()
    setError('')
    const datos = {
      proyectoId: Number(proyectoId),
      nombre: formModulo.nombre.trim(),
      descripcion: formModulo.descripcion.trim() || null,
    }
    try {
      if (editandoModuloId) {
        await actualizarModulo(editandoModuloId, datos)
      } else {
        await crearModulo(datos)
      }
      setFormModulo(formModuloVacio)
      setEditandoModuloId(null)
      cargarTodo()
    } catch (err) {
      setError(err.response?.data?.message || 'No se pudo guardar el módulo')
    }
  }

  function editarModulo(modulo) {
    setEditandoModuloId(modulo.id)
    setFormModulo({ nombre: modulo.nombre, descripcion: modulo.descripcion || '' })
  }

  async function borrarModulo(modulo) {
    const seguir = await confirmar({
      titulo: 'Eliminar módulo',
      mensaje: <>¿Eliminar el módulo <strong>{modulo.nombre}</strong>?</>,
      textoAceptar: 'Sí, eliminar',
    })
    if (!seguir) return
    setError('')
    try {
      await eliminarModulo(modulo.id)
      cargarTodo()
    } catch (err) {
      setError(err.response?.data?.message || 'No se pudo eliminar el módulo')
    }
  }

  // ---------- Tareas ----------
  function abrirNuevaTarea(moduloId) {
    setAvisoAsignado('')
    setModuloDeLaTarea(moduloId)
    setEditandoTareaId(null)
    setFormTarea(formTareaVacio)
  }

  function editarTarea(moduloId, tarea) {
    setModuloDeLaTarea(moduloId)
    setEditandoTareaId(tarea.id)
    setFormTarea({
      nombre: tarea.nombre,
      descripcion: tarea.descripcion || '',
      estado: tarea.estado,
      // Si estaba asignada a un operador desactivado, el back no la deja guardar así:
      // se deja "Sin asignar" y se avisa debajo del desplegable
      usuarioAsignadoId: tarea.asignadoA && operadores.some((u) => u.id === tarea.asignadoA.id) ? tarea.asignadoA.id : '',
    })
    const asignadoInactivo = tarea.asignadoA && !operadores.some((u) => u.id === tarea.asignadoA.id)
    setAvisoAsignado(asignadoInactivo ? `${tarea.asignadoA.nombre} ${tarea.asignadoA.apellido}` : '')
  }

  function cerrarFormTarea() {
    setAvisoAsignado('')
    setModuloDeLaTarea(null)
    setEditandoTareaId(null)
    setFormTarea(formTareaVacio)
  }

  async function guardarTarea(e) {
    e.preventDefault()
    setError('')

    // Finalizar una tarea sin horas cargadas arruina el historial de la sugerencia: se pide confirmación
    const original = (tareasPorModulo[moduloDeLaTarea] || []).find((t) => t.id === editandoTareaId)
    if (original && original.estado !== 'FINALIZADA' && formTarea.estado === 'FINALIZADA') {
      const registros = await listarRegistrosPorTarea(editandoTareaId).catch(() => [])
      if (registros.length === 0) {
        const seguir = await confirmar({
          titulo: 'Finalizar tarea',
          mensaje: (
            <>
              <p className="fw-semibold text-danger">Esta tarea no tiene horas cargadas.</p>
              <p className="mb-0">Si se finaliza así, va a contar como un desvío del -100% en el historial que usa la sugerencia de estimación. ¿Finalizarla igual?</p>
            </>
          ),
          textoAceptar: 'Sí, finalizar',
        })
        if (!seguir) return
      }
    }
    const datos = {
      moduloId: moduloDeLaTarea,
      nombre: formTarea.nombre.trim(),
      descripcion: formTarea.descripcion.trim() || null,
      estado: formTarea.estado,
      // Siempre se manda: si va vacío, el back deja la tarea sin asignar
      usuarioAsignadoId: formTarea.usuarioAsignadoId === '' ? null : Number(formTarea.usuarioAsignadoId),
    }
    try {
      if (editandoTareaId) {
        await actualizarTarea(editandoTareaId, datos)
      } else {
        await crearTarea(datos)
      }
      cerrarFormTarea()
      cargarTodo()
    } catch (err) {
      setError(err.response?.data?.message || 'No se pudo guardar la tarea')
    }
  }

  async function borrarTarea(tarea) {
    const seguir = await confirmar({
      titulo: 'Eliminar tarea',
      mensaje: <>¿Eliminar la tarea <strong>{tarea.nombre}</strong>?</>,
      textoAceptar: 'Sí, eliminar',
    })
    if (!seguir) return
    setError('')
    try {
      await eliminarTarea(tarea.id)
      cargarTodo()
    } catch (err) {
      setError(err.response?.data?.message || 'No se pudo eliminar la tarea')
    }
  }

  // Si la tarea que se edita tiene estimación, en "Asignada a" solo se ofrecen los operadores
  // del perfil estimado (más el que ya la tiene asignada, para no perderlo)
  const perfilEstimado = editandoTareaId ? estimaciones[editandoTareaId]?.perfilEstimado : null
  const operadoresParaAsignar = perfilEstimado
    ? operadores.filter((u) => u.perfil?.id === perfilEstimado.id || String(u.id) === String(formTarea.usuarioAsignadoId))
    : operadores

  return (
    <div>
      {ventanaConfirmacion}
      {error && <div className="alert alert-danger">{error}</div>}

      {modulos.length === 0 && (
        <p className="text-muted">
          {soloLectura ? 'Este proyecto no tiene módulos.' : 'Este proyecto todavía no tiene módulos. Creá el primero abajo.'}
        </p>
      )}

      {modulos.map((m) => (
        <div key={m.id} className="card mb-3">
          <div className="card-header bg-white d-flex justify-content-between align-items-center">
            <div>
              <i className="bi bi-diagram-3 me-2 text-muted"></i>
              <strong>{m.nombre}</strong>
              {m.descripcion && <span className="text-muted small ms-2">{m.descripcion}</span>}
            </div>
            {!soloLectura && (
              <div className="text-nowrap">
                <button className="btn btn-sm btn-primary" onClick={() => abrirNuevaTarea(m.id)}>
                  <i className="bi bi-plus-lg me-1"></i>Tarea
                </button>
                <button className="btn btn-sm btn-outline-primary ms-2" onClick={() => editarModulo(m)}>Editar</button>
                {/* Un módulo con tareas no se puede borrar (el back lo rechaza) */}
                {(tareasPorModulo[m.id] || []).length > 0 ? (
                  <span title="No se puede eliminar: el módulo tiene tareas">
                    <button className="btn btn-sm btn-outline-secondary ms-2" disabled>Eliminar</button>
                  </span>
                ) : (
                  <button className="btn btn-sm btn-outline-secondary ms-2" onClick={() => borrarModulo(m)}>Eliminar</button>
                )}
              </div>
            )}
          </div>

          <div className="card-body">
            {/* Formulario de tarea, solo dentro del módulo elegido */}
            {moduloDeLaTarea === m.id && (
              <form onSubmit={guardarTarea} className="border rounded p-3 mb-3 bg-light">
                <div className="row g-2 align-items-end">
                  <div className="col-md-3">
                    <label className="form-label small">Nombre de la tarea *</label>
                    <input className="form-control form-control-sm" value={formTarea.nombre} onChange={(e) => setFormTarea({ ...formTarea, nombre: e.target.value })} required />
                  </div>
                  <div className="col-md-3">
                    <label className="form-label small">Descripción</label>
                    <input className="form-control form-control-sm" value={formTarea.descripcion} onChange={(e) => setFormTarea({ ...formTarea, descripcion: e.target.value })} />
                  </div>
                  <div className="col-md-2">
                    <label className="form-label small">Estado</label>
                    <select className="form-select form-select-sm" value={formTarea.estado} onChange={(e) => setFormTarea({ ...formTarea, estado: e.target.value })}>
                      {/* Una tarea nueva no puede nacer finalizada */}
                      {ESTADOS_TAREA.filter((estado) => editandoTareaId || estado !== 'FINALIZADA').map((estado) => (
                        <option key={estado} value={estado}>{estado}</option>
                      ))}
                    </select>
                  </div>
                  <div className="col-md-2">
                    <label className="form-label small">Asignada a</label>
                    <select className="form-select form-select-sm" value={formTarea.usuarioAsignadoId} onChange={(e) => setFormTarea({ ...formTarea, usuarioAsignadoId: e.target.value })}>
                      <option value="">Sin asignar</option>
                      {perfilEstimado ? (
                        // El aviso del perfil va dentro del desplegable, así no se corre el formulario
                        <optgroup label={operadoresParaAsignar.length > 0
                          ? `Perfil estimado: ${perfilEstimado.nombre}`
                          : `Perfil estimado: ${perfilEstimado.nombre} (sin operadores activos)`}>
                          {operadoresParaAsignar.map((u) => (
                            <option key={u.id} value={u.id}>
                              {u.nombre} {u.apellido}
                              {u.perfil?.id !== perfilEstimado.id ? ' (otro perfil)' : ''}
                            </option>
                          ))}
                        </optgroup>
                      ) : (
                        operadoresParaAsignar.map((u) => (
                          <option key={u.id} value={u.id}>{u.nombre} {u.apellido}</option>
                        ))
                      )}
                    </select>
                    {avisoAsignado && formTarea.usuarioAsignadoId === '' && (
                      <div className="form-text text-danger">
                        {avisoAsignado} está desactivado: asigná otro operador.
                      </div>
                    )}
                  </div>
                  <div className="col-md-2 d-flex gap-1">
                    <button type="submit" className="btn btn-sm btn-primary">{editandoTareaId ? 'Guardar' : 'Agregar'}</button>
                    <button type="button" className="btn btn-sm btn-secondary" onClick={cerrarFormTarea}>Cancelar</button>
                  </div>
                </div>
              </form>
            )}

            {(tareasPorModulo[m.id] || []).length === 0 ? (
              <p className="text-muted small mb-0">Este módulo todavía no tiene tareas.</p>
            ) : (
              <table className="table table-sm table-hover align-middle mb-0">
                <thead>
                  <tr>
                    <th>Tarea</th>
                    <th>Descripción</th>
                    <th>Asignada a</th>
                    <th>Estimado</th>
                    <th>Estado</th>
                    <th className="text-end">Acciones</th>
                  </tr>
                </thead>
                <tbody>
                  {tareasPorModulo[m.id].map((t) => (
                    <tr key={t.id}>
                      <td>{t.nombre}</td>
                      <td className="text-muted">{t.descripcion}</td>
                      <td>
                        {!t.asignadoA ? (
                          <span className="badge bg-warning text-dark">Sin asignar</span>
                        ) : operadores.some((u) => u.id === t.asignadoA.id) ? (
                          <><i className="bi bi-person me-1"></i>{t.asignadoA.nombre} {t.asignadoA.apellido}</>
                        ) : (
                          <span className="text-danger" title="El operador está desactivado: asigná la tarea a otro">
                            <i className="bi bi-person-x me-1"></i>{t.asignadoA.nombre} {t.asignadoA.apellido} (desactivado)
                          </span>
                        )}
                      </td>
                      <td className="text-nowrap">
                        {estimaciones[t.id]
                          ? <>{estimaciones[t.id].horasEstimadas} h <span className="text-muted small ms-1">{plata(estimaciones[t.id].costoEstimado)}</span></>
                          : <span className="badge bg-warning text-dark">Sin estimar</span>}
                      </td>
                      <td><span className={`badge ${COLOR_ESTADO_TAREA[t.estado]}`}>{t.estado}</span></td>
                      <td className="text-end text-nowrap">
                        <button className="btn btn-sm btn-outline-dark" onClick={() => setTareaDetalle(t)}>
                          <i className="bi bi-search me-1"></i>Detalle
                        </button>
                        {!soloLectura && (
                          <>
                            <button className="btn btn-sm btn-outline-primary ms-2" onClick={() => editarTarea(m.id, t)}>Editar</button>
                            {/* Con estimación (y por lo tanto con posibles horas) el back no deja borrarla */}
                            {estimaciones[t.id] ? (
                              <span title="No se puede eliminar: la tarea ya tiene estimación u horas cargadas">
                                <button className="btn btn-sm btn-outline-secondary ms-2" disabled>Eliminar</button>
                              </span>
                            ) : (
                              <button className="btn btn-sm btn-outline-danger ms-2" onClick={() => borrarTarea(t)}>Eliminar</button>
                            )}
                          </>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}

            {tareaDetalle && tareaDetalle.modulo?.id === m.id && (
              <EstimacionTarea tarea={tareaDetalle} soloLectura={soloLectura} onCerrar={() => setTareaDetalle(null)} onCambio={cargarTodo} />
            )}
          </div>
        </div>
      ))}

      {/* Crear o editar módulo (no se muestra si el proyecto está cerrado) */}
      {!soloLectura && (
        <div className="card mt-4">
          <div className="card-body">
            <h6 className="card-title">{editandoModuloId ? 'Editar módulo' : 'Nuevo módulo'}</h6>
            <form onSubmit={guardarModulo}>
              <div className="row g-2 align-items-end">
                <div className="col-md-4">
                  <label className="form-label small">Nombre *</label>
                  <input className="form-control" value={formModulo.nombre} onChange={(e) => setFormModulo({ ...formModulo, nombre: e.target.value })} required />
                </div>
                <div className="col-md-5">
                  <label className="form-label small">Descripción</label>
                  <input className="form-control" value={formModulo.descripcion} onChange={(e) => setFormModulo({ ...formModulo, descripcion: e.target.value })} />
                </div>
                <div className="col-md-3 d-flex gap-2">
                  <button type="submit" className="btn btn-primary">{editandoModuloId ? 'Guardar' : 'Crear módulo'}</button>
                  {editandoModuloId && (
                    <button type="button" className="btn btn-secondary" onClick={() => { setEditandoModuloId(null); setFormModulo(formModuloVacio) }}>Cancelar</button>
                  )}
                </div>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  )
}

export default ModulosYTareas