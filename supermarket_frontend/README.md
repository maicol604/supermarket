# Comparador de Supermercados

Frontend minimalista para comparar productos entre dos supermercados (Mercadona y Consum) usando una API local.

## Características

- **Búsqueda en tiempo real**: Busca productos por nombre.
- **Comparación lado a lado**: Resultados separados por supermercado.
- **Lista de compras**: Añade productos con checkbox, gestiona cantidades, activa/desactiva items y elimina.
- **Totales por supermercado**: Suma automática separada por tienda, respetando solo los items activos.
- **Persistencia**: La lista de compras se guarda en `localStorage`.
- **Diseño responsive**: Funciona en móvil y escritorio (Tailwind CSS).

## Estructura

- `index.html` — Estructura y layout
- `styles.css` — Estilos adicionales y animaciones
- `app.js` — Lógica completa (API, estado, renderizado, eventos)

## Requisitos

- Tener corriendo la API en `http://0.0.0.0:8000`
- Navegador moderno

## Uso

Simplemente abre `index.html` directamente en tu navegador o sírvelo con cualquier servidor estático (VS Code Live Server, `npx serve`, `python -m http.server`, etc.).

El frontend consume la API directamente desde el navegador:

```
GET http://0.0.0.0:8000/api/products?q={texto}&limit={n}
```

## API utilizada

Respuesta esperada:

```json
{
  "data": [
    {
      "id": 123,
      "supermarket_id": 1,
      "supermarket_name": "Mercadona",
      "name": "nombre normalizado",
      "raw_name": "Nombre Bonito",
      "price": 1.99,
      "unit_amount": 1,
      "unit": "kg",
      "price_per_unit": 1.99,
      "category": "Carnes",
      "url": "https://...",
      "scraped_at": "..."
    }
  ],
  "total": 385
}
```

## Notas

- Los productos duplicados (mismo nombre dentro del mismo supermercado) se deduplican automáticamente en la UI.
- Si ves errores de red, verifica que la API esté corriendo en `http://0.0.0.0:8000` y que permita peticiones CORS desde tu origen.
