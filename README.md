# Turbo Drift GP

Juego arcade de carreras de karts en 3D construido con **Angular 21**, **Three.js** (`angular-three`), **Tailwind CSS v4** y **Web Audio API**.

## Características

- **3 circuitos procedurales 3D** con iluminación, paleta y props propios de *Kenney Racing Kit*:
  - **Emerald Bay Circuit** (*Fácil*): trazado clásico equilibrado con curvas amplias y saltos.
  - **Sunset Canyon Speedway** (*Media*): atardecer en el cañón con chicana rápida, crestas y derrapes largos.
  - **Neon Midnight GP** (*Difícil*): circuito nocturno técnico en sentido contrario con triple rampa.
- **Récords persistentes (`localStorage`)**: guarda automáticamente el mejor tiempo de carrera, la mejor vuelta y la mejor posición por circuito, mostrándolos en el menú, el HUD y el podio final.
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
