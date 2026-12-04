[README-frontend.md](https://github.com/user-attachments/files/35885549/README-frontend.md)
# TrackDev — Frontend

Aplicación web para el **control de horas, costos y rentabilidad en proyectos de software**.
Este repositorio contiene la interfaz web; el backend (API REST) está en [PabloBossio/TrackDev](https://github.com/PabloBossio/TrackDev).

Trabajo Práctico Integrador de la Tecnicatura Universitaria en Programación (2026).
Autores: **Victoria Basso Peretti** y **Pablo Bossio**.

---

## Qué hace

TrackDev permite registrar clientes, proyectos, módulos, tareas y perfiles de desarrolladores. Cada tarea se **asigna a un operador** y recibe una **estimación** de horas y costo; luego los operadores cargan las **horas reales** trabajadas. Con esos datos la aplicación calcula desvíos (estimado vs. real), costo y rentabilidad por proyecto, y muestra **alertas** cuando una tarea o un proyecto consume el 80 % o el 100 % de lo estimado.

**Regla de negocio central:** no se pueden cargar horas reales sobre una tarea que no tenga estimación.

### Roles

| Rol | Qué puede hacer |
|---|---|
| **Administrador** | Gestiona clientes, proyectos, módulos, tareas, perfiles y usuarios; asigna tareas, carga estimaciones y consulta reportes, alertas y horas de todo el equipo. |
| **Operador** | Ve las tareas que tiene asignadas y carga, edita o elimina sus propias horas. |

### Pantallas

**Administrador** — `Inicio · Proyectos · Clientes · Equipo`
- **Inicio:** accesos rápidos con cantidades, alertas activas y tabla de proyectos en curso con su porcentaje consumido y rentabilidad.
- **Proyectos:** alta y edición, filtros por estado, cancelación y reactivación.
- **Detalle de proyecto**, con tres solapas:
  - *Resumen:* indicadores y gráficos de estimado vs. real.
  - *Módulos y tareas:* alta de módulos y tareas, asignación a un operador, estimación y desvío de cada tarea.
  - *Horas cargadas:* resumen por persona y detalle de los registros.
- **Clientes:** alta, edición, desactivación, reactivación y acceso a sus proyectos.
- **Equipo:** usuarios y perfiles de desarrollador (con su costo por hora).

**Operador** — `Inicio · Mis horas`
- **Inicio:** tareas por hacer, horas del mes, listado de *Mis tareas* con su avance y últimos registros.
- **Mis horas:** carga de horas sobre las tareas asignadas, con totales de horas y costo.

---

## Tecnologías

- [React 19](https://react.dev/) + [Vite 8](https://vite.dev/)
- [React Router 7](https://reactrouter.com/) para la navegación
- [Axios](https://axios-http.com/) para consumir la API
- [Bootstrap 5](https://getbootstrap.com/) y [Bootstrap Icons](https://icons.getbootstrap.com/)
- [Recharts](https://recharts.org/) para los gráficos
- Tipografía Poppins (`@fontsource/poppins`)

---

## Cómo levantarlo

### Requisitos

- [Node.js](https://nodejs.org/) 20 o superior (con npm)
- El **backend** de TrackDev corriendo en `http://localhost:8080` (ver su README)

### Pasos

```bash
git clone https://github.com/vickott/TrackDev-frontend.git
cd TrackDev-frontend
npm install
npm run dev
```

La aplicación queda disponible en **http://localhost:5173**.

Para entrar por primera vez se usa el administrador inicial que crea el backend (ver el README del backend). Los demás usuarios los crea el administrador desde **Equipo**.

### Otros comandos

| Comando | Qué hace |
|---|---|
| `npm run build` | Genera la versión de producción en `dist/` |
| `npm run preview` | Sirve localmente la versión generada con `build` |
| `npm run lint` | Revisa el código con ESLint |

> La dirección de la API está definida en `src/api/client.js` (`http://localhost:8080/api`). Si el backend corre en otro lugar, hay que cambiarla ahí.

---

## Estructura del proyecto

```
src/
├── api/          Llamadas a la API, una por recurso (clientes, proyectos, tareas, registros, reportes...)
│                 client.js configura Axios: agrega el token y redirige al login si la sesión venció
├── components/   Logo, menú, ruta protegida y partes del detalle de proyecto
├── pages/        Una pantalla por archivo (Login, Inicio, Proyectos, Clientes, Equipo, Mis horas...)
├── utils/        Formato de montos y porcentajes, colores de estados y barras
├── App.jsx       Definición de rutas
└── index.css     Paleta de colores e identidad visual
```

### Sesión y permisos

Al iniciar sesión, el backend devuelve un **token JWT** que se guarda en el navegador y se envía en cada pedido. El componente `RutaProtegida` impide entrar sin sesión o con el token vencido, y bloquea las pantallas de administración para el operador. Igualmente, todos los permisos se validan también en el backend.
