import { HERO_PROFILES, SLOT_CONTROLS } from './assets';
import { TILE_SIZE, WORLD_HEIGHT, WORLD_WIDTH } from './levels';
import { tileCenter } from './rules';
import type {
  CollectibleItem,
  HazardEntity,
  InteractiveStation,
  LevelDefinition,
  PlayerEntity,
  PressurePlate,
  WasteCategory,
} from './types';

export interface Particle {
  active: boolean;
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  size: number;
  color: string;
}

export interface FloatingText {
  active: boolean;
  x: number;
  y: number;
  vy: number;
  life: number;
  maxLife: number;
  text: string;
  color: string;
}

const MAX_PARTICLES = 120;
const MAX_FLOATING_TEXTS = 18;

export class WorldEffectsPool {
  public readonly particles: Particle[] = Array.from({ length: MAX_PARTICLES }, () => ({
    active: false,
    x: 0,
    y: 0,
    vx: 0,
    vy: 0,
    life: 0,
    maxLife: 1,
    size: 4,
    color: '#fbbf24',
  }));

  public readonly texts: FloatingText[] = Array.from({ length: MAX_FLOATING_TEXTS }, () => ({
    active: false,
    x: 0,
    y: 0,
    vy: -32,
    life: 0,
    maxLife: 1,
    text: '',
    color: '#ffffff',
  }));

  private particleCursor = 0;
  private textCursor = 0;

  public clear(): void {
    for (const p of this.particles) p.active = false;
    for (const t of this.texts) t.active = false;
  }

  public burst(x: number, y: number, color: string, count: number, speed = 110): void {
    for (let i = 0; i < count; i++) {
      const p = this.particles[this.particleCursor];
      this.particleCursor = (this.particleCursor + 1) % MAX_PARTICLES;
      const angle = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.5;
      const mag = speed * (0.45 + Math.random() * 0.7);
      p.active = true;
      p.x = x;
      p.y = y;
      p.vx = Math.cos(angle) * mag;
      p.vy = Math.sin(angle) * mag;
      p.life = 0;
      p.maxLife = 0.38 + Math.random() * 0.32;
      p.size = 3 + Math.random() * 4;
      p.color = color;
    }
  }

  public spawnText(x: number, y: number, text: string, color = '#fef08a'): void {
    const t = this.texts[this.textCursor];
    this.textCursor = (this.textCursor + 1) % MAX_FLOATING_TEXTS;
    t.active = true;
    t.x = x;
    t.y = y;
    t.vy = -42;
    t.life = 0;
    t.maxLife = 1.15;
    t.text = text;
    t.color = color;
  }

  public update(dt: number): void {
    for (const p of this.particles) {
      if (!p.active) continue;
      p.life += dt;
      if (p.life >= p.maxLife) {
        p.active = false;
        continue;
      }
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vx *= 0.94;
      p.vy *= 0.94;
    }

    for (const t of this.texts) {
      if (!t.active) continue;
      t.life += dt;
      if (t.life >= t.maxLife) {
        t.active = false;
        continue;
      }
      t.y += t.vy * dt;
      t.vy *= 0.96;
    }
  }
}

export interface RenderWorldState {
  level: LevelDefinition;
  players: PlayerEntity[];
  plates: PressurePlate[];
  stations: InteractiveStation[];
  collectibles: CollectibleItem[];
  hazards: HazardEntity[];
  effects: WorldEffectsPool;
  gateOpen: boolean;
  time: number;
  shakeX: number;
  shakeY: number;
  nearbyStationBySlot: Map<number, string>;
}

function wasteCategoryVisual(category?: WasteCategory): { fill: string; stroke: string; short: string } {
  if (category === 'organik') return { fill: '#22c55e', stroke: '#14532d', short: 'ORGANIK' };
  if (category === 'daur_ulang') return { fill: '#eab308', stroke: '#713f12', short: 'DAUR ULANG' };
  return { fill: '#ef4444', stroke: '#7f1d1d', short: 'LIMBAH B3' };
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
): void {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
}

