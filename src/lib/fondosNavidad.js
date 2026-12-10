// Fondos en movimiento de Navidad (Eldin, 2026-12-10): mosaico de íconos, vitral de tres arcos y
// pesebre al amanecer. Diseños propios de WorshipFlow dibujados con código (inspirados en estilos
// de pantallas de iglesia, sin copiar ninguna imagen). Cada uno deja más oscura la franja del centro,
// donde va la letra, para que se lea bien en un proyector.
// Firma igual que los demás fondos de LetrasAnimadas.jsx: (ctx, W, H, t, e). `e` guarda el estado.

const TAU = Math.PI * 2;
const hash = (n) => { const x = Math.sin(n * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };

function brillo(ctx, x, y, r, color, a) {
  const g = ctx.createRadialGradient(x, y, 0, x, y, r);
  g.addColorStop(0, `rgba(${color},${a})`); g.addColorStop(1, `rgba(${color},0)`);
  ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill();
}

// Franja más oscura donde va la letra (centro de la pantalla).
export function franjaLetra(ctx, W, H, color, fuerza) {
  const g = ctx.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, `rgba(${color},${fuerza * .25})`);
  g.addColorStop(.28, `rgba(${color},${fuerza})`);
  g.addColorStop(.72, `rgba(${color},${fuerza})`);
  g.addColorStop(1, `rgba(${color},${fuerza * .25})`);
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
}

