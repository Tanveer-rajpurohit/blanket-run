/** Things drawn from straight above: the scooter and its rider, blankets, people. */

export const BLANKETS = ["#e58f4a", "#7fb6d6", "#d9644a", "#8fc3a5", "#f0cf86"] as const;
type Ctx = CanvasRenderingContext2D;

function round(c: Ctx, x: number, y: number, w: number, h: number, r: number) {
  c.beginPath();
  c.roundRect(x, y, w, h, r);
}

/** One folded blanket, seen from above: a soft rectangle with a fold, a hem and a stripe. */
export function blanket(c: Ctx, color: string, w = 26, h = 22) {
  round(c, -w / 2 + 1, -h / 2 + 1.4, w, h, 3.4);
  c.fillStyle = "rgb(8 16 30 / 0.34)";
  c.fill();
  round(c, -w / 2, -h / 2, w, h, 3.4);
  c.fillStyle = color;
  c.fill();
  c.save();
  c.clip();
  c.fillStyle = "rgb(255 255 255 / 0.34)";
  c.fillRect(-w / 2 + 4, -h / 2, 1.6, h);
  c.fillRect(-w / 2 + 7.4, -h / 2, 1.6, h);
  c.fillStyle = "rgb(20 20 40 / 0.16)";
  c.fillRect(w / 2 - 5, -h / 2, 5, h);
  c.fillStyle = "rgb(255 255 255 / 0.2)";
  c.fillRect(-w / 2, -h / 2, w, 2);
  c.restore();
}

export interface ScooterLook { body: string; bodyDark: string; jacket: string; jacketDark: string; helmet: string; scarf: string }
export const OURS: ScooterLook = { body: "#f3f6f8", bodyDark: "#a9c3d4", jacket: "#e07a35", jacketDark: "#a94f1c", helmet: "#2f7fb5", scarf: "#f6d08a" };
export const THEIRS: ScooterLook = { body: "#d7b35c", bodyDark: "#93702a", jacket: "#5a6f88", jacketDark: "#37485c", helmet: "#e9e4da", scarf: "#c96b55" };

