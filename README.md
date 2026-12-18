# Dulces Jana · dulcesjana.cl

Sitio estático (HTML, CSS y JavaScript sin dependencias).

- `index.html`: página principal.
- `assets/styles.css`: estilos (paleta rosa, chocolate y crema tomada del logo).
- `assets/main.js`: catálogo con filtros, pedido (se guarda en el navegador) y envío del pedido armado por WhatsApp.
- `assets/data/products.json`: **catálogo**. Para agregar o cambiar un producto, edita este archivo (nombre, categoría, descripción, foto, etiqueta y precio opcional).
- `assets/img/web/`: fotos optimizadas en WebP.

## Probar en local

```bash
python3 -m http.server 8000
# abrir http://localhost:8000
```

(El catálogo se carga con `fetch`, así que no funciona abriendo el archivo directo con doble clic.)

## Próximos pasos

- Panel autoadministrable: mover `products.json` a una tabla en Supabase con los mismos campos y cambiar `loadCatalog()` en `assets/main.js`.
- Chat con IA: agregar una función serverless (por ejemplo `api/chat.js` en Vercel) que responda con el catálogo como contexto.
