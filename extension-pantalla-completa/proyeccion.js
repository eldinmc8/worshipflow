// Corre en WorshipFlow antes de que cargue la página. Solo actúa en la ventana de proyección que abrió la consola.
if (/[?&]screen=publico(&|$)/.test(location.search) && window.opener) {
  chrome.runtime.sendMessage({ wf: "pantalla-completa" });
}
