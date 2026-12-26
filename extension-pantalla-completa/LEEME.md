# Extensión de WorshipFlow: proyección en pantalla completa

Con esta extensión, un solo clic en "Proyectar este culto" abre la proyección en el proyector **ya en pantalla completa**.
Chrome no le permite eso a una página web (pide otro clic); a una extensión sí. Además, la proyección ya no se sale de
pantalla completa cuando en la consola se elige un archivo.

Solo hace eso: no lee ni guarda nada, y no toca las demás ventanas. Se instala una vez, en la computadora que proyecta.

## Probarla en una computadora

1. Descomprime la carpeta en un lugar fijo (por ejemplo, Documentos). Si la borras, la extensión deja de funcionar.
2. En Chrome abre `chrome://extensions` (en Edge, `edge://extensions`).
3. Enciende **Modo de desarrollador** y déjalo encendido.
4. Toca **Cargar extensión sin empaquetar** (en otros equipos dice "Cargar descomprimida" o "Carga desempaquetada") y elige
   esta carpeta.
5. Abre WorshipFlow, conecta el proyector en modo "Extender" y dale "Proyectar este culto".

Para quitarla: en esa misma página, **Quitar**.

## Para todas las iglesias

Se publica en Chrome Web Store y cada iglesia solo toca "Agregar a Chrome". También sirve en Edge.

## Cómo funciona

- `proyeccion.js` corre en app.worshipflowapp.com y, si la página es la proyección que abrió la consola, avisa.
- `fondo.js` pone esa ventana (de tipo "popup") en pantalla completa.

La app no necesita saber si la extensión está: lo nota porque la ventana ya entró completa (`ventanaCompleta` en
`src/lib/pantallaCompleta.js`) y entonces no pide otro clic.
