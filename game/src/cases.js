// FORGERY case files.
//
// Each case is one painting (1376x768 source pixels) plus a pool of "slips":
// deterministic edits the forger made, applied at runtime to the suspect copy.
// All three cases have fixed permanent slip sets (pool = pick, Denny 16 Dec):
// the same slips every run, no random draw.
//
// Slip kinds:
//   hue  - recolour inside a feathered ellipse. h = hue rotation in degrees,
//          s = saturation multiplier, b = brightness multiplier,
//          sel = [from, to] restricts the edit to pixels whose hue sits in
//          that band, smin = minimum chroma before a pixel counts.
//   copy - paint pixels sampled around (sx, sy) into the ellipse instead;
//          fh mirrors the patch horizontally, fv vertically. Sampling the
//          same centre with a mirror turns an object around; sampling a
//          nearby plain area removes or duplicates an object.
window.CASES = [
  {
    id: 'I',
    title: 'The Alchemist’s Study',
    lot: 'Lot 14',
    school: 'Delft School, c. 1663',
    img: 'img/case1.jpg',
    time: 120,
    pick: 7,
    blurb: 'A candlelit study consigned by an unnamed estate. The archive plate survives. Does the canvas match it?',
    slips: [
      { k: 'hue', x: 528, y: 155, rx: 56, ry: 44, h: 175, s: 1.25, sel: [28, 80], smin: .42, note: 'The canary’s feathers were repainted blue.' },
      { k: 'hue', x: 305, y: 300, rx: 78, ry: 40, set: 278, s: .95, b: 1.02, floor: .4, cap: .65, core: .78, sel: [318, 32], smin: .18, note: 'The tulips turned from crimson to violet.' },
      { k: 'copy', x: 1278, y: 162, rx: 56, ry: 72, sx: 1278, sy: 162, fh: true, note: 'The portrait’s sitter now faces the other way.' },
      { k: 'copy', x: 928, y: 533, rx: 25, ry: 54, sx: 928, sy: 533, fv: true, note: 'The hourglass sand turned blue and runs upward.', also: [
        { k: 'hue', x: 928, y: 533, rx: 19, ry: 50, set: 212, s: 1.6, b: 1.15, sel: [32, 68], smin: .3 },
      ] },
      { k: 'hue', x: 1185, y: 522, rx: 102, ry: 46, h: 0, s: .08, sel: [10, 50], smin: .3, note: 'The ginger cat became a grey cat.' },
      { k: 'hue', x: 1135, y: 315, rx: 68, ry: 62, h: 0, s: .12, b: 1.12, sel: [0, 45], smin: .25, note: 'The copper pan is now cold pewter.' },
      // Globe: finding ellipse covers the whole ball (845,400,r66); the
      // mirror patch stays the old upper area. Installed repaint = A
      // blue-teal sphere tint. B dented-inward variant, ready to swap in:
      //   { k: 'dent', x: 845, y: 370, rx: 62, ry: 33, band: [394, 418], power: .55, shade: .6, rim: .4 }
      { k: 'copy', x: 845, y: 400, rx: 66, ry: 66, patch: [850, 383, 58, 54], sx: 850, sy: 383, fh: true, note: 'The globe was dented inward and mirrored.', also: [
        { k: 'dent', x: 845, y: 370, rx: 62, ry: 33, band: [394, 418], power: .55, shade: .6, rim: .4 },
      ] },
    ],
  },
  {
    id: 'II',
    title: 'Harbour at Noon',
    lot: 'Lot 27',
    school: 'Riviera School, 1891',
    img: 'img/case2.jpg',
    time: 110,
    pick: 7,
    blurb: 'A sun-drenched harbour, freshly varnished. Too fresh, perhaps. Compare every boat and shutter.',
    slips: [
      { k: 'hue', x: 266, y: 205, rx: 26, ry: 34, h: 150, s: 1.1, smin: .45, note: 'The hot-air balloon changed its colours.' },
      { k: 'hue', x: 562, y: 440, rx: 72, ry: 92, h: 205, s: 1.0, sel: [340, 25], smin: .4, note: 'The red sails are now blue.' },
      { k: 'copy', x: 942, y: 219, rx: 13, ry: 13, sx: 942, sy: 254, note: 'The bell tower lost its clock face.' },
      { k: 'copy', x: 185, y: 245, rx: 38, ry: 48, sx: 185, sy: 245, note: 'The harbour flag was repainted red.', also: [
        { k: 'hue', x: 185, y: 245, rx: 38, ry: 48, set: 356, s: .95, floor: .5, cap: .78, core: .85, sel: [35, 68], smin: .3, shoulder: 4 },
        { k: 'hue', x: 185, y: 245, rx: 38, ry: 48, set: 356, s: .95, floor: .5, cap: .78, core: .85, sel: [207, 248], smin: .25, shoulder: 3 },
      ] },
      { k: 'copy', x: 1215, y: 463, rx: 58, ry: 28, sx: 1215, sy: 463, fh: true, note: 'The parasol turned violet and blue.', also: [
        { k: 'hue', x: 1215, y: 463, rx: 58, ry: 28, set: 268, s: .82, floor: .36, cap: .6, core: .8, sel: [325, 72], smin: .38 },
        { k: 'hue', x: 1215, y: 463, rx: 58, ry: 28, set: 218, s: .82, floor: .36, cap: .6, core: .8, sel: [165, 262], smin: .38 },
      ] },
      { k: 'copy', x: 158, y: 372, rx: 24, ry: 34, sx: 240, sy: 372, note: 'The street lantern has been removed.' },
      { k: 'copy', x: 705, y: 95, rx: 13, ry: 9, sx: 632, sy: 196, note: 'An extra gull was added to the sky.' },
    ],
  },
  {
    id: 'III',
    title: 'Lantern Night on the Canal',
    lot: 'Lot 41',
    school: 'Edo Revival, 1924',
    img: 'img/case3.jpg',
    time: 100,
    pick: 8,
    blurb: 'The star lot of the evening. A thousand lanterns to hide in. The forger saved the best for last.',
    slips: [
      { k: 'copy', x: 520, y: 80, rx: 44, ry: 44, sx: 520, sy: 80, fh: true, note: 'The crescent moon faces the wrong way.' },
      { k: 'copy', x: 1312, y: 258, rx: 32, ry: 34, sx: 1250, sy: 258, note: 'The black cat left the rooftop.' },
      { k: 'copy', x: 620, y: 590, rx: 40, ry: 50, sx: 620, sy: 590, fh: true, note: 'The upper heron turned around.' },
      { k: 'hue', x: 450, y: 585, rx: 60, ry: 50, h: 55, s: 1.05, sel: [8, 45], smin: .45, note: 'The oranges on the cart are limes.' },
      { k: 'hue', x: 298, y: 582, rx: 40, ry: 32, h: 200, s: 1.0, sel: [335, 25], smin: .3, note: 'The red fan became blue.' },
      { k: 'hue', x: 1105, y: 665, rx: 26, ry: 40, h: 140, s: 1.0, sel: [345, 40], smin: .4, note: 'One canal lantern glows jade.' },
      { k: 'hue', x: 785, y: 92, rx: 56, ry: 50, h: 85, s: 1.1, sel: [25, 65], smin: .25, note: 'The golden firework burst is green.' },
      { k: 'copy', x: 115, y: 560, rx: 48, ry: 42, sx: 115, sy: 560, fh: true, note: 'The bonsai turned autumn crimson.', also: [
        { k: 'hue', x: 115, y: 560, rx: 48, ry: 42, set: 348, s: 1.15, floor: .45, cap: .75, core: .82, sel: [38, 205], smin: .05, shoulder: 14 },
      ] },
    ],
  },
];
