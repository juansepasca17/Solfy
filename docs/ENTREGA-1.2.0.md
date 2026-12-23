# Solfy y Vocalia 1.2.0 · edición local

En Windows abre **Solfy y Vocalia** desde el escritorio. Se mantiene la identidad de la edición conjunta y su perfil independiente. Solfy abre en Biblioteca. El APK de distribución usa el identificador habitual de Solfy y la firma de las versiones anteriores. La edición Android de prueba tiene otro perfil.

## Primera sesión

1. En **Vocalia → Rutinas** elige **Calentar**. Son nueve pasos en cinco minutos con hombros, espalda, cuello, mandíbula, lengua, aire, trino, tarareo y frase. Pausa, vuelve o salta cualquier paso. Al final confirma «Ya calenté».
2. Elige **Respiración** para empezar por el día sugerido o cambiar de día. Son 21 días de control y 9 de aplicación. Puedes abrir cualquiera de las 12 fichas sueltas. Marca cada día al acabar para conservar tu avance en el dispositivo.
3. **Técnica** combina cuatro bloques de dos minutos. **Pinocho** permite decir el verso, contar en grupos con palmas y probarlo sobre una nota. Los tiempos son ventanas de práctica con descansos. No necesitas sostener el aire ni el sonido todo ese tiempo. Para si algo molesta.
4. Abre **Tu turno** o un ejercicio vocal. La primera vez se ofrece calentar. «Ya calenté» evita nuevas preguntas durante la sesión. Tras 45 minutos sin iniciar otra actividad vocal, o al cambiar de día, se puede volver a preguntar. «Saltar por hoy» se recuerda en este dispositivo. El recordatorio se desactiva desde Ajustes.
5. En **Voces**, selecciona los segundos de inicio y fin y usa **Excluir instrumental → Aplicar** para quitar falsas notas de la práctica y de la evaluación futura. Puedes revisar el tramo desde el resultado. **Restaurar → Aplicar** revierte el cambio. Las exclusiones se guardan en este dispositivo, no modifican el audio ni los resultados anteriores. Para editar todas las notas restaura primero los tramos.

Las guías son de texto y temporizador. No usan el micrófono, no califican la respiración y no miden capacidad pulmonar. Se han adaptado los ejercicios al canto omitiendo retenciones forzadas, compresión manual y esfuerzo máximo. Las siete clases externas se abren solo al elegirlas. La aplicación no descarga los vídeos.

## Reproducción técnica

Para Windows usar app/electron-vocalia.cjs con el motor congelado y los modelos ya preparados. SOLFY_FROZEN_ENGINE permite indicar la carpeta del motor relativa a app. El instalador local carece de firma de Windows. Para Android se requieren las variables de firma locales, comprobar el certificado de salida antes de distribuir. No guardar contraseñas, modelos ni audios en Git.

Las pruebas de señal simulada comprueban el flujo. Quedan la latencia física y la comprobación de la técnica y el aprendizaje con personas. La extracción puede confundir instrumentos y voz. Las recomendaciones son opcionales.