// ---------- Íconos del mosaico (dibujados en un cuadro de -1 a 1) ----------
function estrella(ctx, puntas, rExt, rInt) {
  ctx.beginPath();
  for (let k = 0; k < puntas * 2; k++) {
    const r = k % 2 ? rInt : rExt, a = (k / (puntas * 2)) * TAU - Math.PI / 2;
    ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
  }
  ctx.closePath(); ctx.fill();
}
const ICONOS = {
  estrella4(ctx) { estrella(ctx, 4, .85, .22); },
  estrella8(ctx) { estrella(ctx, 8, .8, .45); },
  copo(ctx, c) {
    ctx.strokeStyle = c; ctx.lineWidth = .09; ctx.lineCap = "round";
    for (let k = 0; k < 6; k++) {
      ctx.save(); ctx.rotate((k / 6) * TAU);
      ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(0, -.8);
      ctx.moveTo(0, -.45); ctx.lineTo(-.2, -.62); ctx.moveTo(0, -.45); ctx.lineTo(.2, -.62);
      ctx.moveTo(0, -.25); ctx.lineTo(-.14, -.36); ctx.moveTo(0, -.25); ctx.lineTo(.14, -.36);
      ctx.stroke(); ctx.restore();
    }
  },
  vela(ctx, c, acento, t, f) {
    ctx.fillRect(-.2, -.25, .4, .95);
    ctx.fillRect(-.42, .66, .84, .1);
    const tiembla = 1 + .08 * Math.sin(t / 180 + f);
    ctx.save(); ctx.fillStyle = acento; ctx.beginPath();
    ctx.ellipse(0, -.52, .14, .26 * tiembla, 0, 0, TAU); ctx.fill(); ctx.restore();
  },
  regalo(ctx, c, acento) {
    ctx.fillRect(-.62, -.2, 1.24, .88);
    ctx.fillRect(-.72, -.42, 1.44, .26);
    ctx.save(); ctx.fillStyle = acento;
    ctx.fillRect(-.09, -.42, .18, 1.1);
    ctx.beginPath(); ctx.ellipse(-.24, -.58, .22, .13, -.5, 0, TAU); ctx.ellipse(.24, -.58, .22, .13, .5, 0, TAU); ctx.fill();
    ctx.restore();
  },
  corona(ctx, c, acento) {
    ctx.beginPath(); ctx.moveTo(-.75, .45); ctx.lineTo(-.75, -.35); ctx.lineTo(-.38, .02); ctx.lineTo(0, -.6);
    ctx.lineTo(.38, .02); ctx.lineTo(.75, -.35); ctx.lineTo(.75, .45); ctx.closePath(); ctx.fill();
    ctx.fillRect(-.75, .52, 1.5, .16);
    ctx.save(); ctx.fillStyle = acento;
    for (const x of [-.75, 0, .75]) { ctx.beginPath(); ctx.arc(x, x === 0 ? -.66 : -.42, .1, 0, TAU); ctx.fill(); }
    ctx.restore();
  },
  arbol(ctx, c, acento) {
    for (const [y, w] of [[-.75, .4], [-.4, .58], [-.02, .76]]) {
      ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(w, y + .55); ctx.lineTo(-w, y + .55); ctx.closePath(); ctx.fill();
    }
    ctx.fillRect(-.1, .53, .2, .25);
    ctx.save(); ctx.fillStyle = acento; ctx.translate(0, -.82); estrella(ctx, 5, .16, .07); ctx.restore();
  },
  adorno(ctx, c, acento) {
    ctx.beginPath(); ctx.arc(0, .12, .62, 0, TAU); ctx.fill();
    ctx.fillRect(-.14, -.64, .28, .18);
    ctx.save(); ctx.strokeStyle = acento; ctx.lineWidth = .09; ctx.beginPath();
    for (let k = 0; k <= 8; k++) ctx.lineTo(-.6 + k * .15, .12 + (k % 2 ? -.1 : .1));
    ctx.stroke(); ctx.restore();
  },
  corazon(ctx) {
    ctx.beginPath(); ctx.moveTo(0, .7);
    ctx.bezierCurveTo(-.95, .05, -.6, -.75, 0, -.3);
    ctx.bezierCurveTo(.6, -.75, .95, .05, 0, .7); ctx.fill();
  },
  campana(ctx, c, acento) {
    ctx.beginPath(); ctx.moveTo(-.62, .45);
    ctx.quadraticCurveTo(-.5, .3, -.46, -.1); ctx.quadraticCurveTo(-.4, -.62, 0, -.64);
    ctx.quadraticCurveTo(.4, -.62, .46, -.1); ctx.quadraticCurveTo(.5, .3, .62, .45); ctx.closePath(); ctx.fill();
    ctx.save(); ctx.fillStyle = acento; ctx.beginPath(); ctx.arc(0, .58, .13, 0, TAU); ctx.fill(); ctx.restore();
  },
  rama(ctx, c) {
    ctx.strokeStyle = c; ctx.lineWidth = .07; ctx.lineCap = "round";
    ctx.beginPath(); ctx.moveTo(-.6, .7); ctx.quadraticCurveTo(0, .1, .55, -.75); ctx.stroke();
    for (let k = 0; k < 5; k++) {
      const u = .15 + k * .17, x = -.6 + u * 1.15, y = .7 - u * 1.45;
      for (const s of [-1, 1]) {
        ctx.save(); ctx.translate(x, y); ctx.rotate(s * .9 + .6);
        ctx.beginPath(); ctx.ellipse(0, -.16, .07, .16, 0, 0, TAU); ctx.fill(); ctx.restore();
      }
    }
  },
  paloma(ctx) {
    ctx.beginPath();
    ctx.ellipse(0, .1, .5, .24, -.15, 0, TAU); ctx.fill();
    ctx.beginPath(); ctx.arc(.48, -.12, .16, 0, TAU); ctx.fill();
    ctx.beginPath(); ctx.moveTo(.62, -.14); ctx.lineTo(.82, -.08); ctx.lineTo(.62, -.04); ctx.fill();
    ctx.beginPath(); ctx.moveTo(-.1, 0); ctx.quadraticCurveTo(-.2, -.7, .25, -.75); ctx.quadraticCurveTo(.05, -.35, .25, 0); ctx.closePath(); ctx.fill();
    ctx.beginPath(); ctx.moveTo(-.4, .1); ctx.lineTo(-.88, -.08); ctx.lineTo(-.8, .3); ctx.closePath(); ctx.fill();
  },
};
const LISTA_ICONOS = Object.keys(ICONOS);
// Cuadros sin ícono, con patrón, para que el mosaico respire.
function patron(ctx, tipo, s, c) {
  ctx.save(); ctx.beginPath(); ctx.rect(-s, -s, 2 * s, 2 * s); ctx.clip();
  ctx.fillStyle = c; ctx.strokeStyle = c;
  if (tipo === 0) { // rayas diagonales
    ctx.lineWidth = s * .22;
    for (let k = -4; k <= 4; k++) { ctx.beginPath(); ctx.moveTo(k * s * .5 - s, s); ctx.lineTo(k * s * .5 + s, -s); ctx.stroke(); }
  } else if (tipo === 1) { // cuadritos
    const n = 4, q = (2 * s) / n;
    for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) if ((i + j) % 2) ctx.fillRect(-s + i * q, -s + j * q, q, q);
  } else { // escamas
    ctx.lineWidth = s * .09; const q = s / 2;
    for (let j = -2; j <= 2; j++) for (let i = -3; i <= 3; i++) {
      ctx.beginPath(); ctx.arc(i * q + (j % 2 ? q / 2 : 0), j * q * .8, q * .45, Math.PI, 0); ctx.stroke();
    }
  }
  ctx.restore();
}

