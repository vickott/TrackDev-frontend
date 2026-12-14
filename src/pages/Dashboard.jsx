import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { listarProyectos } from '../api/proyectos'
import { listarClientes } from '../api/clientes'
import { listarUsuarios } from '../api/usuarios'
import { listarPerfiles } from '../api/perfiles'
import { listarAlertas, obtenerRentabilidad, obtenerDesvioProyecto } from '../api/reportes'
import { plata, porcentaje as formatoPorcentaje, colorSigno, colorBarra, COLOR_ESTADO_PROYECTO } from '../utils/formato'

// Cuántas alertas se ven antes de tocar "Ver todas"
const ALERTAS_VISIBLES = 5

// Botón grande con ícono que lleva a una sección
function Acceso({ to, icono, titulo, detalle }) {
  return (
    <div className="col-6 col-md-3">
      <Link to={to} className="card acceso text-center h-100">
        <div className="card-body py-4">
          <i className={`bi ${icono} icono`}></i>
          <div className="fw-semibold mt-2">{titulo}</div>
          <div className="text-muted small">{detalle}</div>
        </div>
      </Link>
    </div>
  )
}

// Barrita de % consumido
function Barra({ porcentaje }) {
  return (
    <div className="progress" style={{ height: '16px', minWidth: '90px' }}>
      <div className={`progress-bar ${colorBarra(porcentaje)}`} style={{ width: `${Math.min(porcentaje, 100)}%` }}>
        {formatoPorcentaje(porcentaje)}
      </div>
    </div>
  )
}

// Porcentaje de una métrica de la alerta (rojo = crítico, amarillo = advertencia)
function Metrica({ dato }) {
  if (!dato) return <span className="text-muted">—</span>
  const clase = dato.nivel === 'CRITICO' ? 'bg-danger' : 'bg-warning text-dark'
  return (
    <span className={`badge ${clase}`} style={{ fontSize: '0.8rem', minWidth: '75px' }}>
      {formatoPorcentaje(dato.porcentaje)}
    </span>
  )
}

// "1 activo" / "2 activos"
function activos(cantidad) {
  return `${cantidad} ${cantidad === 1 ? 'activo' : 'activos'}`
}

// Junta las alertas de horas y costo de una misma tarea/proyecto en una sola fila
function agruparAlertas(alertas) {
  const grupos = new Map()
  alertas.forEach((a) => {
    const clave = `${a.tipo}-${a.id}`
    if (!grupos.has(clave)) {
      grupos.set(clave, { tipo: a.tipo, id: a.id, proyectoId: a.proyectoId, nombre: a.nombre, critico: false, maximo: 0, metricas: {} })
    }
    const g = grupos.get(clave)
    g.metricas[a.metrica] = { porcentaje: a.porcentajeConsumido, nivel: a.nivel }
    if (a.nivel === 'CRITICO') g.critico = true
    g.maximo = Math.max(g.maximo, Number(a.porcentajeConsumido))
  })
  // Primero las críticas; dentro de cada grupo, la de mayor %
  return [...grupos.values()].sort((x, y) => (y.critico - x.critico) || (y.maximo - x.maximo))
}

