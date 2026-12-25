/** Small canvas textures for engravings and graduated scales. */
import * as THREE from "three";

function canvas(w: number, h: number, draw: (c: CanvasRenderingContext2D) => void) {
  const el = document.createElement("canvas");
  el.width = w;
  el.height = h;
  const c = el.getContext("2d")!;
  draw(c);
  const t = new THREE.CanvasTexture(el);
  t.anisotropy = 8;
  t.colorSpace = THREE.SRGBColorSpace;
  // The lettering has its own typeface. Draw at once, and again when that has arrived.
  const face = "400 40px 'Work Sans Variable'";
  if (!document.fonts.check(face)) {
    void document.fonts.load(face).then(() => { c.clearRect(0, 0, w, h); draw(c); t.needsUpdate = true; });
  }
  return t;
}

const INK = "rgba(30,20,8,0.92)";

/** The maker's signature, spaced as on the original tube. */
export function engravingTexture() {
  return canvas(1024, 1100, (c) => {
    c.fillStyle = INK;
    c.textAlign = "center";
    c.textBaseline = "middle";
    const line = (t: string, y: number, size: number, spacing: number) => {
      c.font = `500 ${size}px "Work Sans Variable", "Century Gothic", Futura, sans-serif`;
      (c as unknown as { letterSpacing: string }).letterSpacing = `${spacing}px`;
      c.fillText(t, 512, y);
    };
    line("E. Leitz", 260, 172, 22);
    line("Wetzlar", 530, 164, 24);
    line("No 181824", 790, 112, 12);
  });
}

/** Millimetre scale on the drawtube, 130 at the top to 190 at the bottom, numbered in cm. */
export function scaleTexture() {
  return canvas(256, 1440, (c) => {
    c.strokeStyle = INK;
    c.fillStyle = INK;
    c.font = "500 46px 'Work Sans Variable', sans-serif";
    c.textBaseline = "middle";
    const k = 1440 / 60;
    for (let v = 130; v <= 190; v++) {
      const y = (v - 130) * k;
      const len = v % 10 === 0 ? 120 : v % 5 === 0 ? 92 : 62;
      c.lineWidth = v === 152 ? 6 : 3;
      if (v === 152) c.strokeStyle = "rgba(190,40,24,0.95)";
      c.beginPath();
      c.moveTo(60, y);
      c.lineTo(60 + (v === 152 ? 130 : len), y);
      c.stroke();
      c.strokeStyle = INK;
      if (v % 10 === 0 && v > 130 && v < 190) c.fillText(String(v / 10), 192, y);
    }
  });
}

/** 100 divisions around the fine-focus drum. */
export function drumTexture() {
  const t = canvas(2400, 128, (c) => {
    c.strokeStyle = INK;
    c.fillStyle = INK;
    c.font = "500 44px 'Work Sans Variable', sans-serif";
    c.textAlign = "center";
    for (let i = 0; i < 100; i++) {
      const x = i * 24 + 12;
      c.lineWidth = 4;
      c.beginPath();
      c.moveTo(x, 128);
      c.lineTo(x, i % 10 === 0 ? 62 : i % 5 === 0 ? 74 : 90);
      c.stroke();
      if (i % 10 === 0) c.fillText(String(i), x + (i === 0 ? 16 : 0), 44);
    }
  });
  t.wrapS = THREE.RepeatWrapping;
  return t;
}

export function barrelTexture(lines: string[], color = INK) {
  return canvas(768, 384, (c) => {
    c.fillStyle = color;
    c.textAlign = "center";
    c.textBaseline = "middle";
    const n = lines.length;
    lines.forEach((l, i) => {
      c.font = `400 ${n > 1 ? 104 : 140}px 'Work Sans Variable', sans-serif`;
      c.fillText(l, 384, 192 + (i - (n - 1) / 2) * 130);
    });
  });
}

export function reichertTexture() {
  return canvas(512, 384, (c) => {
    c.strokeStyle = "rgba(214,208,190,0.85)";
    c.fillStyle = "rgba(214,208,190,0.85)";
    c.lineWidth = 5;
    c.beginPath();
    c.moveTo(60, 70);
    c.quadraticCurveTo(256, 30, 452, 70);
    c.quadraticCurveTo(400, 170, 256, 190);
    c.quadraticCurveTo(112, 170, 60, 70);
    c.stroke();
    c.textAlign = "center";
    c.font = "600 62px 'Work Sans Variable', sans-serif";
    c.fillText("REICHERT", 256, 118);
    c.font = "600 58px 'Work Sans Variable', sans-serif";
    c.fillText("WIEN", 256, 262);
  });
}

/** Degree marks on the bevel of the iris ring. */
export function degreeTexture() {
  return canvas(1024, 64, (c) => {
    c.strokeStyle = "rgba(210,205,190,0.8)";
    c.lineWidth = 4;
    for (let i = 0; i <= 18; i++) {
      const x = 32 + i * 53;
      c.beginPath();
      c.moveTo(x, 64);
      c.lineTo(x, i % 9 === 0 ? 6 : i % 3 === 0 ? 20 : 34);
      c.stroke();
    }
  });
}
