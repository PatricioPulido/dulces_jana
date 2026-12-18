# Panel de administración (Supabase)

El panel vive en `/admin` (dulcesjana.cl/admin). Permite cambiar productos, fotos,
fotos de portada, categorías y días de anticipación sin tocar código.

## Cómo quedan bien las fotos
- Al subir, la foto se achica en el navegador a 1600 px por lado y se guarda en WebP
  (o JPEG en navegadores que no generan WebP). Una foto de 8 MB del celular queda en ~200 KB.
- El sitio muestra todas las fotos en marcos fijos (4:5 en el catálogo, 1:1 en el pedido,
  3:4 en la portada) con `object-fit: cover`, así que cualquier tamaño u orientación calza.
- En el panel se toca la foto para elegir el "centro de interés" (`foco`), que el sitio usa
  como `object-position` para que el recorte nunca corte lo importante.
- Si la foto es muy chica (< 700 px) el panel avisa que puede verse borrosa.

## Puesta en marcha
1. Ejecutar `schema.sql` y luego `seed.sql` en el proyecto de Supabase.
2. Crear la usuaria en Supabase → Authentication → Users → Add user (con "Auto confirm").
3. Autorizarla: `insert into public.dulces_admins (email) values ('correo@ejemplo.cl');`
4. Completar `assets/config.js` con la URL del proyecto y la llave publishable.

Si Supabase no está configurado o falla, el sitio sigue usando `assets/data/products.json`.