// Paletas: [fondos de cuadro..., tinta clara, tinta oscura, acento]
const PALETA_VERDE = { fondos: ["#0A3426", "#115A41", "#1C8C66", "#2FB989", "#EAF6F0"], clara: "#EAF6F0", oscura: "#0A3426", acento: "#7FF0C4", velo: "3,20,14" };

function mosaico(ctx, W, H, t, e, pal) {
  const filas = 4, lado = H / filas, cols = Math.ceil(W / lado) + 1;
  const desp = ((t / 90000) % 1) * lado; // corre muy despacio hacia la izquierda
  const ciclo = 5200;
  for (let j = 0; j < filas; j++) {
    for (let i = -1; i < cols; i++) {
      const col = i + Math.floor((t / 90000)), semilla = col * 31 + j * 7;
      const x = i * lado - desp, y = j * lado;
      // Cada cuadro cambia de ícono a su tiempo, con un fundido.
      const fase = t / ciclo + hash(semilla) * 7, vuelta = Math.floor(fase), u = fase - vuelta;
      const h = hash(semilla * 3 + vuelta * 17);
      const fondo = pal.fondos[Math.floor(hash(semilla + 5) * pal.fondos.length)];
      ctx.fillStyle = fondo; ctx.fillRect(x, y, lado + 1, lado + 1);
      const claro = fondo === pal.clara;
      const tinta = claro ? pal.oscura : hash(semilla + 9) < .55 ? pal.clara : pal.acento;
      const alfa = u < .1 ? u / .1 : u > .92 ? (1 - u) / .08 : 1;
      ctx.save(); ctx.translate(x + lado / 2, y + lado / 2); ctx.globalAlpha = alfa;
      if (h < .2) patron(ctx, Math.floor(h * 15), lado / 2, claro ? pal.fondos[2] : "rgba(255,255,255,.18)");
      else {
        const s = lado * .3; ctx.scale(s, s); ctx.fillStyle = tinta;
        const nombre = LISTA_ICONOS[Math.floor(hash(semilla * 5 + vuelta * 13) * LISTA_ICONOS.length)];
        ICONOS[nombre](ctx, tinta, claro ? pal.fondos[2] : pal.acento === tinta ? pal.clara : pal.acento, t, semilla);
      }
      ctx.restore();
    }
  }
  franjaLetra(ctx, W, H, pal.velo, .52 + (e.pulso || 0) * .05);
}

