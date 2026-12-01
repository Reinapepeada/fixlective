# Supabase Auth en Fixlective

El registro y el acceso usan correo y contraseña de Supabase Auth. React mantiene la sesión con el SDK de Supabase y envía el token de acceso a Express. Express verifica la firma del JWT y aplica los permisos en Prisma.

## Configuración

- En `backend/.env`, agregá `SUPABASE_URL` con la URL del mismo proyecto que usa PostgreSQL. Desde `backend/`, instalá las dependencias y ejecutá `npx prisma migrate deploy`, `npx prisma generate` y `npm run dev`.
- En `frontend/.env`, completá `VITE_SUPABASE_URL` y `VITE_SUPABASE_PUBLISHABLE_KEY`. `VITE_API_URL` permite apuntar a una API remota. Dejalo vacío para usar el proxy local de Vite.
- En **Authentication → URL Configuration** de Supabase, agregá `http://127.0.0.1:5173/login` como URL de redirección de desarrollo. Para producción, agregá la ruta `/login` del dominio público configurado para el frontend. [Redirecciones de Supabase](https://supabase.com/docs/guides/auth/redirect-urls)

## Permisos de la biblioteca

- `GET /api/health` sigue disponible sin sesión.
- Modelos y casos requieren una sesión válida. Las lecturas muestran el catálogo compartido.
- Cada alta asigna el autor desde el JWT verificado. Únicamente ese autor puede editar, archivar o eliminar su registro.
- Los registros existentes sin autor se conservan para consulta. El API responde `can_edit` para que la interfaz muestre las acciones permitidas.
- La migración activa RLS sin políticas directas en las dos tablas. La API de Express conserva el acceso vía Prisma y decide cada permiso. [Seguridad de la Data API](https://supabase.com/docs/guides/api/securing-your-api)

## Comprobación con dos cuentas

1. Entrá a `/casos` sin sesión. La aplicación abre `/login` y la API devuelve 401 si consultás un recurso sin token.
2. Iniciá sesión con la cuenta A. Creá un modelo y un caso, y comprobá que podés editarlos.
3. Iniciá sesión con la cuenta B. Confirmá que aparecen en la biblioteca y que las acciones de edición están reservadas a A. El intento de modificar esos registros por HTTP devuelve 404.
4. Cerrá sesión y comprobá que las rutas protegidas vuelven a pedir acceso.

La [colección de Postman de clase 13](../../postman/Fixlective-C13.postman_collection.json) permite repetir las comprobaciones. Configurá `baseUrl` y los tokens de las cuentas en las variables locales `tokenA` y `tokenB`.

## Verificación local

- La colección completó 29 solicitudes y 52 aserciones contra Express y Prisma con PostgreSQL aislado y dos usuarios sintéticos.
- Chrome comprobó el registro con confirmación, el acceso, la recarga con sesión, el regreso al filtro original y el cierre de sesión usando un proveedor de prueba.
- PostgreSQL conservó los tres modelos y tres casos de ejemplo. RLS impidió que un rol de prueba con permiso de lectura viera las dos tablas directamente.
