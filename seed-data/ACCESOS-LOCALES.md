# Accesos de usuarios demo locales

Estos usuarios pertenecen únicamente a la base de desarrollo local. No usar estas credenciales
en producción ni en otros servicios.

Todos usan la contraseña:

```text
DemoLocal2026!
```

| Email | Rol | Perfil |
| --- | --- | --- |
| `superadmin@local.test` | Superadministrador | Acceso global de administración |
| `admin@local.test` | Administrador de torneo | Organiza los tres torneos demo |
| `referee@local.test` | Árbitro | Asignado a Local Demo Cup |
| `referee.winter@local.test` | Árbitro | Asignado a Northside Winter Series |
| `referee.community@local.test` | Árbitro | Asignado a Community Cup |
| `player@local.test` | Jugador | Perfil de Alex Striker en Local Demo Cup |

Frontend local: <http://localhost:3001/login>

El fixture se carga con `make docker-demo` en una base vacía. Para agregar solo los torneos y
jornadas adicionales a una base demo existente, usa `make docker-demo-expand`.
