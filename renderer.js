(function () {
  "use strict";

  const TILE = 48;

  function drawRoundedRect(ctx, x, y, w, h, r) {
    const radius = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + radius, y);
    ctx.arcTo(x + w, y, x + w, y + h, radius);
    ctx.arcTo(x + w, y + h, x, y + h, radius);
    ctx.arcTo(x, y + h, x, y, radius);
    ctx.arcTo(x, y, x + w, y, radius);
    ctx.closePath();
  }

  class Renderer {
    constructor(canvas) {
      this.canvas = canvas;
      this.ctx = canvas.getContext("2d");
      this.width = canvas.width;
      this.height = canvas.height;
      this.motes = Array.from({ length: 28 }, () => ({
        x: Math.random() * this.width,
        y: Math.random() * this.height,
        r: 1 + Math.random() * 1.8,
        vx: (Math.random() - 0.5) * 14,
        vy: -6 - Math.random() * 12,
        alpha: 0.15 + Math.random() * 0.35,
      }));
    }

    updateMotes(dt) {
      for (const m of this.motes) {
        m.x += m.vx * dt;
        m.y += m.vy * dt;
        if (m.y < 10) {
          m.y = this.height - 10;
          m.x = Math.random() * this.width;
        }
        if (m.x < 10) m.x = this.width - 10;
        if (m.x > this.width - 10) m.x = 10;
      }
    }

    render(state) {
      const ctx = this.ctx;
      const { level, time, player, runes, gates, blockers, pulses, portal, particles, popups, collectedCount, totalRunes, screenShake } = state;
      const theme = level.theme;

      ctx.save();
      if (screenShake > 0) {
        const mag = screenShake * 6;
        ctx.translate((Math.random() - 0.5) * mag, (Math.random() - 0.5) * mag);
      }

      // 1. Floor tiles
      this.drawFloor(ctx, theme);

      // 2. Pulse floor traps (underneath entities)
      this.drawPulses(ctx, pulses, time);

      // 3. Faint patrol path hints for blockers
      this.drawBlockerTracks(ctx, blockers);

      // 4. Exit Portal
      this.drawPortal(ctx, portal, collectedCount, totalRunes, time, theme);

      // 5. Walls
      this.drawWalls(ctx, level.walls, theme);

      // 6. Runic Gates
      this.drawGates(ctx, gates, collectedCount, time);

      // 7. Collectible Runes
      this.drawRunes(ctx, runes, time);

      // 8. Moving Blockers
      this.drawBlockers(ctx, blockers, time);

      // 9. Player
      this.drawPlayer(ctx, player, time);

      // 10. Particles & ambient motes
      this.drawMotes(ctx, theme);
      this.drawParticles(ctx, particles);

      // 11. Floating popups
      this.drawPopups(ctx, popups);

      ctx.restore();
    }

    drawFloor(ctx, theme) {
      const cols = Math.ceil(this.width / TILE);
      const rows = Math.ceil(this.height / TILE);
      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
          ctx.fillStyle = (r + c) % 2 === 0 ? theme.floorA : theme.floorB;
          ctx.fillRect(c * TILE, r * TILE, TILE, TILE);
        }
      }
      ctx.strokeStyle = theme.grid;
      ctx.lineWidth = 1;
      for (let x = 0; x <= this.width; x += TILE) {
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x, this.height);
        ctx.stroke();
      }
      for (let y = 0; y <= this.height; y += TILE) {
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(this.width, y);
        ctx.stroke();
      }
    }

    drawMotes(ctx, theme) {
      ctx.save();
      ctx.fillStyle = theme.glow;
      for (const m of this.motes) {
        ctx.globalAlpha = m.alpha;
        ctx.beginPath();
        ctx.arc(m.x, m.y, m.r, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    drawWalls(ctx, walls, theme) {
      for (const w of walls) {
        ctx.save();
        ctx.fillStyle = theme.wallFill;
        drawRoundedRect(ctx, w.x, w.y, w.w, w.h, 4);
        ctx.fill();

        // Top bevel highlight
        ctx.fillStyle = "rgba(255, 255, 255, 0.08)";
        ctx.fillRect(w.x + 2, w.y + 2, Math.max(0, w.w - 4), Math.min(4, w.h - 2));

        ctx.strokeStyle = theme.wallStroke;
        ctx.lineWidth = 1.5;
        drawRoundedRect(ctx, w.x + 0.5, w.y + 0.5, w.w - 1, w.h - 1, 4);
        ctx.stroke();
        ctx.restore();
      }
    }

    drawPulses(ctx, pulses, time) {
      for (const p of pulses) {
        const t = (time + p.phase) % p.cycle;
        const isActive = t >= p.activeStart && t <= p.activeEnd;
        const warnStart = Math.max(0, p.activeStart - 0.85);
        const isWarning = !isActive && t >= warnStart && t < p.activeStart;

        ctx.save();
        drawRoundedRect(ctx, p.x, p.y, p.w, p.h, 8);
        if (isActive) {
          ctx.fillStyle = "rgba(251, 113, 133, 0.34)";
          ctx.fill();
          ctx.strokeStyle = "#fb7185";
          ctx.lineWidth = 2.2;
          ctx.stroke();

          // Arcane lightning zig-zag lines
          ctx.strokeStyle = "#fecdd3";
          ctx.lineWidth = 1.6;
          ctx.beginPath();
          ctx.moveTo(p.x + 8, p.y + p.h * 0.3);
          ctx.lineTo(p.x + p.w * 0.5, p.y + p.h * 0.65);
          ctx.lineTo(p.x + p.w - 8, p.y + p.h * 0.3);
          ctx.stroke();
        } else if (isWarning) {
          const blink = 0.45 + 0.45 * Math.sin(time * 22);
          ctx.fillStyle = `rgba(251, 191, 36, ${0.14 + blink * 0.16})`;
          ctx.fill();
          ctx.strokeStyle = `rgba(251, 191, 36, ${0.5 + blink * 0.4})`;
          ctx.lineWidth = 1.8;
          ctx.stroke();
        } else {
          ctx.fillStyle = "rgba(148, 163, 184, 0.08)";
          ctx.fill();
          ctx.strokeStyle = "rgba(148, 163, 184, 0.22)";
          ctx.lineWidth = 1;
          ctx.stroke();
        }

        // Corner rune glyph
        ctx.fillStyle = isActive ? "#fda4af" : isWarning ? "#fbbf24" : "rgba(148, 163, 184, 0.45)";
        ctx.font = "bold 13px sans-serif";
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText(isActive ? "⚡" : isWarning ? "!" : "◇", p.x + p.w / 2, p.y + p.h / 2);
        ctx.restore();
      }
    }

    drawBlockerTracks(ctx, blockers) {
      ctx.save();
      ctx.strokeStyle = "rgba(255, 255, 255, 0.07)";
      ctx.setLineDash([4, 6]);
      ctx.lineWidth = 1.5;

      for (const b of blockers) {
        if (b.type === "patrol" && b.waypoints.length >= 2) {
          ctx.beginPath();
          ctx.moveTo(b.waypoints[0].x, b.waypoints[0].y);
          for (let i = 1; i < b.waypoints.length; i++) {
            ctx.lineTo(b.waypoints[i].x, b.waypoints[i].y);
          }
          if (b.loop) ctx.closePath();
          ctx.stroke();
        } else if (b.type === "orbit") {
          ctx.beginPath();
          ctx.arc(b.cx, b.cy, b.orbitR, 0, Math.PI * 2);
          ctx.stroke();
        }
      }
      ctx.restore();
    }

    drawGates(ctx, gates, collectedCount, time) {
      for (const g of gates) {
        if (g.unlocked) continue;
        const pulse = 0.65 + 0.35 * Math.sin(time * 4.5);

        ctx.save();
        // Glowing barrier body
        ctx.shadowColor = g.color;
        ctx.shadowBlur = 12 * pulse;
        ctx.fillStyle = "rgba(15, 23, 42, 0.85)";
        drawRoundedRect(ctx, g.x, g.y, g.w, g.h, 5);
        ctx.fill();

        ctx.strokeStyle = g.color;
        ctx.lineWidth = 2.4;
        drawRoundedRect(ctx, g.x + 1, g.y + 1, g.w - 2, g.h - 2, 5);
        ctx.stroke();

        // Inner energy bars
        ctx.shadowBlur = 0;
        ctx.strokeStyle = g.color;
        ctx.globalAlpha = 0.5 + 0.3 * pulse;
        ctx.lineWidth = 2;
        if (g.h > g.w) {
          const cx = g.x + g.w / 2;
          ctx.beginPath();
          ctx.moveTo(cx - 4, g.y + 8);
          ctx.lineTo(cx - 4, g.y + g.h - 8);
          ctx.moveTo(cx + 4, g.y + 8);
          ctx.lineTo(cx + 4, g.y + g.h - 8);
          ctx.stroke();
        } else {
          const cy = g.y + g.h / 2;
          ctx.beginPath();
          ctx.moveTo(g.x + 8, cy - 4);
          ctx.lineTo(g.x + g.w - 8, cy - 4);
          ctx.moveTo(g.x + 8, cy + 4);
          ctx.lineTo(g.x + g.w - 8, cy + 4);
          ctx.stroke();
        }

        // Badge showing rune requirement
        const cx = g.x + g.w / 2;
        const cy = g.y + g.h / 2;
        ctx.globalAlpha = 1;
        ctx.fillStyle = "#090e1c";
        drawRoundedRect(ctx, cx - 20, cy - 11, 40, 22, 6);
        ctx.fill();
        ctx.strokeStyle = g.color;
        ctx.lineWidth = 1.4;
        ctx.stroke();

        ctx.fillStyle = "#f8fafc";
        ctx.font = "bold 11px sans-serif";
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText(`${collectedCount}/${g.requiredRunes}`, cx, cy + 0.5);
        ctx.restore();
      }
    }

    drawRunes(ctx, runes, time) {
      for (let i = 0; i < runes.length; i++) {
        const r = runes[i];
        if (r.collected) continue;

        const bob = Math.sin(time * 3.4 + i * 1.1) * 3.5;
        const rx = r.x;
        const ry = r.y + bob;

        ctx.save();
        // Outer aura
        const grad = ctx.createRadialGradient(rx, ry, 2, rx, ry, 22);
        grad.addColorStop(0, r.color);
        grad.addColorStop(0.45, r.color + "55");
        grad.addColorStop(1, "rgba(0,0,0,0)");
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(rx, ry, 22, 0, Math.PI * 2);
        ctx.fill();

        // Rotating runic ring
        ctx.translate(rx, ry);
        ctx.rotate(time * 1.6 + i);
        ctx.strokeStyle = r.color;
        ctx.lineWidth = 1.5;
        ctx.setLineDash([5, 4]);
        ctx.beginPath();
        ctx.arc(0, 0, 14, 0, Math.PI * 2);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.rotate(-(time * 1.6 + i));

        // Crystal gem diamond
        ctx.fillStyle = "#0b1224";
        ctx.strokeStyle = r.color;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(0, -11);
        ctx.lineTo(10, 0);
        ctx.lineTo(0, 11);
        ctx.lineTo(-10, 0);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();

        // Glyph
        ctx.fillStyle = "#ffffff";
        ctx.font = "bold 12px serif";
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText(r.glyph, 0, 1);
        ctx.restore();
      }
    }

    drawPortal(ctx, portal, collectedCount, totalRunes, time, theme) {
      const unlocked = collectedCount >= totalRunes;
      const { x, y, r } = portal;

      ctx.save();
      if (unlocked) {
        const grad = ctx.createRadialGradient(x, y, 4, x, y, r + 18);
        grad.addColorStop(0, "#ffffff");
        grad.addColorStop(0.35, theme.glow);
        grad.addColorStop(0.75, "rgba(56, 189, 248, 0.25)");
        grad.addColorStop(1, "rgba(0,0,0,0)");
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(x, y, r + 18, 0, Math.PI * 2);
        ctx.fill();

        // Swirling vortex rings
        for (let k = 0; k < 2; k++) {
          ctx.save();
          ctx.translate(x, y);
          ctx.rotate(time * (k === 0 ? 2.4 : -3.1));
          ctx.strokeStyle = k === 0 ? "#fef08a" : theme.glow;
          ctx.lineWidth = 2.4;
          ctx.setLineDash([10, 7]);
          ctx.beginPath();
          ctx.arc(0, 0, r - k * 7, 0, Math.PI * 2);
          ctx.stroke();
          ctx.restore();
        }

        ctx.fillStyle = "#f8fafc";
        ctx.font = "bold 11px sans-serif";
        ctx.textAlign = "center";
        ctx.fillText("EXIT", x, y - r - 10);
      } else {
        // Dormant stone pedestal
        ctx.fillStyle = "rgba(15, 23, 42, 0.88)";
        ctx.strokeStyle = "rgba(148, 163, 184, 0.4)";
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(x, y, r, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = "#94a3b8";
        ctx.font = "bold 11px sans-serif";
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText(`${collectedCount}/${totalRunes}`, x, y);
      }
      ctx.restore();
    }

    drawBlockers(ctx, blockers, time) {
      for (const b of blockers) {
        ctx.save();
        ctx.translate(b.x, b.y);

        if (b.kind === "wisp") {
          const grad = ctx.createRadialGradient(0, 0, 2, 0, 0, b.r + 9);
          grad.addColorStop(0, "#f5d0fe");
          grad.addColorStop(0.5, "#c026d3");
          grad.addColorStop(1, "rgba(0,0,0,0)");
          ctx.fillStyle = grad;
          ctx.beginPath();
          ctx.arc(0, 0, b.r + 9, 0, Math.PI * 2);
          ctx.fill();

          ctx.fillStyle = "#701a75";
          ctx.strokeStyle = "#f0abfc";
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.arc(0, 0, b.r - 2, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();

          // Glowing eyes
          ctx.fillStyle = "#fef08a";
          ctx.beginPath();
          ctx.arc(-4, -2, 2.2, 0, Math.PI * 2);
          ctx.arc(4, -2, 2.2, 0, Math.PI * 2);
          ctx.fill();
        } else if (b.kind === "sentinel") {
          ctx.rotate(time * 4.2);
          ctx.shadowColor = "#fb7185";
          ctx.shadowBlur = 12;
          ctx.fillStyle = "#881337";
          ctx.strokeStyle = "#fb7185";
          ctx.lineWidth = 2;

          // 4-pointed arcane star
          ctx.beginPath();
          for (let i = 0; i < 8; i++) {
            const rad = i % 2 === 0 ? b.r : b.r * 0.5;
            const ang = (i * Math.PI) / 4;
            const px = Math.cos(ang) * rad;
            const py = Math.sin(ang) * rad;
            if (i === 0) ctx.moveTo(px, py);
            else ctx.lineTo(px, py);
          }
          ctx.closePath();
          ctx.fill();
          ctx.stroke();

          ctx.fillStyle = "#fecdd3";
          ctx.beginPath();
          ctx.arc(0, 0, 4, 0, Math.PI * 2);
          ctx.fill();
        } else {
          // Obsidian Golem / Blade
          ctx.rotate(-time * 3.5);
          ctx.shadowColor = "#fbbf24";
          ctx.shadowBlur = 12;
          ctx.fillStyle = "#1f1224";
          ctx.strokeStyle = "#f59e0b";
          ctx.lineWidth = 2.4;

          ctx.beginPath();
          for (let i = 0; i < 6; i++) {
            const ang = (i * Math.PI) / 3;
            const px = Math.cos(ang) * b.r;
            const py = Math.sin(ang) * b.r;
            if (i === 0) ctx.moveTo(px, py);
            else ctx.lineTo(px, py);
          }
          ctx.closePath();
          ctx.fill();
          ctx.stroke();

          ctx.fillStyle = "#fbbf24";
          ctx.beginPath();
          ctx.arc(0, 0, 4.5, 0, Math.PI * 2);
          ctx.fill();
        }

        ctx.restore();
      }
    }

    drawPlayer(ctx, player, time) {
      if (player.invuln > 0 && Math.floor(time * 18) % 2 === 0) {
        return; // Invulnerability blink
      }

      ctx.save();
      // Dash trail afterimages
      for (const ghost of player.trail) {
        ctx.fillStyle = `rgba(94, 234, 212, ${ghost.alpha * 0.45})`;
        ctx.beginPath();
        ctx.arc(ghost.x, ghost.y, player.r * 0.85, 0, Math.PI * 2);
        ctx.fill();
      }

      ctx.translate(player.x, player.y);

      // Soft aura
      const aura = ctx.createRadialGradient(0, 0, 3, 0, 0, player.r + 12);
      aura.addColorStop(0, player.dashTimer > 0 ? "rgba(94, 234, 212, 0.55)" : "rgba(56, 189, 248, 0.25)");
      aura.addColorStop(1, "rgba(0,0,0,0)");
      ctx.fillStyle = aura;
      ctx.beginPath();
      ctx.arc(0, 0, player.r + 12, 0, Math.PI * 2);
      ctx.fill();

      // Cloak / body
      ctx.fillStyle = "#1e3a5f";
      ctx.strokeStyle = player.dashTimer > 0 ? "#5eead4" : "#7dd3fc";
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.arc(0, 0, player.r, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Hood & glowing eyes facing movement direction
      const fx = player.facingX;
      const fy = player.facingY;
      ctx.fillStyle = "#0f172a";
      ctx.beginPath();
      ctx.arc(fx * 2, fy * 2, player.r * 0.62, 0, Math.PI * 2);
      ctx.fill();

      // Eyes
      const perpX = -fy;
      const perpY = fx;
      ctx.fillStyle = "#5eead4";
      ctx.beginPath();
      ctx.arc(fx * 5 + perpX * 3.2, fy * 5 + perpY * 3.2, 1.9, 0, Math.PI * 2);
      ctx.arc(fx * 5 - perpX * 3.2, fy * 5 - perpY * 3.2, 1.9, 0, Math.PI * 2);
      ctx.fill();

      // Arcane orb staff tip
      ctx.fillStyle = "#fbbf24";
      ctx.beginPath();
      ctx.arc(fx * 10 - perpX * 8, fy * 10 - perpY * 8, 3.2, 0, Math.PI * 2);
      ctx.fill();

      ctx.restore();
    }

    drawParticles(ctx, particles) {
      ctx.save();
      for (const p of particles) {
        ctx.globalAlpha = Math.max(0, p.life / p.maxLife);
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    drawPopups(ctx, popups) {
      ctx.save();
      ctx.font = "bold 13px sans-serif";
      ctx.textAlign = "center";
      for (const pop of popups) {
        ctx.globalAlpha = Math.max(0, pop.life / pop.maxLife);
        ctx.fillStyle = "#050814";
        ctx.fillText(pop.text, pop.x + 1, pop.y + 1);
        ctx.fillStyle = pop.color;
        ctx.fillText(pop.text, pop.x, pop.y);
      }
      ctx.restore();
    }
  }

  window.RuneRunner = window.RuneRunner || {};
  window.RuneRunner.Renderer = Renderer;
})();