let cachedLevelId: string | null = null;
let cachedStaticLayer: HTMLCanvasElement | null = null;

function getStaticTilemapLayer(level: LevelDefinition): HTMLCanvasElement {
  if (cachedStaticLayer && cachedLevelId === level.id) {
    return cachedStaticLayer;
  }

  const off = document.createElement('canvas');
  off.width = WORLD_WIDTH;
  off.height = WORLD_HEIGHT;
  const octx = off.getContext('2d');
  if (!octx) return off;

  for (let ty = 0; ty < level.gridHeight; ty++) {
    for (let tx = 0; tx < level.gridWidth; tx++) {
      const tile = level.tiles[ty][tx];
      const px = tx * TILE_SIZE;
      const py = ty * TILE_SIZE;

      if (tile === 0 || tile === 3) {
        const checker = (tx + ty) % 2 === 0;
        octx.fillStyle = tile === 3 ? level.palette.path : checker ? level.palette.floorA : level.palette.floorB;
        octx.fillRect(px, py, TILE_SIZE, TILE_SIZE);

        octx.strokeStyle = 'rgba(30, 41, 59, 0.06)';
        octx.lineWidth = 1;
        octx.strokeRect(px + 0.5, py + 0.5, TILE_SIZE - 1, TILE_SIZE - 1);

        if (tile === 3) {
          octx.fillStyle = 'rgba(255, 255, 255, 0.14)';
          octx.fillRect(px + 8, py + 8, TILE_SIZE - 16, 4);
        }
      } else if (tile === 2) {
        octx.fillStyle = '#0ea5e9';
        octx.fillRect(px, py, TILE_SIZE, TILE_SIZE);
        octx.strokeStyle = 'rgba(12, 74, 110, 0.25)';
        octx.lineWidth = 2;
        octx.strokeRect(px + 1, py + 1, TILE_SIZE - 2, TILE_SIZE - 2);
      } else if (tile === 1) {
        octx.fillStyle = level.palette.wallSide;
        octx.fillRect(px, py, TILE_SIZE, TILE_SIZE);
        octx.fillStyle = level.palette.wallTop;
        octx.fillRect(px + 2, py + 2, TILE_SIZE - 4, TILE_SIZE - 14);
        octx.fillStyle = 'rgba(255, 255, 255, 0.12)';
        octx.fillRect(px + 4, py + 4, TILE_SIZE - 8, 5);

        if (level.id === 'eco' && (tx + ty) % 3 === 0) {
          octx.fillStyle = '#4ade80';
          octx.beginPath();
          octx.arc(px + TILE_SIZE * 0.5, py + 24, 12, 0, Math.PI * 2);
          octx.fill();
        } else if (level.id === 'history' && (tx + ty) % 2 === 0) {
          octx.strokeStyle = 'rgba(251, 191, 36, 0.28)';
          octx.lineWidth = 2;
          octx.strokeRect(px + 12, py + 12, TILE_SIZE - 24, TILE_SIZE - 34);
        }
      }
    }
  }

  cachedLevelId = level.id;
  cachedStaticLayer = off;
  return off;
}

