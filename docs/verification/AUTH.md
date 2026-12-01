# Supabase Auth en Fixlective

El registro y el acceso usan correo y contraseña de Supabase Auth. React mantiene la sesión con el SDK de Supabase y envía el token de acceso a Express. Express verifica la firma del JWT y aplica los permisos en Prisma.

## Configuración

- En `backend/.env`, agregá `SUPABASE_URL` con la URL del mismo proyecto que usa PostgreSQL. Desde `backend/`, instalá las dependencias y ejecutá `npx prisma migrate deploy`, `npx prisma generate` y `npm run dev`.
- En `frontend/.env`, completá `VITE_SUPABASE_URL` y `VITE_SUPABASE_PUBLISHABLE_KEY`. `VITE_API_URL` permite apuntar a una API remota. Dejalo vacío para usar el proxy local de Vite.
- En **Authentication → URL Configuration** de Supabase, agregá `http://127.0.0.1:5173/login` como URL de redirección de desarrollo. Para producción, agregá la ruta `/login` del dominio público configurado para el frontend. [Redirecciones de Supabase](https://supabase.com/docs/guides/auth/redirect-urls)

## Permisos de la biblioteca

- `GET /api/health` sigue disponible sin sesión.
- La biblioteca pública muestra solo las fichas revisadas. El catálogo completo y las acciones de escritura requieren sesión.
- Cada alta asigna el autor desde el JWT verificado. Únicamente ese autor puede editar, archivar o eliminar su registro.
- Los registros existentes sin autor se conservan para consulta. El API responde `can_edit` para que la interfaz muestre las acciones permitidas.
- Las tablas de modelos, casos y respuestas tienen RLS habilitado y carecen de políticas de acceso directo. La API de Express conserva el acceso vía Prisma y decide cada permiso. [Seguridad de la Data API](https://supabase.com/docs/guides/api/securing-your-api)

## Revisión y publicación

Configurá `FIXLECTIVE_REVIEWER_IDS` en el backend con los UUID de Auth de los revisores autorizados, separados por coma. Con la variable vacía, la publicación no está habilitada para ninguna cuenta.

Un revisor puede publicar desde la ficha si el caso está activo, resuelto e incluye diagnóstico, solución, al menos una prueba con resultado y comprobación final. Confirmá que la ficha contiene información técnica que se puede compartir. La edición o el archivo retiran la ficha pública y requieren otra revisión antes de volver a publicarla. Las respuestas se registran por cuenta y versión de la ficha.

## Comprobación con dos cuentas

1. Entrá a `/casos` sin sesión para ver la biblioteca revisada. Al abrir `/casos/nuevo`, la aplicación pide iniciar sesión. La API devuelve 401 al consultar el catálogo completo sin token.
2. Iniciá sesión con la cuenta A. Creá un modelo y un caso, y comprobá que podés editarlos.
3. Iniciá sesión con la cuenta B. Confirmá que aparecen en la biblioteca y que las acciones de edición están reservadas a A. El intento de modificar esos registros por HTTP devuelve 404.
4. Cerrá sesión y comprobá que las rutas protegidas vuelven a pedir acceso.

La [colección de Postman de clase 13](../../postman/Fixlective-C13.postman_collection.json) permite repetir las comprobaciones. Configurá `baseUrl` y los tokens de las cuentas en las variables locales `tokenA` y `tokenB`.

## Verificación local

- La colección completó 29 solicitudes y 52 aserciones contra Express y Prisma con PostgreSQL aislado y dos usuarios sintéticos.
- Chrome comprobó el registro con confirmación, el acceso, la recarga con sesión, el regreso al filtro original y el cierre de sesión usando un proveedor de prueba.
- PostgreSQL conservó los tres modelos y tres casos de ejemplo. RLS impidió que un rol de prueba con permiso de lectura viera las dos tablas directamente.