function Dashboard() {
  const [cantidades, setCantidades] = useState({ proyectos: 0, clientes: 0, usuarios: 0, perfiles: 0 })
  const [alertas, setAlertas] = useState([])
  const [verTodas, setVerTodas] = useState(false)
  const [resumen, setResumen] = useState([]) // proyectos activos con sus números
  const [error, setError] = useState('')

  useEffect(() => {
    async function cargar() {
      try {
        // Pedimos todo a la vez
        const [proyectos, clientes, usuarios, perfiles, alertasDelBack] = await Promise.all([
          listarProyectos(),
          listarClientes(),
          listarUsuarios(),
          listarPerfiles(),
          listarAlertas(),
        ])

        const proyectosActivos = proyectos.filter((p) => p.estado === 'PLANIFICADO' || p.estado === 'EN_CURSO')

        setCantidades({
          proyectos: proyectosActivos.length,
          clientes: clientes.filter((c) => c.activo).length,
          usuarios: usuarios.filter((u) => u.activo).length,
          perfiles: perfiles.filter((p) => p.activo).length,
        })
        setAlertas(agruparAlertas(alertasDelBack))

        // Para cada proyecto activo, sus números de rentabilidad y desvío
        const conNumeros = await Promise.all(
          proyectosActivos.map(async (p) => {
            const [rentabilidad, desvio] = await Promise.all([obtenerRentabilidad(p.id), obtenerDesvioProyecto(p.id)])
            return { ...p, rentabilidad, desvio }
          })
        )
        setResumen(conNumeros)
      } catch {
        setError('No se pudo cargar el tablero')
      }
    }
    cargar()
  }, [])

  const criticas = alertas.filter((a) => a.critico).length
  const advertencias = alertas.length - criticas
  const alertasMostradas = verTodas ? alertas : alertas.slice(0, ALERTAS_VISIBLES)

  return (
    <div>
      {error && <div className="alert alert-danger">{error}</div>}

      {/* Botones grandes */}
      <div className="row g-3 mb-4">
        <Acceso to="/proyectos" icono="bi-folder2-open" titulo="Proyectos" detalle={activos(cantidades.proyectos)} />
        <Acceso to="/clientes" icono="bi-building" titulo="Clientes" detalle={activos(cantidades.clientes)} />
        <Acceso to="/equipo" icono="bi-people" titulo="Usuarios" detalle={activos(cantidades.usuarios)} />
        <Acceso to="/equipo?solapa=perfiles" icono="bi-person-badge" titulo="Perfiles" detalle={activos(cantidades.perfiles)} />
      </div>

      {/* Alertas: una fila por tarea/proyecto, con columnas fijas de Horas y Costo */}
      <div className="card mb-4">
        <div className="card-body">
          <div className="d-flex justify-content-between align-items-center mb-3">
            <h5 className="mb-0"><i className="bi bi-exclamation-triangle me-2"></i>Alertas</h5>
            <div>
              {criticas > 0 && <span className="badge bg-danger">{criticas} {criticas === 1 ? 'crítica' : 'críticas'}</span>}
              {advertencias > 0 && <span className="badge bg-warning text-dark ms-2">{advertencias} {advertencias === 1 ? 'advertencia' : 'advertencias'}</span>}
            </div>
          </div>

          {alertas.length === 0 ? (
            <p className="text-success mb-0">
              <i className="bi bi-check-circle me-2"></i>Todo en orden: nada superó el 80% de lo estimado.
            </p>
          ) : (
            <>
              <table className="table align-middle mb-0">
                <thead>
                  <tr>
                    <th>Tarea / proyecto</th>
                    <th className="text-center" style={{ width: '130px' }}>Horas</th>
                    <th className="text-center border-start" style={{ width: '130px' }}>Costo</th>
                    <th style={{ width: '130px' }}></th>
                  </tr>
                </thead>
                <tbody>
                  {alertasMostradas.map((g) => (
                    <tr key={`${g.tipo}-${g.id}`}>
                      <td>
                        <i className={`bi bi-circle-fill me-3 ${g.critico ? 'text-danger' : 'text-warning'}`} style={{ fontSize: '0.6rem' }}></i>
                        <span className="text-muted small me-2">{g.tipo === 'TAREA' ? 'Tarea' : 'Proyecto'}</span>
                        <span className="fw-semibold">{g.nombre}</span>
                      </td>
                      <td className="text-center"><Metrica dato={g.metricas.HORAS} /></td>
                      <td className="text-center border-start"><Metrica dato={g.metricas.COSTO} /></td>
                      <td className="text-end">
                            {g.proyectoId && (
                          <Link to={`/proyectos/${g.proyectoId}`} className="small text-nowrap">
                            Ver proyecto <i className="bi bi-arrow-right"></i>
                          </Link>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {alertas.length > ALERTAS_VISIBLES && (
                <div className="text-center mt-2">
                  <button type="button" className="btn btn-sm btn-link" onClick={() => setVerTodas(!verTodas)}>
                    {verTodas ? 'Ver menos' : `Ver todas (${alertas.length})`}
                  </button>
                </div>
              )}
            </>
          )}
        </div>
      </div>

      {/* Proyectos activos de un vistazo */}
      <h5 className="mt-4 mb-3"><i className="bi bi-folder2-open me-2"></i>Proyectos activos</h5>
      <div className="card">
        <div className="card-body">
          <table className="table table-hover align-middle mb-0">
            <thead>
              <tr>
                <th>Proyecto</th>
                <th>Cliente</th>
                <th>Estado</th>
                <th>Horas</th>
                <th>Horas consumidas</th>
                <th>Costo consumido</th>
                <th>Rentabilidad real</th>
                <th>Rentabilidad ajustada</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {resumen.length === 0 && (
                <tr><td colSpan="9" className="text-center text-muted">No hay proyectos activos</td></tr>
              )}
              {resumen.map((p) => {
                const perdida = Number(p.rentabilidad.diferenciaPorInflacion)
                return (
                  <tr key={p.id}>
                    <td className="fw-semibold">{p.nombre}</td>
                    <td>{p.cliente?.razonSocial}</td>
                    <td><span className={`badge ${COLOR_ESTADO_PROYECTO[p.estado]}`}>{p.estado}</span></td>
                    <td className="text-nowrap">{p.rentabilidad.horasReales} / {p.rentabilidad.horasEstimadas} h</td>
                    <td><Barra porcentaje={p.desvio.porcentajeConsumidoHoras} /></td>
                    <td><Barra porcentaje={p.desvio.porcentajeConsumidoCosto} /></td>
                    <td className={colorSigno(p.rentabilidad.rentabilidadReal)}>{plata(p.rentabilidad.rentabilidadReal)}</td>
                    <td className="text-nowrap">
                      <span className={colorSigno(p.rentabilidad.rentabilidadAjustadaPorInflacion)}>
                        {plata(p.rentabilidad.rentabilidadAjustadaPorInflacion)}
                      </span>
                      {perdida > 0 && (
                        <div className="small text-danger">-{plata(perdida)} inflación</div>
                      )}
                    </td>
                    <td className="text-end">
                      <Link to={`/proyectos/${p.id}`} className="btn btn-sm btn-primary">
                        <i className="bi bi-eye me-1"></i>Ver
                      </Link>
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  )
}

export default Dashboard