/** Drawn facing +x, about 100 units long, centred on the seat. `load` is how many blankets are on the rack. */
export function scooter(c: Ctx, look: ScooterLook, o: { t: number; speed: number; steer: number; load: number; lit: number }) {
  const limb = (color: string, width: number, ...p: number[]) => {
    c.strokeStyle = color;
    c.lineWidth = width;
    c.beginPath();
    c.moveTo(p[0]!, p[1]!);
    c.quadraticCurveTo(p[2]!, p[3]!, p[4]!, p[5]!);
    c.stroke();
  };
  c.lineCap = "round";
  c.lineJoin = "round";

  // Contact shadow, pushed away from the lamp side.
  c.fillStyle = "rgb(6 12 26 / 0.42)";
  c.beginPath();
  c.ellipse(-3, 7, 55, 20, 0, 0, 7);
  c.fill();

  // Wheels
  c.fillStyle = "#12161d";
  round(c, -50, -4.5, 20, 9, 4);
  c.fill();
  c.save();
  c.translate(38, 0);
  c.rotate(o.steer);
  round(c, -8, -4, 22, 8, 4);
  c.fill();
  // Front mudguard
  const guard = c.createLinearGradient(0, -8, 0, 8);
  guard.addColorStop(0, "#ffffff");
  guard.addColorStop(0.45, look.body);
  guard.addColorStop(1, look.bodyDark);
  c.fillStyle = guard;
  c.beginPath();
  c.moveTo(-10, -7);
  c.quadraticCurveTo(8, -8, 12, 0);
  c.quadraticCurveTo(8, 8, -10, 7);
  c.closePath();
  c.fill();
  c.restore();

  // Footboard, with two grip strips
  c.fillStyle = "#2b333d";
  round(c, -8, -12, 34, 24, 4);
  c.fill();
  c.fillStyle = "#4b5763";
  c.fillRect(2, -8, 14, 1.6);
  c.fillRect(2, 6.4, 14, 1.6);

  // Rear body: two rounded cowls
  const cowl = c.createLinearGradient(0, -17, 0, 17);
  cowl.addColorStop(0, "#ffffff");
  cowl.addColorStop(0.3, look.body);
  cowl.addColorStop(1, look.bodyDark);
  c.fillStyle = cowl;
  c.beginPath();
  c.moveTo(-2, -12);
  c.bezierCurveTo(-12, -19, -38, -18, -46, -8);
  c.quadraticCurveTo(-50, 0, -46, 8);
  c.bezierCurveTo(-38, 18, -12, 19, -2, 12);
  c.closePath();
  c.fill();
  c.strokeStyle = "rgb(20 40 60 / 0.35)";
  c.lineWidth = 0.8;
  c.stroke();
  // Tail lamp and indicators
  c.fillStyle = "#e5412d";
  round(c, -50.5, -5, 4, 10, 2);
  c.fill();
  c.fillStyle = "#f0a23c";
  c.beginPath();
  c.arc(-45, -11, 1.9, 0, 7);
  c.arc(-45, 11, 1.9, 0, 7);
  c.fill();
  // Seat
  c.fillStyle = "#33261f";
  round(c, -34, -8.5, 36, 17, 7);
  c.fill();
  c.strokeStyle = "rgb(255 255 255 / 0.14)";
  c.stroke();

  // Leg shield and headlamp housing
  c.save();
  c.translate(25, 0);
  c.rotate(o.steer * 0.5);
  const shield = c.createLinearGradient(0, -17, 0, 17);
  shield.addColorStop(0, "#ffffff");
  shield.addColorStop(0.4, look.body);
  shield.addColorStop(1, look.bodyDark);
  c.fillStyle = shield;
  c.beginPath();
  c.moveTo(-4, -16);
  c.quadraticCurveTo(9, -13, 11, 0);
  c.quadraticCurveTo(9, 13, -4, 16);
  c.quadraticCurveTo(2, 0, -4, -16);
  c.fill();
  c.stroke();
  // Handlebar, mirrors
  limb("#39434e", 3.4, -5, -21, 6, 0, -5, 21);
  limb("#14181e", 5, -8, -20.5, -6, -19.5, -4, -18);
  limb("#14181e", 5, -8, 20.5, -6, 19.5, -4, 18);
  limb("#55616d", 1.2, -1, -16, 2, -21, 3, -25);
  limb("#55616d", 1.2, -1, 16, 2, 21, 3, 25);
  for (const side of [-1, 1]) {
    c.fillStyle = "#222a33";
    c.beginPath();
    c.ellipse(3, side * 26, 2.6, 4.6, 0, 0, 7);
    c.fill();
    c.fillStyle = "#9cc4dd";
    c.beginPath();
    c.ellipse(2.4, side * 26, 1.2, 3.4, 0, 0, 7);
    c.fill();
  }
  c.fillStyle = o.lit > 0 ? "#fff3cf" : "#dfe7ec";
  c.beginPath();
  c.ellipse(9, 0, 3.4, 5.4, 0, 0, 7);
  c.fill();
  c.restore();

  // Rack and whatever is strapped on it
  c.strokeStyle = "#59656f";
  c.lineWidth = 1.8;
  round(c, -66, -11, 24, 22, 3);
  c.stroke();
  c.beginPath();
  c.moveTo(-60, -11); c.lineTo(-60, 11); c.moveTo(-53, -11); c.lineTo(-53, 11);
  c.stroke();

  // Legs, then torso
  limb("#27313f", 9, -10, -8, 4, -14, 13, -8.5);
  limb("#27313f", 9, -10, 8, 4, 14, 13, 8.5);
  c.fillStyle = "#171a20";
  round(c, 10, -12, 12, 7, 3);
  c.fill();
  round(c, 10, 5, 12, 7, 3);
  c.fill();

  // Scarf streams out with speed
  const flow = 12 + o.speed * 26;
  c.strokeStyle = look.scarf;
  c.lineWidth = 5.5;
  c.beginPath();
  for (let i = 0; i <= 8; i++) {
    const k = i / 8;
    const y = Math.sin(o.t * (3 + o.speed * 9) - k * 5) * k * (3 + o.speed * 4) + 4;
    if (i) c.lineTo(-9 - flow * k, y);
    else c.moveTo(-9, y);
  }
  c.stroke();

  for (let i = 0; i < Math.floor(o.load); i++) {
    c.save();
    c.translate(-54 - i * 0.7, (i % 2 ? 1 : -1) * 0.8 - i * 1.5);
    c.rotate(((i * 37) % 7) * 0.012 - 0.03);
    c.scale(1 + i * 0.035, 1 + i * 0.035);
    blanket(c, BLANKETS[i % BLANKETS.length]!, 25, 27);
    c.restore();
  }
  if (o.load >= 5) {
    c.strokeStyle = "rgb(30 30 40 / 0.75)";
    c.lineWidth = 1.5;
    c.beginPath();
    c.moveTo(-63, -21); c.lineTo(-63, 8); c.moveTo(-50, -21); c.lineTo(-50, 8);
    c.stroke();
  }

  const torso = c.createRadialGradient(-7, -7, 2, -9, 0, 20);
  torso.addColorStop(0, look.jacket);
  torso.addColorStop(1, look.jacketDark);
  limb(look.jacketDark, 9, -8, -12, 4, -23, 17, -19);
  limb(look.jacketDark, 9, -8, 12, 4, 23, 17, 19);
  limb(look.jacket, 5.5, -8, -13, 4, -23.5, 16, -20);
  limb("#1b1f27", 7, 16, -19, 18, -19.5, 19, -19.5);
  limb("#1b1f27", 7, 16, 19, 18, 19.5, 19, 19.5);
  c.fillStyle = torso;
  c.beginPath();
  c.ellipse(-10, 0, 11.5, 18, 0, 0, 7);
  c.fill();
  c.strokeStyle = "rgb(0 0 0 / 0.2)";
  c.lineWidth = 0.9;
  c.beginPath();
  c.arc(-40, 0, 27, -0.5, 0.5);
  c.stroke();
  // Scarf collar
  c.strokeStyle = look.scarf;
  c.lineWidth = 4.5;
  c.beginPath();
  c.arc(-5, 0, 9.6, 1.4, 4.9);
  c.stroke();

  // Helmet: shell, stripe, visor, highlight
  c.fillStyle = "rgb(0 0 0 / 0.28)";
  c.beginPath();
  c.ellipse(-3.4, 1.8, 12, 11, 0, 0, 7);
  c.fill();
  c.fillStyle = look.helmet;
  c.beginPath();
  c.ellipse(-3, 0, 11.6, 10.4, 0, 0, 7);
  c.fill();
  c.save();
  c.clip();
  c.fillStyle = "rgb(255 255 255 / 0.85)";
  c.fillRect(-16, -2.1, 22, 4.2);
  c.fillStyle = "#10151c";
  c.beginPath();
  c.ellipse(9, 0, 6.6, 9.6, 0, 0, 7);
  c.fill();
  c.restore();
  c.fillStyle = "rgb(255 255 255 / 0.42)";
  c.beginPath();
  c.ellipse(-5.5, -5.6, 4.6, 2, -0.3, 0, 7);
  c.fill();
}

