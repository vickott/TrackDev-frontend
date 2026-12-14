import { useState } from 'react'

// Ventana de confirmación dentro de la página (reemplaza al window.confirm del navegador).
// Uso:
//   const [confirmar, ventanaConfirmacion] = useConfirmacion()
//   if (!(await confirmar({ titulo: '...', mensaje: '...', textoAceptar: '...' }))) return
//   ...y en el JSX de la página: {ventanaConfirmacion}
// tipo: 'peligro' (rojo, para eliminar/cancelar/finalizar) o 'normal' (color de la app)
export function useConfirmacion() {
  const [pedido, setPedido] = useState(null)

  function confirmar({ titulo = 'Confirmar', mensaje, textoAceptar = 'Aceptar', tipo = 'peligro' }) {
    return new Promise((resolver) => {
      setPedido({ titulo, mensaje, textoAceptar, tipo, resolver })
    })
  }

  function responder(valor) {
    pedido.resolver(valor)
    setPedido(null)
  }

  const peligro = pedido?.tipo === 'peligro'

  const ventana = pedido && (
    <>
      {/* Tocar afuera de la ventana = cancelar */}
      <div className="modal d-block" tabIndex="-1" onClick={() => responder(false)}>
        <div className="modal-dialog modal-dialog-centered" onClick={(e) => e.stopPropagation()}>
          <div className={`modal-content border-0 border-start border-4 ${peligro ? 'border-danger' : 'border-primary'}`}>
            <div className="modal-body">
              <h5 className={`mb-3 ${peligro ? 'text-danger' : ''}`}>
                <i className={`bi ${peligro ? 'bi-exclamation-triangle' : 'bi-question-circle'} me-2`}></i>
                {pedido.titulo}
              </h5>
              <div>{pedido.mensaje}</div>
            </div>
            <div className="modal-footer border-0 pt-0">
              {/* En acciones peligrosas el foco queda en "Volver": un Enter apurado no confirma nada */}
              <button type="button" className="btn btn-secondary" onClick={() => responder(false)} autoFocus={peligro}>Volver</button>
              <button type="button" className={`btn ${peligro ? 'btn-danger' : 'btn-primary'}`} onClick={() => responder(true)} autoFocus={!peligro}>
                {pedido.textoAceptar}
              </button>
            </div>
          </div>
        </div>
      </div>
      <div className="modal-backdrop show"></div>
    </>
  )

  return [confirmar, ventana]
}
