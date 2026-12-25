(function (global) {
  "use strict";

  const GP = (global.GranaryPlanisphere = global.GranaryPlanisphere || {});

  const TAU = Math.PI * 2;
  const HOPPER_WARNING_DURATION = 2.6;
  const HOPPER_DANGER_DURATION = 2.0;
  const CARDINALS = ["N", "E", "S", "W"];
  const CACHE_SIZE = 1280;
  const CACHE_HALF = CACHE_SIZE * 0.5;

  const DEFAULT_THEME = {
    skyInner: "#182848",
    skyMid: "#0d162a",
    skyOuter: "#050914",
    horizonGlow: "rgba(217, 164, 65, 0.14)",
    stoneDark: "#1b1410",
    stoneMid: "#2f2219",
    stoneLight: "#4c3626",
    stoneEdge: "#765436",
    floorInner: "#142038",
    floorOuter: "#0b1222",
    brassDark: "#704c1d",
    brassMid: "#b98434",
    brassBright: "#f4d27e",
    portalCore: "#ffeeb8",
    portalRim: "#e2a73e",
    accentGlow: "#5bc0be",
    terraceCount: 4,
    stoneBlocks: 32,
    moteTint: "247, 212, 128"
  };

  // Handcrafted celestial & harvest constellation glyphs in normalized local space (-1..1)
  const CONSTELLATIONS = {
    sheaf: {
      pts: [[0, 0.8], [0, 0.15], [-0.45, -0.35], [0, -0.8], [0.45, -0.35], [-0.28, 0.35], [0.28, 0.35]],
      edges: [[0, 1], [1, 2], [1, 3], [1, 4], [1, 5], [1, 6], [2, 3], [3, 4]]
    },
    sickle: {
      pts: [[-0.55, 0.65], [-0.2, 0.2], [0.2, -0.05], [0.48, -0.45], [0.22, -0.78], [-0.25, -0.68]],
      edges: [[0, 1], [1, 2], [2, 3], [3, 4], [4, 5]]
    },
    mill: {
      pts: [[0, 0], [-0.65, -0.45], [0.45, -0.65], [0.65, 0.45], [-0.45, 0.65]],
      edges: [[0, 1], [0, 2], [0, 3], [0, 4]]
    },
    compass: {
      pts: [[0, -0.85], [0.35, 0], [0, 0.85], [-0.35, 0], [0, 0]],
      edges: [[0, 1], [1, 2], [2, 3], [3, 0], [0, 4], [2, 4]]
    },
    scales: {
      pts: [[0, -0.65], [0, 0.65], [-0.7, -0.25], [0.7, -0.25], [-0.85, 0.32], [-0.55, 0.32], [0.55, 0.32], [0.85, 0.32]],
      edges: [[0, 1], [2, 3], [2, 4], [2, 5], [4, 5], [3, 6], [3, 7], [6, 7]]
    },
    crown: {
      pts: [[-0.75, 0.45], [-0.55, -0.35], [-0.15, 0.08], [0, -0.65], [0.15, 0.08], [0.55, -0.35], [0.75, 0.45]],
      edges: [[0, 1], [1, 2], [2, 3], [3, 4], [4, 5], [5, 6], [6, 0]]
    },
    hourglass: {
      pts: [[-0.55, -0.7], [0.55, -0.7], [0, 0], [-0.55, 0.7], [0.55, 0.7]],
      edges: [[0, 1], [0, 2], [1, 2], [2, 3], [2, 4], [3, 4]]
    },
    astrolabe: {
      pts: [[0, -0.75], [0.75, 0], [0, 0.75], [-0.75, 0], [0, 0], [0.42, -0.42]],
      edges: [[0, 1], [1, 2], [2, 3], [3, 0], [0, 2], [3, 1], [4, 5]]
    }
  };

  function createRng(seedValue) {
    let seed = seedValue >>> 0;
    return () => {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      return seed / 4294967296;
    };
  }

  function createStarfield(count, seed) {
    const rand = createRng(seed);
    const stars = [];
    for (let i = 0; i < count; i += 1) {
      const angle = rand() * TAU;
      const dist = 280 + rand() * 560;
      stars.push({
        x: Math.cos(angle) * dist,
        y: Math.sin(angle) * dist,
        r: 0.6 + rand() * 1.5,
        baseAlpha: 0.2 + rand() * 0.55,
        phase: rand() * TAU,
        twinkleSpeed: 0.55 + rand() * 1.4,
        warm: rand() > 0.62
      });
    }
    return stars;
  }

  function createMotes(count, seed) {
    const rand = createRng(seed);
    const motes = [];
    for (let i = 0; i < count; i += 1) {
      motes.push({
        x: (rand() - 0.5) * 980,
        y: (rand() - 0.5) * 980,
        r: 0.9 + rand() * 2.0,
        speedY: 10 + rand() * 18,
        driftX: (rand() - 0.5) * 14,
        phase: rand() * TAU,
        alpha: 0.14 + rand() * 0.38
      });
    }
    return motes;
  }

  function drawGearPath(ctx, outerR, innerR, teeth) {
    const step = TAU / teeth;
    ctx.beginPath();
    for (let i = 0; i < teeth; i += 1) {
      const a0 = i * step;
      const a1 = a0 + step * 0.22;
      const a2 = a0 + step * 0.42;
      const a3 = a0 + step * 0.64;
      const a4 = a0 + step * 0.84;

      if (i === 0) {
        ctx.moveTo(Math.cos(a0) * innerR, Math.sin(a0) * innerR);
      } else {
        ctx.lineTo(Math.cos(a0) * innerR, Math.sin(a0) * innerR);
      }
      ctx.lineTo(Math.cos(a1) * outerR, Math.sin(a1) * outerR);
      ctx.lineTo(Math.cos(a2) * outerR, Math.sin(a2) * outerR);
      ctx.lineTo(Math.cos(a3) * innerR, Math.sin(a3) * innerR);
      ctx.lineTo(Math.cos(a4) * innerR, Math.sin(a4) * innerR);
    }
    ctx.closePath();
  }

  /**
   * Crisp vector celestial glyphs for star-wheel mask slots (font-independent).
   */
  function drawCelestialSymbol(ctx, symbol, size, color, glow) {
    ctx.save();
    ctx.strokeStyle = color;
    ctx.fillStyle = color;
    ctx.lineWidth = Math.max(1.2, size * 0.16);
    ctx.lineCap = "round";
    ctx.lineJoin = "round";

    if (glow) {
      ctx.shadowColor = color;
      ctx.shadowBlur = 7;
    }

    switch (symbol) {
      case "sun": {
        ctx.beginPath();
        ctx.arc(0, 0, size * 0.38, 0, TAU);
        ctx.fill();
        for (let i = 0; i < 8; i += 1) {
          const a = (i / 8) * TAU;
          ctx.beginPath();
          ctx.moveTo(Math.cos(a) * size * 0.56, Math.sin(a) * size * 0.56);
          ctx.lineTo(Math.cos(a) * size * 0.85, Math.sin(a) * size * 0.85);
          ctx.stroke();
        }
        break;
      }
      case "moon": {
        ctx.beginPath();
        ctx.arc(size * 0.08, 0, size * 0.62, 0.55, TAU - 0.55, false);
        ctx.arc(size * 0.36, 0, size * 0.48, TAU - 0.72, 0.72, true);
        ctx.closePath();
        ctx.fill();
        break;
      }
      case "star": {
        ctx.beginPath();
        for (let i = 0; i < 8; i += 1) {
          const a = -Math.PI / 2 + (i / 8) * TAU;
          const r = i % 2 === 0 ? size * 0.85 : size * 0.32;
          if (i === 0) ctx.moveTo(Math.cos(a) * r, Math.sin(a) * r);
          else ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
        }
        ctx.closePath();
        ctx.fill();
        break;
      }
      case "sheaf": {
        ctx.beginPath();
        ctx.moveTo(0, size * 0.78);
        ctx.lineTo(0, -size * 0.65);
        ctx.stroke();
        const pairs = [0.22, -0.18];
        pairs.forEach((py) => {
          ctx.beginPath();
          ctx.moveTo(0, size * py);
          ctx.lineTo(-size * 0.46, size * (py - 0.34));
          ctx.moveTo(0, size * py);
          ctx.lineTo(size * 0.46, size * (py - 0.34));
          ctx.stroke();
        });
        ctx.beginPath();
        ctx.arc(0, -size * 0.68, size * 0.16, 0, TAU);
        ctx.fill();
        break;
      }
      case "scales": {
        ctx.beginPath();
        ctx.moveTo(0, -size * 0.65);
        ctx.lineTo(0, size * 0.68);
        ctx.moveTo(-size * 0.68, -size * 0.3);
        ctx.lineTo(size * 0.68, -size * 0.3);
        ctx.moveTo(-size * 0.84, size * 0.25);
        ctx.lineTo(-size * 0.52, size * 0.25);
        ctx.moveTo(size * 0.52, size * 0.25);
        ctx.lineTo(size * 0.84, size * 0.25);
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(-size * 0.68, -size * 0.3);
        ctx.lineTo(-size * 0.82, size * 0.25);
        ctx.moveTo(-size * 0.68, -size * 0.3);
        ctx.lineTo(-size * 0.54, size * 0.25);
        ctx.moveTo(size * 0.68, -size * 0.3);
        ctx.lineTo(size * 0.54, size * 0.25);
        ctx.moveTo(size * 0.68, -size * 0.3);
        ctx.lineTo(size * 0.82, size * 0.25);
        ctx.stroke();
        break;
      }
      case "hourglass": {
        ctx.beginPath();
        ctx.moveTo(-size * 0.55, -size * 0.68);
        ctx.lineTo(size * 0.55, -size * 0.68);
        ctx.lineTo(-size * 0.55, size * 0.68);
        ctx.lineTo(size * 0.55, size * 0.68);
        ctx.closePath();
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(0, size * 0.32, size * 0.16, 0, TAU);
        ctx.fill();
        break;
      }
      default: {
        ctx.beginPath();
        ctx.arc(0, 0, size * 0.45, 0, TAU);
        ctx.stroke();
        break;
      }
    }

    ctx.restore();
  }

  /**
   * Reusable interactive Star-Wheel Mask object.
   * Holds celestial symbols, discrete alignment slots, smooth eased rotation,
   * selection/hover visual state, and serializable rotation state.
   */
  class StarWheel {
    constructor(config = {}, orderIndex = 0) {
      const DEFAULT_SYMBOLS = ["sheaf", "moon", "star", "sun", "scales", "hourglass"];

      this.id = config.id || `wheel-${orderIndex + 1}`;
      this.label = config.label || `Wheel ${orderIndex + 1}`;
      this.orderIndex = orderIndex;
      this.x = typeof config.x === "number" ? config.x : 0;
      this.y = typeof config.y === "number" ? config.y : 0;
      this.radius = typeof config.radius === "number" ? config.radius : 38;
      this.positions = Math.max(2, (config.positions | 0) || 4);
      this.stepAngle = TAU / this.positions;

      if (Array.isArray(config.symbols) && config.symbols.length > 0) {
        this.symbols = Array.from({ length: this.positions }, (_, i) => config.symbols[i % config.symbols.length]);
      } else {
        this.symbols = Array.from({ length: this.positions }, (_, i) => DEFAULT_SYMBOLS[i % DEFAULT_SYMBOLS.length]);
      }

      this.targetIndex = typeof config.targetIndex === "number"
        ? ((config.targetIndex % this.positions) + this.positions) % this.positions
        : null;

      const startIdx = typeof config.initialIndex === "number" ? config.initialIndex : 0;
      this.index = ((startIdx % this.positions) + this.positions) % this.positions;
      this.visualTurnStep = this.index;
      this.targetAngle = -this.visualTurnStep * this.stepAngle;
      this.angle = this.targetAngle;

      this.selected = false;
      this.hovered = false;
      this.aligned = this.isAligned();
      this.rotationsCount = 0;
      this.pulseFlash = 0;
      this.rotationLocked = false;
      this.lockFlash = 0;
      this.empLocked = false;
      this.empTargeted = false;
      this.empLockFlash = 0;
    }

    isAligned() {
      return this.targetIndex !== null && this.index === this.targetIndex;
    }

    getActiveSymbol() {
      return this.symbols[this.index];
    }

    getSymbolAt(slot) {
      const safe = ((slot % this.positions) + this.positions) % this.positions;
      return this.symbols[safe];
    }

    rotate(stepDelta = 1) {
      const delta = stepDelta | 0;
      if (delta === 0) return this.getState();
      if (this.empLocked) {
        this.empLockFlash = 0.45;
        return null;
      }
      if (this.rotationLocked) {
        this.lockFlash = 0.3;
        return null;
      }

      this.visualTurnStep += delta;
      this.index = ((this.index + delta) % this.positions + this.positions) % this.positions;
      this.targetAngle = -this.visualTurnStep * this.stepAngle;
      this.rotationsCount += Math.abs(delta);
      this.aligned = this.isAligned();
      this.pulseFlash = 1;
      this.rotationLocked = true;
      return this.getState();
    }

    setIndex(newIndex, instant = false) {
      if (this.empLocked) {
        this.empLockFlash = 0.45;
        return null;
      }
      const normalized = ((newIndex % this.positions) + this.positions) % this.positions;
      const diff = normalized - this.index;
      this.index = normalized;
      this.visualTurnStep += diff;
      this.targetAngle = -this.visualTurnStep * this.stepAngle;
      if (instant) {
        this.angle = this.targetAngle;
      }
      this.aligned = this.isAligned();
      return this.getState();
    }

    containsPoint(wx, wy, padding = 9) {
      const dx = wx - this.x;
      const dy = wy - this.y;
      const r = this.radius + padding;
      return dx * dx + dy * dy <= r * r;
    }

    update(dt) {
      const ease = 1 - Math.exp(-22 * dt);
      this.angle += (this.targetAngle - this.angle) * ease;
      if (Math.abs(this.targetAngle - this.angle) < 0.0008) {
        this.angle = this.targetAngle;
        this.rotationLocked = false;
      }
      if (this.pulseFlash > 0) {
        this.pulseFlash = Math.max(0, this.pulseFlash - dt * 3.4);
      }
      if (this.lockFlash > 0) {
        this.lockFlash = Math.max(0, this.lockFlash - dt * 3.4);
      }
      if (this.empLockFlash > 0) {
        this.empLockFlash = Math.max(0, this.empLockFlash - dt * 2.8);
      }
    }

    getState() {
      return {
        id: this.id,
        label: this.label,
        x: this.x,
        y: this.y,
        radius: this.radius,
        positions: this.positions,
        index: this.index,
        targetIndex: this.targetIndex,
        angle: this.angle,
        targetAngle: this.targetAngle,
        symbol: this.getActiveSymbol(),
        aligned: this.aligned,
        selected: this.selected,
        hovered: this.hovered,
        rotationsCount: this.rotationsCount,
        rotationLocked: this.rotationLocked,
        empLocked: this.empLocked,
        empTargeted: this.empTargeted
      };
    }

    render(ctx, timeSeconds, theme) {
      const r = this.radius;
      const pulse = 0.78 + 0.22 * Math.sin(timeSeconds * 3.6 + this.orderIndex * 1.1);
      const activeColor = this.aligned ? "#72e8be" : theme.accentGlow;

      ctx.save();
      ctx.translate(this.x, this.y);

      if (this.empTargeted || this.empLocked || this.empLockFlash > 0) {
        const empPulse = 0.65 + 0.35 * Math.sin(timeSeconds * 8 + this.orderIndex);
        const empColor = this.empLocked || this.empLockFlash > 0 ? "#8bdcff" : "#f2cb68";
        const empRadius = r + 15 + (this.empLocked ? empPulse * 3 : 0);

        ctx.strokeStyle = empColor;
        ctx.lineWidth = this.empLocked ? 3 : 2;
        ctx.globalAlpha = this.empLocked ? 0.72 + empPulse * 0.28 : 0.55 + empPulse * 0.35;
        ctx.shadowColor = empColor;
        ctx.shadowBlur = this.empLocked ? 14 + empPulse * 10 : 7;
        ctx.setLineDash(this.empLocked ? [3, 3] : [7, 5]);
        ctx.beginPath();
        ctx.arc(0, 0, empRadius, 0, TAU);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.shadowBlur = 0;

        if (this.empLocked) {
          for (let bolt = 0; bolt < 4; bolt += 1) {
            const angle = timeSeconds * 4.5 + bolt * (TAU / 4);
            const innerRadius = r + 4;
            const outerRadius = r + 19 + empPulse * 3;
            const kinkRadius = (innerRadius + outerRadius) * 0.5;
            const kinkAngle = angle + Math.sin(timeSeconds * 13 + bolt) * 0.12;
            ctx.strokeStyle = "#d9f6ff";
            ctx.lineWidth = 1.8;
            ctx.beginPath();
            ctx.moveTo(Math.cos(angle) * innerRadius, Math.sin(angle) * innerRadius);
            ctx.lineTo(Math.cos(kinkAngle) * kinkRadius, Math.sin(kinkAngle) * kinkRadius);
            ctx.lineTo(Math.cos(angle) * outerRadius, Math.sin(angle) * outerRadius);
            ctx.stroke();
          }
        }

        const empLabel = this.empLocked ? "EMP LOCK" : "EMP TARGET";
        ctx.font = '700 12px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace';
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        const empLabelWidth = ctx.measureText(empLabel).width + 10;
        ctx.globalAlpha = 1;
        ctx.fillStyle = "rgba(8, 12, 21, 0.94)";
        ctx.fillRect(-empLabelWidth * 0.5, -r - 34, empLabelWidth, 16);
        ctx.strokeStyle = empColor;
        ctx.lineWidth = 1.4;
        ctx.strokeRect(-empLabelWidth * 0.5, -r - 34, empLabelWidth, 16);
        ctx.fillStyle = empColor;
        ctx.fillText(empLabel, 0, -r - 26);
        ctx.globalAlpha = 1;
      }

      // Grounded drop shadow
      ctx.fillStyle = "rgba(3, 6, 12, 0.68)";
      ctx.beginPath();
      ctx.arc(0, 4, r + 6, 0, TAU);
      ctx.fill();

      // Hover ring (subtle hint before clicking)
      if (this.hovered && !this.selected) {
        ctx.strokeStyle = "rgba(244, 210, 126, 0.52)";
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(0, 0, r + 9, 0, TAU);
        ctx.stroke();
      }

      // Selection indicator reticle
      if (this.selected) {
        const selHalo = ctx.createRadialGradient(0, 0, r * 0.75, 0, 0, r + 20);
        selHalo.addColorStop(0, `rgba(91, 192, 190, ${(0.34 * pulse).toFixed(3)})`);
        selHalo.addColorStop(1, "rgba(91, 192, 190, 0)");
        ctx.fillStyle = selHalo;
        ctx.beginPath();
        ctx.arc(0, 0, r + 20, 0, TAU);
        ctx.fill();

        // Crisp glowing selection ring
        ctx.strokeStyle = activeColor;
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.arc(0, 0, r + 9, 0, TAU);
        ctx.stroke();

        // Rotating corner bracket arcs
        ctx.save();
        ctx.rotate(timeSeconds * 0.65);
        ctx.strokeStyle = theme.brassBright;
        ctx.lineWidth = 2.4;
        for (let b = 0; b < 4; b += 1) {
          const ba = b * (Math.PI / 2);
          ctx.beginPath();
          ctx.arc(0, 0, r + 13, ba - 0.19, ba + 0.19);
          ctx.stroke();
        }
        ctx.restore();

        // Small rotation direction chevron pips at left & right edges
        ctx.fillStyle = theme.brassBright;
        ctx.beginPath();
        ctx.moveTo(-r - 17, 0);
        ctx.lineTo(-r - 12, -4);
        ctx.lineTo(-r - 12, 4);
        ctx.closePath();
        ctx.fill();

        ctx.beginPath();
        ctx.moveTo(r + 17, 0);
        ctx.lineTo(r + 12, -4);
        ctx.lineTo(r + 12, 4);
        ctx.closePath();
        ctx.fill();
      }

      // Click / rotation pulse ripple
      if (this.pulseFlash > 0) {
        ctx.strokeStyle = `rgba(250, 224, 148, ${(this.pulseFlash * 0.65).toFixed(3)})`;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(0, 0, r + 6 + (1 - this.pulseFlash) * 14, 0, TAU);
        ctx.stroke();

        ctx.fillStyle = `rgba(255, 237, 177, ${(this.pulseFlash * 0.82).toFixed(3)})`;
        for (let spark = 0; spark < 6; spark += 1) {
          const sparkAngle = timeSeconds * 0.8 + spark * (TAU / 6) + this.orderIndex * 0.37;
          const sparkRadius = r + 9 + (1 - this.pulseFlash) * 17;
          ctx.beginPath();
          ctx.arc(
            Math.cos(sparkAngle) * sparkRadius,
            Math.sin(sparkAngle) * sparkRadius,
            spark % 2 === 0 ? 1.5 : 1,
            0,
            TAU
          );
          ctx.fill();
        }
      }
      // Outer bronze pedestal ring (fixed)
      ctx.fillStyle = "#181312";
      ctx.strokeStyle = this.aligned ? "#72e8be" : (this.selected ? theme.brassBright : theme.brassMid);
      ctx.lineWidth = this.selected ? 2.6 : 2.1;
      ctx.beginPath();
      ctx.arc(0, 0, r + 3, 0, TAU);
      ctx.fill();
      ctx.stroke();

      // Rotating mask disk with celestial symbol slots
      ctx.save();
      ctx.rotate(this.angle);

      const diskGrad = ctx.createRadialGradient(-r * 0.2, -r * 0.2, 2, 0, 0, r);
      diskGrad.addColorStop(0, "#233457");
      diskGrad.addColorStop(0.65, "#111b30");
      diskGrad.addColorStop(1, "#090f1d");
      ctx.fillStyle = diskGrad;
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, TAU);
      ctx.fill();

      // Sector division spokes & brass detent notches
      for (let i = 0; i < this.positions; i += 1) {
        const divAngle = -Math.PI / 2 + (i - 0.5) * this.stepAngle;
        ctx.strokeStyle = "rgba(217, 164, 65, 0.26)";
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(Math.cos(divAngle) * (r * 0.24), Math.sin(divAngle) * (r * 0.24));
        ctx.lineTo(Math.cos(divAngle) * (r - 1), Math.sin(divAngle) * (r - 1));
        ctx.stroke();

        // Outer rim detent stud
        const symAngle = -Math.PI / 2 + i * this.stepAngle;
        const isCurrent = i === this.index;
        const isTarget = this.targetIndex === i;

        ctx.fillStyle = isTarget ? "#72e8be" : "rgba(244, 210, 126, 0.45)";
        ctx.beginPath();
        ctx.arc(Math.cos(symAngle) * (r - 2.5), Math.sin(symAngle) * (r - 2.5), isTarget ? 2.5 : 1.7, 0, TAU);
        ctx.fill();

        // Celestial symbol inside slot
        const sr = r * 0.61;
        const sx = Math.cos(symAngle) * sr;
        const sy = Math.sin(symAngle) * sr;
        const glyphSize = this.positions <= 4 ? 7.6 : 6.1;
        const glyphColor = isCurrent
          ? (this.aligned ? "#9af5d3" : "#e88365")
          : isTarget ? "#72e8be" : "rgba(217, 164, 65, 0.68)";

        ctx.save();
        ctx.translate(sx, sy);
        // Counter-rotate glyph so symbols remain upright and readable
        ctx.rotate(-this.angle);
        drawCelestialSymbol(ctx, this.symbols[i], glyphSize, glyphColor, isCurrent || isTarget);
        ctx.restore();
      }

      // Inner decorative star hub ring
      ctx.strokeStyle = "rgba(244, 210, 126, 0.42)";
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.27, 0, TAU);
      ctx.stroke();

      ctx.restore();

      // Fixed top 12-o'clock reading aperture highlight wedge
      ctx.strokeStyle = this.aligned ? "rgba(114, 232, 190, 0.85)" : "rgba(232, 131, 101, 0.8)";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(0, 0, r - 1, -Math.PI / 2 - this.stepAngle * 0.42, -Math.PI / 2 + this.stepAngle * 0.42);
      ctx.stroke();

      // Fixed brass reading pointer notch at top (12 o'clock)
      ctx.fillStyle = this.aligned ? "#72e8be" : "#e88365";
      ctx.strokeStyle = "#14100d";
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(0, -r + 5);
      ctx.lineTo(-5.5, -r - 6);
      ctx.lineTo(5.5, -r - 6);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Center axle brass cap & jewel
      ctx.fillStyle = theme.brassMid;
      ctx.strokeStyle = theme.brassBright;
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.19, 0, TAU);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = this.aligned ? "#72e8be" : (this.selected ? "#e88365" : theme.brassDark);
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.09, 0, TAU);
      ctx.fill();

      if (this.empLocked) {
        const lockPulse = 0.78 + 0.22 * Math.sin(timeSeconds * 8 + this.orderIndex);
        ctx.fillStyle = `rgba(8, 21, 38, ${(0.72 * lockPulse).toFixed(3)})`;
        ctx.beginPath();
        ctx.arc(0, 0, r * 0.33, 0, TAU);
        ctx.fill();
        ctx.strokeStyle = "#8bdcff";
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        ctx.moveTo(-r * 0.12, -r * 0.12);
        ctx.lineTo(r * 0.06, -r * 0.02);
        ctx.lineTo(-r * 0.04, r * 0.08);
        ctx.lineTo(r * 0.12, r * 0.16);
        ctx.stroke();
      } else if (this.rotationLocked || this.lockFlash > 0) {
        const opacity = this.rotationLocked ? 0.75 : this.lockFlash * 2.5;
        ctx.fillStyle = `rgba(10, 15, 28, ${Math.min(0.7, opacity).toFixed(3)})`;
        ctx.beginPath();
        ctx.arc(0, 0, r * 0.28, 0, TAU);
        ctx.fill();
        ctx.strokeStyle = this.rotationLocked ? theme.brassBright : "#f2c96c";
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        ctx.arc(0, 0, r * 0.105, Math.PI, 0);
        ctx.stroke();
        ctx.fillStyle = this.rotationLocked ? theme.brassBright : "#f2c96c";
        ctx.fillRect(-r * 0.14, -r * 0.015, r * 0.28, r * 0.19);
      }

      // Compact numeric shortcut badge below wheel (1, 2, 3, ...)
      ctx.fillStyle = this.selected ? "#11282b" : "rgba(10, 15, 28, 0.86)";
      ctx.strokeStyle = this.selected ? activeColor : "rgba(217, 164, 65, 0.45)";
      ctx.lineWidth = 1.1;
      ctx.beginPath();
      ctx.arc(0, r + 5, 7.5, 0, TAU);
      ctx.fill();
      ctx.stroke();

      ctx.font = '700 9px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace';
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillStyle = this.selected ? "#e8fffd" : theme.brassBright;
      ctx.fillText(String(this.orderIndex + 1), 0, r + 5.5);

      ctx.restore();
    }
  }

  /**
   * Planisphere & Environment renderer module.
   * Combines cached static architectural layers (terraced grain elevators,
   * ancient stone masonry walls, grain storage chambers, inlaid basalt floor)
   * with live animated celestial machinery (rings, star wheels, sky portals,
   * constellations, lanterns, and drifting golden motes).
   */
  const PlanisphereModule = {
    levelId: null,
    theme: { ...DEFAULT_THEME },
    rings: [],
    chambers: [],
    platforms: [],
    blockedAreas: [],
    starWheelSockets: [],
    augerHoppers: [],
    hopperHazardsAfterReveal: false,
    hopperHazardCycleTime: 0,
    hopperHazardCycleStarted: false,
    destination: null,
    starWheels: [],
    portals: [],
    lanterns: [],
    constellations: [],
    stars: createStarfield(135, 1687),
    motes: createMotes(44, 4219),
    arenaRadius: 360,
    manualOffset: 0,
    targetManualOffset: 0,
    activeRingIndex: 1,
    selectedWheelIndex: 0,
    constellationPattern: null,
    constellationPatterns: [],
    constellationReveal: null,
    _constellationRevealSnapshot: { id: "", elapsed: 0, duration: 0 },
    constellationRevealStates: [],
    constellationRevealed: false,
    _constellationStatusCache: null,
    _constellationStatusIndices: [],
    wheelAngle: 0,
    levelTransitionRemaining: 0,
    levelTransitionDuration: 0.85,
    _staticCanvas: null,
    _staticKey: null,
    _collisionShapeCache: [],

    init(level) {
      this.levelId = (level && level.id) || "stage-01";
      this.theme = { ...DEFAULT_THEME, ...((level && level.theme) || {}) };
      this.arenaRadius = (level && level.arenaRadius) || 360;
      this.manualOffset = 0;
      this.targetManualOffset = 0;
      this.wheelAngle = 0;
      this.levelTransitionRemaining = this.levelTransitionDuration;
      this.constellationReveal = null;
      this._constellationStatusCache = null;
      this._constellationStatusIndices.length = 0;
      this.constellationRevealStates = [];
      this.constellationRevealed = false;
      this.hopperHazardsAfterReveal = Boolean(level && level.hopperHazardsAfterReveal);
      this.hopperHazardCycleTime = 0;
      this.hopperHazardCycleStarted = false;

      const sourceRings = (level && Array.isArray(level.rings)) ? level.rings : [];
      this.rings = sourceRings.map((ring) => ({
        id: ring.id || "ring",
        radius: ring.radius || 200,
        angle: ring.initialAngle || 0,
        baseSpeed: ring.speed || 0,
        divisions: ring.divisions || 8,
        label: ring.label || "",
        style: ring.style || "vernier"
      }));

      this.chambers = (level && Array.isArray(level.chambers))
        ? level.chambers.map((c) => ({ ...c }))
        : [];
      this.platforms = (level && Array.isArray(level.platforms))
        ? level.platforms.map((p) => ({
          ...p,
          baseX: p.x || 0,
          baseY: p.y || 0,
          currX: p.x || 0,
          currY: p.y || 0
        }))
        : [];
      this.blockedAreas = (level && Array.isArray(level.blockedAreas))
        ? level.blockedAreas.map((area) => ({ ...area }))
        : [];
      this.starWheelSockets = (level && Array.isArray(level.starWheelSockets))
        ? level.starWheelSockets.map((s, idx) => new StarWheel(s, idx))
        : [];
      this.selectedWheelIndex = 0;
      const sourcePatterns = level && Array.isArray(level.constellationPatterns) && level.constellationPatterns.length > 0
        ? level.constellationPatterns
        : level && level.constellationPattern ? [level.constellationPattern] : [];
      this.constellationPatterns = sourcePatterns.map((pattern) => {
        const wheels = pattern.wheels.map((wheel) => ({
          ...wheel,
          wheelIndex: this.starWheelSockets.findIndex((socket) => socket.id === wheel.wheelId)
        }));
        return {
          ...pattern,
          wheels,
          connections: pattern.connections.map((connection) => connection.slice()),
          connectionNodes: pattern.connections.map((connection) => [
            pattern.wheels.findIndex((wheel) => wheel.wheelId === connection[0]),
            pattern.wheels.findIndex((wheel) => wheel.wheelId === connection[1])
          ])
        };
      });
      this.constellationPattern = this.constellationPatterns[0] || null;
      this.constellationRevealStates = this.constellationPatterns.map((pattern) => ({
        id: pattern.id,
        elapsed: null,
        duration: 3.2,
        complete: false,
        nodeXs: new Array(pattern.wheels.length),
        nodeYs: new Array(pattern.wheels.length)
      }));
      if (this.starWheelSockets.length > 0) {
        this.starWheelSockets[0].selected = true;
      }
      this.augerHoppers = (level && Array.isArray(level.augerHoppers))
        ? level.augerHoppers.map((h) => ({
          ...h,
          screwPhase: 0,
          hazardState: this.hopperHazardsAfterReveal ? "dormant" : "warning",
          hazardTimeRemaining: this.hopperHazardsAfterReveal ? 0 : HOPPER_WARNING_DURATION + (h.hazardOffset || 0),
          hitFlash: 0
        }))
        : [];
      this.destination = (level && level.destination)
        ? { ...level.destination, unlocked: false, activationProgress: 0 }
        : null;
      this.starWheels = (level && Array.isArray(level.starWheels))
        ? level.starWheels.map((w) => ({ ...w, angleOffset: 0 }))
        : [];
      this.portals = (level && Array.isArray(level.portals))
        ? level.portals.map((p) => ({ ...p }))
        : [];
      this.lanterns = (level && Array.isArray(level.lanterns))
        ? level.lanterns.map((l) => ({ ...l }))
        : [];
      this.constellations = (level && Array.isArray(level.constellations))
        ? level.constellations.map((cs) => ({ ...cs }))
        : [];

      this._staticKey = null;
      this.ensureStaticCache();
      return this;
    },

    reset(level) {
      return this.init(level);
    },

    rotateBy(deltaRadians) {
      this.targetManualOffset += deltaRadians;
    },

    setRotation(radians) {
      this.targetManualOffset = radians;
      this.manualOffset = radians;
    },

    getRotation() {
      return this.manualOffset;
    },

    getActiveRingAngle() {
      const ring = this.rings[this.activeRingIndex] || this.rings[0];
      return ring ? ring.angle + this.manualOffset : this.manualOffset;
    },

    /* ---------------- Interactive Star-Wheel API ---------------- */

    getStarWheels() {
      return this.starWheelSockets.slice();
    },

    getCollisionShapes(out) {
      const shapes = this._collisionShapeCache;
      let index = 0;

      for (let i = 0; i < this.platforms.length; i += 1) {
        const platform = this.platforms[i];
        const shape = shapes[index] || (shapes[index] = {});
        shape.id = platform.id;
        shape.kind = "platform";
        shape.shape = "rect";
        shape.x = platform.currX;
        shape.y = platform.currY;
        shape.width = platform.width || 88;
        shape.height = platform.height || 38;
        shape.solid = true;
        index += 1;
      }

      for (let i = 0; i < this.augerHoppers.length; i += 1) {
        const hopper = this.augerHoppers[i];
        const shape = shapes[index] || (shapes[index] = {});
        shape.id = hopper.id;
        shape.kind = "hazard";
        shape.shape = "circle";
        shape.x = hopper.x;
        shape.y = hopper.y;
        shape.radius = hopper.dangerRadius || hopper.radius || 0;
        shape.solid = hopper.hazardState === "danger";
        index += 1;
      }

      for (let i = 0; i < this.blockedAreas.length; i += 1) {
        const area = this.blockedAreas[i];
        const shape = shapes[index] || (shapes[index] = {});
        shape.id = area.id;
        shape.kind = "blocked-area";
        shape.shape = area.shape || "circle";
        shape.x = area.x;
        shape.y = area.y;
        shape.width = area.width;
        shape.height = area.height;
        shape.radius = area.radius;
        shape.solid = true;
        index += 1;
      }

      shapes.length = index;
      if (!out || out === shapes) return shapes;
      for (let i = 0; i < index; i += 1) {
        out.push(shapes[i]);
      }
      return out;
    },

    getSelectedWheelIndex() {
      return this.selectedWheelIndex;
    },

    getSelectedWheel() {
      return this.starWheelSockets[this.selectedWheelIndex] || null;
    },

    _resolveWheelIndex(indexOrId) {
      if (typeof indexOrId === "number") {
        if (indexOrId >= 0 && indexOrId < this.starWheelSockets.length) return indexOrId;
        return -1;
      }
      if (typeof indexOrId === "string") {
        return this.starWheelSockets.findIndex((w) => w.id === indexOrId);
      }
      return -1;
    },

    selectWheel(indexOrId) {
      const idx = this._resolveWheelIndex(indexOrId);
      if (idx === -1 || this.starWheelSockets[idx].empLocked) return null;
      this.selectedWheelIndex = idx;
      for (let i = 0; i < this.starWheelSockets.length; i += 1) {
        this.starWheelSockets[i].selected = i === idx;
      }
      return this.starWheelSockets[idx];
    },

    cycleSelectedWheel(delta = 1) {
      const count = this.starWheelSockets.length;
      if (count === 0) return null;
      const direction = delta < 0 ? -1 : 1;
      for (let offset = 1; offset <= count; offset += 1) {
        const next = ((this.selectedWheelIndex + direction * offset) % count + count) % count;
        if (!this.starWheelSockets[next].empLocked) return this.selectWheel(next);
      }
      return null;
    },

    isWheelEmpLocked(indexOrId) {
      const idx = this._resolveWheelIndex(indexOrId);
      return idx !== -1 && this.starWheelSockets[idx].empLocked;
    },

    setEmpTargetWheel(indexOrId) {
      const idx = indexOrId === null ? -1 : this._resolveWheelIndex(indexOrId);
      for (let i = 0; i < this.starWheelSockets.length; i += 1) {
        this.starWheelSockets[i].empTargeted = i === idx;
      }
      return idx === -1 ? null : this.starWheelSockets[idx];
    },

    setEmpLockedWheel(indexOrId) {
      const idx = indexOrId === null ? -1 : this._resolveWheelIndex(indexOrId);
      for (let i = 0; i < this.starWheelSockets.length; i += 1) {
        this.starWheelSockets[i].empLocked = i === idx;
        if (i === idx) this.starWheelSockets[i].empLockFlash = 0;
      }
      return idx === -1 ? null : this.starWheelSockets[idx];
    },

    rotateWheel(indexOrId, stepDelta = 1) {
      const idx = this._resolveWheelIndex(indexOrId);
      if (idx === -1) return null;
      const snapshot = this.starWheelSockets[idx].rotate(stepDelta);
      if (snapshot && !this.getConstellationStatus().complete) {
        if (this.destination) {
          this.destination.unlocked = false;
          this.destination.activationProgress = 0;
        }
      }
      return snapshot;
    },

    rotateSelectedWheel(stepDelta = 1) {
      const wheel = this.getSelectedWheel();
      if (!wheel) return null;
      const snapshot = wheel.rotate(stepDelta);
      if (snapshot && !this.getConstellationStatus().complete) {
        if (this.destination) {
          this.destination.unlocked = false;
          this.destination.activationProgress = 0;
        }
      }
      return snapshot;
    },

    hitTestWheel(worldX, worldY) {
      for (let i = this.starWheelSockets.length - 1; i >= 0; i -= 1) {
        if (this.starWheelSockets[i].containsPoint(worldX, worldY)) {
          return i;
        }
      }
      return -1;
    },

    updateWheelHover(worldX, worldY, active) {
      const hitIdx = active ? this.hitTestWheel(worldX, worldY) : -1;
      for (let i = 0; i < this.starWheelSockets.length; i += 1) {
        this.starWheelSockets[i].hovered = i === hitIdx;
      }
      return hitIdx;
    },

    getWheelStates() {
      return this.starWheelSockets.map((w) => w.getState());
    },

    areAllWheelsAligned() {
      if (this.starWheelSockets.length === 0) return false;
      return this.starWheelSockets.every((w) => w.isAligned());
    },

    getConstellationStatus() {
      const cached = this._constellationStatusCache;
      const cachedIndices = this._constellationStatusIndices;
      let cacheValid = Boolean(cached) && cachedIndices.length === this.starWheelSockets.length;
      for (let i = 0; cacheValid && i < this.starWheelSockets.length; i += 1) {
        cacheValid = cachedIndices[i] === this.starWheelSockets[i].index;
      }
      if (cacheValid) return cached;

      const patterns = this.constellationPatterns.map((pattern) => {
        const matches = pattern.wheels.map((target) => {
          const wheel = this.starWheelSockets[target.wheelIndex];
          const symbol = wheel ? wheel.getActiveSymbol() : null;
          const aligned = Boolean(
            wheel &&
            wheel.index === target.position &&
            symbol === target.symbol
          );
          return {
            wheelId: target.wheelId,
            label: wheel ? wheel.label : target.wheelId,
            position: wheel ? wheel.index : null,
            targetPosition: target.position,
            symbol,
            targetSymbol: target.symbol,
            aligned
          };
        });
        const matchedCount = matches.filter((match) => match.aligned).length;
        const totalCount = matches.length;
        return {
          id: pattern.id,
          label: pattern.label,
          matches,
          matchedCount,
          totalCount,
          complete: totalCount > 0 && matchedCount === totalCount
        };
      });
      const matches = patterns.flatMap((pattern) => pattern.matches);
      const matchedCount = matches.filter((match) => match.aligned).length;
      const totalCount = matches.length;
      const complete = patterns.length > 0 && patterns.every((pattern) => pattern.complete);

      this._constellationStatusIndices.length = this.starWheelSockets.length;
      for (let i = 0; i < this.starWheelSockets.length; i += 1) {
        this._constellationStatusIndices[i] = this.starWheelSockets[i].index;
      }

      this._constellationStatusCache = {
        id: patterns.length === 1 ? patterns[0].id : patterns.length > 1 ? "twin-targets" : "",
        label: patterns.length === 1 ? patterns[0].label : patterns.length > 1 ? "Twin Sky Chambers" : "",
        matches,
        matchedCount,
        totalCount,
        complete,
        patterns
      };
      return this._constellationStatusCache;
    },

    getPortalStatus() {
      const activationProgress = this.destination ? this.destination.activationProgress : 0;
      const activating = Boolean(this.destination && this.destination.unlocked && activationProgress < 1);
      return {
        unlocked: Boolean(this.destination && this.destination.unlocked && activationProgress >= 1),
        activating,
        activationProgress
      };
    },

    triggerConstellationReveal() {
      const status = this.getConstellationStatus();
      let started = false;
      for (let i = 0; i < this.constellationRevealStates.length; i += 1) {
        const reveal = this.constellationRevealStates[i];
        const patternStatus = status.patterns[i];
        if (patternStatus && patternStatus.complete && reveal.elapsed === null && !reveal.complete) {
          reveal.elapsed = 0;
          started = true;
        } else if (!patternStatus || !patternStatus.complete) {
          reveal.elapsed = null;
          reveal.complete = false;
        }
      }
      this.constellationRevealed = status.complete;
      this.syncConstellationRevealState();
      if (started && this.destination) {
        this.destination.unlocked = false;
        this.destination.activationProgress = 0;
      }
      return started;
    },

    syncConstellationRevealState() {
      for (let i = 0; i < this.constellationRevealStates.length; i += 1) {
        const activeReveal = this.constellationRevealStates[i];
        if (activeReveal.elapsed === null || activeReveal.complete) continue;
        const snapshot = this._constellationRevealSnapshot;
        snapshot.id = activeReveal.id;
        snapshot.elapsed = activeReveal.elapsed;
        snapshot.duration = activeReveal.duration;
        this.constellationReveal = snapshot;
        return;
      }
      this.constellationReveal = null;
    },

    polarToWorld(radius, angle) {
      return {
        x: Math.cos(angle) * radius,
        y: Math.sin(angle) * radius
      };
    },

    worldToPolar(x, y) {
      return {
        radius: Math.hypot(x, y),
        angle: Math.atan2(y, x)
      };
    },

    update(dt, input, isPlaying) {
      this.levelTransitionRemaining = Math.max(0, this.levelTransitionRemaining - dt);
      const constellationStatus = this.getConstellationStatus();
      for (let i = 0; i < this.constellationRevealStates.length; i += 1) {
        const reveal = this.constellationRevealStates[i];
        const patternStatus = constellationStatus.patterns[i];
        if (!patternStatus || !patternStatus.complete) {
          reveal.elapsed = null;
          reveal.complete = false;
        } else if (reveal.elapsed !== null && !reveal.complete) {
          reveal.elapsed = Math.min(reveal.duration, reveal.elapsed + dt);
          reveal.complete = reveal.elapsed >= reveal.duration;
        }
      }
      this.constellationRevealed = constellationStatus.complete;
      this.syncConstellationRevealState();

      let revealsReady = constellationStatus.complete;
      for (let i = 0; revealsReady && i < this.constellationRevealStates.length; i += 1) {
        const reveal = this.constellationRevealStates[i];
        revealsReady = reveal.elapsed !== null && reveal.elapsed >= 1.8;
      }
      if (this.destination && revealsReady) {
        this.destination.unlocked = true;
      } else if (this.destination) {
        this.destination.unlocked = false;
        this.destination.activationProgress = 0;
      }
      if (this.destination && this.destination.unlocked) {
        this.destination.activationProgress = Math.min(1, this.destination.activationProgress + dt / 0.85);
      }

      // Smoothly ease manual planisphere ring offset toward its target.
      const ease = 1 - Math.exp(-10 * dt);
      this.manualOffset += (this.targetManualOffset - this.manualOffset) * ease;

      const driftFactor = isPlaying ? 1 : 0.42;
      for (let i = 0; i < this.rings.length; i += 1) {
        const ring = this.rings[i];
        ring.angle = (ring.angle + ring.baseSpeed * driftFactor * dt) % TAU;
      }

      for (let i = 0; i < this.starWheels.length; i += 1) {
        const w = this.starWheels[i];
        w.angleOffset = (w.angleOffset + w.speed * driftFactor * dt) % TAU;
      }

      for (let i = 0; i < this.starWheelSockets.length; i += 1) {
        this.starWheelSockets[i].update(dt);
      }

      this.updateAugerHopperHazards(dt, isPlaying);
      for (let i = 0; i < this.augerHoppers.length; i += 1) {
        const h = this.augerHoppers[i];
        const screwSpeed = h.hazardState === "danger"
          ? 5.4
          : h.hazardState === "warning" ? 2.8 : 0.7;
        h.screwPhase = (h.screwPhase + screwSpeed * (h.dir || 1) * driftFactor * dt) % TAU;
        h.hitFlash = Math.max(0, (h.hitFlash || 0) - dt * 2.4);
      }

      this.wheelAngle = (this.wheelAngle + dt * driftFactor) % 1000;

      // Subtle mechanical platform oscillation along brass tracks
      for (let i = 0; i < this.platforms.length; i += 1) {
        const p = this.platforms[i];
        if (p.kind === "mechanical") {
          const wave = Math.sin(this.wheelAngle * (p.speed || 0.9) + (p.phase || 0));
          p.currX = p.baseX + wave * (p.travelX || 0);
          p.currY = p.baseY + wave * (p.travelY || 0);
        }
      }

      // Gently float golden chaff / star motes upward.
      for (let i = 0; i < this.motes.length; i += 1) {
        const m = this.motes[i];
        m.y -= m.speedY * driftFactor * dt;
        m.x += Math.sin(this.wheelAngle * 0.65 + m.phase) * m.driftX * driftFactor * dt;
        if (m.y < -510) {
          m.y = 510;
        }
      }
    },

    updateAugerHopperHazards(dt, isPlaying) {
      const shouldCycle = !this.hopperHazardsAfterReveal
        || (this.constellationRevealed && !this.constellationReveal);

      if (!shouldCycle) {
        this.hopperHazardCycleTime = 0;
        this.hopperHazardCycleStarted = false;
        for (let i = 0; i < this.augerHoppers.length; i += 1) {
          this.augerHoppers[i].hazardState = "dormant";
          this.augerHoppers[i].hazardTimeRemaining = 0;
        }
        return;
      }

      const startCycle = !this.hopperHazardCycleStarted;
      if (startCycle) {
        this.hopperHazardCycleTime = 0;
        this.hopperHazardCycleStarted = true;
      }
      if (isPlaying && !startCycle) this.hopperHazardCycleTime += dt;

      const cycleDuration = HOPPER_WARNING_DURATION + HOPPER_DANGER_DURATION;
      for (let i = 0; i < this.augerHoppers.length; i += 1) {
        const hopper = this.augerHoppers[i];
        const timeSinceStart = this.hopperHazardCycleTime - (hopper.hazardOffset || 0);
        const phase = timeSinceStart < 0 ? 0 : timeSinceStart % cycleDuration;
        if (timeSinceStart < 0 || phase < HOPPER_WARNING_DURATION) {
          hopper.hazardState = "warning";
          hopper.hazardTimeRemaining = timeSinceStart < 0
            ? HOPPER_WARNING_DURATION - timeSinceStart
            : HOPPER_WARNING_DURATION - phase;
        } else {
          hopper.hazardState = "danger";
          hopper.hazardTimeRemaining = cycleDuration - phase;
        }
      }
    },

    triggerHopperImpact(hopperId) {
      const hopper = this.augerHoppers.find((item) => item.id === hopperId);
      if (!hopper) return false;
      hopper.hitFlash = 1;
      return true;
    },

    /* ---------------- Static Architectural Layer Cache ---------------- */

    ensureStaticCache() {
      const key = `${this.levelId}:${this.arenaRadius}`;
      if (this._staticCanvas && this._staticKey === key) return;

      const off = this._staticCanvas || document.createElement("canvas");
      off.width = CACHE_SIZE;
      off.height = CACHE_SIZE;
      const octx = off.getContext("2d");
      octx.clearRect(0, 0, CACHE_SIZE, CACHE_SIZE);

      octx.save();
      octx.translate(CACHE_HALF, CACHE_HALF);

      this.drawTerracedBackdrop(octx);
      this.drawGrainChambers(octx);
      this.drawAncientStoneWall(octx);
      this.drawObservatoryFloor(octx);
      this.drawStaticBrassInlays(octx);

      octx.restore();

      this._staticCanvas = off;
      this._staticKey = key;
    },

    drawTerracedBackdrop(ctx) {
      const t = this.theme;
      const R = this.arenaRadius;

      // Stepped circular terrace halos fading into midnight sky
      for (let i = t.terraceCount; i >= 1; i -= 1) {
        const tr = R + 68 + i * 38;
        ctx.fillStyle = i % 2 === 0 ? "rgba(22, 16, 13, 0.42)" : "rgba(17, 26, 46, 0.45)";
        ctx.beginPath();
        ctx.arc(0, 0, tr, 0, TAU);
        ctx.fill();

        ctx.strokeStyle = i === 1 ? "rgba(185, 132, 52, 0.24)" : "rgba(120, 88, 52, 0.14)";
        ctx.lineWidth = i === 1 ? 1.8 : 1;
        ctx.beginPath();
        ctx.arc(0, 0, tr, 0, TAU);
        ctx.stroke();
      }

      // Flanking terraced grain elevator silhouettes (left & right architectural wings)
      const sides = [-1, 1];
      sides.forEach((side) => {
        ctx.save();
        ctx.scale(side, 1);

        // Stepped tower blocks descending outward
        const tiers = [
          { x: 350, y: -260, w: 92, h: 520 },
          { x: 422, y: -210, w: 78, h: 430 },
          { x: 486, y: -155, w: 68, h: 330 },
          { x: 540, y: -110, w: 58, h: 245 }
        ];

        tiers.forEach((tier, idx) => {
          const grad = ctx.createLinearGradient(tier.x, tier.y, tier.x + tier.w, tier.y);
          grad.addColorStop(0, idx === 0 ? t.stoneLight : t.stoneMid);
          grad.addColorStop(0.55, t.stoneDark);
          grad.addColorStop(1, "rgba(10, 14, 24, 0.85)");

          ctx.fillStyle = grad;
          ctx.beginPath();
          ctx.rect(tier.x, tier.y, tier.w, tier.h);
          ctx.fill();

          // Warm golden rim along the upper terrace lip
          ctx.fillStyle = "rgba(217, 164, 65, 0.26)";
          ctx.fillRect(tier.x, tier.y, tier.w, 3);

          // Recessed vertical grain elevator chute strips
          ctx.fillStyle = "rgba(8, 12, 22, 0.48)";
          const chutes = idx < 2 ? 3 : 2;
          for (let c = 0; c < chutes; c += 1) {
            const cx = tier.x + 12 + c * ((tier.w - 24) / Math.max(1, chutes));
            ctx.fillRect(cx, tier.y + 18, 9, tier.h - 36);
            // Tiny amber slit windows inside shafts
            ctx.fillStyle = "rgba(244, 210, 126, 0.22)";
            for (let wy = tier.y + 42; wy < tier.y + tier.h - 46; wy += 64) {
              ctx.fillRect(cx + 2, wy, 5, 10);
            }
            ctx.fillStyle = "rgba(8, 12, 22, 0.48)";
          }

          // Horizontal masonry ledge bands
          ctx.strokeStyle = "rgba(244, 210, 126, 0.1)";
          ctx.lineWidth = 1;
          for (let ly = tier.y + 72; ly < tier.y + tier.h - 20; ly += 84) {
            ctx.beginPath();
            ctx.moveTo(tier.x, ly);
            ctx.lineTo(tier.x + tier.w, ly);
            ctx.stroke();
          }

          // Subtle diagonal hoist cable beam connecting tiers
          if (idx < tiers.length - 1) {
            ctx.strokeStyle = "rgba(185, 132, 52, 0.24)";
            ctx.lineWidth = 1.6;
            ctx.beginPath();
            ctx.moveTo(tier.x + tier.w - 8, tier.y + 12);
            ctx.lineTo(tiers[idx + 1].x + 12, tiers[idx + 1].y + 12);
            ctx.stroke();
          }
        });

        ctx.restore();
      });

      // Faint outer architectural compass ring connecting the terrace spires
      ctx.strokeStyle = "rgba(185, 132, 52, 0.2)";
      ctx.setLineDash([8, 12]);
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.arc(0, 0, R + 150, 0, TAU);
      ctx.stroke();
      ctx.setLineDash([]);
    },

    drawGrainChambers(ctx) {
      const t = this.theme;
      const rand = createRng(this.levelId === "stage-02" ? 9021 : 7013);

      for (let i = 0; i < this.chambers.length; i += 1) {
        const c = this.chambers[i];
        const hw = c.width * 0.5;
        const hd = c.depth * 0.5;

        ctx.save();
        ctx.rotate(c.angle + Math.PI / 2);
        ctx.translate(0, -c.dist);

        // Soft drop shadow beneath stone vault
        ctx.fillStyle = "rgba(4, 6, 12, 0.62)";
        ctx.beginPath();
        ctx.roundRect(-hw - 10, -hd - 10, c.width + 20, c.depth + 22, [22, 22, 6, 6]);
        ctx.fill();

        // Outer carved stone vault frame
        const frameGrad = ctx.createLinearGradient(0, -hd - 8, 0, hd + 8);
        frameGrad.addColorStop(0, t.stoneLight);
        frameGrad.addColorStop(0.5, t.stoneMid);
        frameGrad.addColorStop(1, t.stoneDark);
        ctx.fillStyle = frameGrad;
        ctx.strokeStyle = t.stoneEdge;
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        ctx.roundRect(-hw - 6, -hd - 6, c.width + 12, c.depth + 12, [20, 20, 6, 6]);
        ctx.fill();
        ctx.stroke();

        // Recessed dark interior bay
        ctx.fillStyle = "#120c09";
        ctx.beginPath();
        ctx.roundRect(-hw + 3, -hd + 3, c.width - 6, c.depth - 6, [14, 14, 4, 4]);
        ctx.fill();

        // Warm interior glow from grain chamber lantern
        const vaultGlow = ctx.createRadialGradient(0, hd * 0.1, 4, 0, 0, hw * 1.15);
        vaultGlow.addColorStop(0, "rgba(245, 204, 108, 0.25)");
        vaultGlow.addColorStop(1, "rgba(18, 12, 9, 0)");
        ctx.fillStyle = vaultGlow;
        ctx.fillRect(-hw + 3, -hd + 3, c.width - 6, c.depth - 6);

        // Layered golden grain mound inside chamber
        ctx.save();
        ctx.beginPath();
        ctx.roundRect(-hw + 4, -hd + 4, c.width - 8, c.depth - 8, [13, 13, 3, 3]);
        ctx.clip();

        const fillY = hd - (c.depth - 14) * Math.max(0.35, Math.min(0.92, c.fill || 0.72));
        const grainGrad = ctx.createLinearGradient(0, fillY - 12, 0, hd);
        grainGrad.addColorStop(0, "#fae090");
        grainGrad.addColorStop(0.45, "#dda43b");
        grainGrad.addColorStop(1, "#7c5218");
        ctx.fillStyle = grainGrad;
        ctx.beginPath();
        ctx.moveTo(-hw, hd + 4);
        ctx.lineTo(-hw, fillY + 8);
        ctx.quadraticCurveTo(0, fillY - 16, hw, fillY + 8);
        ctx.lineTo(hw, hd + 4);
        ctx.closePath();
        ctx.fill();

        // Fine golden wheat grain highlight speckles
        for (let g = 0; g < 36; g += 1) {
          const gx = (rand() - 0.5) * (c.width - 18);
          const gy = fillY + 4 + rand() * (hd - fillY - 2);
          ctx.fillStyle = rand() > 0.45 ? "rgba(255, 238, 178, 0.5)" : "rgba(120, 76, 22, 0.45)";
          ctx.fillRect(gx, gy, 2.2, 1.4);
        }

        // Retaining timber/bronze slats across the vault bay
        ctx.strokeStyle = "rgba(88, 56, 24, 0.78)";
        ctx.lineWidth = 2.4;
        for (let s = -1; s <= 1; s += 1) {
          const sx = s * (c.width * 0.24);
          ctx.beginPath();
          ctx.moveTo(sx, -hd + 8);
          ctx.lineTo(sx, hd);
          ctx.stroke();
        }
        ctx.restore();

        // Brass hopper chute linking silo chamber inward toward the stone wall
        const chuteGrad = ctx.createLinearGradient(-16, hd, 16, hd);
        chuteGrad.addColorStop(0, t.brassDark);
        chuteGrad.addColorStop(0.5, t.brassBright);
        chuteGrad.addColorStop(1, t.brassDark);
        ctx.fillStyle = chuteGrad;
        ctx.beginPath();
        ctx.moveTo(-18, hd + 4);
        ctx.lineTo(18, hd + 4);
        ctx.lineTo(10, hd + 28);
        ctx.lineTo(-10, hd + 28);
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = "rgba(42, 28, 12, 0.8)";
        ctx.lineWidth = 1.2;
        ctx.stroke();

        // Brass crest rivets on top of arch
        ctx.fillStyle = t.brassMid;
        ctx.beginPath();
        ctx.arc(0, -hd - 2, 4, 0, TAU);
        ctx.fill();
        ctx.fillStyle = t.brassBright;
        ctx.beginPath();
        ctx.arc(-hw * 0.55, -hd + 4, 2, 0, TAU);
        ctx.arc(hw * 0.55, -hd + 4, 2, 0, TAU);
        ctx.fill();

        ctx.restore();
      }
    },

    drawAncientStoneWall(ctx) {
      const t = this.theme;
      const R = this.arenaRadius;
      const innerR = R + 2;
      const outerR = R + 44;
      const rand = createRng(1687 + (this.levelId === "stage-02" ? 200 : 100));

      // Outer wall drop shadow
      ctx.fillStyle = "rgba(3, 6, 12, 0.65)";
      ctx.beginPath();
      ctx.arc(0, 0, outerR + 10, 0, TAU);
      ctx.fill();

      // Dressed ashlar masonry blocks around the circular wall
      const count = t.stoneBlocks || 32;
      const step = TAU / count;
      for (let i = 0; i < count; i += 1) {
        const a0 = i * step + 0.008;
        const a1 = (i + 1) * step - 0.008;
        const shade = rand();
        const fill = shade > 0.66 ? t.stoneLight : (shade > 0.25 ? t.stoneMid : t.stoneDark);

        ctx.fillStyle = fill;
        ctx.beginPath();
        ctx.arc(0, 0, outerR, a0, a1);
        ctx.arc(0, 0, innerR, a1, a0, true);
        ctx.closePath();
        ctx.fill();

        // Top bevel highlight edge
        ctx.strokeStyle = shade > 0.5 ? "rgba(185, 132, 72, 0.32)" : "rgba(130, 96, 61, 0.16)";
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.arc(0, 0, outerR - 1.5, a0, a1);
        ctx.stroke();

        // Inner chisel seam
        ctx.strokeStyle = "rgba(12, 8, 6, 0.72)";
        ctx.lineWidth = 1.1;
        ctx.beginPath();
        ctx.arc(0, 0, innerR + 1, a0, a1);
        ctx.stroke();
      }

      // Secondary outer stone coping ring with staggered mortar joints
      const midR = R + 23;
      ctx.strokeStyle = "rgba(10, 7, 5, 0.62)";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(0, 0, midR, 0, TAU);
      ctx.stroke();

      // Heavy bronze containment bezel hugging inner stone rim
      const bezelGrad = ctx.createLinearGradient(-R, -R, R, R);
      bezelGrad.addColorStop(0, t.brassBright);
      bezelGrad.addColorStop(0.32, t.brassMid);
      bezelGrad.addColorStop(0.65, t.brassDark);
      bezelGrad.addColorStop(1, t.brassBright);
      ctx.strokeStyle = bezelGrad;
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.arc(0, 0, innerR, 0, TAU);
      ctx.stroke();

      // Outer brass trim ring
      ctx.strokeStyle = "rgba(217, 164, 65, 0.5)";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(0, 0, outerR, 0, TAU);
      ctx.stroke();

      // Carved stone buttress piers & brass clamps at 8 compass points
      for (let i = 0; i < 8; i += 1) {
        const a = (i / 8) * TAU;
        const isCardinal = i % 2 === 0;
        ctx.save();
        ctx.rotate(a);

        const bw = isCardinal ? 28 : 20;
        const bl = isCardinal ? 18 : 12;
        ctx.fillStyle = t.stoneLight;
        ctx.strokeStyle = t.brassMid;
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.roundRect(outerR - 4, -bw * 0.5, bl, bw, 4);
        ctx.fill();
        ctx.stroke();

        // Brass anchor clamp bridging stone wall
        ctx.fillStyle = t.brassDark;
        ctx.fillRect(innerR + 2, -5, outerR - innerR - 4, 10);
        ctx.fillStyle = t.brassBright;
        ctx.beginPath();
        ctx.arc(innerR + 12, 0, 2.2, 0, TAU);
        ctx.arc(outerR - 10, 0, 2.2, 0, TAU);
        ctx.fill();

        ctx.restore();
      }
    },

    drawObservatoryFloor(ctx) {
      const t = this.theme;
      const R = this.arenaRadius;

      // Calm midnight-indigo slate floor gradient for clean figure-ground readability
      const floorGrad = ctx.createRadialGradient(0, -35, 16, 0, 0, R);
      floorGrad.addColorStop(0, t.floorInner);
      floorGrad.addColorStop(0.72, t.floorOuter);
      floorGrad.addColorStop(1, "#070b15");
      ctx.fillStyle = floorGrad;
      ctx.beginPath();
      ctx.arc(0, 0, R, 0, TAU);
      ctx.fill();

      // Subtle concentric stone terrace bands inside the arena
      const tileBands = [85, 195, 295];
      tileBands.forEach((br) => {
        ctx.strokeStyle = "rgba(243, 235, 216, 0.045)";
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.arc(0, 0, br, 0, TAU);
        ctx.stroke();
      });

      // Subtle radial slate tile seams
      for (let i = 0; i < 12; i += 1) {
        const a = (i / 12) * TAU;
        ctx.strokeStyle = i % 3 === 0 ? "rgba(217, 164, 65, 0.11)" : "rgba(243, 235, 216, 0.038)";
        ctx.lineWidth = i % 3 === 0 ? 1.2 : 1;
        ctx.beginPath();
        ctx.moveTo(Math.cos(a) * 44, Math.sin(a) * 44);
        ctx.lineTo(Math.cos(a) * R, Math.sin(a) * R);
        ctx.stroke();
      }

      // Soft recessed ambient occlusion shadow cast inward from ancient stone wall
      const wallAO = ctx.createRadialGradient(0, 0, R - 48, 0, 0, R + 2);
      wallAO.addColorStop(0, "rgba(0, 0, 0, 0)");
      wallAO.addColorStop(0.75, "rgba(5, 8, 16, 0.35)");
      wallAO.addColorStop(1, "rgba(3, 5, 10, 0.72)");
      ctx.fillStyle = wallAO;
      ctx.beginPath();
      ctx.arc(0, 0, R + 2, 0, TAU);
      ctx.fill();
    },

    drawStaticBrassInlays(ctx) {
      const t = this.theme;
      const R = this.arenaRadius;

      // Subtle celestial crosshair lines
      ctx.strokeStyle = "rgba(91, 192, 190, 0.12)";
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(-R + 8, 0);
      ctx.lineTo(R - 8, 0);
      ctx.moveTo(0, -R + 8);
      ctx.lineTo(0, R - 8);
      ctx.stroke();

      // Engraved central brass compass rose medallion
      ctx.save();
      ctx.strokeStyle = "rgba(217, 164, 65, 0.25)";
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.arc(0, 0, 56, 0, TAU);
      ctx.stroke();

      for (let i = 0; i < 8; i += 1) {
        const a = (i / 8) * TAU;
        const len = i % 2 === 0 ? 52 : 34;
        ctx.fillStyle = i % 2 === 0 ? "rgba(217, 164, 65, 0.22)" : "rgba(185, 132, 52, 0.14)";
        ctx.beginPath();
        ctx.moveTo(Math.cos(a) * len, Math.sin(a) * len);
        ctx.lineTo(Math.cos(a + 0.18) * 14, Math.sin(a + 0.18) * 14);
        ctx.lineTo(Math.cos(a - 0.18) * 14, Math.sin(a - 0.18) * 14);
        ctx.closePath();
        ctx.fill();
      }
      ctx.restore();

      // Outer cardinal compass diamond mounts on the stone wall
      for (let i = 0; i < 4; i += 1) {
        const a = -Math.PI / 2 + i * (Math.PI / 2);
        const px = Math.cos(a) * (R + 23);
        const py = Math.sin(a) * (R + 23);
        ctx.save();
        ctx.translate(px, py);
        ctx.rotate(a + Math.PI / 4);
        ctx.fillStyle = t.stoneDark;
        ctx.strokeStyle = t.brassBright;
        ctx.lineWidth = 1.3;
        ctx.fillRect(-10, -10, 20, 20);
        ctx.strokeRect(-10, -10, 20, 20);
        ctx.restore();
      }
    },

    /* ---------------- Layered Render Pipeline ---------------- */

    render(ctx, timeSeconds, view) {
      this.renderBackground(ctx, timeSeconds, view);
      this.renderInteractive(ctx, timeSeconds, view);
      this.renderEffects(ctx, timeSeconds, view);
      this.renderForeground(ctx, timeSeconds, view);
    },

    /** Layer 1: Background sky, stars, constellations, terraces, stone wall & floor */
    renderBackground(ctx, timeSeconds, view) {
      const t = this.theme;
      const w = view.width || 1280;
      const h = view.height || 720;
      const cx = view.centerX;
      const cy = view.centerY;
      const scale = view.scale;

      // Full-viewport sky gradient (ensures zero seam on ultrawide screens)
      const sky = ctx.createRadialGradient(cx, cy * 0.88, Math.min(w, h) * 0.08, cx, cy, Math.max(w, h) * 0.72);
      sky.addColorStop(0, t.skyInner);
      sky.addColorStop(0.54, t.skyMid);
      sky.addColorStop(1, t.skyOuter);
      ctx.fillStyle = sky;
      ctx.fillRect(0, 0, w, h);

      // Subtle warm golden horizon aura behind the planisphere complex
      const horizon = ctx.createRadialGradient(cx, cy * 0.92, Math.min(w, h) * 0.2, cx, cy, Math.min(w, h) * 0.65);
      horizon.addColorStop(0, t.horizonGlow);
      horizon.addColorStop(1, "rgba(0, 0, 0, 0)");
      ctx.fillStyle = horizon;
      ctx.fillRect(0, 0, w, h);

      ctx.save();
      ctx.translate(cx, cy);
      ctx.scale(scale, scale);

      this.renderStars(ctx, timeSeconds);
      this.renderConstellations(ctx, timeSeconds);

      if (this._staticCanvas) {
        ctx.drawImage(this._staticCanvas, -CACHE_HALF, -CACHE_HALF);
      }

      ctx.restore();
    },

    /** Layer 2: Central puzzle rings, platforms, star-wheel sockets, hoppers & destination portal */
    renderInteractive(ctx, timeSeconds, view) {
      ctx.save();
      ctx.translate(view.centerX, view.centerY);
      ctx.scale(view.scale, view.scale);

      this.renderRings(ctx, timeSeconds);
      this.renderPlatforms(ctx, timeSeconds);
      this.renderAugerHoppers(ctx, timeSeconds);
      this.renderStarWheelSockets(ctx, timeSeconds);
      this.renderStarWheels(ctx);
      this.renderPortals(ctx, timeSeconds);
      this.renderDestinationPortal(ctx, timeSeconds);
      this.renderCardinalLabels(ctx);
      this.renderCenterPivot(ctx, timeSeconds);

      ctx.restore();
    },

    /** Layer 3: Atmospheric lighting, skylight shafts, grain-flow sparks & dust motes */
    renderEffects(ctx, timeSeconds, view, reducedMotion = false) {
      ctx.save();
      ctx.translate(view.centerX, view.centerY);
      ctx.scale(view.scale, view.scale);

      this.renderLightShafts(ctx, timeSeconds);
      this.renderAtmosphericLighting(ctx, timeSeconds);
      this.renderHopperParticles(ctx, timeSeconds);
      this.renderConstellationReveal(ctx);
      if (reducedMotion) this.levelTransitionRemaining = 0;
      else this.renderLevelTransition(ctx);

      ctx.restore();
    },

    renderLevelTransition(ctx) {
      if (this.levelTransitionRemaining <= 0) return;
      const progress = 1 - this.levelTransitionRemaining / this.levelTransitionDuration;
      const envelope = Math.sin(Math.PI * progress);
      const radius = 24 + progress * 520;

      ctx.save();
      ctx.globalCompositeOperation = "screen";
      ctx.globalAlpha = envelope * 0.32;
      ctx.strokeStyle = "#f4d27e";
      ctx.lineWidth = 3 + (1 - progress) * 2;
      ctx.shadowColor = "#f4d27e";
      ctx.shadowBlur = 18;
      ctx.setLineDash([12, 9]);
      ctx.lineDashOffset = -progress * 140;
      ctx.beginPath();
      ctx.arc(0, 0, radius, 0, TAU);
      ctx.stroke();
      ctx.setLineDash([]);

      ctx.globalAlpha = envelope * 0.18;
      ctx.strokeStyle = "#5bc0be";
      ctx.lineWidth = 1.5;
      ctx.shadowColor = "#5bc0be";
      ctx.shadowBlur = 12;
      ctx.beginPath();
      ctx.arc(0, 0, radius * 0.9, 0, TAU);
      ctx.stroke();
      ctx.restore();
    },

    /** Layer 4: Subtle upper-corner interior ceiling beams & stone arch spandrels */
    renderForeground(ctx, _timeSeconds, view) {
      const w = view.width || 1280;
      const h = view.height || 720;
      const span = Math.min(w, h);
      const beam = Math.max(18, span * 0.036);

      ctx.save();
      // Subtle angled timber-and-stone ceiling spandrels in top corners (outside playable arena)
      ctx.fillStyle = "rgba(12, 9, 7, 0.48)";
      ctx.strokeStyle = "rgba(185, 132, 52, 0.22)";
      ctx.lineWidth = 1.5;

      // Top-left arch spandrel
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(beam * 5.2, 0);
      ctx.quadraticCurveTo(beam * 1.4, beam * 1.2, 0, beam * 4.4);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Top-right arch spandrel
      ctx.beginPath();
      ctx.moveTo(w, 0);
      ctx.lineTo(w - beam * 5.2, 0);
      ctx.quadraticCurveTo(w - beam * 1.4, beam * 1.2, w, beam * 4.4);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Faint lower timber sill rim framing the bottom corners
      ctx.fillStyle = "rgba(10, 8, 6, 0.36)";
      ctx.beginPath();
      ctx.moveTo(0, h);
      ctx.lineTo(beam * 3.8, h);
      ctx.quadraticCurveTo(beam * 1.1, h - beam * 0.9, 0, h - beam * 3.0);
      ctx.closePath();
      ctx.fill();

      ctx.beginPath();
      ctx.moveTo(w, h);
      ctx.lineTo(w - beam * 3.8, h);
      ctx.quadraticCurveTo(w - beam * 1.1, h - beam * 0.9, w, h - beam * 3.0);
      ctx.closePath();
      ctx.fill();

      ctx.restore();
    },

    renderStars(ctx, timeSeconds) {
      for (let i = 0; i < this.stars.length; i += 1) {
        const s = this.stars[i];
        const twinkle = 0.68 + 0.32 * Math.sin(timeSeconds * s.twinkleSpeed + s.phase);
        const a = (s.baseAlpha * twinkle).toFixed(3);
        ctx.fillStyle = s.warm
          ? `rgba(255, 224, 152, ${a})`
          : `rgba(222, 236, 255, ${a})`;
        ctx.beginPath();
        ctx.arc(s.x, s.y, s.r, 0, TAU);
        ctx.fill();
      }
    },

    renderLightShafts(ctx, timeSeconds) {
      ctx.save();
      ctx.rotate(-0.42 + Math.sin(timeSeconds * 0.14) * 0.03);
      const shafts = [-210, 40, 260];
      for (let i = 0; i < shafts.length; i += 1) {
        const sx = shafts[i];
        const grad = ctx.createLinearGradient(sx, -640, sx, 220);
        grad.addColorStop(0, "rgba(250, 224, 148, 0.0)");
        grad.addColorStop(0.35, "rgba(250, 224, 148, 0.045)");
        grad.addColorStop(1, "rgba(250, 224, 148, 0.0)");
        ctx.fillStyle = grad;
        ctx.fillRect(sx - 44, -640, 88, 860);
      }
      ctx.restore();
    },

    renderConstellations(ctx, timeSeconds) {
      for (let i = 0; i < this.constellations.length; i += 1) {
        const entry = this.constellations[i];
        const glyph = CONSTELLATIONS[entry.id];
        if (!glyph) continue;

        const px = Math.cos(entry.angle) * entry.dist;
        const py = Math.sin(entry.angle) * entry.dist;
        const sc = 26 * (entry.scale || 1);
        const pulse = 0.72 + 0.28 * Math.sin(timeSeconds * 1.15 + i * 1.3);

        ctx.save();
        ctx.translate(px, py);

        // Soft ambient celestial halo behind constellation
        const halo = ctx.createRadialGradient(0, 0, 2, 0, 0, sc * 1.45);
        halo.addColorStop(0, `rgba(244, 210, 126, ${(0.12 * pulse).toFixed(3)})`);
        halo.addColorStop(0.6, `rgba(91, 192, 190, ${(0.05 * pulse).toFixed(3)})`);
        halo.addColorStop(1, "rgba(0, 0, 0, 0)");
        ctx.fillStyle = halo;
        ctx.beginPath();
        ctx.arc(0, 0, sc * 1.45, 0, TAU);
        ctx.fill();

        // Star link lines
        ctx.strokeStyle = `rgba(244, 210, 126, ${(0.44 * pulse).toFixed(3)})`;
        ctx.lineWidth = 1.1;
        ctx.beginPath();
        for (let e = 0; e < glyph.edges.length; e += 1) {
          const a = glyph.pts[glyph.edges[e][0]];
          const b = glyph.pts[glyph.edges[e][1]];
          ctx.moveTo(a[0] * sc, a[1] * sc);
          ctx.lineTo(b[0] * sc, b[1] * sc);
        }
        ctx.stroke();

        // Glowing star nodes
        for (let p = 0; p < glyph.pts.length; p += 1) {
          const pt = glyph.pts[p];
          const nx = pt[0] * sc;
          const ny = pt[1] * sc;
          ctx.fillStyle = `rgba(255, 240, 196, ${(0.88 * pulse).toFixed(3)})`;
          ctx.beginPath();
          ctx.arc(nx, ny, p === 0 ? 2.6 : 1.9, 0, TAU);
          ctx.fill();
        }

        ctx.restore();
      }
    },

    renderRings(ctx, timeSeconds) {
      const t = this.theme;

      for (let i = 0; i < this.rings.length; i += 1) {
        const ring = this.rings[i];
        const isControlled = i === this.activeRingIndex;
        const rot = ring.angle + (isControlled ? this.manualOffset : this.manualOffset * 0.25);

        ctx.save();
        ctx.rotate(rot);

        // Ring track shadow for subtle raised brass feel
        ctx.strokeStyle = "rgba(3, 5, 12, 0.52)";
        ctx.lineWidth = isControlled ? 8 : 5;
        ctx.beginPath();
        ctx.arc(0, 0, ring.radius, 0, TAU);
        ctx.stroke();

        // Primary engraved brass ring body
        ctx.strokeStyle = isControlled ? t.brassBright : "rgba(205, 152, 62, 0.56)";
        ctx.lineWidth = isControlled ? 2.4 : 1.6;
        ctx.beginPath();
        ctx.arc(0, 0, ring.radius, 0, TAU);
        ctx.stroke();

        // Double-bezel inner companion track
        const innerTrack = ring.radius - (i === 0 ? 14 : 9);
        ctx.strokeStyle = isControlled ? "rgba(244, 210, 126, 0.34)" : "rgba(185, 132, 52, 0.22)";
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.arc(0, 0, innerTrack, 0, TAU);
        ctx.stroke();

        // Fine degree ticks on outer zodiac ring
        if (i === 0) {
          for (let d = 0; d < 72; d += 1) {
            const a = (d / 72) * TAU;
            const len = d % 6 === 0 ? 12 : 5;
            ctx.strokeStyle = d % 6 === 0
              ? "rgba(244, 210, 126, 0.62)"
              : "rgba(243, 235, 216, 0.2)";
            ctx.lineWidth = d % 6 === 0 ? 1.4 : 0.9;
            ctx.beginPath();
            ctx.moveTo(Math.cos(a) * (ring.radius - len), Math.sin(a) * (ring.radius - len));
            ctx.lineTo(Math.cos(a) * ring.radius, Math.sin(a) * ring.radius);
            ctx.stroke();
          }
        }

        // Sector division brackets & celestial rivets
        const count = Math.max(1, ring.divisions);
        for (let s = 0; s < count; s += 1) {
          const a = (s / count) * TAU;
          const x0 = Math.cos(a) * (ring.radius - 10);
          const y0 = Math.sin(a) * (ring.radius - 10);
          const x1 = Math.cos(a) * (ring.radius + 9);
          const y1 = Math.sin(a) * (ring.radius + 9);

          ctx.strokeStyle = isControlled
            ? "rgba(91, 192, 190, 0.85)"
            : "rgba(217, 164, 65, 0.36)";
          ctx.lineWidth = isControlled ? 1.7 : 1.1;
          ctx.beginPath();
          ctx.moveTo(x0, y0);
          ctx.lineTo(x1, y1);
          ctx.stroke();

          // Small brass studs between divisions
          if (isControlled && s === 0) {
            // Primary luminous alignment jewel on controllable ring
            const pulse = 0.78 + 0.22 * Math.sin(timeSeconds * 3.2);
            const jx = Math.cos(a) * ring.radius;
            const jy = Math.sin(a) * ring.radius;
            const glow = ctx.createRadialGradient(jx, jy, 1, jx, jy, 16);
            glow.addColorStop(0, `rgba(91, 192, 190, ${(0.85 * pulse).toFixed(3)})`);
            glow.addColorStop(1, "rgba(91, 192, 190, 0)");
            ctx.fillStyle = glow;
            ctx.beginPath();
            ctx.arc(jx, jy, 16, 0, TAU);
            ctx.fill();

            ctx.fillStyle = t.accentGlow;
            ctx.strokeStyle = "#f7f0df";
            ctx.lineWidth = 1.2;
            ctx.beginPath();
            ctx.arc(jx, jy, 5, 0, TAU);
            ctx.fill();
            ctx.stroke();
          } else {
            ctx.fillStyle = isControlled ? t.brassBright : "rgba(217, 164, 65, 0.45)";
            ctx.beginPath();
            ctx.arc(Math.cos(a) * ring.radius, Math.sin(a) * ring.radius, isControlled ? 2.6 : 1.9, 0, TAU);
            ctx.fill();
          }
        }

        // Subtle arc accents flanking the controlled ring for quick readability
        if (isControlled) {
          ctx.strokeStyle = "rgba(91, 192, 190, 0.28)";
          ctx.lineWidth = 2;
          for (let q = 0; q < 4; q += 1) {
            const qa = q * (Math.PI / 2);
            ctx.beginPath();
            ctx.arc(0, 0, ring.radius + 5, qa - 0.14, qa + 0.14);
            ctx.stroke();
          }
        }

        ctx.restore();
      }
    },

    renderStarWheels(ctx) {
      const t = this.theme;

      for (let i = 0; i < this.starWheels.length; i += 1) {
        const w = this.starWheels[i];
        const wx = Math.cos(w.angle) * w.dist;
        const wy = Math.sin(w.angle) * w.dist;
        const r = w.radius || 36;

        ctx.save();
        ctx.translate(wx, wy);

        // Grounding drop shadow
        ctx.fillStyle = "rgba(3, 6, 12, 0.65)";
        ctx.beginPath();
        ctx.arc(0, 3, r + 5, 0, TAU);
        ctx.fill();

        // Companion small idler gear meshed slightly offset
        ctx.save();
        ctx.translate(r * 0.88, -r * 0.62);
        ctx.rotate(-w.angleOffset * 1.6);
        drawGearPath(ctx, r * 0.44, r * 0.34, 8);
        ctx.fillStyle = t.brassDark;
        ctx.strokeStyle = t.brassMid;
        ctx.lineWidth = 1.2;
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = t.stoneDark;
        ctx.beginPath();
        ctx.arc(0, 0, r * 0.14, 0, TAU);
        ctx.fill();
        ctx.restore();

        // Main rotating toothed star-wheel
        ctx.rotate(w.angleOffset);

        drawGearPath(ctx, r, r * 0.83, w.teeth || 12);
        const gearGrad = ctx.createRadialGradient(-r * 0.25, -r * 0.25, 2, 0, 0, r);
        gearGrad.addColorStop(0, t.brassBright);
        gearGrad.addColorStop(0.55, t.brassMid);
        gearGrad.addColorStop(1, t.brassDark);
        ctx.fillStyle = gearGrad;
        ctx.fill();
        ctx.strokeStyle = "rgba(30, 18, 8, 0.78)";
        ctx.lineWidth = 1.4;
        ctx.stroke();

        // Dark recessed interior cutout
        ctx.fillStyle = "#14100f";
        ctx.beginPath();
        ctx.arc(0, 0, r * 0.7, 0, TAU);
        ctx.fill();

        // Star-spoke astrolabe blades
        const spokes = w.spokes || 6;
        ctx.fillStyle = t.brassBright;
        ctx.strokeStyle = t.brassDark;
        ctx.lineWidth = 1;
        for (let s = 0; s < spokes; s += 1) {
          const sa = (s / spokes) * TAU;
          ctx.save();
          ctx.rotate(sa);
          ctx.beginPath();
          ctx.moveTo(0, -4);
          ctx.lineTo(r * 0.72, 0);
          ctx.lineTo(0, 4);
          ctx.closePath();
          ctx.fill();
          ctx.stroke();
          ctx.restore();
        }

        // Hub cap & luminous turquoise jewel center
        ctx.fillStyle = t.brassMid;
        ctx.strokeStyle = t.brassBright;
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.arc(0, 0, r * 0.22, 0, TAU);
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = t.accentGlow;
        ctx.beginPath();
        ctx.arc(0, 0, r * 0.1, 0, TAU);
        ctx.fill();

        ctx.restore();
      }
    },

    renderPortals(ctx, timeSeconds) {
      const t = this.theme;

      for (let i = 0; i < this.portals.length; i += 1) {
        const p = this.portals[i];
        const px = Math.cos(p.angle) * p.dist;
        const py = Math.sin(p.angle) * p.dist;
        const r = p.radius || 26;
        const pulse = 0.84 + 0.16 * Math.sin(timeSeconds * 2.4 + i * 2.1);

        ctx.save();
        ctx.translate(px, py);
        ctx.rotate(p.angle + Math.PI / 2);

        // Soft golden atmospheric aura cast into sky & terrace wall
        const aura = ctx.createRadialGradient(0, 0, 2, 0, 0, r * 3.1);
        aura.addColorStop(0, `rgba(255, 232, 160, ${(0.55 * pulse).toFixed(3)})`);
        aura.addColorStop(0.45, `rgba(226, 167, 62, ${(0.22 * pulse).toFixed(3)})`);
        aura.addColorStop(1, "rgba(226, 167, 62, 0)");
        ctx.fillStyle = aura;
        ctx.beginPath();
        ctx.arc(0, 0, r * 3.1, 0, TAU);
        ctx.fill();

        // Carved bronze portal frame
        if (p.style === "arch") {
          ctx.strokeStyle = t.brassBright;
          ctx.lineWidth = 4;
          ctx.beginPath();
          ctx.arc(0, 0, r + 6, Math.PI, 0, false);
          ctx.lineTo(r + 6, r * 0.45);
          ctx.lineTo(-r - 6, r * 0.45);
          ctx.closePath();
          ctx.fillStyle = "rgba(22, 16, 12, 0.82)";
          ctx.fill();
          ctx.stroke();
        } else {
          ctx.fillStyle = "rgba(22, 16, 12, 0.82)";
          ctx.strokeStyle = t.brassBright;
          ctx.lineWidth = 3.5;
          ctx.beginPath();
          ctx.arc(0, 0, r + 4, 0, TAU);
          ctx.fill();
          ctx.stroke();
        }

        // Swirling golden sky portal vortex core
        const core = ctx.createRadialGradient(0, 0, 1, 0, 0, r);
        core.addColorStop(0, t.portalCore);
        core.addColorStop(0.55, t.portalRim);
        core.addColorStop(1, "rgba(122, 74, 18, 0.3)");
        ctx.fillStyle = core;
        ctx.beginPath();
        ctx.arc(0, 0, r * (0.94 + 0.06 * pulse), 0, TAU);
        ctx.fill();

        // Counter-rotating rune ring inside portal
        ctx.save();
        ctx.rotate(timeSeconds * 0.9 * (i % 2 === 0 ? 1 : -1));
        ctx.strokeStyle = "rgba(255, 246, 214, 0.72)";
        ctx.setLineDash([6, 6]);
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.arc(0, 0, r * 0.68, 0, TAU);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.restore();

        // Faint golden beam shooting gently outward into the sky
        const beam = ctx.createLinearGradient(0, -r, 0, -r * 4.2);
        beam.addColorStop(0, `rgba(255, 232, 160, ${(0.28 * pulse).toFixed(3)})`);
        beam.addColorStop(1, "rgba(255, 232, 160, 0)");
        ctx.fillStyle = beam;
        ctx.beginPath();
        ctx.moveTo(-r * 0.55, -r * 0.5);
        ctx.lineTo(-r * 1.45, -r * 4.2);
        ctx.lineTo(r * 1.45, -r * 4.2);
        ctx.lineTo(r * 0.55, -r * 0.5);
        ctx.closePath();
        ctx.fill();

        ctx.restore();
      }
    },

    renderCardinalLabels(ctx) {
      ctx.font = '700 11px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace';
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      const labelDist = this.arenaRadius - 9;
      for (let i = 0; i < 4; i += 1) {
        const a = -Math.PI / 2 + i * (Math.PI / 2);
        const lx = Math.cos(a) * labelDist;
        const ly = Math.sin(a) * labelDist;

        ctx.fillStyle = "rgba(11, 18, 34, 0.86)";
        ctx.strokeStyle = "rgba(217, 164, 65, 0.55)";
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.arc(lx, ly, 9, 0, TAU);
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = this.theme.brassBright;
        ctx.fillText(CARDINALS[i], lx, ly + 0.5);
      }
    },

    renderAtmosphericLighting(ctx, timeSeconds) {
      ctx.save();
      ctx.globalCompositeOperation = "screen";

      // Warm flickering brazier / lantern glow pools along terrace perimeter
      for (let i = 0; i < this.lanterns.length; i += 1) {
        const l = this.lanterns[i];
        const lx = Math.cos(l.angle) * l.dist;
        const ly = Math.sin(l.angle) * l.dist;
        const flicker = 0.85 + 0.15 * Math.sin(timeSeconds * 4.3 + i * 2.7);
        const rad = l.radius * (0.95 + 0.05 * flicker);

        const glow = ctx.createRadialGradient(lx, ly, 2, lx, ly, rad);
        glow.addColorStop(0, `rgba(255, 206, 112, ${(0.34 * flicker).toFixed(3)})`);
        glow.addColorStop(0.5, `rgba(217, 138, 42, ${(0.1 * flicker).toFixed(3)})`);
        glow.addColorStop(1, "rgba(0, 0, 0, 0)");
        ctx.fillStyle = glow;
        ctx.beginPath();
        ctx.arc(lx, ly, rad, 0, TAU);
        ctx.fill();

        // Crisp lantern flame core
        ctx.fillStyle = `rgba(255, 244, 200, ${(0.9 * flicker).toFixed(3)})`;
        ctx.beginPath();
        ctx.arc(lx, ly, 3.2, 0, TAU);
        ctx.fill();
      }

      // Drifting golden dust / grain motes
      const tint = this.theme.moteTint;
      for (let i = 0; i < this.motes.length; i += 1) {
        const m = this.motes[i];
        const twinkle = 0.65 + 0.35 * Math.sin(timeSeconds * 2.0 + m.phase);
        ctx.fillStyle = `rgba(${tint}, ${(m.alpha * twinkle).toFixed(3)})`;
        ctx.beginPath();
        ctx.arc(m.x, m.y, m.r, 0, TAU);
        ctx.fill();
      }

      ctx.restore();
    },

    renderCenterPivot(ctx, timeSeconds) {
      const t = this.theme;
      const pulse = 0.8 + 0.2 * Math.sin(timeSeconds * 2.2);

      // Soft brass center halo
      const halo = ctx.createRadialGradient(0, 0, 2, 0, 0, 30);
      halo.addColorStop(0, `rgba(244, 210, 126, ${(0.38 * pulse).toFixed(3)})`);
      halo.addColorStop(1, "rgba(0, 0, 0, 0)");
      ctx.fillStyle = halo;
      ctx.beginPath();
      ctx.arc(0, 0, 30, 0, TAU);
      ctx.fill();

      ctx.strokeStyle = t.brassMid;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(0, 0, 15, 0, TAU);
      ctx.stroke();

      ctx.fillStyle = t.brassBright;
      ctx.beginPath();
      ctx.arc(0, 0, 6.5, 0, TAU);
      ctx.fill();

      ctx.fillStyle = t.accentGlow;
      ctx.beginPath();
      ctx.arc(0, 0, 3, 0, TAU);
      ctx.fill();
    },

    /* ---------------- Interior Gameplay Scene Landmarks ---------------- */

    renderPlatforms(ctx, timeSeconds) {
      const t = this.theme;

      for (let i = 0; i < this.platforms.length; i += 1) {
        const p = this.platforms[i];
        const w = p.width || 88;
        const h = p.height || 38;
        const hw = w * 0.5;
        const hh = h * 0.5;

        if (p.kind === "mechanical") {
          // Draw fixed bronze guide rail behind oscillating platform
          const railSpan = Math.abs(p.travelX || 0);
          if (railSpan > 0) {
            ctx.save();
            ctx.strokeStyle = "rgba(185, 132, 52, 0.36)";
            ctx.lineWidth = 4;
            ctx.beginPath();
            ctx.moveTo(p.baseX - railSpan - hw * 0.65, p.baseY);
            ctx.lineTo(p.baseX + railSpan + hw * 0.65, p.baseY);
            ctx.stroke();

            ctx.strokeStyle = "rgba(12, 16, 26, 0.65)";
            ctx.lineWidth = 1.5;
            ctx.setLineDash([4, 6]);
            ctx.beginPath();
            ctx.moveTo(p.baseX - railSpan - hw * 0.65, p.baseY);
            ctx.lineTo(p.baseX + railSpan + hw * 0.65, p.baseY);
            ctx.stroke();
            ctx.setLineDash([]);
            ctx.restore();
          }
        }

        ctx.save();
        ctx.translate(p.currX, p.currY);

        // Grounded platform drop shadow
        ctx.fillStyle = "rgba(4, 7, 14, 0.55)";
        ctx.beginPath();
        ctx.roundRect(-hw, -hh + 5, w, h, 8);
        ctx.fill();

        if (p.kind === "grain") {
          // Warm stone-and-timber grain storage platform
          const baseGrad = ctx.createLinearGradient(0, -hh, 0, hh);
          baseGrad.addColorStop(0, t.stoneLight);
          baseGrad.addColorStop(1, t.stoneDark);
          ctx.fillStyle = baseGrad;
          ctx.strokeStyle = t.brassMid;
          ctx.lineWidth = 1.8;
          ctx.beginPath();
          ctx.roundRect(-hw, -hh, w, h, 8);
          ctx.fill();
          ctx.stroke();

          // Recessed golden wheat bed inside platform frame
          const bedGrad = ctx.createLinearGradient(0, -hh + 6, 0, hh - 6);
          bedGrad.addColorStop(0, "#fae29a");
          bedGrad.addColorStop(0.55, "#d89c34");
          bedGrad.addColorStop(1, "#825517");
          ctx.fillStyle = bedGrad;
          ctx.beginPath();
          ctx.roundRect(-hw + 6, -hh + 6, w - 12, h - 12, 5);
          ctx.fill();

          // Subtle diagonal grain sheen & timber slats
          ctx.strokeStyle = "rgba(92, 58, 22, 0.45)";
          ctx.lineWidth = 1.4;
          for (let sx = -hw + 22; sx < hw - 14; sx += 22) {
            ctx.beginPath();
            ctx.moveTo(sx, -hh + 6);
            ctx.lineTo(sx, hh - 6);
            ctx.stroke();
          }

          // Brass corner rivets
          ctx.fillStyle = t.brassBright;
          const cr = [[-hw + 4, -hh + 4], [hw - 4, -hh + 4], [-hw + 4, hh - 4], [hw - 4, hh - 4]];
          cr.forEach(([rx, ry]) => {
            ctx.beginPath();
            ctx.arc(rx, ry, 2, 0, TAU);
            ctx.fill();
          });
        } else {
          // Mechanical riveted bronze-and-iron platform
          const deckGrad = ctx.createLinearGradient(0, -hh, 0, hh);
          deckGrad.addColorStop(0, "#4e3c2d");
          deckGrad.addColorStop(0.5, "#2b231e");
          deckGrad.addColorStop(1, "#191514");
          ctx.fillStyle = deckGrad;
          ctx.strokeStyle = t.brassBright;
          ctx.lineWidth = 1.8;
          ctx.beginPath();
          ctx.roundRect(-hw, -hh, w, h, 6);
          ctx.fill();
          ctx.stroke();

          // Inner recessed deck ribs
          ctx.strokeStyle = "rgba(217, 164, 65, 0.25)";
          ctx.lineWidth = 1;
          for (let rx = -hw + 14; rx <= hw - 14; rx += 14) {
            ctx.beginPath();
            ctx.moveTo(rx, -hh + 6);
            ctx.lineTo(rx, hh - 6);
            ctx.stroke();
          }

          // Pulsing amber/teal operational status lamps on sides
          const lamp = 0.65 + 0.35 * Math.sin(timeSeconds * 3.4 + (p.phase || 0));
          ctx.fillStyle = `rgba(91, 192, 190, ${lamp.toFixed(3)})`;
          ctx.beginPath();
          ctx.arc(-hw + 8, 0, 2.8, 0, TAU);
          ctx.arc(hw - 8, 0, 2.8, 0, TAU);
          ctx.fill();

          // Center brass gear medallion icon
          ctx.strokeStyle = t.brassMid;
          ctx.lineWidth = 1.2;
          ctx.beginPath();
          ctx.arc(0, 0, 6.5, 0, TAU);
          ctx.stroke();
          ctx.fillStyle = t.brassBright;
          ctx.beginPath();
          ctx.arc(0, 0, 2.4, 0, TAU);
          ctx.fill();
        }

        ctx.restore();
      }
    },

    renderStarWheelSockets(ctx, timeSeconds) {
      for (let i = 0; i < this.starWheelSockets.length; i += 1) {
        this.starWheelSockets[i].render(ctx, timeSeconds, this.theme);
      }
    },

    renderConstellationReveal(ctx) {
      const keepAlignedTargetsVisible = this.constellationPatterns.length > 1;
      for (let i = 0; i < this.constellationRevealStates.length; i += 1) {
        const reveal = this.constellationRevealStates[i];
        if (reveal.elapsed === null || (reveal.complete && !keepAlignedTargetsVisible)) continue;
        const pattern = this.constellationPatterns[i];
        if (pattern) this.renderConstellationPatternReveal(ctx, pattern, reveal, reveal.complete);
      }
    },

    renderConstellationPatternReveal(ctx, pattern, reveal, persistent = false) {
      const nodeXs = reveal.nodeXs;
      const nodeYs = reveal.nodeYs;
      let centerX = 0;
      let centerY = 0;
      let nodeCount = 0;
      for (let i = 0; i < pattern.wheels.length; i += 1) {
        const target = pattern.wheels[i];
        const wheel = this.starWheelSockets[target.wheelIndex];
        if (!wheel) continue;
        const angle = -Math.PI / 2 + wheel.index * wheel.stepAngle + wheel.angle;
        const symbolRadius = wheel.radius * 0.61;
        const x = wheel.x + Math.cos(angle) * symbolRadius;
        const y = wheel.y + Math.sin(angle) * symbolRadius;
        nodeXs[i] = x;
        nodeYs[i] = y;
        centerX += x;
        centerY += y;
        nodeCount += 1;
      }
      if (nodeCount === 0) return;
      centerX /= nodeCount;
      centerY /= nodeCount;

      const elapsed = reveal.elapsed;
      const lineDuration = 1.8;
      const totalLines = pattern.connections.length;
      const drawProgress = Math.min(1, elapsed / lineDuration);
      const fade = persistent
        ? 0.68
        : elapsed <= 2.5 ? 1 : Math.max(0, (reveal.duration - elapsed) / (reveal.duration - 2.5));

      ctx.save();
      ctx.globalAlpha = fade;
      ctx.lineCap = "round";
      ctx.lineJoin = "round";
      ctx.strokeStyle = "#ffe6a0";
      ctx.lineWidth = 2.6;
      ctx.shadowColor = "#ffd45c";
      ctx.shadowBlur = 18;

      for (let index = 0; index < pattern.connectionNodes.length; index += 1) {
        const connectionNodes = pattern.connectionNodes[index];
        const fromIndex = connectionNodes[0];
        const toIndex = connectionNodes[1];
        if (fromIndex < 0 || toIndex < 0) continue;
        const fromX = nodeXs[fromIndex];
        const fromY = nodeYs[fromIndex];
        const toX = nodeXs[toIndex];
        const toY = nodeYs[toIndex];
        const progress = Math.max(0, Math.min(1, drawProgress * totalLines - index));
        if (progress === 0) continue;

        const endX = fromX + (toX - fromX) * progress;
        const endY = fromY + (toY - fromY) * progress;
        ctx.beginPath();
        ctx.moveTo(fromX, fromY);
        ctx.lineTo(endX, endY);
        ctx.stroke();
        ctx.fillStyle = "#fff1bd";
        ctx.beginPath();
        ctx.arc(endX, endY, 2.2, 0, TAU);
        ctx.fill();
      }

      for (let nodeIndex = 0; nodeIndex < pattern.wheels.length; nodeIndex += 1) {
        if (!this.starWheelSockets[pattern.wheels[nodeIndex].wheelIndex]) continue;
        const pointX = nodeXs[nodeIndex];
        const pointY = nodeYs[nodeIndex];
        const revealAge = elapsed - 0.12 - nodeIndex * 0.08;
        ctx.save();
        ctx.translate(pointX, pointY);
        ctx.shadowColor = "#ffd45c";
        ctx.shadowBlur = 16;
        ctx.fillStyle = "#fff1bd";
        drawCelestialSymbol(ctx, pattern.wheels[nodeIndex].symbol, 7.5, "#fff1bd", true);
        ctx.restore();

        if (revealAge < 0 || revealAge > 1.35) continue;
        const particleFade = 1 - revealAge / 1.35;
        ctx.save();
        ctx.globalAlpha = fade * particleFade;
        ctx.fillStyle = "#ffd45c";
        ctx.shadowColor = "#ffd45c";
        ctx.shadowBlur = 10;
        for (let particle = 0; particle < 9; particle += 1) {
          const angle = ((particle * 7 + nodeIndex * 5) % 9) * (TAU / 9);
          const speed = 22 + (particle % 3) * 13;
          const px = pointX + Math.cos(angle) * speed * revealAge;
          const py = pointY + Math.sin(angle) * speed * revealAge + 12 * revealAge * revealAge;
          ctx.beginPath();
          ctx.arc(px, py, 1.2 + (particle % 2) * 0.55, 0, TAU);
          ctx.fill();
        }
        ctx.restore();
      }

      const successProgress = Math.max(0, Math.min(1, (elapsed - lineDuration) / 0.8));
      if (successProgress > 0) {
        const pulseAlpha = (1 - successProgress) * 0.72 * fade;
        ctx.strokeStyle = `rgba(255, 222, 130, ${pulseAlpha.toFixed(3)})`;
        ctx.lineWidth = 3;
        ctx.shadowBlur = 24;
        ctx.beginPath();
        ctx.arc(centerX, centerY, 12 + successProgress * 104, 0, TAU);
        ctx.stroke();
      }
      ctx.restore();
    },

    renderAugerHoppers(ctx, _timeSeconds) {
      const t = this.theme;

      for (let i = 0; i < this.augerHoppers.length; i += 1) {
        const h = this.augerHoppers[i];
        const r = h.radius || 27;
        const state = h.hazardState || "dormant";
        const hazardRadius = h.dangerRadius || r + 12;
        const indicatorColor = state === "danger"
          ? "#ff6254"
          : state === "warning" ? "#ffd36a" : "#71c9b8";
        const pulse = 0.55 + 0.45 * Math.sin(_timeSeconds * (state === "danger" ? 9 : 5) + i);
        const label = state === "danger"
          ? `DANGER ${Math.ceil(h.hazardTimeRemaining || 0)}s`
          : state === "warning" ? `WARN ${Math.ceil(h.hazardTimeRemaining || 0)}s` : "DORMANT";

        ctx.save();
        ctx.translate(h.x, h.y);

        // The colored boundary, fill, and status plate communicate when this region is dangerous.
        ctx.fillStyle = state === "danger"
          ? `rgba(255, 64, 54, ${(0.2 + pulse * 0.12).toFixed(3)})`
          : state === "warning" ? `rgba(255, 196, 74, ${(0.035 + pulse * 0.04).toFixed(3)})` : "rgba(91, 192, 190, 0.025)";
        ctx.beginPath();
        ctx.arc(0, 0, hazardRadius, 0, TAU);
        ctx.fill();

        ctx.strokeStyle = indicatorColor;
        ctx.globalAlpha = state === "dormant" ? 0.62 : 0.58 + pulse * 0.42;
        ctx.lineWidth = state === "danger" ? 4 : state === "warning" ? 2.6 : 2;
        ctx.shadowColor = indicatorColor;
        ctx.shadowBlur = state === "danger" ? 12 + pulse * 10 : state === "warning" ? 5 + pulse * 6 : 2;
        if (state === "warning") ctx.setLineDash([6, 4]);
        ctx.beginPath();
        ctx.arc(0, 0, hazardRadius, 0, TAU);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.shadowBlur = 0;
        ctx.globalAlpha = 1;

        ctx.font = '700 14px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace';
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        const labelWidth = ctx.measureText(label).width + 10;
        const labelTop = -hazardRadius - 21;
        ctx.fillStyle = "rgba(8, 12, 21, 0.9)";
        ctx.fillRect(-labelWidth * 0.5, labelTop, labelWidth, 16);
        ctx.strokeStyle = indicatorColor;
        ctx.lineWidth = 1;
        ctx.strokeRect(-labelWidth * 0.5, labelTop, labelWidth, 16);
        ctx.fillStyle = indicatorColor;
        ctx.fillText(label, 0, labelTop + 8);

        if (h.hitFlash > 0) {
          ctx.globalAlpha = Math.min(1, h.hitFlash);
          ctx.strokeStyle = "#fff1dd";
          ctx.lineWidth = 4;
          ctx.shadowColor = "#ff5647";
          ctx.shadowBlur = 18;
          ctx.beginPath();
          ctx.arc(0, 0, hazardRadius + 5 + (1 - h.hitFlash) * 10, 0, TAU);
          ctx.stroke();
          ctx.globalAlpha = 1;
          ctx.shadowBlur = 0;
        }

        // Ground shadow beneath hopper housing
        ctx.fillStyle = "rgba(4, 6, 12, 0.58)";
        ctx.beginPath();
        ctx.arc(0, 4, r + 6, 0, TAU);
        ctx.fill();

        // Stone collar housing
        ctx.fillStyle = t.stoneMid;
        ctx.strokeStyle = t.brassMid;
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.arc(0, 0, r + 4, 0, TAU);
        ctx.fill();
        ctx.stroke();

        // Conical bronze intake funnel gradient
        const funnel = ctx.createRadialGradient(-r * 0.15, -r * 0.15, r * 0.12, 0, 0, r);
        funnel.addColorStop(0, "#100c08");
        funnel.addColorStop(0.45, "#422b14");
        funnel.addColorStop(0.82, t.brassMid);
        funnel.addColorStop(1, t.brassBright);
        ctx.fillStyle = funnel;
        ctx.beginPath();
        ctx.arc(0, 0, r - 1, 0, TAU);
        ctx.fill();

        // Golden grain ring coating the upper hopper lip
        ctx.strokeStyle = "rgba(248, 218, 124, 0.55)";
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(0, 0, r - 4, 0, TAU);
        ctx.stroke();

        // Animated Archimedes helical auger screw blades
        ctx.save();
        ctx.beginPath();
        ctx.arc(0, 0, r - 3, 0, TAU);
        ctx.clip();

        ctx.rotate(h.screwPhase || 0);
        ctx.strokeStyle = t.brassBright;
        ctx.lineWidth = 3.2;
        ctx.lineCap = "round";
        for (let b = 0; b < 3; b += 1) {
          const ba = (b / 3) * TAU;
          ctx.beginPath();
          for (let s = 0; s <= 12; s += 1) {
            const frac = s / 12;
            const sr = 2 + frac * (r - 4);
            const sa = ba + frac * 1.9;
            const px = Math.cos(sa) * sr;
            const py = Math.sin(sa) * sr;
            if (s === 0) ctx.moveTo(px, py);
            else ctx.lineTo(px, py);
          }
          ctx.stroke();
        }
        ctx.restore();

        // Cross-bar safety grate over mouth
        ctx.strokeStyle = "rgba(28, 18, 10, 0.72)";
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(-r + 2, 0);
        ctx.lineTo(r - 2, 0);
        ctx.moveTo(0, -r + 2);
        ctx.lineTo(0, r - 2);
        ctx.stroke();

        // Auger central shaft cap
        ctx.fillStyle = t.brassBright;
        ctx.strokeStyle = "#301e0e";
        ctx.lineWidth = 1.3;
        ctx.beginPath();
        ctx.arc(0, 0, 5.5, 0, TAU);
        ctx.fill();
        ctx.stroke();

        ctx.restore();
      }
    },

    renderDestinationPortal(ctx, timeSeconds) {
      const d = this.destination;
      if (!d) return;

      const t = this.theme;
      const r = d.radius || 34;
      const pulse = 0.8 + 0.2 * Math.sin(timeSeconds * 3.0);

      ctx.save();
      ctx.translate(d.x, d.y);

      if (!d.unlocked) {
        ctx.fillStyle = "rgba(9, 13, 23, 0.88)";
        ctx.strokeStyle = "rgba(153, 125, 78, 0.62)";
        ctx.lineWidth = 2.4;
        ctx.beginPath();
        ctx.arc(0, 0, r + 5, 0, TAU);
        ctx.fill();
        ctx.stroke();

        ctx.strokeStyle = "rgba(153, 125, 78, 0.62)";
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.ellipse(0, 0, r * 0.54, r * 0.76, 0, 0, TAU);
        ctx.stroke();

        ctx.fillStyle = "#9c845b";
        ctx.strokeStyle = "#17130f";
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.roundRect(-r * 0.17, -r * 0.02, r * 0.34, r * 0.28, 3);
        ctx.fill();
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(0, -r * 0.04, r * 0.12, Math.PI, 0);
        ctx.stroke();
        ctx.restore();
        return;
      }

      const activation = d.activationProgress;
      const portalPulse = pulse * activation;

      // Luminous link beam connecting destination pad up to the North wall sky portal
      const linkGrad = ctx.createLinearGradient(0, -r, 0, -108);
      linkGrad.addColorStop(0, `rgba(255, 232, 160, ${(0.48 * portalPulse).toFixed(3)})`);
      linkGrad.addColorStop(1, "rgba(255, 232, 160, 0)");
      ctx.fillStyle = linkGrad;
      ctx.beginPath();
      ctx.moveTo(-14, -r * 0.4);
      ctx.lineTo(-28, -108);
      ctx.lineTo(28, -108);
      ctx.lineTo(14, -r * 0.4);
      ctx.closePath();
      ctx.fill();

      // Broad warm goal aura
      const aura = ctx.createRadialGradient(0, 0, 4, 0, 0, r * 2.4);
      aura.addColorStop(0, `rgba(255, 238, 172, ${(0.56 * portalPulse).toFixed(3)})`);
      aura.addColorStop(0.55, `rgba(217, 164, 65, ${(0.22 * portalPulse).toFixed(3)})`);
      aura.addColorStop(1, "rgba(217, 164, 65, 0)");
      ctx.fillStyle = aura;
      ctx.beginPath();
      ctx.arc(0, 0, r * 2.4, 0, TAU);
      ctx.fill();

      // Radiant rays flare as the gateway opens.
      ctx.strokeStyle = `rgba(255, 224, 130, ${(0.42 * activation).toFixed(3)})`;
      ctx.lineWidth = 1.5;
      ctx.shadowColor = "#ffd45c";
      ctx.shadowBlur = 12;
      for (let i = 0; i < 12; i += 1) {
        const angle = (i / 12) * TAU + timeSeconds * 0.12;
        const inner = r * 0.82;
        const outer = r * (1.12 + 0.18 * Math.sin(timeSeconds * 2 + i));
        ctx.beginPath();
        ctx.moveTo(Math.cos(angle) * inner, Math.sin(angle) * inner);
        ctx.lineTo(Math.cos(angle) * outer, Math.sin(angle) * outer);
        ctx.stroke();
      }
      ctx.shadowBlur = 0;

      // Outer stepped brass bezel
      ctx.fillStyle = "rgba(18, 14, 14, 0.82)";
      ctx.strokeStyle = t.brassBright;
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.arc(0, 0, r + 5, 0, TAU);
      ctx.fill();
      ctx.stroke();

      // Counter-rotating glyph rune rings
      ctx.save();
      ctx.rotate(timeSeconds * 0.7);
      ctx.strokeStyle = "rgba(255, 240, 190, 0.8)";
      ctx.setLineDash([7, 7]);
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(0, 0, r - 2, 0, TAU);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.restore();

      ctx.save();
      ctx.rotate(-timeSeconds * 1.15);
      ctx.strokeStyle = "rgba(91, 192, 190, 0.72)";
      ctx.setLineDash([4, 8]);
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.66, 0, TAU);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.restore();

      // Celestial doorway opens from a narrow slit into a luminous arch.
      ctx.save();
      ctx.scale(0.72, 0.18 + 0.82 * activation);
      const core = ctx.createRadialGradient(0, 0, 2, 0, 0, r * 0.8);
      core.addColorStop(0, "#fff9e0");
      core.addColorStop(0.5, t.portalRim);
      core.addColorStop(1, "rgba(185, 118, 24, 0.12)");
      ctx.fillStyle = core;
      ctx.beginPath();
      ctx.ellipse(0, 0, r * 0.72, r * 0.92, 0, 0, TAU);
      ctx.fill();
      ctx.restore();

      ctx.strokeStyle = `rgba(255, 248, 220, ${(0.82 * activation).toFixed(3)})`;
      ctx.lineWidth = 2.2;
      ctx.shadowColor = "#fff0a5";
      ctx.shadowBlur = 18;
      ctx.beginPath();
      ctx.ellipse(0, 0, r * 0.54, r * 0.78, 0, 0, TAU);
      ctx.stroke();
      ctx.shadowBlur = 0;

      // Golden motes spiral through the open doorway.
      ctx.save();
      ctx.globalCompositeOperation = "screen";
      for (let i = 0; i < 10; i += 1) {
        const angle = timeSeconds * 1.8 + i * (TAU / 10);
        const px = Math.cos(angle) * r * 0.34;
        const py = Math.sin(angle) * r * 0.56;
        const alpha = activation * (0.48 + 0.42 * Math.sin(timeSeconds * 4 + i));
        ctx.fillStyle = `rgba(255, 232, 155, ${alpha.toFixed(3)})`;
        ctx.shadowColor = "#ffe08a";
        ctx.shadowBlur = 9;
        ctx.beginPath();
        ctx.arc(px, py, 1.4 + (i % 3) * 0.45, 0, TAU);
        ctx.fill();
      }
      ctx.restore();

      // Crisp beacon diamond chevron floating above portal core
      const bob = Math.sin(timeSeconds * 2.8) * 3;
      ctx.fillStyle = "#fff8e6";
      ctx.strokeStyle = t.brassMid;
      ctx.lineWidth = 1.1;
      ctx.beginPath();
      ctx.moveTo(0, -10 + bob);
      ctx.lineTo(7, 0 + bob);
      ctx.lineTo(0, 10 + bob);
      ctx.lineTo(-7, 0 + bob);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      ctx.restore();
    },

    renderHopperParticles(ctx, timeSeconds) {
      if (this.augerHoppers.length === 0) return;
      ctx.save();
      ctx.globalCompositeOperation = "screen";

      for (let i = 0; i < this.augerHoppers.length; i += 1) {
        const h = this.augerHoppers[i];
        const state = h.hazardState || "dormant";
        const r = h.dangerRadius || (h.radius || 27) + 12;
        const particleCount = state === "danger" ? 9 : state === "warning" ? 7 : 5;
        const particleColor = state === "danger"
          ? "255, 83, 68"
          : state === "warning" ? "255, 213, 112" : "255, 224, 130";
        for (let k = 0; k < particleCount; k += 1) {
          const particleSpeed = state === "danger" ? 1.65 : state === "warning" ? 1.15 : 0.85;
          const cycle = (timeSeconds * particleSpeed + k / particleCount + i * 0.37) % 1;
          const dist = r * (1 - cycle);
          const ang = cycle * 4.2 * (h.dir || 1) + k * 1.25;
          const px = h.x + Math.cos(ang) * dist;
          const py = h.y + Math.sin(ang) * dist;
          const alpha = Math.sin(cycle * Math.PI) * (state === "danger" ? 0.9 : 0.72);

          ctx.fillStyle = `rgba(${particleColor}, ${alpha.toFixed(3)})`;
          ctx.beginPath();
          ctx.arc(px, py, 1.8, 0, TAU);
          ctx.fill();
        }
      }

      ctx.restore();
    }
  };

  GP.StarWheel = StarWheel;
  GP.planisphere = PlanisphereModule;
})(window);
