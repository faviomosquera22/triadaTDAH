# Tríada 7-min (Prototipo v0.3 — resultados explicados)
Este prototipo está pensado para personas sin conocimiento técnico: instrucciones cortas, práctica rápida y pasos claros.

## Cómo correrlo
1) Descarga y descomprime.
2) Abre `index.html` en Chrome/Edge/Safari.
   - Si el acelerómetro no funciona al abrir como archivo, usa un servidor local:
     - Python: `python -m http.server 8000` y luego abre `http://localhost:8000/`

## Qué incluye
- Pantalla de inicio (edad, sueño, cafeína, estrés + consentimiento)
- Instrucciones simples + práctica (12 s)
- Paso 1: “Reacción y freno” (1 min)
- Paso 2: “Reloj interno” (2 min)
- Sensores: DeviceMotionEvent si el navegador lo permite
- Exportación: JSON con datos crudos + métricas

## Nota ética
No es diagnóstico. Es una prueba orientativa para investigación/tamizaje.


### Novedad v0.3
- Pantalla de resultados con explicación: por qué salió ese resultado, qué puede influir hoy, y qué se recomienda.
