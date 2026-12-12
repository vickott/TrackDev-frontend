import { useEffect, useState } from 'react'
import { listarUsuarios, crearUsuario, actualizarUsuario, desactivarUsuario } from '../api/usuarios'
import { listarPerfiles } from '../api/perfiles'
import { listarProyectos } from '../api/proyectos'
import { listarModulos } from '../api/modulos'
import { listarTareas } from '../api/tareas'
import { useConfirmacion } from '../components/Confirmacion'
import { plata } from '../utils/formato'

const formVacio = {
  nombre: '',
  apellido: '',
  email: '',
  password: '',
  rol: 'OPERADOR',
  perfilId: '',
}

function Usuarios() {
  const [usuarios, setUsuarios] = useState([])
  const [confirmar, ventanaConfirmacion] = useConfirmacion()
  const [perfiles, setPerfiles] = useState([])
  const [form, setForm] = useState(formVacio)
  const [editandoId, setEditandoId] = useState(null)
  const [mostrarFormulario, setMostrarFormulario] = useState(false)
  const [error, setError] = useState('')

  // El usuario logueado, para no dejar que se desactive ni se cambie el rol a sí mismo
  const usuarioActual = JSON.parse(localStorage.getItem('usuario'))
  const editandoASiMismo = editandoId !== null && editandoId === usuarioActual?.id

  // Si el usuario que se edita tiene un perfil desactivado, igual se muestra en la lista
  const usuarioEditado = usuarios.find((u) => u.id === editandoId)
  const perfilInactivo =
    usuarioEditado?.perfil && !perfiles.some((p) => p.id === usuarioEditado.perfil.id)
      ? usuarioEditado.perfil
      : null

  function cargarUsuarios() {
    listarUsuarios()
      .then(setUsuarios)
      .catch(() => setError('No se pudieron cargar los usuarios'))
  }

  useEffect(() => {
    cargarUsuarios()
    listarPerfiles()
      .then((lista) => setPerfiles(lista.filter((p) => p.activo)))
      .catch(() => setError('No se pudieron cargar los perfiles'))
  }, [])

  function manejarCambio(e) {
    setForm({ ...form, [e.target.name]: e.target.value })
  }

  async function manejarSubmit(e) {
    e.preventDefault()
    setError('')
    const datos = {
      nombre: form.nombre.trim(),
      apellido: form.apellido.trim(),
      email: form.email.trim(),
      // Al editar, si la contraseña queda vacía se manda null y el back mantiene la actual
      password: form.password === '' ? null : form.password,
      rol: form.rol,
      perfilId: form.perfilId === '' ? null : Number(form.perfilId),
    }
    try {
      if (editandoId) {
        await actualizarUsuario(editandoId, datos)
      } else {
        await crearUsuario(datos)
      }
      cerrarFormulario()
      cargarUsuarios()
    } catch (err) {
      setError(err.response?.data?.message || 'No se pudo guardar el usuario')
    }
  }

  function nuevoUsuario() {
    setEditandoId(null)
    setForm(formVacio)
    setMostrarFormulario(true)
  }

  function editar(usuario) {
    setEditandoId(usuario.id)
    setForm({
      nombre: usuario.nombre,
      apellido: usuario.apellido,
      email: usuario.email,
      password: '',
      rol: usuario.rol,
      perfilId: usuario.perfil ? String(usuario.perfil.id) : '',
    })
    setMostrarFormulario(true)
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  function cerrarFormulario() {
    setEditandoId(null)
    setForm(formVacio)
    setMostrarFormulario(false)
  }

  // Tareas sin terminar asignadas al operador, en proyectos abiertos
  async function buscarTareasAsignadas(usuarioId) {
    try {
      const proyectos = (await listarProyectos()).filter((p) => p.estado === 'PLANIFICADO' || p.estado === 'EN_CURSO')
      const resultado = []
      for (const p of proyectos) {
        const modulos = await listarModulos(p.id)
        for (const m of modulos) {
          const tareas = await listarTareas(m.id)
          tareas
            .filter((t) => t.asignadoA?.id === usuarioId && t.estado !== 'FINALIZADA')
            .forEach((t) => resultado.push({ id: t.id, nombre: t.nombre, proyecto: p.nombre }))
        }
      }
      return resultado
    } catch {
      return []
    }
  }

  async function desactivar(usuario) {
    setError('')
    const asignadas = usuario.rol === 'OPERADOR' ? await buscarTareasAsignadas(usuario.id) : []
    const seguir = await confirmar({
      titulo: 'Desactivar usuario',
      mensaje: (
        <>
          {asignadas.length > 0 && (
            <div className="mb-3">
              <p className="fw-semibold text-danger mb-1">
                Tiene {asignadas.length} {asignadas.length === 1 ? 'tarea asignada' : 'tareas asignadas'} sin terminar:
              </p>
              <ul className="mb-1">
                {asignadas.map((t) => <li key={t.id}>{t.nombre} <span className="text-muted small">({t.proyecto})</span></li>)}
              </ul>
              <p className="small text-muted mb-0">Conviene reasignarlas a otro operador: un usuario desactivado no puede cargar horas.</p>
            </div>
          )}
          <p className="mb-0">¿Desactivar a <strong>{usuario.nombre} {usuario.apellido}</strong>?</p>
        </>
      ),
      textoAceptar: 'Sí, desactivar',
    })
    if (!seguir) return
    try {
      await desactivarUsuario(usuario.id)
      cargarUsuarios()
    } catch (err) {
      setError(err.response?.data?.message || 'No se pudo desactivar el usuario')
    }
  }

  return (
    <div>
      {ventanaConfirmacion}

      {!mostrarFormulario && (
        <div className="d-flex justify-content-end mb-3">
          <button className="btn btn-primary" onClick={nuevoUsuario}>
            <i className="bi bi-plus-lg me-1"></i>Nuevo usuario
          </button>
        </div>
      )}

      {mostrarFormulario && (
        <div className="card shadow-sm mb-4">
          <div className="card-body">
            <div className="d-flex justify-content-between align-items-center mb-3">
              <h5 className="card-title mb-0">{editandoId ? 'Editar usuario' : 'Nuevo usuario'}</h5>
              <button type="button" className="btn-close" aria-label="Cerrar" onClick={cerrarFormulario}></button>
            </div>
            <form onSubmit={manejarSubmit} autoComplete="off">
              <div className="row g-3">
                <div className="col-md-4">
                  <label htmlFor="nombre" className="form-label">Nombre *</label>
                  <input id="nombre" name="nombre" className="form-control" value={form.nombre} onChange={manejarCambio} required />
                </div>
                <div className="col-md-4">
                  <label htmlFor="apellido" className="form-label">Apellido *</label>
                  <input id="apellido" name="apellido" className="form-control" value={form.apellido} onChange={manejarCambio} required />
                </div>
                <div className="col-md-4">
                  <label htmlFor="email" className="form-label">Email *</label>
                  <input id="email" type="email" name="email" autoComplete="off" className="form-control" value={form.email} onChange={manejarCambio} required />
                </div>
                <div className="col-md-4">
                  <label htmlFor="password" className="form-label">
                    {editandoId ? 'Nueva contraseña' : 'Contraseña *'}
                  </label>
                  <input
                    id="password"
                    type="password"
                    name="password"
                    autoComplete="new-password"
                    className="form-control"
                    value={form.password}
                    onChange={manejarCambio}
                    minLength={8}
                    required={!editandoId}
                  />
                  <div className="form-text">
                    {editandoId ? 'Dejala vacía para no cambiarla. Mínimo 8 caracteres.' : 'Mínimo 8 caracteres.'}
                  </div>
                </div>
                <div className="col-md-4">
                  <label htmlFor="rol" className="form-label">Rol *</label>
                  <select id="rol" name="rol" className="form-select" value={form.rol} onChange={manejarCambio} disabled={editandoASiMismo}>
                    <option value="OPERADOR">OPERADOR</option>
                    <option value="ADMIN">ADMIN</option>
                  </select>
                  {editandoASiMismo && <div className="form-text">No podés cambiar tu propio rol.</div>}
                </div>
                <div className="col-md-4">
                  <label htmlFor="perfilId" className="form-label">Perfil {form.rol === 'OPERADOR' && '*'}</label>
                  <select id="perfilId" name="perfilId" className="form-select" value={form.perfilId} onChange={manejarCambio} required={form.rol === 'OPERADOR'}>
                    <option value="">-- Sin perfil --</option>
                    {perfiles.map((p) => (
                      <option key={p.id} value={p.id}>{p.nombre} ({plata(p.costoHora)}/h)</option>
                    ))}
                    {perfilInactivo && (
                      <option value={perfilInactivo.id}>{perfilInactivo.nombre} (inactivo)</option>
                    )}
                  </select>
                </div>
              </div>
              <div className="mt-3">
                <button type="submit" className="btn btn-primary">{editandoId ? 'Guardar cambios' : 'Crear usuario'}</button>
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
                <th>Nombre</th>
                <th>Email</th>
                <th>Rol</th>
                <th>Perfil</th>
                <th>Estado</th>
                <th className="text-end">Acciones</th>
              </tr>
            </thead>
            <tbody>
              {usuarios.map((u) => (
                <tr key={u.id}>
                  <td className="fw-semibold">{u.nombre} {u.apellido}</td>
                  <td>{u.email}</td>
                  <td>
                    <span className={`badge ${u.rol === 'ADMIN' ? 'bg-dark' : 'bg-info text-dark'}`}>{u.rol}</span>
                  </td>
                  <td>{u.perfil?.nombre}</td>
                  <td>
                    {u.activo
                      ? <span className="badge bg-success">Activo</span>
                      : <span className="badge bg-secondary">Inactivo</span>}
                  </td>
                  <td className="text-end text-nowrap">
                    <button className="btn btn-sm btn-outline-primary" onClick={() => editar(u)}>Editar</button>
                    {u.activo && u.id !== usuarioActual?.id && (
                      <button className="btn btn-sm btn-outline-danger ms-2" onClick={() => desactivar(u)}>Desactivar</button>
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

export default Usuarios