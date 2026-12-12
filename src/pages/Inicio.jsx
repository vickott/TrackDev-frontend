import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import Dashboard from './Dashboard'
import { listarMisRegistros } from '../api/registros'
import { listarMisTareas } from '../api/tareas'
import { porcentaje, colorBarra } from '../utils/formato'

const COLOR_ESTADO_TAREA = {
  PENDIENTE: 'bg-secondary',
  EN_CURSO: 'bg-primary',
  FINALIZADA: 'bg-success',
}

// Orden de las tareas dentro de cada proyecto
const ORDEN_ESTADO = { EN_CURSO: 0, PENDIENTE: 1, FINALIZADA: 2 }

// Agrupa las tareas por proyecto: [{ proyectoId, proyectoNombre, tareas: [...] }]
function agruparPorProyecto(tareas) {
  const grupos = new Map()
  tareas.forEach((t) => {
    if (!grupos.has(t.proyectoId)) {
      grupos.set(t.proyectoId, { proyectoId: t.proyectoId, proyectoNombre: t.proyectoNombre, tareas: [] })
    }
    grupos.get(t.proyectoId).tareas.push(t)
  })
  return [...grupos.values()].map((g) => ({
    ...g,
    tareas: [...g.tareas].sort((a, b) => ORDEN_ESTADO[a.estado] - ORDEN_ESTADO[b.estado]),
  }))
}

