# Trabajo con contexto reducido

## Al empezar

Leer docs/CONTINUIDAD.md y esta nota. Consultar docs/MAPA.md para localizar módulos. Generar el mapa con scripts/mapa-local.ps1 cuando cambie la estructura. No hace falta regenerarlo por cada edición.

## Por subtarea

1. Definir un objetivo verificable y localizar un símbolo con rg -n seguido del nombre y la ruta concreta.
2. Leer solo uno o dos rangos relevantes con Get-Content y Select-Object -Skip y -First. Evitar volcar archivos completos y búsquedas globales repetidas.
3. Editar un archivo o función a la vez. Ejecutar la prueba específica y ampliar a pruebas de integración cuando cambie un contrato compartido.
4. Mostrar el cambio y resultado de la prueba sin repetir código intacto. Si el archivo es enorme, usar límites de funciones o bloques numerados y anotar el siguiente bloque.
5. Antes de compactar o cambiar de hilo, actualizar docs/RELEVO.md en cinco líneas. Reanudar desde esa nota y los archivos indicados.

## Rutinas recurrentes

- Estado diario con git status --short y git log -3 --oneline.
- Localizar símbolos con rg -n sobre la carpeta pertinente.
- Revisar cambios con git diff -- ruta y pruebas del módulo afectado.
- Mantener en el mapa los comandos recurrentes verificados y sus resultados. Conservar decisiones y pendientes en el relevo.
- Trabajar en ciclos de tarea, relevo y compactación cuando corresponda. La ventana de contexto amplia no sustituye el control de las lecturas.

## Criterios

El mapa debe caber en unas decenas o pocos cientos de líneas. Cada relevo debe indicar qué cambió, qué se verificó, qué falta, archivo siguiente y decisión relevante. Registrar excepciones si una prueba global o una búsqueda más amplia es necesaria para resolver dependencias.
