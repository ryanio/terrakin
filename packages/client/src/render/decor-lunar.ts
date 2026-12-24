import { WOOD_DARK } from "@terrakin/ui/brand";
import { LUNAR_HEX } from "@terrakin/ui/looks";

// ---------- Lunar New Year's decor (RFC 0035) ----------

const K = LUNAR_HEX;

/** A round red silk lantern with gold ribs and a tassel, hanging from a post. */
export function paintRedLantern(
  ctx: CanvasRenderingContext2D,
  left: number,
  top: number,
  size: number,
) {
  const x = (f: number) => left + size * f;
  const y = (f: number) => top + size * f;
  ctx.strokeStyle = WOOD_DARK;
  ctx.lineWidth = Math.max(1.5, size * 0.06);
  ctx.beginPath();
  ctx.moveTo(x(0.2), y(0.92));
  ctx.lineTo(x(0.2), y(0.1));
  ctx.lineTo(x(0.5), y(0.1));
  ctx.lineTo(x(0.5), y(0.2));
  ctx.stroke();
  ctx.fillStyle = K.silk;
  ctx.strokeStyle = K.silkDark;
  ctx.lineWidth = Math.max(1, size / 30);
  ctx.beginPath();
  ctx.ellipse(x(0.5), y(0.44), size * 0.25, size * 0.2, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.strokeStyle = K.gold;
  ctx.lineWidth = Math.max(0.75, size * 0.025);
  ctx.beginPath();
  for (const bow of [-0.17, 0, 0.17]) {
    ctx.moveTo(x(0.5 + bow * 0.4), y(0.25));
    ctx.quadraticCurveTo(x(0.5 + bow), y(0.44), x(0.5 + bow * 0.4), y(0.63));
  }
  ctx.stroke();
  ctx.fillStyle = K.gold;
  ctx.fillRect(x(0.39), y(0.2), size * 0.22, size * 0.06);
  ctx.fillRect(x(0.39), y(0.62), size * 0.22, size * 0.06);
  ctx.strokeStyle = K.goldDark;
  ctx.lineWidth = Math.max(1, size * 0.05);
  ctx.beginPath();
  ctx.moveTo(x(0.5), y(0.68));
  ctx.lineTo(x(0.5), y(0.84));
  ctx.stroke();
}