// Tablero del operador
function InicioOperador() {
  const [registros, setRegistros] = useState([])
  const [tareas, setTareas] = useState([])
  const [mostrarFinalizadas, setMostrarFinalizadas] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    Promise.all([listarMisRegistros(), listarMisTareas()])
      .then(([misRegistros, misTareas]) => {
        setRegistros(misRegistros)
        setTareas(misTareas)
      })
      .catch(() => setError('No se pudieron cargar tus datos'))
  }, [])

  // "2026-11" = año y mes actual
  const mesActual = new Date().toLocaleDateString('sv-SE').slice(0, 7)
  const horasDelMes = registros
    .filter((r) => r.fecha.startsWith(mesActual))
    .reduce((suma, r) => suma + Number(r.horasTrabajadas), 0)
  const tareasPendientes = tareas.filter((t) => t.estado !== 'FINALIZADA').length

  // Los 5 registros más nuevos
  const ultimos = [...registros].sort((a, b) => b.fecha.localeCompare(a.fecha)).slice(0, 5)

  // Tareas a mostrar, agrupadas por proyecto
  const tareasVisibles = mostrarFinalizadas ? tareas : tareas.filter((t) => t.estado !== 'FINALIZADA')
  const proyectos = agruparPorProyecto(tareasVisibles)
  const cantidadFinalizadas = tareas.length - tareasPendientes

  // Se pueden cargar horas si la tarea tiene estimación y no está finalizada
  function puedeCargar(tarea) {
    return Number(tarea.horasEstimadas) > 0 && tarea.estado !== 'FINALIZADA'
  }

  return (
    <>
      {error && <div className="alert alert-danger">{error}</div>}

      <div className="row g-3 mb-4">
        <div className="col-md-4">
          <Link to="/mis-horas" className="card acceso text-center h-100">
            <div className="card-body py-4">
              <i className="bi bi-plus-circle icono"></i>
              <div className="fw-semibold mt-2">Cargar horas</div>
              <div className="text-muted small">Registrá lo que trabajaste</div>
            </div>
          </Link>
        </div>
        <div className="col-md-4">
          <div className="card text-center h-100">
            <div className="card-body py-4">
              <div className="text-muted small text-uppercase">Tareas por hacer</div>
              <div className="fs-2 fw-bold">{tareasPendientes}</div>
            </div>
          </div>
        </div>
        <div className="col-md-4">
          <div className="card text-center h-100">
            <div className="card-body py-4">
              <div className="text-muted small text-uppercase">Horas de este mes</div>
              <div className="fs-2 fw-bold">{horasDelMes} h</div>
            </div>
          </div>
        </div>
      </div>

      <div className="d-flex justify-content-between align-items-center mb-3">
        <h5 className="mb-0"><i className="bi bi-list-check me-2"></i>Mis tareas</h5>
        {cantidadFinalizadas > 0 && (
          <div className="form-check mb-0">
            <input
              id="mostrarFinalizadas"
              type="checkbox"
              className="form-check-input"
              checked={mostrarFinalizadas}
              onChange={(e) => setMostrarFinalizadas(e.target.checked)}
            />
            <label htmlFor="mostrarFinalizadas" className="form-check-label small">
              Mostrar finalizadas ({cantidadFinalizadas})
            </label>
          </div>
        )}
      </div>

      {proyectos.length === 0 && (
        <div className="card mb-4">
          <div className="card-body text-center text-muted">
            {tareas.length === 0 ? 'Todavía no tenés tareas asignadas' : 'No tenés tareas pendientes'}
          </div>
        </div>
      )}

      {proyectos.map((p) => (
        <div key={p.proyectoId} className="card mb-3">
          <div className="card-body">
            <h6 className="mb-3">
              <i className="bi bi-folder2-open me-2"></i>{p.proyectoNombre}
              <span className="text-muted small fw-normal ms-2">
                · {p.tareas.length} {p.tareas.length === 1 ? 'tarea' : 'tareas'}
              </span>
            </h6>
              <table className="table table-hover align-middle mb-0" style={{ tableLayout: 'fixed' }}>
              <thead>
                <tr>
                  <th style={{ width: '28%' }}>Tarea</th>
                  <th style={{ width: '20%' }}>Módulo</th>
                  <th style={{ width: '12%' }}>Estado</th>
                  <th style={{ width: '10%' }}>Horas</th>
                  <th style={{ width: '17%' }}>Consumido</th>
                  <th style={{ width: '13%' }}></th>
                </tr>
              </thead>
              <tbody>
                {p.tareas.map((t) => (
                  <tr key={t.id}>
                    <td className="fw-semibold">{t.nombre}</td>
                    <td className="text-muted">{t.moduloNombre}</td>
                    <td><span className={`badge ${COLOR_ESTADO_TAREA[t.estado]}`}>{t.estado}</span></td>
                    <td className="text-nowrap">{t.horasReales} / {t.horasEstimadas} h</td>
                    <td style={{ minWidth: '120px' }}>
                      {t.porcentajeConsumidoHoras != null ? (
                        <div className="progress" style={{ height: '16px' }}>
                          <div
                            className={`progress-bar ${colorBarra(t.porcentajeConsumidoHoras)}`}
                            style={{ width: `${Math.min(t.porcentajeConsumidoHoras, 100)}%` }}
                          >
                            {porcentaje(t.porcentajeConsumidoHoras)}
                          </div>
                        </div>
                      ) : (
                        <span className="text-muted small">Sin estimación</span>
                      )}
                    </td>
                    <td className="text-end">
                      {puedeCargar(t) ? (
                        <Link to={`/mis-horas?tarea=${t.id}`} className="btn btn-sm btn-primary text-nowrap">
                          <i className="bi bi-clock me-1"></i>Cargar horas
                        </Link>
                      ) : (
                        <button className="btn btn-sm btn-outline-secondary text-nowrap" disabled>
                          {t.estado === 'FINALIZADA' ? 'Finalizada' : 'Sin estimación'}
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      ))}

      <div className="d-flex justify-content-between align-items-center mb-3 mt-4">
        <h5 className="mb-0"><i className="bi bi-clock-history me-2"></i>Tus últimos registros</h5>
        <Link to="/mis-horas" className="small">Ver todos <i className="bi bi-arrow-right"></i></Link>
      </div>
      <div className="card">
        <div className="card-body">
          <table className="table table-sm align-middle mb-0">
            <thead>
              <tr>
                <th>Fecha</th>
                <th>Tarea</th>
                <th>Horas</th>
                <th>Descripción</th>
              </tr>
            </thead>
            <tbody>
              {ultimos.length === 0 && (
                <tr><td colSpan="4" className="text-center text-muted">Todavía no cargaste horas</td></tr>
              )}
              {ultimos.map((r) => (
                <tr key={r.id}>
                  <td>{r.fecha}</td>
                  <td>{r.tarea?.nombre}</td>
                  <td>{r.horasTrabajadas} h</td>
                  <td className="text-muted">{r.descripcion}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </>
  )
}

function Inicio() {
  const usuario = JSON.parse(localStorage.getItem('usuario'))
  const esAdmin = usuario?.rol === 'ADMIN'

  return (
    <div>
      <h2 className="mb-4">Hola, {usuario?.nombre}</h2>
      {esAdmin ? <Dashboard /> : <InicioOperador />}
    </div>
  )
}

export default Inicio