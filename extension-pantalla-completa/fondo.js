// Pone en pantalla completa la ventana que lo pidió. Una página no puede hacerlo sola (Chrome exige otro clic); una
// extensión sí. No lee ni guarda nada, y no toca las ventanas normales del navegador: solo la de proyección (popup).
chrome.runtime.onMessage.addListener((mensaje, de) => {
  if (mensaje?.wf !== "pantalla-completa" || de.frameId !== 0 || !de.tab) return;
  chrome.windows.get(de.tab.windowId)
    .then((v) => (v.type === "popup" && v.state !== "fullscreen" ? chrome.windows.update(v.id, { state: "fullscreen" }) : null))
    .catch(() => {}); // la cerraron mientras tanto
});
