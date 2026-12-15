# DIPFx

Aplicación para la toma de medidas de ajuste de gafas.

## Medidas objetivo

| Medida | Descripción | Unidad |
|---|---|---|
| **DIP** (distancia interpupilar) | Distancia entre los centros pupilares, total y monocular (OD/OI) | mm |
| **Altura pupilar** | Distancia vertical desde el centro pupilar hasta el borde inferior del aro, por ojo | mm |
| **Ángulo pantoscópico (panto)** | Inclinación de la montura respecto al plano vertical | ° |
| **Ángulo de envolvente (wrap / facial)** | Curvatura horizontal de la montura respecto al plano frontal | ° |
| **Distancia de vértice posterior (DVP / BVD)** | Distancia entre la cara posterior de la lente y el vértice corneal | mm |

## Probar la webapp

La cámara solo funciona con **https** o en **localhost**:

- **En línea (GitHub Pages)**: `https://marcos86go.github.io/DipFx/`, publicada desde la rama `main` del repositorio de GitHub (*Settings → Pages → Deploy from a branch → `main` → `/ (root)`*).
- **Repositorio**: el código está en Bitbucket (`bitbucket.org/iot_development_es/iot-dipfx`), pero la app se sigue publicando desde GitHub Pages. **Cada cambio en `main` se sube a los dos**:
  ```bash
  git push origin main    # Bitbucket (código y pruebas con Bitbucket Pipelines)
  git push github main    # GitHub (publica la app en GitHub Pages)
  ```
  Las pruebas unitarias se ejecutan en los dos: `bitbucket-pipelines.yml` y `.github/workflows/tests.yml`.
- **En local**: `npm run serve` y abrir http://localhost:8000.

---

## Medidor de DIP, alturas y montura

App web (un único `index.html`) que usa la webcam para medir:

- la **DIP de lejos** binocular y monocular, con corrección de la convergencia;
- las **alturas pupilares**;
- las **dimensiones boxing** de la montura (A, B, DBL, ED, descentramientos y diámetro mínimo de lente);
- el **tipo de montaje, el bisel y si hay plaquetas** (clasificación orientativa).

La captura es guiada: solo se dispara cuando la cabeza está recta y los ojos a la altura de la cámara.

### Uso rápido

```bash
npm run serve          # http://localhost:8000  (la cámara exige https o localhost)
```

0. La primera vez, **calibra la pantalla** con una regla (se guarda en el navegador; se puede repetir en Ajustes → Pantalla).
1. Pulsa **«+ Nueva medida»** y elige o crea la persona. El asistente te lleva paso a paso: montura → foto → revisar y guardar. Cada medida queda en la ficha de la persona (sección **Personas**), con su histórico. Los datos se guardan solo en este navegador: haz copias en Ajustes → Datos.
   - **Ajustes → Tipo de lente**: *no personalizada* (solo DIP y alturas, con la foto frontal) o *personalizada*, eligiendo qué se mide: ángulo pantoscópico, galbe y distancia al vértice. El galbe se toma de la base de datos de monturas si está; si no, se mide con una plantilla. El panto y el vértice, con una foto de perfil. También se puede cambiar en el primer paso de cada medida.
   - **Monturas**: base de datos de monturas con su caja (A, DBL, B, ED), ancho exterior, galbe, montaje, material… Se crean a mano o se importan en CSV. En el método montura, elegir la montura de la base de datos evita medirla sobre la pantalla.
   - La interfaz está en español e inglés (Ajustes → Idioma).
   - Al abrir una medida guardada, la barra de arriba permite **editarla** (marcadores y parámetros), **exportarla** en JSON u OMA (DCS) y **enviarla al laboratorio** (carpeta vigilada del LMS o pasarela HTTP; Ajustes → Envío al laboratorio).
   - Si algo falla, descarga el **registro de actividad** (Ajustes → Registro de actividad) y compártelo. No incluye nombres ni fotos.
2. El método se elige en Ajustes:
   - **Montura** (por defecto): elige la montura en la base de datos o mídela sobre la plantilla de la pantalla, y haz una foto con las gafas puestas. No necesita tarjeta.
   - **Tarjeta**: una foto con gafas y una tarjeta estándar apoyada sobre la montura. La referencia más limpia en la imagen.
   - **Iris**: una foto sin gafas y otra con gafas. Después introduce la graduación y, si lo conoces, tu blanco‑blanco.
3. Desactiva el encuadre automático de la cámara (Center Stage, Windows Studio Effects).
4. Sigue las indicaciones de voz y de pantalla, y mira al objetivo de la cámara.
5. Revisa y ajusta los marcadores con la lupa, y guarda.

### Desarrollo

```bash
pip install numpy pillow playwright && playwright install chromium   # para fixtures y e2e
npm run fixtures && npm test && npm run test:e2e
```

Lee [`CLAUDE.md`](CLAUDE.md) para la arquitectura y los convenios, [`docs/MODELO.md`](docs/MODELO.md) para las fórmulas y [`docs/HANDOFF.md`](docs/HANDOFF.md) para el historial de decisiones.

> Aviso: herramienta experimental, aún no validada con cámaras ni caras reales. No sustituye a una medición profesional.
