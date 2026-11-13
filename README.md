# Configuración de abogados

Nivel, activo, tarifa propia por moneda, enlace con su usuario de Books y si puede ser responsable
de facturación, cobranza o general, para cada abogado en Aptus (ReportesSandbox). Mismo stack y
diseño que las capturas (React + Vite + TypeScript, Tailwind CSS v4, shadcn/ui `new-york`), tema
**Esmeralda** (proyecto Configuración). **No escribe en Books ni crea usuarios de Books.**

## Qué hace

- **Lista:** abogados activos (con "Mostrar inactivos"), búsqueda por nombre o nivel, tarifa base
  por moneda y de dónde sale, enlace con Books y avisos de tarifa faltante.
- **Responsable:** No responsable / Facturación / Cobranza / General (ambos), se guarda al pulsar.
  Solo los marcados se pueden asignar en Configuración del proyecto.
- **Editar:** nivel, activo (pide confirmación al desactivar), tarifa propia MXN/USD/EUR (vacía = la
  de su nivel), usuario de Books (enlazar, desenlazar, traer foto, nombre y correo). Solo manda lo
  que cambió.

## Backend (función `aptus_settings_services`)

`GET abogados`, `tipos-abogado`, `usuarios-books`; `PATCH abogados/:id`;
`POST abogados/:id/sincronizar-books`. Base: `VITE_API_BASE_URL` o la URL de respaldo en
`src/lib/api.ts`. En desarrollo, `/api` por el proxy de Vite.

## Comandos

```bash
npm install
npm run dev
npm test
npm run build   # salida: dist
```
