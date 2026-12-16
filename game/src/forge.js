// The forging engine: turns the archive painting into the suspect canvas by
// applying each slip as a permanent edit to the suspect's ImageData.
//
// Every edit lives inside a feathered ellipse: full strength in the core,
// easing to nothing at the rim (smoothstep from r=0.62 to r=1 in ellipse
// units), so a repainted object keeps its painted edges and the seam never
// shows as a hard oval. Hue slips additionally fade by how well each pixel
// matches the slip's hue band and chroma floor, which keeps neighbouring
// objects of other colours untouched inside the same ellipse.
window.Forge = (() => {
  'use strict';
  const W = 1376, H = 768;

  const clamp01 = v => v < 0 ? 0 : v > 1 ? 1 : v;
  // smoothstep between two edges
  function ease(edge0, edge1, x) {
    const t = clamp01((x - edge0) / (edge1 - edge0));
    return t * t * (3 - 2 * t);
  }

  // Hue / saturation / lightness of an rgb triple in 0..1; hue in degrees.
  function hslOf(r, g, b) {
    const hi = Math.max(r, g, b), lo = Math.min(r, g, b);
    const light = (hi + lo) / 2;
    if (hi === lo) return [0, 0, light];
    const span = hi - lo;
    const sat = light > .5 ? span / (2 - hi - lo) : span / (hi + lo);
    let hue;
    if (hi === r) hue = (g - b) / span + (g < b ? 6 : 0);
    else if (hi === g) hue = (b - r) / span + 2;
    else hue = (r - g) / span + 4;
    return [hue * 60, sat, light];
  }

  // Is hue h inside the band [a, b]? Bands may wrap past 360 (reds do).
  function hueInBand(h, a, b) {
    return a <= b ? (h >= a && h <= b) : (h >= a || h <= b);
  }
  // Shortest angular distance from hue h to a band edge.
  function hueDistance(h, edge) {
    return Math.abs(((h - edge + 540) % 360) - 180);
  }

  // Combined hue-rotation + saturation matrix (the classic YIQ-space
  // approximation): rotate by `degrees`, scale saturation by `sat`.
  function recolourMatrix(degrees, sat) {
    const rad = degrees * Math.PI / 180;
    const cos = Math.cos(rad), sin = Math.sin(rad);
    const rotate = [
      .213 + cos * .787 - sin * .213, .715 - cos * .715 - sin * .715, .072 - cos * .072 + sin * .928,
      .213 - cos * .213 + sin * .143, .715 + cos * .285 + sin * .140, .072 - cos * .072 - sin * .283,
      .213 - cos * .213 - sin * .787, .715 - cos * .715 + sin * .715, .072 + cos * .928 + sin * .072,
    ];
    const saturate = [
      .213 + .787 * sat, .715 - .715 * sat, .072 - .072 * sat,
      .213 - .213 * sat, .715 + .285 * sat, .072 - .072 * sat,
      .213 - .213 * sat, .715 - .715 * sat, .072 + .928 * sat,
    ];
    const m = new Array(9);
    for (let row = 0; row < 3; row++) {
      for (let col = 0; col < 3; col++) {
        m[row * 3 + col] =
          saturate[row * 3] * rotate[col] +
          saturate[row * 3 + 1] * rotate[3 + col] +
          saturate[row * 3 + 2] * rotate[6 + col];
      }
    }
    return m;
  }

  // How strongly a hue slip claims one source pixel, before the ellipse
  // feather is applied. 1 = fully repainted, 0 = left alone.
  function hueClaim(sl, r, g, b) {
    if (!sl.sel && !sl.smin) return 1;
    const [hue, , light] = hslOf(r / 255, g / 255, b / 255);
    let w = 1;
    if (sl.sel) {
      const [from, to] = sl.sel;
      if (!hueInBand(hue, from, to)) {
        const nearest = Math.min(hueDistance(hue, from), hueDistance(hue, to));
        w = Math.max(0, 1 - nearest / (sl.shoulder || 10)); // soft shoulder, degrees
      }
    }
    if (sl.smin) {
      const chroma = (Math.max(r, g, b) - Math.min(r, g, b)) / 255;
      w *= ease(sl.smin - .12, sl.smin + .05, chroma);
    }
    // near-black pixels carry no reliable hue; leave the shadows alone
    w *= ease(.04, .14, light);
    return w;
  }

  // rgb (0..255) from hsl (hue degrees, sat/light 0..1).
  function rgbOf(hue, sat, light) {
    const c = (1 - Math.abs(2 * light - 1)) * sat;
    const x = c * (1 - Math.abs(((hue / 60) % 2) - 1));
    const m = light - c / 2;
    const seg = [[c, x, 0], [x, c, 0], [0, c, x], [0, x, c], [x, 0, c], [c, 0, x]][Math.floor(hue / 60) % 6];
    return [(seg[0] + m) * 255, (seg[1] + m) * 255, (seg[2] + m) * 255];
  }

  // Apply one slip: read from `src` (the untouched painting), blend into
  // `dst` (the suspect being forged). Both are full-size ImageData.
  // A slip may carry `also: [sub-slips]` chained on its own result (e.g.
  // mirror an object, then repaint it) — still one finding, one ledger line.
  // A hue slip may carry `set: degrees` to repaint claimed pixels to that
  // exact hue (keeping their lightness, saturation boosted by `s`) instead
  // of rotating — for objects whose stripes must land on one colour.
  function applySlip(dst, src, sl) {
    const out = dst.data, from = src.data;
    const x0 = Math.max(0, Math.floor(sl.x - sl.rx));
    const x1 = Math.min(W - 1, Math.ceil(sl.x + sl.rx));
    const y0 = Math.max(0, Math.floor(sl.y - sl.ry));
    const y1 = Math.min(H - 1, Math.ceil(sl.y + sl.ry));
    const matrix = sl.k === 'hue' ? recolourMatrix(sl.h || 0, sl.s == null ? 1 : sl.s) : null;
    const bright = sl.b || 1;

    for (let y = y0; y <= y1; y++) {
      for (let x = x0; x <= x1; x++) {
        const ex = (x - sl.x) / sl.rx, ey = (y - sl.y) / sl.ry;
        const r = Math.sqrt(ex * ex + ey * ey);
        if (r >= 1) continue;
        let alpha = 1 - ease(sl.core || .62, 1, r);
        const i = (y * W + x) * 4;
        let nr, ng, nb;

        if (matrix) {
          const R = from[i], G = from[i + 1], B = from[i + 2];
          alpha *= hueClaim(sl, R, G, B);
          if (alpha <= 0) continue;
          if (sl.set != null) {
            const [, sat, light] = hslOf(R / 255, G / 255, B / 255);
            const targetSat = Math.min(sl.cap == null ? 1 : sl.cap, Math.max(sat, sl.floor == null ? .55 : sl.floor) * (sl.s == null ? 1 : sl.s));
            [nr, ng, nb] = rgbOf(sl.set, targetSat, (sl.lcomp ? .5 + (light - .5) * sl.lcomp : light) * bright);
          } else {
            nr = (matrix[0] * R + matrix[1] * G + matrix[2] * B) * bright;
            ng = (matrix[3] * R + matrix[4] * G + matrix[5] * B) * bright;
            nb = (matrix[6] * R + matrix[7] * G + matrix[8] * B) * bright;
          }
        } else if (sl.k === 'sphere' || sl.k === 'dent') {
          // handled below the main loop (circular mask, own geometry)
          continue;
        } else {
          // copy slip: sample the patch around (sx, sy), mirrored if asked.
          // patch:[x,y,rx,ry] decouples the painted patch from the finding
          // ellipse (x,y,rx,ry) when the finding area is bigger.
          const pcx = sl.patch ? sl.patch[0] : sl.x, pcy = sl.patch ? sl.patch[1] : sl.y;
          const prx = sl.patch ? sl.patch[2] : sl.rx, pry = sl.patch ? sl.patch[3] : sl.ry;
          const pex = (x - pcx) / prx, pey = (y - pcy) / pry;
          const pr = Math.sqrt(pex * pex + pey * pey);
          if (pr >= 1) continue;
          alpha = 1 - ease(sl.core || .62, 1, pr);
          let ox = x - pcx, oy = y - pcy;
          if (sl.fh) ox = -ox;
          if (sl.fv) oy = -oy;
          const sx = Math.min(W - 1, Math.max(0, Math.round(sl.sx + ox)));
          const sy = Math.min(H - 1, Math.max(0, Math.round(sl.sy + oy)));
          const j = (sy * W + sx) * 4;
          nr = from[j]; ng = from[j + 1]; nb = from[j + 2];
        }

        out[i] = out[i] * (1 - alpha) + nr * alpha;
        out[i + 1] = out[i + 1] * (1 - alpha) + ng * alpha;
        out[i + 2] = out[i + 2] * (1 - alpha) + nb * alpha;
      }
    }

    // Sphere slips (globe): circular mask on the ball itself, feathered at
    // the rim, with a horizontal band excluded where the stand ring crosses
    // in front (band:[y0,y1], soft 8px edges) so nothing spills onto wood.
    //   sphere - hue-rotate the parchment to blue-teal, keeping continents,
    //            meridian lines and sphere shading (luminance preserved).
    //   dent   - concave bowl: radial remap pulls features to the centre
    //            and shading inverts (light from the left, so the right
    //            inner wall brightens, centre falls into shadow).
    if (sl.k === 'sphere' || sl.k === 'dent') {
      const R = sl.r || sl.rx, RY = sl.ry || R, m = sl.k === 'sphere' ? recolourMatrix(sl.h || 0, sl.s == null ? 1 : sl.s) : null;
      const bandW = y => {
        if (!sl.band) return 1;
        const [lo, hi] = sl.band;
        if (y <= lo) return 1;
        if (y < lo + 8) return 1 - ease(lo, lo + 8, y);
        if (y <= hi - 8) return 0;
        if (y < hi) return ease(hi - 8, hi, y);
        return 1;
      };
      const sample = (fx, fy) => { // bilinear from src
        const x0 = Math.floor(fx), y0 = Math.floor(fy), tx = fx - x0, ty = fy - y0;
        const px = (xx, yy) => {
          const j = (Math.min(H - 1, Math.max(0, yy)) * W + Math.min(W - 1, Math.max(0, xx))) * 4;
          return [from[j], from[j + 1], from[j + 2]];
        };
        const c = [px(x0, y0), px(x0 + 1, y0), px(x0, y0 + 1), px(x0 + 1, y0 + 1)];
        return [0, 1, 2].map(k => c[0][k] * (1 - tx) * (1 - ty) + c[1][k] * tx * (1 - ty) +
          c[2][k] * (1 - tx) * ty + c[3][k] * tx * ty);
      };
      for (let y = Math.floor(sl.y - RY); y <= Math.ceil(sl.y + RY); y++) {
        for (let x = Math.floor(sl.x - R); x <= Math.ceil(sl.x + R); x++) {
          const dx = (x - sl.x) / R, dy = (y - sl.y) / RY;
          const r = Math.sqrt(dx * dx + dy * dy);
          if (r >= 1) continue;
          let alpha = (1 - ease(.9, 1, r)) * bandW(y);
          if (alpha <= 0) continue;
          const i = (y * W + x) * 4;
          let nr, ng, nb;
          if (sl.k === 'sphere') {
            const Rr = from[i], G = from[i + 1], B = from[i + 2];
            alpha *= hueClaim(sl, Rr, G, B);
            if (alpha <= 0) continue;
            nr = (m[0] * Rr + m[1] * G + m[2] * B) * bright;
            ng = (m[3] * Rr + m[4] * G + m[5] * B) * bright;
            nb = (m[6] * Rr + m[7] * G + m[8] * B) * bright;
          } else {
            if (r === 0) continue;
            const rs = Math.pow(r, sl.power || .56);
            [nr, ng, nb] = sample(sl.x + dx / r * rs * R, sl.y + dy / r * rs * RY);
            const f = 1 + (sl.shade || .6) * dx - (sl.depth || .42) * (1 - r * r) + (sl.rim || .4) * ease(.75, .97, r);
            nr *= f * .96; ng *= f; nb *= f * 1.06;
          }
          out[i] = out[i] * (1 - alpha) + nr * alpha;
          out[i + 1] = out[i + 1] * (1 - alpha) + ng * alpha;
          out[i + 2] = out[i + 2] * (1 - alpha) + nb * alpha;
        }
      }
    }
    if (sl.also) {
      const snapshot = { data: new Uint8ClampedArray(dst.data) };
      sl.also.forEach(sub => applySlip(dst, snapshot, sub));
    }
  }

  return { W, H, applySlip };
})();
