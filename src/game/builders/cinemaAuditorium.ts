import * as THREE from 'three';

export interface CinemaFilmMeta {
  id: string;
  title: string;
  subtitle: string;
  durationSec: number;
}

export const CINEMA_FILMS: CinemaFilmMeta[] = [
  {
    id: 'pips_window',
    title: "Pip's Warm Window",
    subtitle: 'A snowy village robin finds lantern light',
    durationSec: 12,
  },
  {
    id: 'traveling_letter',
    title: 'The Traveling Letter',
    subtitle: 'A wax-sealed Christmas wish crosses the snow',
    durationSec: 12,
  },
  {
    id: 'santas_workshop_eve',
    title: "Santa's Workshop Eve",
    subtitle: 'Gifts wrapped by candlelight before the sleigh flies',
    durationSec: 12,
  },
  {
    id: 'midnight_parcel',
    title: 'The Alpine Christmas Express',
    subtitle: 'A vintage steam train crosses the snowy viaduct',
    durationSec: 12,
  },
  {
    id: 'lanterns_newyear',
    title: 'Silent Winter Twilight',
    subtitle: 'Pond lanterns glow beneath drifting snow & aurora',
    durationSec: 12,
  },
];

export interface CinemaAuditoriumHandles {
  root: THREE.Group;
  origin: THREE.Vector3;
  setPlaying: (playing: boolean) => void;
  replay: () => void;
  selectFilm: (index: number) => void;
  nextFilm: () => void;
  setActive: (active: boolean) => void;
  getState: () => {
    playing: boolean;
    filmIndex: number;
    filmTitle: string;
    filmCount: number;
    progress: number;
    filmTime: number;
  };
  update: (dt: number, elapsed: number) => void;
  dispose: () => void;
}

export const CINEMA_ORIGIN = new THREE.Vector3(120, 0, 0);

