import { useEffect, useState } from 'react'
import { BarChart, Bar, XAxis, YAxis, Tooltip, Legend, CartesianGrid, ResponsiveContainer } from 'recharts'
import { obtenerRentabilidad, obtenerDesvioProyecto } from '../api/reportes'
import { plata, porcentaje, colorSigno } from '../utils/formato'

const MESES = ['Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio', 'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre']

function Indicador({ titulo, valor, claseColor = '', detalle }) {
  return (
    <div className="col-md-3">
      <div className="card text-center h-100">
        <div className="card-body">
          <div className="text-muted small text-uppercase">{titulo}</div>
          <div className={`fs-4 fw-bold ${claseColor}`}>{valor}</div>
          {detalle && <div className="text-muted small">{detalle}</div>}
        </div>
      </div>
    </div>
  )
}

// Eje de plata abreviado: 2600000 -> "$2,6 M" · 500000 -> "$500 mil"
function plataCorta(valor) {
  const n = Number(valor)
  if (Math.abs(n) >= 1000000) return `$${(n / 1000000).toLocaleString('es-AR', { maximumFractionDigits: 1 })} M`
  if (Math.abs(n) >= 1000) return `$${(n / 1000).toLocaleString('es-AR', { maximumFractionDigits: 0 })} mil`
  return `$${n}`
}

// "2026-11" o "2026-11-30" -> "Noviembre 2026"
function nombreMes(texto) {
  const [anio, mes] = texto.split('-')
  return `${MESES[Number(mes) - 1]} ${anio}`
}

function ResumenProyecto({ proyectoId }) {
  const [rentabilidad, setRentabilidad] = useState(null)
  const [desvio, setDesvio] = useState(null)
  const [error, setError] = useState('')

  useEffect(() => {
    Promise.all([obtenerRentabilidad(proyectoId), obtenerDesvioProyecto(proyectoId)])
      .then(([rent, desv]) => {
        setRentabilidad(rent)
        setDesvio(desv)
      })
      .catch(() => setError('No se pudieron cargar los números del proyecto'))
  }, [proyectoId])

  if (error) return <div className="alert alert-danger">{error}</div>
  if (!rentabilidad || !desvio) return <p className="text-muted">Cargando números...</p>

  const datosHoras = [{ nombre: 'Horas', Estimado: Number(rentabilidad.horasEstimadas), Real: Number(rentabilidad.horasReales) }]
  const datosCosto = [{ nombre: 'Costo', Estimado: Number(rentabilidad.costoEstimado), Real: Number(rentabilidad.costoReal) }]

  const mesesFaltantes = rentabilidad.mesesSinIndiceCargado || []
  const perdida = Number(rentabilidad.diferenciaPorInflacion)

  return (
    <>
      <div className="row g-3 mb-4">
        <Indicador titulo="Presupuesto de venta" valor={plata(rentabilidad.presupuestoVenta)} />
        <Indicador titulo="Costo real" valor={plata(rentabilidad.costoReal)} />
        <Indicador titulo="Rentabilidad real" valor={plata(rentabilidad.rentabilidadReal)} claseColor={colorSigno(rentabilidad.rentabilidadReal)} />
        <Indicador titulo="Margen real" valor={porcentaje(rentabilidad.margenRealPorcentaje)} claseColor={colorSigno(rentabilidad.margenRealPorcentaje)} />
      </div>

      {/* Ajustado por inflación */}
      <div className="card mb-4">
        <div className="card-body">
          <h6 className="card-title mb-1">
            <i className="bi bi-graph-up-arrow me-1"></i>Ajustado por inflación
          </h6>
          <p className="text-muted small mb-3">
            Los costos de cada mes se actualizan a pesos de <strong>{nombreMes(rentabilidad.mesDeCobroUtilizado)}</strong>
            {' '}(mes de cobro: la fecha de fin real o, si el proyecto sigue abierto, el mes actual).
          </p>

          {mesesFaltantes.length > 0 && (
            <div className="alert alert-warning py-2 small">
              <i className="bi bi-exclamation-triangle me-1"></i>
              Falta cargar la inflación de: {mesesFaltantes.map(nombreMes).join(', ')}. Esos meses se calcularon como 0%.
            </div>
          )}

          <div className="row g-3">
            <Indicador titulo="Costo ajustado" valor={plata(rentabilidad.costoRealAjustadoPorInflacion)} />
            <Indicador
              titulo="Rentabilidad ajustada"
              valor={plata(rentabilidad.rentabilidadAjustadaPorInflacion)}
              claseColor={colorSigno(rentabilidad.rentabilidadAjustadaPorInflacion)}
            />
            <Indicador
              titulo="Margen ajustado"
              valor={porcentaje(rentabilidad.margenAjustadoPorcentaje)}
              claseColor={colorSigno(rentabilidad.margenAjustadoPorcentaje)}
            />
            <Indicador
              titulo="Pérdida por inflación"
              valor={plata(perdida)}
              claseColor={perdida > 0 ? 'text-danger' : ''}
              detalle={
                rentabilidad.porcentajeGananciaPerdidaPorInflacion != null
                  ? `${porcentaje(rentabilidad.porcentajeGananciaPerdidaPorInflacion)} de la rentabilidad`
                  : null
              }
            />
          </div>
        </div>
      </div>

      <div className="row g-3 mb-4">
        <div className="col-md-6">
          <div className="card h-100">
            <div className="card-body">
              <h6 className="card-title">Horas: estimado vs. real</h6>
              <p className="text-muted small mb-2">
                Desvío: {desvio.desvioHoras} h · Consumido: {porcentaje(desvio.porcentajeConsumidoHoras)}
              </p>
              <ResponsiveContainer width="100%" height={220}>
                <BarChart data={datosHoras}>
                  <CartesianGrid strokeDasharray="3 3" />
                  <XAxis dataKey="nombre" />
                  <YAxis tickFormatter={(valor) => `${valor} h`} width={55} />
                  <Tooltip formatter={(valor) => `${valor} h`} />
                  <Legend />
                  <Bar dataKey="Estimado" fill="#9DB8B9" radius={[6, 6, 0, 0]} />
                  <Bar dataKey="Real" fill="#14808A" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
        </div>
        <div className="col-md-6">
          <div className="card h-100">
            <div className="card-body">
              <h6 className="card-title">Costo: estimado vs. real</h6>
              <p className="text-muted small mb-2">
                Desvío: {plata(desvio.desvioCosto)} · Consumido: {porcentaje(desvio.porcentajeConsumidoCosto)}
              </p>
              <ResponsiveContainer width="100%" height={220}>
                <BarChart data={datosCosto}>
                  <CartesianGrid strokeDasharray="3 3" />
                  <XAxis dataKey="nombre" />
                  <YAxis tickFormatter={plataCorta} width={70} />
                  <Tooltip formatter={(valor) => plata(valor)} />
                  <Legend />
                  <Bar dataKey="Estimado" fill="#9DB8B9" radius={[6, 6, 0, 0]} />
                  <Bar dataKey="Real" fill="#F2A541" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
        </div>
      </div>
    </>
  )
}

export default ResumenProyecto