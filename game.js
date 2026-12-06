(function () {
  "use strict";

  const { LEVELS, Renderer, audio } = window.RuneRunner;

  const PLAYER_RADIUS = 14;
  const BASE_SPEED = 215;
  const DASH_SPEED = 510;
  const DASH_DURATION = 0.16;
  const DASH_COOLDOWN = 1.6;
  const INVULN_DURATION = 1.35;

  function circleRectOverlap(cx, cy, cr, rect) {
    const closestX = Math.max(rect.x, Math.min(cx, rect.x + rect.w));
    const closestY = Math.max(rect.y, Math.min(cy, rect.y + rect.h));
    const dx = cx - closestX;
    const dy = cy - closestY;
    return dx * dx + dy * dy < cr * cr;
  }

  function resolveCircleRect(circle, rect) {
    const closestX = Math.max(rect.x, Math.min(circle.x, rect.x + rect.w));
    const closestY = Math.max(rect.y, Math.min(circle.y, rect.y + rect.h));
    const dx = circle.x - closestX;
    const dy = circle.y - closestY;
    const distSq = dx * dx + dy * dy;

    if (distSq >= circle.r * circle.r) return;

    const dist = Math.sqrt(distSq);
    if (dist > 0.0001) {
      const overlap = circle.r - dist;
      circle.x += (dx / dist) * overlap;
      circle.y += (dy / dist) * overlap;
    } else {
      // Center is inside rect: push out along shortest axis
      const leftPen = circle.x - rect.x;
      const rightPen = rect.x + rect.w - circle.x;
      const topPen = circle.y - rect.y;
      const botPen = rect.y + rect.h - circle.y;
      const minPen = Math.min(leftPen, rightPen, topPen, botPen);
      if (minPen === leftPen) circle.x = rect.x - circle.r;
      else if (minPen === rightPen) circle.x = rect.x + rect.w + circle.r;
      else if (minPen === topPen) circle.y = rect.y - circle.r;
      else circle.y = rect.y + rect.h + circle.r;
    }
  }

  class RuneRunnerGame {
    constructor() {
      this.canvas = document.getElementById("game-canvas");
      this.renderer = new Renderer(this.canvas);

      this.els = {
        hudLevel: document.getElementById("hud-level"),
        hudRunes: document.getElementById("hud-runes"),
        hudHearts: document.getElementById("hud-hearts"),
        hudTimer: document.getElementById("hud-timer"),
        hudScore: document.getElementById("hud-score"),
        hudDash: document.getElementById("hud-dash"),
        hudLevelName: document.getElementById("hud-level-name"),
        hudObjective: document.getElementById("hud-objective"),

        overlayStart: document.getElementById("overlay-start"),
        overlayLevels: document.getElementById("overlay-levels"),
        overlayPause: document.getElementById("overlay-pause"),
        overlayWin: document.getElementById("overlay-win"),
        overlayLose: document.getElementById("overlay-lose"),

        levelGrid: document.getElementById("level-grid"),
        pauseLevelDesc: document.getElementById("pause-level-desc"),

        winEyebrow: document.getElementById("win-eyebrow"),
        winTitle: document.getElementById("win-title"),
        winMessage: document.getElementById("win-message"),
        winRunes: document.getElementById("win-runes"),
        winTimeBonus: document.getElementById("win-time-bonus"),
        winScore: document.getElementById("win-score"),
        btnNextLevel: document.getElementById("btn-next-level"),

        loseTitle: document.getElementById("lose-title"),
        loseReason: document.getElementById("lose-reason"),

        btnMute: document.getElementById("btn-mute"),
      };

      this.keys = new Set();
      this.touchDirs = new Set();
      this.screen = "start"; // start | levels | playing | paused | won | lost
      this.returnScreenFromLevels = "start";

      this.currentLevelIndex = 0;
      this.totalScore = 0;
      this.levelStartScore = 0;
      this.clearedLevels = this.loadClearedLevels();

      this.state = null;
      this.lastTime = 0;

      this.bindEvents();
      this.loadLevel(0, false);
      this.renderLevelSelect();
      this.updateHUD();
      this.showOverlay("start");

      requestAnimationFrame((ts) => this.loop(ts));
    }

    loadClearedLevels() {
      try {
        const raw = localStorage.getItem("rune_runner_cleared_v1");
        if (raw) return new Set(JSON.parse(raw));
      } catch (_) {}
      return new Set();
    }

    saveClearedLevels() {
      try {
        localStorage.setItem("rune_runner_cleared_v1", JSON.stringify([...this.clearedLevels]));
      } catch (_) {}
    }

    bindEvents() {
      window.addEventListener("keydown", (e) => {
        const key = e.key.toLowerCase();
        if (["arrowup", "arrowdown", "arrowleft", "arrowright", " "].includes(key)) {
          e.preventDefault();
        }
        this.keys.add(key);

        if (key === " " && this.screen === "playing") {
          this.triggerDash();
        } else if (key === "r" && (this.screen === "playing" || this.screen === "lost" || this.screen === "paused")) {
          this.restartCurrentLevel();
        } else if ((key === "p" || key === "escape") && (this.screen === "playing" || this.screen === "paused")) {
          this.togglePause();
        } else if (key === "m") {
          this.toggleMute();
        }
      });

      window.addEventListener("keyup", (e) => {
        this.keys.delete(e.key.toLowerCase());
      });

      window.addEventListener("blur", () => {
        this.keys.clear();
        this.touchDirs.clear();
      });

      // Top HUD buttons
      document.getElementById("btn-play").addEventListener("click", () => {
        this.totalScore = 0;
        this.startLevel(0);
      });
      document.getElementById("btn-open-levels").addEventListener("click", () => this.openLevelSelect("start"));
      document.getElementById("btn-levels").addEventListener("click", () => this.openLevelSelect(this.screen));
      document.getElementById("btn-close-levels").addEventListener("click", () => {
        this.showOverlay(this.returnScreenFromLevels);
        this.screen = this.returnScreenFromLevels;
      });

      document.getElementById("btn-pause").addEventListener("click", () => {
        if (this.screen === "playing" || this.screen === "paused") this.togglePause();
      });
      document.getElementById("btn-restart").addEventListener("click", () => {
        if (this.screen !== "start") this.restartCurrentLevel();
        else this.startLevel(0);
      });
      this.els.btnMute.addEventListener("click", () => this.toggleMute());

      // Pause buttons
      document.getElementById("btn-resume").addEventListener("click", () => this.togglePause());
      document.getElementById("btn-pause-restart").addEventListener("click", () => this.restartCurrentLevel());
      document.getElementById("btn-pause-levels").addEventListener("click", () => this.openLevelSelect("paused"));

      // Win buttons
      this.els.btnNextLevel.addEventListener("click", () => {
        if (this.currentLevelIndex < LEVELS.length - 1) {
          this.startLevel(this.currentLevelIndex + 1);
        } else {
          this.totalScore = 0;
          this.startLevel(0);
        }
      });
      document.getElementById("btn-win-replay").addEventListener("click", () => this.restartCurrentLevel());
      document.getElementById("btn-win-levels").addEventListener("click", () => this.openLevelSelect("won"));

      // Lose buttons
      document.getElementById("btn-lose-retry").addEventListener("click", () => this.restartCurrentLevel());
      document.getElementById("btn-lose-levels").addEventListener("click", () => this.openLevelSelect("lost"));

      // Touch / Mouse D-pad
      document.querySelectorAll(".dpad-btn").forEach((btn) => {
        const dir = btn.dataset.dir;
        const press = (ev) => {
          ev.preventDefault();
          this.touchDirs.add(dir);
        };
        const release = () => this.touchDirs.delete(dir);
        btn.addEventListener("mousedown", press);
        btn.addEventListener("touchstart", press, { passive: false });
        btn.addEventListener("mouseup", release);
        btn.addEventListener("mouseleave", release);
        btn.addEventListener("touchend", release);
        btn.addEventListener("touchcancel", release);
      });

      document.getElementById("btn-touch-dash").addEventListener("click", () => {
        if (this.screen === "playing") this.triggerDash();
      });
    }

    toggleMute() {
      const muted = audio.toggleMute();
      this.els.btnMute.textContent = muted ? "🔇" : "🔊";
    }

    openLevelSelect(fromScreen) {
      if (fromScreen !== "levels") {
        this.returnScreenFromLevels = fromScreen;
      }
      this.renderLevelSelect();
      this.screen = "levels";
      this.showOverlay("levels");
    }

    renderLevelSelect() {
      this.els.levelGrid.innerHTML = "";
      LEVELS.forEach((lvl, idx) => {
        const cleared = this.clearedLevels.has(lvl.id);
        const card = document.createElement("button");
        card.type = "button";
        card.className = `level-card${cleared ? " cleared" : ""}`;
        card.innerHTML = `
          <div class="level-card-top">
            <span>LEVEL ${lvl.id}</span>
            <span class="level-card-status">${cleared ? "★ CLEARED" : lvl.timeLimit ? `${lvl.timeLimit}s` : "TRAINING"}</span>
          </div>
          <div class="level-card-title">${lvl.name}</div>
          <div class="level-card-meta">${lvl.subtitle}</div>
        `;
        card.addEventListener("click", () => {
          this.levelStartScore = this.totalScore;
          this.startLevel(idx);
        });
        this.els.levelGrid.appendChild(card);
      });
    }

    showOverlay(name) {
      const map = {
        start: this.els.overlayStart,
        levels: this.els.overlayLevels,
        pause: this.els.overlayPause,
        win: this.els.overlayWin,
        lose: this.els.overlayLose,
      };
      Object.values(map).forEach((el) => el.classList.remove("active"));
      if (name && map[name]) {
        map[name].classList.add("active");
      }
    }

    loadLevel(index, resetScoreToLevelStart = true) {
      this.currentLevelIndex = index;
      const lvl = LEVELS[index];

      if (resetScoreToLevelStart) {
        this.totalScore = this.levelStartScore;
      } else {
        this.levelStartScore = this.totalScore;
      }

      const runes = lvl.runes.map((r) => ({ ...r, r: 13, collected: false }));
      const gates = lvl.gates.map((g) => ({ ...g, unlocked: false }));
      const blockers = lvl.blockers.map((b) => {
        if (b.type === "patrol") {
          return {
            ...b,
            x: b.waypoints[0].x,
            y: b.waypoints[0].y,
            segIndex: 0,
            dir: 1,
          };
        }
        return {
          ...b,
          angle: b.angleOffset || 0,
          x: b.cx + Math.cos(b.angleOffset || 0) * b.orbitR,
          y: b.cy + Math.sin(b.angleOffset || 0) * b.orbitR,
        };
      });

      this.state = {
        level: lvl,
        time: 0,
        timeRemaining: lvl.timeLimit,
        hearts: lvl.hearts,
        maxHearts: lvl.hearts,
        collectedCount: 0,
        totalRunes: runes.length,
        player: {
          x: lvl.playerSpawn.x,
          y: lvl.playerSpawn.y,
          r: PLAYER_RADIUS,
          facingX: 1,
          facingY: 0,
          dashTimer: 0,
          dashCooldown: 0,
          dashVx: 1,
          dashVy: 0,
          invuln: 0,
          trail: [],
        },
        runes,
        gates,
        blockers,
        pulses: lvl.pulses.map((p) => ({ ...p })),
        portal: { ...lvl.portal },
        particles: [],
        popups: [],
        screenShake: 0,
      };

      this.els.hudLevelName.textContent = `Level ${lvl.id}: ${lvl.name}`;
      this.els.hudObjective.textContent = lvl.objective;
      this.els.pauseLevelDesc.textContent = `Level ${lvl.id}: ${lvl.name} — ${lvl.subtitle}`;
      this.updateHUD();
    }

    startLevel(index) {
      this.levelStartScore = this.totalScore;
      this.loadLevel(index, false);
      this.screen = "playing";
      this.showOverlay(null);
      audio.ensureContext();
    }

    restartCurrentLevel() {
      this.loadLevel(this.currentLevelIndex, true);
      this.screen = "playing";
      this.showOverlay(null);
      audio.ensureContext();
    }

    togglePause() {
      if (this.screen === "playing") {
        this.screen = "paused";
        this.showOverlay("pause");
      } else if (this.screen === "paused") {
        this.screen = "playing";
        this.showOverlay(null);
      }
    }

    triggerDash() {
      const p = this.state.player;
      if (p.dashCooldown > 0 || p.dashTimer > 0) return;

      const move = this.getMoveVector();
      if (move.x !== 0 || move.y !== 0) {
        p.dashVx = move.x;
        p.dashVy = move.y;
      } else {
        p.dashVx = p.facingX;
        p.dashVy = p.facingY;
      }

      p.dashTimer = DASH_DURATION;
      p.dashCooldown = DASH_COOLDOWN;
      audio.playDash();
      this.spawnBurst(p.x, p.y, "#5eead4", 10, 120);
    }

    getMoveVector() {
      let mx = 0;
      let my = 0;
      if (this.keys.has("w") || this.keys.has("arrowup") || this.touchDirs.has("up")) my -= 1;
      if (this.keys.has("s") || this.keys.has("arrowdown") || this.touchDirs.has("down")) my += 1;
      if (this.keys.has("a") || this.keys.has("arrowleft") || this.touchDirs.has("left")) mx -= 1;
      if (this.keys.has("d") || this.keys.has("arrowright") || this.touchDirs.has("right")) mx += 1;

      if (mx !== 0 && my !== 0) {
        const inv = 1 / Math.SQRT2;
        mx *= inv;
        my *= inv;
      }
      return { x: mx, y: my };
    }

    spawnBurst(x, y, color, count = 14, speed = 150) {
      for (let i = 0; i < count; i++) {
        const ang = Math.random() * Math.PI * 2;
        const spd = (0.35 + Math.random() * 0.65) * speed;
        this.state.particles.push({
          x,
          y,
          vx: Math.cos(ang) * spd,
          vy: Math.sin(ang) * spd,
          size: 2 + Math.random() * 2.5,
          color,
          life: 0.35 + Math.random() * 0.35,
          maxLife: 0.7,
        });
      }
    }

    addPopup(x, y, text, color = "#fbbf24") {
      this.state.popups.push({
        x,
        y,
        text,
        color,
        life: 1.0,
        maxLife: 1.0,
      });
    }

    loop(timestamp) {
      if (!this.lastTime) this.lastTime = timestamp;
      const dt = Math.min(0.05, (timestamp - this.lastTime) / 1000);
      this.lastTime = timestamp;

      this.renderer.updateMotes(dt);

      if (this.screen === "playing") {
        this.update(dt);
      }

      if (this.state) {
        this.renderer.render(this.state);
      }

      requestAnimationFrame((ts) => this.loop(ts));
    }

    update(dt) {
      const st = this.state;
      const p = st.player;
      st.time += dt;

      if (st.screenShake > 0) {
        st.screenShake = Math.max(0, st.screenShake - dt * 3.5);
      }

      // Countdown timer (Levels 2-5)
      if (st.timeRemaining !== null) {
        st.timeRemaining = Math.max(0, st.timeRemaining - dt);
        if (st.timeRemaining <= 0) {
          this.triggerLose("Time expired before you unlocked the Enchanted Portal!");
          return;
        }
      }

      // Cooldowns & trail
      if (p.invuln > 0) p.invuln = Math.max(0, p.invuln - dt);
      if (p.dashCooldown > 0) p.dashCooldown = Math.max(0, p.dashCooldown - dt);

      let vx = 0;
      let vy = 0;
      if (p.dashTimer > 0) {
        p.dashTimer = Math.max(0, p.dashTimer - dt);
        vx = p.dashVx * DASH_SPEED;
        vy = p.dashVy * DASH_SPEED;
        p.trail.push({ x: p.x, y: p.y, alpha: 1 });
      } else {
        const move = this.getMoveVector();
        vx = move.x * BASE_SPEED;
        vy = move.y * BASE_SPEED;
        if (move.x !== 0 || move.y !== 0) {
          p.facingX = move.x;
          p.facingY = move.y;
        }
      }

      for (let i = p.trail.length - 1; i >= 0; i--) {
        p.trail[i].alpha -= dt * 5.5;
        if (p.trail[i].alpha <= 0) p.trail.splice(i, 1);
      }

      // Solid colliders = walls + locked gates
      const solids = st.level.walls.concat(st.gates.filter((g) => !g.unlocked));

      // Move X and resolve
      p.x += vx * dt;
      for (const rect of solids) {
        resolveCircleRect(p, rect);
      }
      // Move Y and resolve
      p.y += vy * dt;
      for (const rect of solids) {
        resolveCircleRect(p, rect);
      }

      // Update moving blockers
      this.updateBlockers(dt);

      // Collect runes
      for (const rune of st.runes) {
        if (rune.collected) continue;
        const dx = p.x - rune.x;
        const dy = p.y - rune.y;
        const reach = p.r + rune.r;
        if (dx * dx + dy * dy <= reach * reach) {
          rune.collected = true;
          st.collectedCount += 1;
          this.totalScore += rune.points;
          audio.playRune(st.collectedCount - 1);
          this.spawnBurst(rune.x, rune.y, rune.color, 18, 160);
          this.addPopup(rune.x, rune.y - 12, `+${rune.points}`, rune.color);

          // Check gate unlocks
          for (const g of st.gates) {
            if (!g.unlocked && st.collectedCount >= g.requiredRunes) {
              g.unlocked = true;
              audio.playGateUnlock();
              this.spawnBurst(g.x + g.w / 2, g.y + g.h / 2, g.color, 26, 200);
              this.addPopup(g.x + g.w / 2, g.y + g.h / 2, "SEAL BROKEN!", g.color);
            }
          }

          if (st.collectedCount >= st.totalRunes) {
            this.addPopup(st.portal.x, st.portal.y - 26, "PORTAL OPEN!", "#fbbf24");
          }
        }
      }

      // Check hazard collisions (unless dashing or invulnerable)
      if (p.invuln <= 0 && p.dashTimer <= 0) {
        let hitSource = null;
        for (const b of st.blockers) {
          const dx = p.x - b.x;
          const dy = p.y - b.y;
          const minD = p.r + b.r - 3;
          if (dx * dx + dy * dy <= minD * minD) {
            hitSource = { x: b.x, y: b.y };
            break;
          }
        }

        if (!hitSource) {
          for (const pulse of st.pulses) {
            const t = (st.time + pulse.phase) % pulse.cycle;
            if (t >= pulse.activeStart && t <= pulse.activeEnd) {
              if (circleRectOverlap(p.x, p.y, p.r - 3, pulse)) {
                hitSource = { x: pulse.x + pulse.w / 2, y: pulse.y + pulse.h / 2 };
                break;
              }
            }
          }
        }

        if (hitSource) {
          this.handlePlayerHit(hitSource, solids);
          if (this.screen !== "playing") return;
        }
      }

      // Check Exit Portal
      if (st.collectedCount >= st.totalRunes) {
        const dx = p.x - st.portal.x;
        const dy = p.y - st.portal.y;
        const reach = p.r + st.portal.r * 0.72;
        if (dx * dx + dy * dy <= reach * reach) {
          this.triggerWin();
          return;
        }
      }

      // Update particles & popups
      for (let i = st.particles.length - 1; i >= 0; i--) {
        const pt = st.particles[i];
        pt.x += pt.vx * dt;
        pt.y += pt.vy * dt;
        pt.vx *= 0.94;
        pt.vy *= 0.94;
        pt.life -= dt;
        if (pt.life <= 0) st.particles.splice(i, 1);
      }

      for (let i = st.popups.length - 1; i >= 0; i--) {
        const pop = st.popups[i];
        pop.y -= 28 * dt;
        pop.life -= dt;
        if (pop.life <= 0) st.popups.splice(i, 1);
      }

      this.updateHUD();
    }

    updateBlockers(dt) {
      for (const b of this.state.blockers) {
        if (b.type === "orbit") {
          b.angle += b.speed * dt;
          b.x = b.cx + Math.cos(b.angle) * b.orbitR;
          b.y = b.cy + Math.sin(b.angle) * b.orbitR;
          continue;
        }

        const wps = b.waypoints;
        if (!wps || wps.length < 2) continue;

        let nextIdx = b.segIndex + b.dir;
        if (b.loop) {
          nextIdx = (b.segIndex + 1) % wps.length;
        } else {
          if (nextIdx >= wps.length) {
            b.dir = -1;
            nextIdx = wps.length - 2;
          } else if (nextIdx < 0) {
            b.dir = 1;
            nextIdx = 1;
          }
        }

        const target = wps[nextIdx];
        const dx = target.x - b.x;
        const dy = target.y - b.y;
        const dist = Math.hypot(dx, dy);
        const step = b.speed * dt;

        if (dist <= step) {
          b.x = target.x;
          b.y = target.y;
          b.segIndex = nextIdx;
        } else if (dist > 0.0001) {
          b.x += (dx / dist) * step;
          b.y += (dy / dist) * step;
        }
      }
    }

    handlePlayerHit(source, solids) {
      const st = this.state;
      const p = st.player;

      st.hearts -= 1;
      p.invuln = INVULN_DURATION;
      st.screenShake = 1;
      audio.playHit();
      this.spawnBurst(p.x, p.y, "#fb7185", 20, 180);
      this.addPopup(p.x, p.y - 16, "-1 HEART", "#fb7185");

      // Safe knockback away from hit source
      const dx = p.x - source.x;
      const dy = p.y - source.y;
      const dist = Math.hypot(dx, dy) || 1;
      p.x += (dx / dist) * 20;
      for (const rect of solids) resolveCircleRect(p, rect);
      p.y += (dy / dist) * 20;
      for (const rect of solids) resolveCircleRect(p, rect);

      this.updateHUD();
      if (st.hearts <= 0) {
        this.triggerLose("The arcane guardians shattered your ward!");
      }
    }

    triggerWin() {
      const st = this.state;
      const lvl = st.level;
      const timeBonus = st.timeRemaining !== null ? Math.ceil(st.timeRemaining) * 15 : 150;
      const flawlessBonus = st.hearts === st.maxHearts ? 100 : 0;
      const totalBonus = timeBonus + flawlessBonus;

      this.totalScore += totalBonus;
      this.clearedLevels.add(lvl.id);
      this.saveClearedLevels();

      audio.playLevelWin();
      this.updateHUD();

      const isFinal = this.currentLevelIndex >= LEVELS.length - 1;
      this.els.winEyebrow.textContent = isFinal ? "ALL 5 REALMS CONQUERED" : `LEVEL ${lvl.id} CLEARED`;
      this.els.winTitle.textContent = isFinal ? "Grand Archmage Victory!" : `${lvl.name} Complete!`;
      this.els.winMessage.textContent = isFinal
        ? "You mastered every enchanted seal and conquered the Heart of the Astral Spire!"
        : `You unlocked every seal${flawlessBonus ? " without taking a single hit!" : " and stepped through the portal."}`;
      this.els.winRunes.textContent = `${st.collectedCount} / ${st.totalRunes}`;
      this.els.winTimeBonus.textContent = `+${totalBonus}`;
      this.els.winScore.textContent = this.totalScore.toLocaleString();
      this.els.btnNextLevel.textContent = isFinal ? "Play Again from Level 1" : "Next Level →";

      this.screen = "won";
      this.showOverlay("win");
    }

    triggerLose(reason) {
      audio.playGameLose();
      this.els.loseTitle.textContent = `Level ${this.state.level.id} Failed`;
      this.els.loseReason.textContent = reason;
      this.updateHUD();
      this.screen = "lost";
      this.showOverlay("lose");
    }

    updateHUD() {
      if (!this.state) return;
      const st = this.state;
      const lvl = st.level;

      this.els.hudLevel.textContent = `${lvl.id} / ${LEVELS.length}`;
      this.els.hudRunes.textContent = `${st.collectedCount} / ${st.totalRunes}`;

      const full = "♥".repeat(Math.max(0, st.hearts));
      const empty = "♡".repeat(Math.max(0, st.maxHearts - st.hearts));
      this.els.hudHearts.textContent = full + empty;

      if (st.timeRemaining === null) {
        this.els.hudTimer.textContent = "∞";
        this.els.hudTimer.classList.remove("urgent");
      } else {
        const secs = Math.ceil(st.timeRemaining);
        const m = Math.floor(secs / 60);
        const s = String(secs % 60).padStart(2, "0");
        this.els.hudTimer.textContent = `${m}:${s}`;
        this.els.hudTimer.classList.toggle("urgent", secs <= 10);
      }

      this.els.hudScore.textContent = this.totalScore.toLocaleString();

      if (st.player.dashCooldown <= 0) {
        this.els.hudDash.textContent = "READY";
        this.els.hudDash.classList.add("ready");
        this.els.hudDash.classList.remove("cooling");
      } else {
        this.els.hudDash.textContent = `${st.player.dashCooldown.toFixed(1)}s`;
        this.els.hudDash.classList.remove("ready");
        this.els.hudDash.classList.add("cooling");
      }
    }
  }

  window.addEventListener("DOMContentLoaded", () => {
    window.RuneRunner.game = new RuneRunnerGame();
  });
})();