function drawFilmFrame(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  filmId: string,
  t: number,
  dur: number
) {
  const p = Math.max(0, Math.min(1, t / dur));
  ctx.save();

  if (filmId === 'pips_window') {
    // Cozy midnight winter sky
    const sky = ctx.createLinearGradient(0, 0, 0, h);
    sky.addColorStop(0, '#0f1c33');
    sky.addColorStop(0.65, '#1d3252');
    sky.addColorStop(1, '#314969');
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, w, h);

    // Twinkling golden stars & crescent moon
    for (let i = 0; i < 36; i++) {
      const sx = ((i * 89 + 23) % (w - 20)) + 10;
      const sy = ((i * 47 + 11) % Math.floor(h * 0.45)) + 8;
      const alpha = 0.45 + 0.55 * Math.sin(t * 2.8 + i * 1.4);
      ctx.fillStyle = `rgba(255, 240, 194, ${alpha.toFixed(2)})`;
      ctx.beginPath();
      ctx.arc(sx, sy, i % 5 === 0 ? 2.1 : 1.2, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = '#f9e8b8';
    ctx.beginPath();
    ctx.arc(w * 0.82, h * 0.2, 20, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#152540';
    ctx.beginPath();
    ctx.arc(w * 0.84, h * 0.17, 17, 0, Math.PI * 2);
    ctx.fill();

    // Snowy rolling hills
    ctx.fillStyle = '#c4d4e6';
    ctx.beginPath();
    ctx.moveTo(0, h * 0.72);
    ctx.quadraticCurveTo(w * 0.3, h * 0.62, w * 0.62, h * 0.74);
    ctx.quadraticCurveTo(w * 0.85, h * 0.8, w, h * 0.7);
    ctx.lineTo(w, h);
    ctx.lineTo(0, h);
    ctx.closePath();
    ctx.fill();

    // Cozy Victorian cottage with warm glowing window
    const cx = w * 0.56;
    const cy = h * 0.46;
    // Soft golden window aura pulse
    const glow = ctx.createRadialGradient(cx + 55, cy + 56, 8, cx + 55, cy + 56, 98);
    const pulse = 0.42 + 0.16 * Math.sin(t * 2.2);
    glow.addColorStop(0, `rgba(255, 198, 92, ${pulse.toFixed(2)})`);
    glow.addColorStop(1, 'rgba(255, 198, 92, 0)');
    ctx.fillStyle = glow;
    ctx.fillRect(cx - 50, cy - 30, 210, 190);

    // Chimney + rising puff smoke
    ctx.fillStyle = '#5c4943';
    ctx.fillRect(cx + 18, cy - 28, 18, 36);
    for (let s = 0; s < 5; s++) {
      const sp = (t * 0.45 + s * 0.22) % 1;
      ctx.fillStyle = `rgba(232, 238, 248, ${(0.55 * (1 - sp)).toFixed(2)})`;
      ctx.beginPath();
      ctx.arc(cx + 27 + Math.sin(sp * 5 + s) * 10 + sp * 14, cy - 34 - sp * 46, 5 + sp * 9, 0, Math.PI * 2);
      ctx.fill();
    }

    // Cottage body & steep snowy roof
    ctx.fillStyle = '#6c3b36';
    ctx.fillRect(cx, cy + 20, 110, 74);
    ctx.fillStyle = '#253244';
    ctx.beginPath();
    ctx.moveTo(cx - 12, cy + 24);
    ctx.lineTo(cx + 55, cy - 22);
    ctx.lineTo(cx + 122, cy + 24);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#e7eff8';
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.moveTo(cx - 10, cy + 22);
    ctx.lineTo(cx + 55, cy - 20);
    ctx.lineTo(cx + 120, cy + 22);
    ctx.stroke();

    // Glowing mullioned window
    ctx.fillStyle = '#ffd175';
    ctx.fillRect(cx + 32, cy + 36, 46, 38);
    ctx.strokeStyle = '#3b2419';
    ctx.lineWidth = 3;
    ctx.strokeRect(cx + 32, cy + 36, 46, 38);
    ctx.beginPath();
    ctx.moveTo(cx + 55, cy + 36);
    ctx.lineTo(cx + 55, cy + 74);
    ctx.moveTo(cx + 32, cy + 55);
    ctx.lineTo(cx + 78, cy + 55);
    ctx.stroke();

    // Evergreen pine tree left of cottage
    for (let tier = 0; tier < 3; tier++) {
      ctx.fillStyle = tier % 2 === 0 ? '#184031' : '#123226';
      ctx.beginPath();
      ctx.moveTo(w * 0.24, h * 0.42 + tier * 20);
      ctx.lineTo(w * 0.24 - 28 - tier * 10, h * 0.6 + tier * 20);
      ctx.lineTo(w * 0.24 + 28 + tier * 10, h * 0.6 + tier * 20);
      ctx.closePath();
      ctx.fill();
    }
    // Twinkling tree bulbs
    for (let b = 0; b < 7; b++) {
      const bx = w * 0.24 + Math.sin(b * 2.1) * (10 + b * 4);
      const by = h * 0.5 + b * 9;
      ctx.fillStyle = b % 2 === 0 ? '#ffd56a' : '#df5262';
      ctx.beginPath();
      ctx.arc(bx, by, 2.8, 0, Math.PI * 2);
      ctx.fill();
    }

    // Adorable flying red-breasted robin ("Pip") swooping gracefully across to the warm window!
    const birdX = THREE.MathUtils.lerp(w * 0.14, cx + 22, Math.min(1, p * 1.35));
    const birdY = THREE.MathUtils.lerp(h * 0.34, cy + 68, Math.min(1, p * 1.35)) - Math.sin(p * Math.PI * 2.2) * 26;
    const flap = Math.sin(t * 14) * (p < 0.7 ? 9 : 2);
    ctx.save();
    ctx.translate(birdX, birdY);
    // Wing
    ctx.strokeStyle = '#4e3528';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(-4, 0);
    ctx.quadraticCurveTo(-14, -12 + flap, -22, -4 + flap);
    ctx.stroke();
    // Body & warm red breast
    ctx.fillStyle = '#5c3c2d';
    ctx.beginPath();
    ctx.ellipse(0, 0, 12, 9, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#c9433d';
    ctx.beginPath();
    ctx.ellipse(5, 2, 7, 6, 0, 0, Math.PI * 2);
    ctx.fill();
    // Head + beak + eye
    ctx.fillStyle = '#5c3c2d';
    ctx.beginPath();
    ctx.arc(10, -5, 6, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#e8b34e';
    ctx.beginPath();
    ctx.moveTo(15, -5);
    ctx.lineTo(22, -3);
    ctx.lineTo(15, -1);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#120e0c';
    ctx.beginPath();
    ctx.arc(12, -6, 1.4, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // Gentle falling snowflakes across cinema screen
    for (let i = 0; i < 48; i++) {
      const fx = ((i * 53 + t * (16 + (i % 5) * 4)) % (w + 16)) - 8;
      const fy = ((i * 37 + t * (28 + (i % 4) * 9)) % (h + 16)) - 8;
      ctx.fillStyle = 'rgba(244, 248, 255, 0.78)';
      ctx.beginPath();
      ctx.arc(fx, fy, 1.4 + (i % 3) * 0.7, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (filmId === 'midnight_parcel') {
    // Deep Alpine dusk
    const bg = ctx.createLinearGradient(0, 0, 0, h);
    bg.addColorStop(0, '#0d182b');
    bg.addColorStop(0.7, '#22385c');
    bg.addColorStop(1, '#dce6f2');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);

    // Distant snowy peaks
    ctx.fillStyle = '#2d4568';
    ctx.beginPath();
    ctx.moveTo(0, h * 0.68);
    ctx.lineTo(w * 0.2, h * 0.36);
    ctx.lineTo(w * 0.42, h * 0.62);
    ctx.lineTo(w * 0.68, h * 0.28);
    ctx.lineTo(w, h * 0.66);
    ctx.lineTo(w, h);
    ctx.lineTo(0, h);
    ctx.closePath();
    ctx.fill();

    // Stone viaduct bridge across center
    ctx.fillStyle = '#9aa1ab';
    ctx.fillRect(0, h * 0.62, w, 18);
    for (let a = 0; a < 5; a++) {
      const ax = a * 112 + 24;
      ctx.fillRect(ax - 12, h * 0.62, 24, h * 0.38);
      ctx.fillStyle = '#22385c';
      ctx.beginPath();
      ctx.arc(ax + 44, h * 0.84, 34, Math.PI, 0, false);
      ctx.fill();
      ctx.fillStyle = '#9aa1ab';
    }

    // Little red steam train gliding across viaduct
    const tx = THREE.MathUtils.lerp(-140, w + 40, p);
    const ty = h * 0.56;
    // Steam plume
    for (let s = 0; s < 6; s++) {
      ctx.fillStyle = `rgba(240, 245, 255, ${(0.55 - s * 0.08).toFixed(2)})`;
      ctx.beginPath();
      ctx.arc(tx + 96 - s * 18, ty - 24 - s * 6 + Math.sin(t * 6 + s) * 3, 6 + s * 3.5, 0, Math.PI * 2);
      ctx.fill();
    }
    // Two glowing carriages + locomotive
    for (const cxOff of [-86, -24]) {
      ctx.fillStyle = '#7c202e';
      ctx.fillRect(tx + cxOff, ty - 8, 54, 28);
      ctx.fillStyle = '#ffd573';
      ctx.fillRect(tx + cxOff + 8, ty - 2, 14, 11);
      ctx.fillRect(tx + cxOff + 30, ty - 2, 14, 11);
      ctx.fillStyle = '#d4a359';
      ctx.fillRect(tx + cxOff + 2, ty + 16, 50, 3);
    }
    // Loco
    ctx.fillStyle = '#183b32';
    ctx.fillRect(tx + 38, ty - 14, 62, 34);
    ctx.fillStyle = '#7c202e';
    ctx.fillRect(tx + 82, ty - 28, 12, 18);
    // Headlight beam
    const beam = ctx.createLinearGradient(tx + 100, ty + 2, tx + 210, ty + 2);
    beam.addColorStop(0, 'rgba(255, 226, 138, 0.72)');
    beam.addColorStop(1, 'rgba(255, 226, 138, 0)');
    ctx.fillStyle = beam;
    ctx.beginPath();
    ctx.moveTo(tx + 100, ty - 2);
    ctx.lineTo(tx + 210, ty - 24);
    ctx.lineTo(tx + 210, ty + 24);
    ctx.lineTo(tx + 100, ty + 8);
    ctx.closePath();
    ctx.fill();

    // Stars & golden gift floating softly above
    for (let i = 0; i < 30; i++) {
      ctx.fillStyle = 'rgba(255, 240, 194, 0.75)';
      ctx.beginPath();
      ctx.arc(((i * 73) % w), ((i * 31) % (h * 0.42)), 1.4, 0, Math.PI * 2);
      ctx.fill();
    }
    // Tiny falling snow
    for (let i = 0; i < 38; i++) {
      ctx.fillStyle = 'rgba(244, 248, 255, 0.75)';
      ctx.beginPath();
      ctx.arc(((i * 61 + t * 20) % w), ((i * 41 + t * 34) % h), 1.6, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (filmId === 'traveling_letter') {
    // Christmas letter traveling through snowy forest from crimson postbox to glowing cottage
    const sky = ctx.createLinearGradient(0, 0, 0, h);
    sky.addColorStop(0, '#101d38');
    sky.addColorStop(0.65, '#263f66');
    sky.addColorStop(1, '#dce6f2');
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, w, h);

    // Moon & soft aurora ribbon
    const moonG = ctx.createRadialGradient(w * 0.78, h * 0.22, 6, w * 0.78, h * 0.22, 64);
    moonG.addColorStop(0, 'rgba(255, 245, 210, 0.9)');
    moonG.addColorStop(1, 'rgba(255, 245, 210, 0)');
    ctx.fillStyle = moonG;
    ctx.fillRect(w * 0.55, 0, w * 0.45, h * 0.5);

    // Snow hills
    ctx.fillStyle = '#d3e0ef';
    ctx.beginPath();
    ctx.moveTo(0, h * 0.72);
    ctx.quadraticCurveTo(w * 0.35, h * 0.62, w * 0.68, h * 0.74);
    ctx.quadraticCurveTo(w * 0.88, h * 0.8, w, h * 0.7);
    ctx.lineTo(w, h);
    ctx.lineTo(0, h);
    ctx.closePath();
    ctx.fill();

    // Distant pine silhouettes
    ctx.fillStyle = '#18332c';
    for (let i = 0; i < 8; i++) {
      const px = 40 + i * 64;
      const py = h * 0.7 + Math.sin(i * 1.4) * 10;
      const ph = 42 + (i % 3) * 16;
      ctx.beginPath();
      ctx.moveTo(px, py - ph);
      ctx.lineTo(px - 18, py);
      ctx.lineTo(px + 18, py);
      ctx.closePath();
      ctx.fill();
    }

    // Left crimson postbox
    ctx.fillStyle = '#9c1722';
    ctx.fillRect(36, h * 0.64, 24, 52);
    ctx.beginPath();
    ctx.arc(48, h * 0.64, 13, Math.PI, 0);
    ctx.fill();
    ctx.fillStyle = '#e5be6a';
    ctx.fillRect(40, h * 0.72, 16, 4);

    // Right cozy cottage with glowing window
    ctx.fillStyle = '#4f3528';
    ctx.fillRect(w - 110, h * 0.61, 76, 54);
    ctx.fillStyle = '#eef4fa';
    ctx.beginPath();
    ctx.moveTo(w - 122, h * 0.62);
    ctx.lineTo(w - 72, h * 0.49);
    ctx.lineTo(w - 22, h * 0.62);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#ffd16b';
    ctx.fillRect(w - 86, h * 0.67, 26, 22);

    // Floating wax-sealed parchment envelope gliding smoothly across a golden trail!
    const ep = Math.max(0, Math.min(1, p * 1.15 - 0.05));
    const ex = 62 + ep * (w - 160);
    const ey = h * 0.56 - Math.sin(ep * Math.PI) * 58 + Math.sin(t * 4) * 6;
    for (let i = 1; i <= 8; i++) {
      const tp = Math.max(0, ep - i * 0.025);
      const tx = 62 + tp * (w - 160);
      const ty = h * 0.56 - Math.sin(tp * Math.PI) * 58 + Math.sin(t * 4 - i * 0.4) * 6;
      ctx.fillStyle = `rgba(255, 224, 148, ${(0.5 - i * 0.05).toFixed(2)})`;
      ctx.beginPath();
      ctx.arc(tx, ty, 3 - i * 0.25, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.save();
    ctx.translate(ex, ey);
    ctx.rotate(Math.sin(t * 3) * 0.12 - 0.08);
    ctx.fillStyle = '#f8eed6';
    ctx.fillRect(-20, -13, 40, 26);
    ctx.strokeStyle = '#c89b54';
    ctx.lineWidth = 2;
    ctx.strokeRect(-20, -13, 40, 26);
    ctx.beginPath();
    ctx.moveTo(-20, -13);
    ctx.lineTo(0, 2);
    ctx.lineTo(20, -13);
    ctx.stroke();
    ctx.fillStyle = '#a31c24';
    ctx.beginPath();
    ctx.arc(0, 1, 5.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // Gentle snow
    for (let i = 0; i < 42; i++) {
      ctx.fillStyle = 'rgba(248, 252, 255, 0.8)';
      ctx.beginPath();
      ctx.arc(((i * 53 + t * 24) % w), ((i * 37 + t * 38) % h), 1.6, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (filmId === 'santas_workshop_eve') {
    // Cozy candlelit workshop interior: warm hearth, stacked gifts, Santa silhouette preparing toys
    const bg = ctx.createLinearGradient(0, 0, 0, h);
    bg.addColorStop(0, '#2a1612');
    bg.addColorStop(0.6, '#4c2618');
    bg.addColorStop(1, '#311a12');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);

    // Warm arched snowy window on the right
    ctx.fillStyle = '#183054';
    ctx.fillRect(w * 0.68, h * 0.16, 110, 120);
    ctx.strokeStyle = '#6b4228';
    ctx.lineWidth = 6;
    ctx.strokeRect(w * 0.68, h * 0.16, 110, 120);
    ctx.beginPath();
    ctx.moveTo(w * 0.68 + 55, h * 0.16);
    ctx.lineTo(w * 0.68 + 55, h * 0.16 + 120);
    ctx.moveTo(w * 0.68, h * 0.16 + 60);
    ctx.lineTo(w * 0.68 + 110, h * 0.16 + 60);
    ctx.stroke();

    // Stone fireplace with animated warm glow
    ctx.fillStyle = '#4c4643';
    ctx.fillRect(36, h * 0.28, 128, 146);
    ctx.fillStyle = '#1a0c08';
    ctx.fillRect(62, h * 0.45, 76, 98);
    const fGlow = ctx.createRadialGradient(100, h * 0.68, 8, 100, h * 0.68, 145 + Math.sin(t * 7) * 12);
    fGlow.addColorStop(0, 'rgba(255, 198, 92, 0.92)');
    fGlow.addColorStop(0.45, 'rgba(255, 122, 42, 0.35)');
    fGlow.addColorStop(1, 'rgba(255, 100, 30, 0)');
    ctx.fillStyle = fGlow;
    ctx.fillRect(0, h * 0.18, w * 0.65, h * 0.8);
    // Dancing flames
    for (let f = 0; f < 3; f++) {
      ctx.fillStyle = f === 1 ? '#ffe078' : '#ff8c32';
      ctx.beginPath();
      ctx.ellipse(84 + f * 16, h * 0.72, 10, 18 + Math.sin(t * 9 + f) * 5, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    // Wooden workbench & bobbing Santa wrapping ribboned gifts
    ctx.fillStyle = '#6e3f22';
    ctx.fillRect(w * 0.34, h * 0.65, 220, 22);
    const bob = Math.sin(t * 3.5) * 4;
    ctx.fillStyle = '#8f1b24';
    ctx.beginPath();
    ctx.arc(w * 0.5, h * 0.53 + bob, 24, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#f5e1cf';
    ctx.beginPath();
    ctx.arc(w * 0.5, h * 0.42 + bob, 14, 0, Math.PI * 2);
    ctx.fill();
    // White fluffy beard & hat
    ctx.fillStyle = '#f6f2ea';
    ctx.beginPath();
    ctx.arc(w * 0.5, h * 0.45 + bob, 11, 0, Math.PI);
    ctx.fill();
    ctx.fillStyle = '#a31c24';
    ctx.beginPath();
    ctx.moveTo(w * 0.5 - 14, h * 0.39 + bob);
    ctx.lineTo(w * 0.5 + 14, h * 0.39 + bob);
    ctx.lineTo(w * 0.5 + 4, h * 0.27 + bob);
    ctx.closePath();
    ctx.fill();

    // Wrapped gifts gleaming on bench with golden twinkle sparkles
    const giftColors = ['#184a3c', '#9c1c28', '#d6a44e'];
    giftColors.forEach((gc, gi) => {
      const gx = w * 0.38 + gi * 56;
      const gy = h * 0.55 - (gi === 1 ? 4 : 0);
      ctx.fillStyle = gc;
      ctx.fillRect(gx, gy, 34, 28);
      ctx.fillStyle = '#f0cc75';
      ctx.fillRect(gx + 14, gy, 6, 28);
      ctx.fillRect(gx, gy + 11, 34, 6);
    });
    for (let i = 0; i < 6; i++) {
      const sx = w * 0.36 + i * 38;
      const sy = h * 0.46 + Math.sin(t * 3 + i * 1.4) * 14;
      const sa = 0.4 + Math.abs(Math.sin(t * 4 + i)) * 0.55;
      ctx.fillStyle = `rgba(255, 228, 148, ${sa.toFixed(2)})`;
      ctx.beginPath();
      ctx.arc(sx, sy, 2.5, 0, Math.PI * 2);
      ctx.fill();
    }
  } else {
    // Silent Winter Twilight (Pond Lanterns + subtle Northern Lights aurora!)
    const sky = ctx.createLinearGradient(0, 0, 0, h);
    sky.addColorStop(0, '#0a1224');
    sky.addColorStop(0.65, '#192a4d');
    sky.addColorStop(1, '#263f66');
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, w, h);

    // Pond reflection below
    ctx.fillStyle = '#182b47';
    ctx.fillRect(0, h * 0.68, w, h * 0.32);

    // Rising glowing golden sky lanterns with reflections!
    for (let i = 0; i < 14; i++) {
      const lx = ((i * 67 + 28) % (w - 40)) + 20 + Math.sin(t * 1.1 + i) * 14;
      const ly = h * 0.66 - ((p * 0.85 + i * 0.13) % 1) * (h * 0.64);
      const glow = ctx.createRadialGradient(lx, ly, 2, lx, ly, 26);
      glow.addColorStop(0, 'rgba(255, 222, 130, 0.95)');
      glow.addColorStop(1, 'rgba(255, 165, 65, 0)');
      ctx.fillStyle = glow;
      ctx.fillRect(lx - 26, ly - 26, 52, 52);
      ctx.fillStyle = '#ffdfa0';
      ctx.fillRect(lx - 5, ly - 7, 10, 14);
      // Mirror glow in pond
      ctx.fillStyle = 'rgba(255, 200, 96, 0.18)';
      ctx.beginPath();
      ctx.ellipse(lx, h * 0.72 + (h * 0.66 - ly) * 0.25, 10, 3, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    // Gentle golden sparkle bursts near finale
    if (p > 0.35) {
      for (let b = 0; b < 3; b++) {
        const bx = w * (0.28 + b * 0.22);
        const by = h * (0.22 + (b % 2) * 0.12);
        const rp = ((t * 0.8 + b * 0.35) % 1);
        for (let r = 0; r < 12; r++) {
          const ang = (r / 12) * Math.PI * 2;
          ctx.fillStyle = `rgba(255, 228, 152, ${(1 - rp).toFixed(2)})`;
          ctx.beginPath();
          ctx.arc(bx + Math.cos(ang) * rp * 42, by + Math.sin(ang) * rp * 42, 2.2, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }
  }

  // Opening title card (0s..2.2s) & closing card (10s..12s)
  const meta = CINEMA_FILMS.find((f) => f.id === filmId) ?? CINEMA_FILMS[0];
  if (t < 2.2) {
    const a = t < 0.4 ? t / 0.4 : t > 1.7 ? (2.2 - t) / 0.5 : 1;
    ctx.fillStyle = `rgba(10, 14, 24, ${(a * 0.52).toFixed(2)})`;
    ctx.fillRect(0, 0, w, h);
    ctx.textAlign = 'center';
    ctx.fillStyle = `rgba(247, 232, 194, ${a.toFixed(2)})`;
    ctx.font = 'bold 28px Georgia, serif';
    ctx.fillText(meta.title, w / 2, h * 0.45);
    ctx.font = 'italic 14px Georgia, serif';
    ctx.fillStyle = `rgba(232, 214, 178, ${a.toFixed(2)})`;
    ctx.fillText(meta.subtitle, w / 2, h * 0.56);
  } else if (t > dur - 2.0) {
    const a = Math.min(1, (t - (dur - 2.0)) / 0.6);
    ctx.fillStyle = `rgba(10, 14, 24, ${(a * 0.56).toFixed(2)})`;
    ctx.fillRect(0, 0, w, h);
    ctx.textAlign = 'center';
    ctx.fillStyle = `rgba(255, 224, 152, ${a.toFixed(2)})`;
    ctx.font = 'italic 24px Georgia, serif';
    ctx.fillText('Merry Christmas & Happy New Year', w / 2, h * 0.48);
    ctx.font = '13px Georgia, serif';
    ctx.fillStyle = `rgba(240, 228, 204, ${a.toFixed(2)})`;
    ctx.fillText('Evermore Christmas Cinema', w / 2, h * 0.59);
  }

  // Classic warm film vignette & subtle border frame
  const vig = ctx.createRadialGradient(w / 2, h / 2, h * 0.34, w / 2, h / 2, w * 0.66);
  vig.addColorStop(0, 'rgba(0,0,0,0)');
  vig.addColorStop(1, 'rgba(10, 8, 12, 0.42)');
  ctx.fillStyle = vig;
  ctx.fillRect(0, 0, w, h);
  ctx.strokeStyle = 'rgba(201, 157, 90, 0.38)';
  ctx.lineWidth = 4;
  ctx.strokeRect(2, 2, w - 4, h - 4);
  ctx.restore();
}

export function buildCinemaAuditorium(
  mats: {
    darkWoodMat: THREE.MeshStandardMaterial;
    brassMat: THREE.MeshStandardMaterial;
    wreathMat: THREE.MeshStandardMaterial;
    berryRedMat: THREE.MeshStandardMaterial;
  }
): CinemaAuditoriumHandles {
  const root = new THREE.Group();
  root.name = 'evermore_cinema_auditorium';
  root.position.copy(CINEMA_ORIGIN);

  const W = 13.0;
  const D = 19.0;
  const H = 6.2;

  // Plush burgundy wall & carpet palette
  const wallMat = new THREE.MeshStandardMaterial({ color: '#2c171c', roughness: 0.88 });
  const wainscotMat = new THREE.MeshStandardMaterial({ color: '#3b1d22', roughness: 0.72 });
  const carpetMat = new THREE.MeshStandardMaterial({ color: '#4d1520', roughness: 0.94 });
  const velvetSeatMat = new THREE.MeshStandardMaterial({ color: '#7a1c2b', roughness: 0.86 });
  const curtainMat = new THREE.MeshStandardMaterial({ color: '#5c1420', roughness: 0.9 });
  const ceilingMat = new THREE.MeshStandardMaterial({ color: '#16131c', roughness: 0.95 });

  // Floor & central crimson aisle runner
  const floor = new THREE.Mesh(new THREE.BoxGeometry(W, 0.16, D), new THREE.MeshStandardMaterial({ color: '#221417', roughness: 0.85 }));
  floor.position.y = -0.08;
  floor.receiveShadow = true;
  const aisle = new THREE.Mesh(new THREE.BoxGeometry(2.0, 0.04, D - 1.2), carpetMat);
  aisle.position.set(0, 0.015, 0.2);
  root.add(floor, aisle);

  // Subtle brass aisle runner LED pips so seats & walking path stay readable when lights dim!
  const pipMat = new THREE.MeshStandardMaterial({ color: '#ffdfa0', emissive: '#ffae44', emissiveIntensity: 1.9 });
  for (let z = -6.0; z <= 6.5; z += 1.8) {
    for (const sx of [-1.05, 1.05]) {
      const pip = new THREE.Mesh(new THREE.SphereGeometry(0.055, 6, 6), pipMat);
      pip.position.set(sx, 0.06, z);
      root.add(pip);
    }
  }

  // Enclosed auditorium shell (front stage -Z, back exit +Z, side walls ±X, ceiling)
  const backWall = new THREE.Mesh(new THREE.BoxGeometry(W, H, 0.4), wallMat);
  backWall.position.set(0, H / 2, D / 2);
  const frontWall = new THREE.Mesh(new THREE.BoxGeometry(W, H, 0.4), wallMat);
  frontWall.position.set(0, H / 2, -D / 2);
  const leftWall = new THREE.Mesh(new THREE.BoxGeometry(0.4, H, D), wallMat);
  leftWall.position.set(-W / 2, H / 2, 0);
  const rightWall = new THREE.Mesh(new THREE.BoxGeometry(0.4, H, D), wallMat);
  rightWall.position.set(W / 2, H / 2, 0);
  const ceiling = new THREE.Mesh(new THREE.BoxGeometry(W, 0.4, D), ceilingMat);
  ceiling.position.set(0, H, 0);
  root.add(backWall, frontWall, leftWall, rightWall, ceiling);

  // Wainscoting panels & festive brass sconces along both side walls
  const sconceLights: THREE.PointLight[] = [];
  const sconceBulbs: THREE.Mesh[] = [];
  for (const sx of [-1, 1]) {
    const ws = new THREE.Mesh(new THREE.BoxGeometry(0.14, 1.35, D - 0.6), wainscotMat);
    ws.position.set(sx * (W / 2 - 0.24), 0.72, 0);
    root.add(ws);
    for (const sz of [-4.5, 0, 4.5]) {
      const base = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.12, 0.24, 8), mats.brassMat);
      base.position.set(sx * (W / 2 - 0.34), 2.85, sz);
      const bulb = new THREE.Mesh(
        new THREE.SphereGeometry(0.14, 8, 8),
        new THREE.MeshStandardMaterial({ color: '#ffefc4', emissive: '#ffab42', emissiveIntensity: 2.0 })
      );
      bulb.position.set(sx * (W / 2 - 0.44), 3.02, sz);
      sconceBulbs.push(bulb);
      root.add(base, bulb);
    }
    const sl = new THREE.PointLight('#ffb458', 8, 12, 1.5);
    sl.position.set(sx * 4.4, 3.3, 0.5);
    sconceLights.push(sl);
    root.add(sl);
  }

  // Raised wooden stage beneath the 3D movie screen
  const stage = new THREE.Mesh(new THREE.BoxGeometry(W - 0.8, 0.48, 2.2), mats.darkWoodMat);
  stage.position.set(0, 0.24, -D / 2 + 1.3);
  const stageTrim = new THREE.Mesh(new THREE.BoxGeometry(W - 0.8, 0.08, 0.12), mats.brassMat);
  stageTrim.position.set(0, 0.48, -D / 2 + 2.38);
  root.add(stage, stageTrim);

  // Heavy pleated velvet side curtains framing the glowing 3D CanvasTexture screen!
  for (const cx of [-4.6, 4.6]) {
    const drape = new THREE.Mesh(new THREE.BoxGeometry(1.8, 4.8, 0.35), curtainMat);
    drape.position.set(cx, 2.85, -D / 2 + 0.72);
    root.add(drape);
  }
  const valance = new THREE.Mesh(new THREE.BoxGeometry(11.0, 0.65, 0.4), curtainMat);
  valance.position.set(0, 5.1, -D / 2 + 0.76);
  const screenBorder = new THREE.Mesh(new THREE.BoxGeometry(7.92, 4.56, 0.16), mats.brassMat);
  screenBorder.position.set(0, 2.86, -D / 2 + 0.42);
  root.add(valance, screenBorder);

  // Live 3D animated CanvasTexture Movie Screen!
  const screenCanvas = document.createElement('canvas');
  screenCanvas.width = 512;
  screenCanvas.height = 288;
  const sctx = screenCanvas.getContext('2d')!;
  drawFilmFrame(sctx, 512, 288, CINEMA_FILMS[0].id, 0, CINEMA_FILMS[0].durationSec);
  const screenTex = new THREE.CanvasTexture(screenCanvas);
  screenTex.colorSpace = THREE.SRGBColorSpace;
  screenTex.minFilter = THREE.LinearFilter;
  const screenMat = new THREE.MeshStandardMaterial({
    map: screenTex,
    emissive: new THREE.Color('#ffffff'),
    emissiveMap: screenTex,
    emissiveIntensity: 1.05,
    roughness: 0.4,
    metalness: 0.0,
  });
  const screenMesh = new THREE.Mesh(new THREE.PlaneGeometry(7.6, 4.28), screenMat);
  screenMesh.position.set(0, 2.86, -D / 2 + 0.52);
  root.add(screenMesh);

  // Soft warm bounce light coming off the movie screen onto the plush velvet seats
  const screenGlow = new THREE.PointLight('#ffdca0', 14, 15, 1.45);
  screenGlow.position.set(0, 3.0, -D / 2 + 3.2);
  root.add(screenGlow);

  // Overhead projector booth cone beam pointing cleanly at screen
  const beamMat = new THREE.MeshBasicMaterial({
    color: '#ffecc2',
    transparent: true,
    opacity: 0.055,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const projBeam = new THREE.Mesh(new THREE.ConeGeometry(2.6, 16.5, 20, 1, true), beamMat);
  projBeam.rotation.x = Math.PI / 2;
  projBeam.position.set(0, 4.15, -0.4);
  root.add(projBeam);

  // Festive wreaths on side walls & garlands under stage
  const makeMiniWreath = () => {
    const wg = new THREE.Group();
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.42, 0.09, 6, 16), mats.wreathMat);
    const bow = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.16, 0.1), mats.berryRedMat);
    bow.position.set(0, 0.36, 0.08);
    wg.add(ring, bow);
    return wg;
  };
  for (const sx of [-1, 1]) {
    const wr = makeMiniWreath();
    wr.position.set(sx * (W / 2 - 0.3), 4.15, -2.2);
    wr.rotation.y = sx > 0 ? -Math.PI / 2 : Math.PI / 2;
    root.add(wr);
  }

  // Framed vintage holiday film posters lining the velvet walls
  const posterColors = ['#4d1724', '#16382f', '#1c2b48'];
  for (const sx of [-1, 1]) {
    [-4.2, 0.5, 5.2].forEach((pz, pi) => {
      const frame = new THREE.Mesh(new THREE.BoxGeometry(0.08, 1.85, 1.28), mats.brassMat);
      frame.position.set(sx * (W / 2 - 0.14), 2.55, pz);
      const canvas = new THREE.Mesh(
        new THREE.PlaneGeometry(1.06, 1.6),
        new THREE.MeshStandardMaterial({ color: posterColors[(pi + (sx > 0 ? 1 : 0)) % 3], roughness: 0.7 })
      );
      canvas.position.set(sx * (W / 2 - 0.19), 2.55, pz);
      canvas.rotation.y = sx > 0 ? -Math.PI / 2 : Math.PI / 2;
      root.add(frame, canvas);
    });
  }

  // Realistically proportioned plush Victorian velvet theater seats (knee height cushion ~0.42m,
  // natural backrest height ~1.06m, slim walnut armrests & brass aisle step lamps!)
  const makeVelvetSeat = () => {
    const sg = new THREE.Group();
    const base = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.34, 0.44), mats.darkWoodMat);
    base.position.set(0, 0.17, 0.02);
    const cushion = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.14, 0.52), velvetSeatMat);
    cushion.position.set(0, 0.41, -0.02);
    const frontRoll = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.62, 10), velvetSeatMat);
    frontRoll.rotation.z = Math.PI / 2;
    frontRoll.position.set(0, 0.41, -0.27);
    const backrest = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.66, 0.13), velvetSeatMat);
    backrest.position.set(0, 0.77, 0.24);
    backrest.rotation.x = 0.1;
    const headTrim = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.06, 0.14), mats.brassMat);
    headTrim.position.set(0, 1.09, 0.28);
    const armL = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.24, 0.48), mats.darkWoodMat);
    armL.position.set(-0.33, 0.52, 0.01);
    const armCapL = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.04, 0.5), mats.brassMat);
    armCapL.position.set(-0.33, 0.64, 0.01);
    const armR = armL.clone();
    armR.position.x = 0.33;
    const armCapR = armCapL.clone();
    armCapR.position.x = 0.33;
    sg.add(base, cushion, frontRoll, backrest, headTrim, armL, armCapL, armR, armCapR);
    return sg;
  };

  const seatXs = [-3.3, -1.9, 1.9, 3.3];
  const rowZs = [-0.6, 2.5];
  rowZs.forEach((rz, rIdx) => {
    const riserH = rIdx * 0.24;
    const riser = new THREE.Mesh(
      new THREE.BoxGeometry(W - 1.2, riserH + 0.08, 2.2),
      new THREE.MeshStandardMaterial({ color: '#261418', roughness: 0.9 })
    );
    riser.position.set(0, riserH * 0.5, rz + 0.1);
    root.add(riser);
    // Warm brass riser nose edging & glowing amber aisle marker lamps
    if (rIdx > 0) {
      const nosing = new THREE.Mesh(new THREE.BoxGeometry(W - 1.2, 0.04, 0.08), mats.brassMat);
      nosing.position.set(0, riserH + 0.02, rz - 0.99);
      root.add(nosing);
    }
    for (const ax of [-1.42, 1.42]) {
      const aisleLamp = new THREE.Mesh(
        new THREE.BoxGeometry(0.08, 0.12, 0.08),
        new THREE.MeshStandardMaterial({ color: '#ffe5a3', emissive: '#ffaa38', emissiveIntensity: 1.9 })
      );
      aisleLamp.position.set(ax, riserH + 0.26, rz - 0.26);
      root.add(aisleLamp);
    }
    seatXs.forEach((sx) => {
      const seat = makeVelvetSeat();
      seat.position.set(sx, riserH, rz);
      root.add(seat);
    });
  });

  // Illuminated EXIT doorway on back (+Z) wall
  const exitDoor = new THREE.Mesh(new THREE.BoxGeometry(1.75, 2.6, 0.18), mats.darkWoodMat);
  exitDoor.position.set(0, 1.3, D / 2 - 0.26);
  const exitCanvas = document.createElement('canvas');
  exitCanvas.width = 160;
  exitCanvas.height = 56;
  const ectx = exitCanvas.getContext('2d')!;
  ectx.fillStyle = '#153b2b';
  ectx.fillRect(0, 0, 160, 56);
  ectx.strokeStyle = '#d8b468';
  ectx.lineWidth = 4;
  ectx.strokeRect(2, 2, 156, 52);
  ectx.fillStyle = '#f8f0da';
  ectx.font = 'bold 28px Georgia, serif';
  ectx.textAlign = 'center';
  ectx.textBaseline = 'middle';
  ectx.fillText('EXIT', 80, 30);
  const exitTex = new THREE.CanvasTexture(exitCanvas);
  exitTex.colorSpace = THREE.SRGBColorSpace;
  const exitSign = new THREE.Mesh(
    new THREE.PlaneGeometry(1.05, 0.36),
    new THREE.MeshStandardMaterial({ map: exitTex, emissive: '#6ad99b', emissiveMap: exitTex, emissiveIntensity: 0.65 })
  );
  exitSign.rotation.y = Math.PI;
  exitSign.position.set(0, 2.95, D / 2 - 0.28);
  root.add(exitDoor, exitSign);

  // Playback state
  let playing = true;
  let filmIndex = 0;
  let filmTime = 0;
  let isActive = false;
  let drawAccum = 0;

  const renderScreen = () => {
    const film = CINEMA_FILMS[filmIndex] ?? CINEMA_FILMS[0];
    drawFilmFrame(sctx, 512, 288, film.id, filmTime, film.durationSec);
    screenTex.needsUpdate = true;
  };

  return {
    root,
    origin: CINEMA_ORIGIN.clone(),
    setPlaying: (p: boolean) => { playing = p; },
    replay: () => {
      filmTime = 0;
      playing = true;
      renderScreen();
    },
    selectFilm: (idx: number) => {
      filmIndex = ((idx % CINEMA_FILMS.length) + CINEMA_FILMS.length) % CINEMA_FILMS.length;
      filmTime = 0;
      playing = true;
      renderScreen();
    },
    nextFilm: () => {
      filmIndex = (filmIndex + 1) % CINEMA_FILMS.length;
      filmTime = 0;
      playing = true;
      renderScreen();
    },
    setActive: (active: boolean) => {
      isActive = active;
      if (active) renderScreen();
    },
    getState: () => {
      const film = CINEMA_FILMS[filmIndex] ?? CINEMA_FILMS[0];
      return {
        playing,
        filmIndex,
        filmTitle: film.title,
        filmCount: CINEMA_FILMS.length,
        progress: Math.max(0, Math.min(1, filmTime / film.durationSec)),
        filmTime,
      };
    },
    update: (dt: number, elapsed: number) => {
      if (!isActive) return;
      const film = CINEMA_FILMS[filmIndex] ?? CINEMA_FILMS[0];
      if (playing) {
        filmTime = (filmTime + dt) % film.durationSec;
      }
      // Redraw canvas texture smoothly ~20 fps while active (silky & light on GPU)
      drawAccum += dt;
      if (drawAccum >= 0.05) {
        drawAccum = 0;
        renderScreen();
      }
      // Dim warm auditorium sconces softly while film is playing, brighten slightly when paused
      const targetSconce = playing ? 3.2 : 10.5;
      sconceLights.forEach((l) => {
        l.intensity += (targetSconce - l.intensity) * Math.min(1, dt * 4);
      });
      sconceBulbs.forEach((b) => {
        (b.material as THREE.MeshStandardMaterial).emissiveIntensity = playing ? 0.65 : 2.1;
      });
      screenGlow.intensity = 12 + Math.sin(elapsed * 2.4) * 1.4;
      beamMat.opacity = playing ? 0.055 + Math.sin(elapsed * 3.1) * 0.008 : 0.012;
    },
    dispose: () => {
      screenTex.dispose();
      exitTex.dispose();
    },
  };
}
