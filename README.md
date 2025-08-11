# NeuroTouch V3 — Full App (PWA)
Incluye: Home con botones grandes, Permiso iOS, Temblor, Amplitud–Velocidad, Ritmo, Sway.
- Textos personalizados (V1) en title, H1, subtítulo y footer.
- Exportación CSV por sesión.
- PWA: manifest, service worker (on‑demand), íconos, beep.

## Publicación
1) Crea un repo nuevo (ej. `NeuroTouch-V3-Full`) y sube **todo este contenido** a la raíz.
2) En Settings → Pages → Deploy from a branch → `main` / `/ (root)` → Save.
3) Abre con `?v=v3` para forzar actualización.
4) Pestaña **Permiso** → “Otorgar permiso” y acepta. (Solo una vez)
5) (Opcional) Footer → “Habilitar modo offline” (si quieres uso sin conexión).

## Notas de uso
- Ritmo: BPM, detección de picos de movimiento vs beats → desfase medio, SD, % on‑beat (±80 ms).
- Sway: integra β (pitch) y γ (roll) → RMS, path length, área elíptica.
- Amplitud: rango, vel pico y CV con umbral de ciclo configurable.
- Temblor: potencia relativa 3–12 Hz y pico (Hz) mediante IIR simple + cruces por cero.

## Actualizar versión
- Cambia `CACHE` en `sw.js` (p. ej., `nt-v3-full-v2`) y publica.
