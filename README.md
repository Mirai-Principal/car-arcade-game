# Turbo Drift GP

Juego arcade de carreras de karts en 3D construido con **Angular 21**, **Three.js** (`angular-three`), **Tailwind CSS v4** y **Web Audio API**.

## Características

- **Circuito procedural 3D** (*Emerald Bay Circuit*) basado en spline `CatmullRomCurve3` con elevación, rampas, *boost pads* animados, pianos, guardarraíles y props 3D de *Kenney Racing Kit*.
- **Derrape estilo CTR (x3)**: salto (*hop*), carga de barra con zonas *Bien* y *Perfecto*, encadenamiento hasta `x3` y reserva acumulable de turbo.
- **Salida Turbo**: acelera durante la cuenta regresiva dentro de la zona verde (`55%–90%`) para salir con impulso (pasarse de `90%` provoca sobrerrevolución temporal).
- **Rampas y trucos aéreos**: pulsa salto en el aire tras una rampa para hacer un giro 360° y ganar turbo al aterrizar.
- **4 autos seleccionables** con estadísticas diferenciadas (velocidad punta, derrape y aceleración) frente a **5 rivales IA** con trazadas variadas y *rubber-banding* suave.
- **Audio procedural** con Web Audio API (motor dinámico, derrape, efectos de turbo, trucos, vueltas y colisiones).
- **Controles de teclado y Gamepad**.

## Controles

| Acción | Teclado | Gamepad |
| --- | --- | --- |
| Acelerar | `W` / `↑` | `R2` / `A` |
| Frenar / Reversa | `S` / `↓` | `L2` / `B` |
| Girar | `A` / `D` o `←` / `→` | Stick izquierdo / D-pad |
| Salto / Derrape / Truco | `Espacio` | `R1` |
| Turbo CTR (timing) | `Shift` | `L1` / `X` |
| Reubicar en pista | `R` | — |
| Pausa | `P` / `Esc` | `Start` |

## Desarrollo

```bash
npm install
npm start       # Servidor de desarrollo en http://localhost:4200
npm test        # Pruebas unitarias con Vitest
npm run build   # Compilación de producción en dist/
```
