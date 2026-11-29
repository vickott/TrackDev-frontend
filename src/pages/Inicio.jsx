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

// Tablero del operador
function InicioOperador() {
  const [registros, setRegistros] = useState([])
  const [tareas, setTareas] = useState([])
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

      <h5 className="mb-3"><i className="bi bi-list-check me-2"></i>Mis tareas</h5>
      <div className="card mb-4">
        <div className="card-body">
          <table className="table table-hover align-middle mb-0">
            <thead>
              <tr>
                <th>Tarea</th>
                <th>Proyecto · Módulo</th>
                <th>Estado</th>
                <th>Horas</th>
                <th>Consumido</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {tareas.length === 0 && (
                <tr><td colSpan="6" className="text-center text-muted">Todavía no tenés tareas asignadas</td></tr>
              )}
              {tareas.map((t) => (
                <tr key={t.id}>
                  <td className="fw-semibold">{t.nombre}</td>
                  <td>{t.proyectoNombre} <span className="text-muted">· {t.moduloNombre}</span></td>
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

      <div className="d-flex justify-content-between align-items-center mb-3">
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