// ---------- Vitral de tres arcos ----------
const CREMA = [246, 234, 212];
const VIDRIOS = ["214,51,108", "240,138,36", "43,179,163", "58,31,79", "242,193,78", "232,112,143", "120,60,170"];
function arco(ctx, x, y, w, h) {
  const r = w / 2;
  ctx.beginPath(); ctx.moveTo(x, y + h); ctx.lineTo(x, y + r); ctx.arc(x + r, y + r, r, Math.PI, 0); ctx.lineTo(x + w, y + h); ctx.closePath();
}
function ventanas(W, H) {
  const wc = W * .2, wl = W * .16, gap = W * .06;
  const hc = H * .78, hl = H * .66, base = H * .9;
  const xc = W / 2 - wc / 2;
  return [
    { x: xc - gap - wl, y: base - hl, w: wl, h: hl },
    { x: xc, y: base - hc, w: wc, h: hc, cruz: true },
    { x: xc + wc + gap, y: base - hl, w: wl, h: hl },
  ];
}
// Dibuja el vidrio una sola vez por tamaño (es lo pesado) y lo guarda.
function vidrioEnCache(e, W, H) {
  if (e.vitralCv && e.vitralCv.width === W && e.vitralCv.height === H) return e.vitralCv;
  const esc = Math.min(1, 1920 / W), w = Math.max(1, Math.round(W * esc)), h = Math.max(1, Math.round(H * esc));
  const chico = document.createElement("canvas"); chico.width = w; chico.height = h;
  const g = chico.getContext("2d"), img = g.createImageData(w, h), d = img.data;
  const vs = ventanas(w, h);
  vs.forEach((v, n) => {
    const semillas = [];
    const cant = v.cruz ? 46 : 34;
    for (let k = 0; k < cant; k++) semillas.push([v.x + hash(n * 100 + k) * v.w, v.y + hash(n * 100 + k + 50) * v.h]);
    const brazo = v.w * .12, cx = v.x + v.w / 2, cy = v.y + v.h * .42;
    const enCruz = (x, y) => v.cruz && ((Math.abs(x - cx) < brazo && y > v.y + v.h * .14 && y < v.y + v.h * .86) || (Math.abs(y - cy) < brazo && Math.abs(x - cx) < v.w * .34));
    const colores = semillas.map(([x, y], k) => (enCruz(x, y) ? "246,234,212" : VIDRIOS[Math.floor(hash(n * 31 + k * 7) * VIDRIOS.length)]).split(",").map(Number));
    const r = v.w / 2, borde = Math.max(1.2, w / 420);
    for (let y = Math.floor(v.y); y < v.y + v.h; y++) {
      for (let x = Math.floor(v.x); x < v.x + v.w; x++) {
        if (y < v.y + r && Math.hypot(x - (v.x + r), y - (v.y + r)) > r) continue;
        let a = Infinity, b = Infinity, ia = 0;
        for (let k = 0; k < semillas.length; k++) {
          const dx = x - semillas[k][0], dy = y - semillas[k][1], dd = dx * dx + dy * dy;
          if (dd < a) { b = a; a = dd; ia = k; } else if (dd < b) b = dd;
        }
        const p = (y * w + x) * 4;
        const c = enCruz(x, y) ? CREMA : colores[ia], sombra = .82 + .18 * hash(ia + n * 9);
        // Plomo entre vidrios, con el borde suavizado.
        const m = Math.min(1, Math.max(0, (Math.sqrt(b) - Math.sqrt(a) - borde) / 1.2));
        d[p] = 20 + (c[0] * sombra - 20) * m; d[p + 1] = 10 + (c[1] * sombra - 10) * m; d[p + 2] = 18 + (c[2] * sombra - 18) * m; d[p + 3] = 255;
      }
    }
  });
  g.putImageData(img, 0, 0);
  const grande = document.createElement("canvas"); grande.width = W; grande.height = H;
  const gg = grande.getContext("2d"); gg.imageSmoothingEnabled = true; gg.drawImage(chico, 0, 0, W, H);
  // Marco oscuro de cada ventana.
  gg.strokeStyle = "#140A12"; gg.lineWidth = Math.max(3, W / 180);
  for (const v of ventanas(W, H)) {
    arco(gg, v.x, v.y, v.w, v.h); gg.stroke();
    if (v.cruz) { // contorno de la cruz, como plomo
      const brazo = v.w * .12, cx = v.x + v.w / 2, cy = v.y + v.h * .42;
      gg.lineWidth = Math.max(2, W / 320);
      gg.strokeRect(cx - brazo, v.y + v.h * .14, brazo * 2, v.h * .72);
      gg.strokeRect(cx - v.w * .34, cy - brazo, v.w * .68, brazo * 2);
      gg.fillStyle = `rgb(${CREMA.join(",")})`;
      gg.fillRect(cx - brazo + gg.lineWidth / 2, cy - brazo + gg.lineWidth / 2, brazo * 2 - gg.lineWidth, brazo * 2 - gg.lineWidth);
    }
  }
  e.vitralCv = grande;
  return grande;
}
function vitralarcos(ctx, W, H, t, e) {
  const g0 = ctx.createLinearGradient(0, 0, 0, H);
  g0.addColorStop(0, "#1A0E1C"); g0.addColorStop(1, "#0C060D");
  ctx.fillStyle = g0; ctx.fillRect(0, 0, W, H);
  const vs = ventanas(W, H);
  const respira = .8 + .2 * Math.sin(t / 2600);
  // Halo detrás de cada ventana.
  for (const v of vs) brillo(ctx, v.x + v.w / 2, v.y + v.h * .45, v.w * 1.1, "214,80,140", .22 * respira);
  ctx.save(); ctx.globalAlpha = .72 + .2 * respira; ctx.drawImage(vidrioEnCache(e, W, H), 0, 0); ctx.restore();
  // Luz que pasa despacio por los vidrios, solo dentro de las ventanas.
  ctx.save();
  ctx.beginPath(); for (const v of vs) { const r = v.w / 2; ctx.moveTo(v.x, v.y + v.h); ctx.lineTo(v.x, v.y + r); ctx.arc(v.x + r, v.y + r, r, Math.PI, 0); ctx.lineTo(v.x + v.w, v.y + v.h); ctx.closePath(); }
  ctx.clip(); ctx.globalCompositeOperation = "lighter";
  const lx = (.5 + .45 * Math.sin(t / 9000)) * W;
  brillo(ctx, lx, H * .35, W * .22, "255,235,200", .22);
  brillo(ctx, W / 2, H * .45, W * .12, "255,240,210", .12 + .08 * respira);
  ctx.restore();
  franjaLetra(ctx, W, H, "12,6,12", .45 + (e.pulso || 0) * .05);
}

