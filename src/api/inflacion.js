import api from './client'

export async function listarIndices() {
  const respuesta = await api.get('/indices-inflacion')
  return respuesta.data
}

export async function crearIndice(indice) {
  const respuesta = await api.post('/indices-inflacion', indice)
  return respuesta.data
}

export async function actualizarIndice(id, indice) {
  const respuesta = await api.put(`/indices-inflacion/${id}`, indice)
  return respuesta.data
}

export async function eliminarIndice(id) {
  await api.delete(`/indices-inflacion/${id}`)
}