function drawVectorLock(ctx: CanvasRenderingContext2D, cx: number, cy: number): void {
  ctx.save();
  // Shackle
  ctx.beginPath();
  ctx.arc(cx, cy - 5, 6.5, Math.PI, Math.PI * 2);
  ctx.lineWidth = 3;
  ctx.strokeStyle = '#e2e8f0';
  ctx.stroke();

  // Body
  drawRoundedRect(ctx, cx - 9, cy - 4, 18, 14, 3);
  ctx.fillStyle = '#f59e0b';
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = '#1e293b';
  ctx.stroke();

  // Keyhole
  ctx.fillStyle = '#1e293b';
  ctx.beginPath();
  ctx.arc(cx, cy + 2, 2.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

export function renderGameWorld(
  ctx: CanvasRenderingContext2D,
  canvasWidth: number,
  canvasHeight: number,
  state: RenderWorldState
): { offsetX: number; offsetY: number; scale: number } {
  const { level, players, plates, stations, collectibles, hazards, effects, gateOpen, time, shakeX, shakeY } =
    state;

  // Fill letterbox / ambient canvas background in world tone
  ctx.fillStyle = level.palette.ambientBg;
  ctx.fillRect(0, 0, canvasWidth, canvasHeight);

  // Compute uniform scale that keeps the full 1280x768 world crisp with slight safe frame
  const scale = Math.min(canvasWidth / WORLD_WIDTH, canvasHeight / WORLD_HEIGHT);
  const offsetX = (canvasWidth - WORLD_WIDTH * scale) * 0.5;
  const offsetY = (canvasHeight - WORLD_HEIGHT * scale) * 0.5;

  ctx.save();
  ctx.translate(offsetX + shakeX * scale, offsetY + shakeY * scale);
  ctx.scale(scale, scale);

  // 1. Pre-rendered Static Tilemap Blit (1 drawImage call instead of 240+ per-tile strokes)
  const staticLayer = getStaticTilemapLayer(level);
  ctx.drawImage(staticLayer, 0, 0);

  // Subtle animated shimmer only on water tiles
  for (let ty = 0; ty < level.gridHeight; ty++) {
    for (let tx = 0; tx < level.gridWidth; tx++) {
      if (level.tiles[ty][tx] !== 2) continue;
      const px = tx * TILE_SIZE;
      const py = ty * TILE_SIZE;
      const wave = Math.sin(time * 2.4 + tx * 0.9 + ty * 0.6) * 4;
      ctx.fillStyle = 'rgba(224, 242, 254, 0.36)';
      ctx.fillRect(px + 8 + wave, py + 16, 26, 4);
      ctx.fillRect(px + 24 - wave, py + 40, 22, 4);
    }
  }

  // 2. Co-op Energy Lines linking Pressure Plates to Locked Stations
  for (const st of stations) {
    if (!st.lockedByGroup) continue;
    const sc = tileCenter(st.tx, st.ty);
    const linkedPlates = plates.filter((pl) => pl.pairGroup === st.lockedByGroup);
    for (const pl of linkedPlates) {
      const pc = tileCenter(pl.tx, pl.ty);
      ctx.save();
      ctx.beginPath();
      ctx.moveTo(pc.x, pc.y);
      ctx.lineTo(sc.x, sc.y);
      ctx.strokeStyle = st.unlocked
        ? 'rgba(34, 197, 94, 0.65)'
        : pl.pressed
          ? 'rgba(56, 189, 248, 0.85)'
          : 'rgba(100, 116, 139, 0.35)';
      ctx.lineWidth = st.unlocked ? 5 : 4;
      ctx.setLineDash(st.unlocked ? [] : [10, 8]);
      ctx.lineDashOffset = -time * 28;
      ctx.stroke();
      ctx.restore();
    }
  }

  // 3. Pressure Plates
  for (const plate of plates) {
    const c = tileCenter(plate.tx, plate.ty);
    ctx.save();
    drawRoundedRect(ctx, c.x - 24, c.y - 24, 48, 48, 10);
    ctx.fillStyle = plate.pressed ? '#22c55e' : '#334155';
    ctx.fill();
    ctx.lineWidth = 3;
    ctx.strokeStyle = plate.pressed ? '#dcfce7' : '#38bdf8';
    ctx.stroke();

    // Inner rune ring
    ctx.beginPath();
    ctx.arc(c.x, c.y, 12, 0, Math.PI * 2);
    ctx.fillStyle = plate.pressed ? '#bbf7d0' : 'rgba(56, 189, 248, 0.35)';
    ctx.fill();

    // Label below plate
    ctx.font = '700 11px "Plus Jakarta Sans", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillStyle = '#0f172a';
    ctx.fillText(plate.pressed ? 'AKTIF' : 'INJAK', c.x, c.y + 37);
    ctx.restore();
  }

  // 4. Interactive Stations (Quiz Pedestals, Recycling Bins, Portal Gate)
  for (const st of stations) {
    const c = tileCenter(st.tx, st.ty);
    const pulse = 0.5 + 0.5 * Math.sin(time * 4.2);

    if (st.kind === 'gate') {
      // Grand Portal Gate at the top center (widened for generous text padding)
      ctx.save();
      drawRoundedRect(ctx, c.x - 74, c.y - 28, 148, 56, 14);
      ctx.fillStyle = gateOpen ? '#15803d' : '#334155';
      ctx.fill();
      ctx.lineWidth = 4;
      ctx.strokeStyle = gateOpen ? '#fde047' : '#cbd5e1';
      ctx.stroke();

      // Glowing portal core
      drawRoundedRect(ctx, c.x - 62, c.y - 18, 124, 36, 9);
      ctx.fillStyle = gateOpen
        ? `rgba(250, 204, 21, ${0.58 + pulse * 0.34})`
        : 'rgba(15, 23, 42, 0.72)';
      ctx.fill();

      ctx.font = '800 12px "Bricolage Grotesque", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillStyle = gateOpen ? '#0f172a' : '#f8fafc';
      ctx.fillText(gateOpen ? 'GERBANG TERBUKA' : 'BUTUH 3 KUNCI', c.x, c.y + 4);
      ctx.restore();
    } else if (st.kind === 'bin') {
      const vis = wasteCategoryVisual(st.binCategory);
      ctx.save();
      drawRoundedRect(ctx, c.x - 26, c.y - 24, 52, 48, 10);
      ctx.fillStyle = vis.fill;
      ctx.fill();
      ctx.lineWidth = 3;
      ctx.strokeStyle = vis.stroke;
      ctx.stroke();

      // Bin lid detail
      ctx.fillStyle = 'rgba(255, 255, 255, 0.35)';
      ctx.fillRect(c.x - 18, c.y - 16, 36, 7);

      // Clear text label (non-hue-only affordance)
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(c.x - 34, c.y + 24, 68, 17);
      ctx.font = '700 10px "Plus Jakarta Sans", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillStyle = '#ffffff';
      ctx.fillText(vis.short, c.x, c.y + 36);
      ctx.restore();
    } else if (st.kind === 'quiz') {
      ctx.save();
      // Pulsing interaction aura when available
      if (!st.solved && st.unlocked) {
        ctx.beginPath();
        ctx.arc(c.x, c.y, 31 + pulse * 5, 0, Math.PI * 2);
        ctx.strokeStyle = `rgba(245, 158, 11, ${0.35 + pulse * 0.45})`;
        ctx.lineWidth = 3;
        ctx.stroke();
      }

      // Pedestal stone base
      drawRoundedRect(ctx, c.x - 24, c.y - 24, 48, 48, 12);
      ctx.fillStyle = st.solved ? '#16a34a' : !st.unlocked ? '#475569' : level.palette.accent;
      ctx.fill();
      ctx.lineWidth = 3;
      ctx.strokeStyle = st.solved ? '#dcfce7' : !st.unlocked ? '#94a3b8' : '#fef08a';
      ctx.stroke();

      // Center symbol (crisp vector lock when locked)
      if (!st.unlocked && !st.solved) {
        drawVectorLock(ctx, c.x, c.y + 1);
      } else {
        ctx.font = '800 22px "Bricolage Grotesque", sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillStyle = '#ffffff';
        ctx.fillText(st.solved ? '✓' : '?', c.x, c.y + 1);
      }

      // Station caption pill-free clean plaque
      ctx.textAlign = 'center';
      ctx.textBaseline = 'alphabetic';
      ctx.font = '700 11px "Plus Jakarta Sans", sans-serif';
      const labelText = st.solved ? 'SELESAI' : !st.unlocked ? 'TERKUNCI (CO-OP)' : st.label;
      const metrics = ctx.measureText(labelText);
      const pw = metrics.width + 12;
      ctx.fillStyle = 'rgba(15, 23, 42, 0.82)';
      drawRoundedRect(ctx, c.x - pw * 0.5, c.y + 27, pw, 18, 5);
      ctx.fill();
      ctx.fillStyle = st.solved ? '#86efac' : '#f8fafc';
      ctx.fillText(labelText, c.x, c.y + 40);
      ctx.restore();
    }
  }

  // 5. Collectibles (Bonus Gems & Eco Waste Items)
  for (const item of collectibles) {
    if (item.collected || item.carriedBySlot != null) continue;
    const c = tileCenter(item.tx, item.ty);
    const bob = Math.sin(time * 4.5 + item.tx) * 4;

    ctx.save();
    if (item.kind === 'gem') {
      // Ground shadow
      ctx.fillStyle = 'rgba(15, 23, 42, 0.22)';
      ctx.beginPath();
      ctx.ellipse(c.x, c.y + 14, 11, 5, 0, 0, Math.PI * 2);
      ctx.fill();

      // Diamond crystal
      ctx.translate(c.x, c.y + bob);
      ctx.beginPath();
      ctx.moveTo(0, -14);
      ctx.lineTo(12, 0);
      ctx.lineTo(0, 14);
      ctx.lineTo(-12, 0);
      ctx.closePath();
      ctx.fillStyle = '#f59e0b';
      ctx.fill();
      ctx.lineWidth = 2.5;
      ctx.strokeStyle = '#fef9c3';
      ctx.stroke();
    } else if (item.kind === 'waste') {
      const vis = wasteCategoryVisual(item.wasteCategory);
      ctx.fillStyle = 'rgba(15, 23, 42, 0.25)';
      ctx.beginPath();
      ctx.ellipse(c.x, c.y + 16, 14, 6, 0, 0, Math.PI * 2);
      ctx.fill();

      ctx.translate(c.x, c.y + bob);
      drawRoundedRect(ctx, -14, -14, 28, 28, 8);
      ctx.fillStyle = vis.fill;
      ctx.fill();
      ctx.lineWidth = 2.5;
      ctx.strokeStyle = '#ffffff';
      ctx.stroke();

      ctx.font = '800 12px "Bricolage Grotesque", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = '#ffffff';
      ctx.fillText(
        item.wasteCategory === 'organik' ? 'O' : item.wasteCategory === 'daur_ulang' ? 'D' : 'B3',
        0,
        1
      );

      // Clear item text tag
      ctx.textBaseline = 'alphabetic';
      ctx.font = '700 10px "Plus Jakarta Sans", sans-serif';
      const tw = ctx.measureText(item.label).width + 10;
      ctx.fillStyle = 'rgba(15, 23, 42, 0.84)';
      drawRoundedRect(ctx, -tw * 0.5, 18, tw, 16, 4);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.fillText(item.label, 0, 29);
    }
    ctx.restore();
  }

  // 6. Telegraphed Hazards (Patrolling Orbs & Timed Lab Steam Vents)
  for (const h of hazards) {
    ctx.save();
    if (h.kind === 'patrol') {
      // Subtle patrol track line so students can read the route fairly
      ctx.beginPath();
      ctx.moveTo(h.startX, h.startY);
      ctx.lineTo(h.endX, h.endY);
      ctx.strokeStyle = 'rgba(220, 38, 38, 0.18)';
      ctx.lineWidth = 4;
      ctx.setLineDash([6, 6]);
      ctx.stroke();
      ctx.setLineDash([]);

      // Orb shadow & body
      ctx.fillStyle = 'rgba(15, 23, 42, 0.25)';
      ctx.beginPath();
      ctx.ellipse(h.x, h.y + 14, 15, 6, 0, 0, Math.PI * 2);
      ctx.fill();

      ctx.beginPath();
      ctx.arc(h.x, h.y, h.radius, 0, Math.PI * 2);
      ctx.fillStyle = '#dc2626';
      ctx.fill();
      ctx.lineWidth = 3;
      ctx.strokeStyle = '#fecaca';
      ctx.stroke();

      // Spinning warning core
      ctx.beginPath();
      ctx.arc(h.x, h.y, 7, 0, Math.PI * 2);
      ctx.fillStyle = '#fef08a';
      ctx.fill();
    } else if (h.kind === 'vent') {
      // Floor grate
      ctx.beginPath();
      ctx.arc(h.x, h.y, 20, 0, Math.PI * 2);
      ctx.fillStyle = '#334155';
      ctx.fill();
      ctx.lineWidth = 2.5;
      ctx.strokeStyle = h.active ? '#ef4444' : h.telegraph > 0 ? '#f59e0b' : '#94a3b8';
      ctx.stroke();

      // Telegraph warning ring before active eruption
      if (h.telegraph > 0 && !h.active) {
        ctx.beginPath();
        ctx.arc(h.x, h.y, 20 + h.telegraph * 14, 0, Math.PI * 2);
        ctx.strokeStyle = `rgba(245, 158, 11, ${0.35 + h.telegraph * 0.55})`;
        ctx.lineWidth = 3;
        ctx.stroke();
      }

      if (h.active) {
        ctx.beginPath();
        ctx.arc(h.x, h.y, h.radius + 4, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(239, 68, 68, 0.45)';
        ctx.fill();
        ctx.beginPath();
        ctx.arc(h.x, h.y, h.radius - 4, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(254, 240, 138, 0.85)';
        ctx.fill();
      }
    }
    ctx.restore();
  }

  // 7. Players (sorted by Y for clean 2.5D depth)
  const sortedPlayers = [...players].sort((a, b) => a.y - b.y);
  for (const p of sortedPlayers) {
    const hero = HERO_PROFILES[p.heroId];
    const bob = Math.sin(p.walkDistance * 0.16) * 3.5;
    const isFlashing = p.hitFlashTimer > 0;
    const invulnBlink = p.invulnTimer > 0 && Math.floor(time * 16) % 2 === 0;

    ctx.save();
    if (invulnBlink) ctx.globalAlpha = 0.55;

    // Ground contact shadow
    ctx.fillStyle = 'rgba(15, 23, 42, 0.28)';
    ctx.beginPath();
    ctx.ellipse(p.x, p.y + 17, 16, 7, 0, 0, Math.PI * 2);
    ctx.fill();

    // Player ring under feet
    ctx.strokeStyle = hero.accentColor;
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.ellipse(p.x, p.y + 16, 19, 8.5, 0, 0, Math.PI * 2);
    ctx.stroke();

    // Squash & stretch transform around body center
    ctx.translate(p.x, p.y - Math.abs(bob));
    ctx.scale(p.scaleX, p.scaleY);

    // Body / Explorer Tunic
    drawRoundedRect(ctx, -14, -4, 28, 21, 9);
    ctx.fillStyle = isFlashing ? '#ffffff' : hero.accentColor;
    ctx.fill();
    ctx.lineWidth = 2.5;
    ctx.strokeStyle = '#0f172a';
    ctx.stroke();

    // Head
    ctx.beginPath();
    ctx.arc(0, -11, 13, 0, Math.PI * 2);
    ctx.fillStyle = isFlashing ? '#ffffff' : '#f1c29b';
    ctx.fill();
    ctx.lineWidth = 2.5;
    ctx.strokeStyle = '#0f172a';
    ctx.stroke();

    // Hair / Hat distinctive silhouette per hero
    ctx.fillStyle = p.heroId === 'sari' ? '#15803d' : '#1e293b';
    ctx.beginPath();
    ctx.arc(0, -14, 13.5, Math.PI, Math.PI * 2);
    ctx.fill();

    if (p.heroId === 'nadia') {
      // Brass goggles on forehead
      ctx.fillStyle = '#f59e0b';
      drawRoundedRect(ctx, -9, -20, 18, 6, 3);
      ctx.fill();
    } else if (p.heroId === 'bima') {
      // Batik neckerchief
      ctx.fillStyle = '#fbbf24';
      ctx.fillRect(-10, -1, 20, 5);
    }

    // Directional eyes
    const eyeOffsetX = p.facingX * 3;
    const eyeOffsetY = p.facingY * 2;
    ctx.fillStyle = '#0f172a';
    ctx.beginPath();
    ctx.arc(-4.5 + eyeOffsetX, -10 + eyeOffsetY, 2, 0, Math.PI * 2);
    ctx.arc(4.5 + eyeOffsetX, -10 + eyeOffsetY, 2, 0, Math.PI * 2);
    ctx.fill();

    // Carried waste icon above head in Eco World
    if (p.carryingCategory) {
      const vis = wasteCategoryVisual(p.carryingCategory);
      drawRoundedRect(ctx, -11, -44, 22, 18, 5);
      ctx.fillStyle = vis.fill;
      ctx.fill();
      ctx.lineWidth = 2;
      ctx.strokeStyle = '#ffffff';
      ctx.stroke();
    }

    ctx.restore();

    // Compact P1..P4 badge above head
    const tag = `P${p.slotIndex + 1} ${p.name}${p.controlMode === 'bot' ? ' (Bot)' : ''}`;
    ctx.save();
    ctx.font = '700 11px "Plus Jakarta Sans", sans-serif';
    ctx.textAlign = 'center';
    const tw = ctx.measureText(tag).width + 10;
    const tagY = p.carryingCategory ? p.y - 54 : p.y - 36;
    ctx.fillStyle = 'rgba(15, 23, 42, 0.82)';
    drawRoundedRect(ctx, p.x - tw * 0.5, tagY - 12, tw, 17, 5);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.fillText(tag, p.x, tagY);

    // Floating interaction prompt if this human player is near a station
    if (p.controlMode === 'human' && state.nearbyStationBySlot.has(p.slotIndex)) {
      const keyLabel = SLOT_CONTROLS[p.slotIndex]?.interact ?? 'E';
      const prompt = `[${keyLabel}] Interaksi`;
      const pw = ctx.measureText(prompt).width + 14;
      ctx.fillStyle = '#f59e0b';
      drawRoundedRect(ctx, p.x - pw * 0.5, p.y + 24, pw, 20, 6);
      ctx.fill();
      ctx.fillStyle = '#0f172a';
      ctx.font = '800 11px "Plus Jakarta Sans", sans-serif';
      ctx.fillText(prompt, p.x, p.y + 38);
    }
    ctx.restore();
  }

  // 8. Pooled Particles
  for (const pt of effects.particles) {
    if (!pt.active) continue;
    const alpha = Math.max(0, 1 - pt.life / pt.maxLife);
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.fillStyle = pt.color;
    ctx.beginPath();
    ctx.arc(pt.x, pt.y, pt.size * (0.4 + 0.6 * alpha), 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // 9. Floating Score / Status Popups
  for (const ft of effects.texts) {
    if (!ft.active) continue;
    const alpha = Math.max(0, 1 - ft.life / ft.maxLife);
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.font = '800 16px "Bricolage Grotesque", sans-serif';
    ctx.textAlign = 'center';
    ctx.lineWidth = 4;
    ctx.strokeStyle = 'rgba(15, 23, 42, 0.9)';
    ctx.strokeText(ft.text, ft.x, ft.y);
    ctx.fillStyle = ft.color;
    ctx.fillText(ft.text, ft.x, ft.y);
    ctx.restore();
  }

  ctx.restore();

  return { offsetX, offsetY, scale };
}