/** Someone standing, seen from above, facing down the page. `wrap` from 0 to 1 puts a blanket round their shoulders. */
export function person(c: Ctx, o: { coat: string; hat: string; wrap: number; color: string }) {
  c.fillStyle = "rgb(6 12 26 / 0.26)";
  c.beginPath();
  c.ellipse(0.8, 1.4, 10.6, 6.4, 0, 0, 7);
  c.fill();
  // Arms held in front against the cold, then shoulders
  c.lineCap = "round";
  c.strokeStyle = o.coat;
  c.lineWidth = 4;
  c.beginPath();
  c.moveTo(-7, 1); c.quadraticCurveTo(-7.5, 6, -2, 6.6);
  c.moveTo(7, 1); c.quadraticCurveTo(7.5, 6, 2, 6.6);
  c.stroke();
  c.fillStyle = "#d9a583";
  c.beginPath();
  c.arc(-0.9, 6.8, 1.5, 0, 7);
  c.arc(1.1, 6.6, 1.5, 0, 7);
  c.fill();
  c.fillStyle = o.coat;
  c.beginPath();
  c.roundRect(-10, -4.6, 20, 9, 4.5);
  c.fill();
  c.strokeStyle = "rgb(0 0 0 / 0.18)";
  c.lineWidth = 0.7;
  c.beginPath();
  c.moveTo(-5.4, -4); c.lineTo(-5.4, 4); c.moveTo(5.4, -4); c.lineTo(5.4, 4);
  c.stroke();
  if (o.wrap > 0) {
    c.save();
    c.scale(0.6 + 0.4 * o.wrap, 0.6 + 0.4 * o.wrap);
    c.globalAlpha *= Math.min(1, o.wrap * 1.6);
    c.fillStyle = o.color;
    c.beginPath();
    c.moveTo(-12.5, -0.5);
    c.bezierCurveTo(-12.5, -9.5, 12.5, -9.5, 12.5, -0.5);
    c.bezierCurveTo(12.5, 7, 5, 10.5, 0.4, 8.6);
    c.lineTo(0, 5.4);
    c.lineTo(-0.4, 8.6);
    c.bezierCurveTo(-5, 10.5, -12.5, 7, -12.5, -0.5);
    c.fill();
    c.strokeStyle = "rgb(255 255 255 / 0.6)";
    c.lineWidth = 1;
    for (const k of [0.86, 0.7]) {
      c.beginPath();
      c.moveTo(-12.5 * k, 0);
      c.bezierCurveTo(-12.5 * k, -9.5 * k, 12.5 * k, -9.5 * k, 12.5 * k, 0);
      c.stroke();
    }
    c.restore();
  }
  // Woollen cap: face just showing under the brim, ribs, a bobble
  c.fillStyle = "#c98f6b";
  c.beginPath();
  c.ellipse(0, 2, 4, 3.8, 0, 0, 7);
  c.fill();
  c.fillStyle = o.hat;
  c.beginPath();
  c.ellipse(0, -0.4, 5.1, 4.9, 0, 0, 7);
  c.fill();
  c.strokeStyle = "rgb(0 0 0 / 0.2)";
  c.lineWidth = 0.55;
  c.beginPath();
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    c.moveTo(Math.cos(a) * 1.8, -0.4 + Math.sin(a) * 1.8);
    c.lineTo(Math.cos(a) * 4.9, -0.4 + Math.sin(a) * 4.7);
  }
  c.stroke();
  c.fillStyle = "#f7f2ea";
  c.beginPath();
  c.arc(0, -0.6, 1.8, 0, 7);
  c.fill();
}