// ---------- Pesebre al amanecer ----------
function pesebre(ctx, W, H, t, e) {
  const g0 = ctx.createLinearGradient(0, 0, 0, H);
  g0.addColorStop(0, "#06222A"); g0.addColorStop(.55, "#0E4A50"); g0.addColorStop(1, "#04181C");
  ctx.fillStyle = g0; ctx.fillRect(0, 0, W, H);
  // Estrellas que titilan.
  if (!e.estrellasPesebre) e.estrellasPesebre = Array.from({ length: 90 }, (_, k) => [hash(k), hash(k + 400) * .55, hash(k + 800) * TAU]);
  for (const [x, y, f] of e.estrellasPesebre) {
    ctx.fillStyle = `rgba(225,250,245,${.2 + .6 * Math.abs(Math.sin(t / 1500 + f))})`;
    const s = Math.max(1, W / 1100); ctx.fillRect(x * W, y * H, s, s);
  }
  // Aurora suave arriba y un haz de luz que baja al pesebre.
  ctx.save(); ctx.globalCompositeOperation = "lighter";
  for (let k = 0; k < 3; k++) {
    const x = (.5 + Math.sin(t / (7000 + k * 1300) + k * 2) * .18) * W;
    brillo(ctx, x, H * (.1 + k * .05), W * (.32 - k * .05), k === 1 ? "120,240,215" : "80,200,190", .16);
  }
  const cx = W / 2, techo = H * .73;
  // Resplandor en el horizonte, detrás del pesebre.
  brillo(ctx, cx, H * .72, W * .45, "110,230,205", .22 + .04 * Math.sin(t / 2200));
  const haz = ctx.createLinearGradient(0, 0, 0, techo);
  haz.addColorStop(0, "rgba(200,255,240,0)"); haz.addColorStop(1, `rgba(200,255,240,${.1 + .04 * Math.sin(t / 1800)})`);
  ctx.fillStyle = haz; ctx.beginPath(); ctx.moveTo(cx - W * .015, 0); ctx.lineTo(cx + W * .015, 0); ctx.lineTo(cx + W * .06, techo); ctx.lineTo(cx - W * .06, techo); ctx.fill();
  ctx.restore();
  // Lomas en capas.
  const capas = [["#0F5257", .7, .05, 4200], ["#0B3F45", .77, .045, 5200], ["#082F34", .85, .03, 6400], ["#052126", .92, .02, 8000]];
  capas.forEach(([c, base, amp, per], k) => {
    ctx.fillStyle = c; ctx.beginPath(); ctx.moveTo(0, H);
    for (let x = 0; x <= W; x += W / 60) {
      const u = x / W, valle = 1 - Math.exp(-((u - .5) ** 2) / .02) * (k < 2 ? .9 : 0);
      ctx.lineTo(x, H * (base - amp * valle * (.7 + .3 * Math.sin(u * 5 + k + t / per / 3))));
    }
    ctx.lineTo(W, H); ctx.closePath(); ctx.fill();
    if (k === 1) dibujarPesebre(ctx, W, H, t);
  });
  franjaLetra(ctx, W, H, "3,18,22", .35 + (e.pulso || 0) * .05);
}
function dibujarPesebre(ctx, W, H, t) {
  const cx = W / 2, base = H * .81, ancho = H * .2, alto = H * .11, techoAlto = H * .065;
  const tono = "#03161A";
  // Casa en silueta.
  ctx.fillStyle = tono; ctx.beginPath();
  ctx.moveTo(cx - ancho * .62, base - alto); ctx.lineTo(cx, base - alto - techoAlto); ctx.lineTo(cx + ancho * .62, base - alto);
  ctx.lineTo(cx + ancho * .5, base - alto); ctx.lineTo(cx + ancho * .5, base); ctx.lineTo(cx - ancho * .5, base); ctx.lineTo(cx - ancho * .5, base - alto); ctx.closePath(); ctx.fill();
  // Interior iluminado.
  const ix = cx - ancho * .4, iy = base - alto * .92, iw = ancho * .8, ih = alto * .92;
  const luz = ctx.createRadialGradient(cx, base - ih * .2, 0, cx, base - ih * .2, iw * .8);
  luz.addColorStop(0, "#E4FFF6"); luz.addColorStop(1, "#58C9B4");
  ctx.fillStyle = luz; ctx.fillRect(ix, iy, iw, ih);
  ctx.save(); ctx.globalCompositeOperation = "lighter";
  brillo(ctx, cx, base - ih * .3, ancho * (.9 + .05 * Math.sin(t / 1400)), "150,255,225", .25);
  ctx.restore();
  // José con su cayado, el pesebre y María.
  const u = ih / 10;
  ctx.fillStyle = tono; ctx.strokeStyle = tono; ctx.lineCap = "round";
  const jx = ix + iw * .25;
  ctx.beginPath(); ctx.arc(jx, base - u * 7.6, u * .75, 0, TAU); ctx.fill();
  ctx.beginPath(); ctx.moveTo(jx - u * .8, base - u * 6.8); ctx.lineTo(jx + u * .8, base - u * 6.8); ctx.lineTo(jx + u * 1.3, base); ctx.lineTo(jx - u * 1.3, base); ctx.closePath(); ctx.fill();
  ctx.lineWidth = u * .35; ctx.beginPath(); ctx.moveTo(jx - u * 1.9, base); ctx.lineTo(jx - u * 1.9, base - u * 8.2); ctx.arc(jx - u * 1.3, base - u * 8.2, u * .6, Math.PI, 0); ctx.stroke();
  const mx = ix + iw * .72;
  ctx.beginPath(); ctx.arc(mx + u * .4, base - u * 4.7, u * .72, 0, TAU); ctx.fill();
  ctx.beginPath(); ctx.moveTo(mx - u * .3, base - u * 4.3); ctx.quadraticCurveTo(mx + u * 1.6, base - u * 4.6, mx + u * 1.8, base); ctx.lineTo(mx - u * 1.6, base); ctx.quadraticCurveTo(mx - u * 1.1, base - u * 2.4, mx - u * .3, base - u * 4.3); ctx.fill();
  const px = ix + iw * .5;
  ctx.lineWidth = u * .3; ctx.beginPath();
  ctx.moveTo(px - u * 1.3, base); ctx.lineTo(px + u * .6, base - u * 2.4); ctx.moveTo(px + u * 1.3, base); ctx.lineTo(px - u * .6, base - u * 2.4); ctx.stroke();
  ctx.fillRect(px - u * 1.4, base - u * 2.7, u * 2.8, u * .7);
}

export const FONDOS_NAVIDAD = {
  mosaiconavidad: (ctx, W, H, t, e) => mosaico(ctx, W, H, t, e, PALETA_VERDE),
  vitralarcos,
  pesebre,
};
export const LISTA_FONDOS_NAVIDAD = [["mosaiconavidad", "Mosaico navideño"], ["vitralarcos", "Vitral de tres arcos"], ["pesebre", "Pesebre al amanecer"]];
export const MUESTRAS_NAVIDAD = {
  mosaiconavidad: "repeating-conic-gradient(#0A3426 0 25%, #1C8C66 0 50%) 0 0 / 28% 50%",
  vitralarcos: "radial-gradient(ellipse 12% 40% at 25% 55%, #D6336C, transparent), radial-gradient(ellipse 14% 46% at 50% 50%, #F08A24, transparent), radial-gradient(ellipse 12% 40% at 75% 55%, #2BB3A3, transparent), #1A0E1C",
  pesebre: "radial-gradient(ellipse 30% 30% at 50% 10%, #6FE0CC88, transparent), linear-gradient(180deg, #06222A 0%, #0E4A50 60%, #052126 75%)",
};
