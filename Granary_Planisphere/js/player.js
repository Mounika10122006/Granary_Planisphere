(function (global) {
  "use strict";

  const GP = (global.GranaryPlanisphere = global.GranaryPlanisphere || {});

  function getCircleShapeContact(x, y, radius, shape, contact) {
    if (shape.shape === "rect") {
      const halfWidth = (shape.width || 0) * 0.5;
      const halfHeight = (shape.height || 0) * 0.5;
      const left = shape.x - halfWidth;
      const right = shape.x + halfWidth;
      const top = shape.y - halfHeight;
      const bottom = shape.y + halfHeight;
      const closestX = Math.max(left, Math.min(x, right));
      const closestY = Math.max(top, Math.min(y, bottom));
      const dx = x - closestX;
      const dy = y - closestY;
      const distanceSquared = dx * dx + dy * dy;
      const radiusSquared = radius * radius;

      if (distanceSquared >= radiusSquared) return null;
      if (distanceSquared > 0) {
        const distance = Math.sqrt(distanceSquared);
        contact.normalX = dx / distance;
        contact.normalY = dy / distance;
        contact.penetration = radius - distance;
        return contact;
      }

      contact.normalX = -1;
      contact.normalY = 0;
      contact.penetration = x - left + radius;
      let nearest = contact.penetration;

      const rightPenetration = right - x + radius;
      if (rightPenetration < nearest) {
        contact.normalX = 1;
        contact.normalY = 0;
        contact.penetration = rightPenetration;
        nearest = rightPenetration;
      }

      const topPenetration = y - top + radius;
      if (topPenetration < nearest) {
        contact.normalX = 0;
        contact.normalY = -1;
        contact.penetration = topPenetration;
        nearest = topPenetration;
      }

      const bottomPenetration = bottom - y + radius;
      if (bottomPenetration < nearest) {
        contact.normalX = 0;
        contact.normalY = 1;
        contact.penetration = bottomPenetration;
      }
      return contact;
    }

    const dx = x - shape.x;
    const dy = y - shape.y;
    const minDistance = radius + (shape.radius || 0);
    const distanceSquared = dx * dx + dy * dy;
    if (distanceSquared >= minDistance * minDistance) return null;
    const distance = Math.sqrt(distanceSquared);
    contact.normalX = distance > 0 ? dx / distance : 1;
    contact.normalY = distance > 0 ? dy / distance : 0;
    contact.penetration = minDistance - distance;
    return contact;
  }

  /**
   * Player entity module.
   * Holds virtual-world transform, movement parameters, facing angle, and rendering.
   */
  const PlayerModule = {
    x: 0,
    y: 120,
    vx: 0,
    vy: 0,
    radius: 14,
    facing: -Math.PI / 2,
    accel: 1150,
    maxSpeed: 290,
    damping: 7.5,
    pulse: 0,
    lastCollision: null,
    _collisionContact: { normalX: 0, normalY: 0, penetration: 0 },

    reset(spawn = { x: 0, y: 120 }) {
      this.x = typeof spawn.x === "number" ? spawn.x : 0;
      this.y = typeof spawn.y === "number" ? spawn.y : 120;
      this.vx = 0;
      this.vy = 0;
      this.facing = -Math.PI / 2;
      this.pulse = 0;
      this.lastCollision = null;
      return this;
    },

    triggerPulse() {
      this.pulse = 1;
    },

    update(dt, input, context = {}) {
      const arenaRadius = context.arenaRadius || 360;
      const colliders = Array.isArray(context.colliders) ? context.colliders : [];
      this.lastCollision = null;

      if (input) {
        const ax = input.axes.x || 0;
        const ay = input.axes.y || 0;

        if (ax !== 0 || ay !== 0) {
          this.vx += ax * this.accel * dt;
          this.vy += ay * this.accel * dt;
        }

        // Aim toward the pointer when mouse input is active inside the canvas.
        if (input.pointer && input.pointer.inside) {
          const dx = input.pointer.worldX - this.x;
          const dy = input.pointer.worldY - this.y;
          if (dx * dx + dy * dy > 16) {
            this.facing = Math.atan2(dy, dx);
          }
        } else if (Math.hypot(this.vx, this.vy) > 12) {
          this.facing = Math.atan2(this.vy, this.vx);
        }

        if (input.justPressed.primary) {
          this.triggerPulse();
        }
      }

      // Apply exponential damping for frame-rate independent feel.
      const drag = Math.exp(-this.damping * dt);
      this.vx *= drag;
      this.vy *= drag;

      // Clamp maximum velocity.
      const speed = Math.hypot(this.vx, this.vy);
      if (speed > this.maxSpeed) {
        const ratio = this.maxSpeed / speed;
        this.vx *= ratio;
        this.vy *= ratio;
      }

      this.resolveExistingOverlaps(colliders);
      this.moveAxis(this.vx * dt, "x", colliders);
      this.moveAxis(this.vy * dt, "y", colliders);

      // Keep player inside the circular planisphere boundary.
      const maxDist = Math.max(0, arenaRadius - this.radius - 6);
      const dist = Math.hypot(this.x, this.y);
      if (dist > maxDist && dist > 0) {
        const nx = this.x / dist;
        const ny = this.y / dist;
        this.x = nx * maxDist;
        this.y = ny * maxDist;
        // Remove outward velocity component along boundary normal.
        const outward = this.vx * nx + this.vy * ny;
        if (outward > 0) {
          this.vx -= outward * nx;
          this.vy -= outward * ny;
        }
      }

      if (this.pulse > 0) {
        this.pulse = Math.max(0, this.pulse - dt * 2.6);
      }
    },

    resolveExistingOverlaps(colliders) {
      for (let pass = 0; pass < 2; pass += 1) {
        let moved = false;
        for (let i = 0; i < colliders.length; i += 1) {
          const shape = colliders[i];
          if (shape.solid === false) continue;
          const contact = getCircleShapeContact(this.x, this.y, this.radius, shape, this._collisionContact);
          if (!contact) continue;

          this.x += contact.normalX * (contact.penetration + 0.01);
          this.y += contact.normalY * (contact.penetration + 0.01);
          const intoShape = this.vx * contact.normalX + this.vy * contact.normalY;
          if (intoShape < 0) {
            this.vx -= intoShape * contact.normalX;
            this.vy -= intoShape * contact.normalY;
          }
          this.lastCollision = shape;
          moved = true;
        }
        if (!moved) break;
      }
    },

    moveAxis(distance, axis, colliders) {
      if (distance === 0) return;
      const maxStep = Math.max(4, this.radius * 0.5);
      const steps = Math.max(1, Math.ceil(Math.abs(distance) / maxStep));
      const step = distance / steps;
      const coordinate = axis === "x" ? "x" : "y";
      const velocity = axis === "x" ? "vx" : "vy";

      for (let i = 0; i < steps; i += 1) {
        const start = this[coordinate];
        const candidate = start + step;
        let hit = null;
        for (let j = 0; j < colliders.length; j += 1) {
          const shape = colliders[j];
          if (shape.solid === false) continue;
          if (getCircleShapeContact(
            axis === "x" ? candidate : this.x,
            axis === "y" ? candidate : this.y,
            this.radius,
            shape,
            this._collisionContact
          )) {
            hit = shape;
            break;
          }
        }

        if (!hit) {
          this[coordinate] = candidate;
          continue;
        }

        let safe = 0;
        let blocked = 1;
        for (let iteration = 0; iteration < 8; iteration += 1) {
          const fraction = (safe + blocked) * 0.5;
          const testCoordinate = start + step * fraction;
          const testX = axis === "x" ? testCoordinate : this.x;
          const testY = axis === "y" ? testCoordinate : this.y;
          if (getCircleShapeContact(testX, testY, this.radius, hit, this._collisionContact)) {
            blocked = fraction;
          } else {
            safe = fraction;
          }
        }
        this[coordinate] = start + step * safe;
        this[velocity] = 0;
        this.lastCollision = hit;
        break;
      }
    },

    render(ctx, view, input) {
      ctx.save();
      ctx.translate(view.centerX, view.centerY);
      ctx.scale(view.scale, view.scale);

      // Subtle guide line toward pointer when hovering
      if (input && input.pointer && input.pointer.inside) {
        ctx.strokeStyle = "rgba(91, 192, 190, 0.2)";
        ctx.setLineDash([4, 6]);
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(this.x, this.y);
        ctx.lineTo(input.pointer.worldX, input.pointer.worldY);
        ctx.stroke();
        ctx.setLineDash([]);
      }

      ctx.translate(this.x, this.y);

      // Click / action pulse feedback ring
      if (this.pulse > 0) {
        const progress = 1 - this.pulse;
        ctx.strokeStyle = `rgba(91, 192, 190, ${(this.pulse * 0.7).toFixed(3)})`;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(0, 0, this.radius + progress * 34, 0, Math.PI * 2);
        ctx.stroke();
      }

      // Soft grounded drop shadow for strong figure-ground separation
      ctx.fillStyle = "rgba(4, 7, 14, 0.58)";
      ctx.beginPath();
      ctx.ellipse(0, 6, this.radius * 0.95, this.radius * 0.72, 0, 0, Math.PI * 2);
      ctx.fill();

      // Luminous teal + gold halo so the player always reads clearly over stone or floor
      const halo = ctx.createRadialGradient(0, 0, 2, 0, 0, this.radius * 2.5);
      halo.addColorStop(0, "rgba(250, 224, 148, 0.42)");
      halo.addColorStop(0.55, "rgba(91, 192, 190, 0.16)");
      halo.addColorStop(1, "rgba(240, 202, 120, 0)");
      ctx.fillStyle = halo;
      ctx.beginPath();
      ctx.arc(0, 0, this.radius * 2.5, 0, Math.PI * 2);
      ctx.fill();

      ctx.rotate(this.facing);

      // Directional astrolabe arrow body (high-contrast ivory + warm bronze/gold trim)
      ctx.fillStyle = "#fbf4e3";
      ctx.strokeStyle = "#f2c96c";
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(this.radius + 4, 0);
      ctx.lineTo(-this.radius * 0.76, -this.radius * 0.76);
      ctx.lineTo(-this.radius * 0.34, 0);
      ctx.lineTo(-this.radius * 0.76, this.radius * 0.76);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Inner dark-bronze keel spine for crisp silhouette
      ctx.strokeStyle = "#7a531f";
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(-this.radius * 0.28, 0);
      ctx.lineTo(this.radius * 0.82, 0);
      ctx.stroke();

      // Core celestial jewel
      ctx.fillStyle = "#5bc0be";
      ctx.strokeStyle = "#ffffff";
      ctx.lineWidth = 0.9;
      ctx.beginPath();
      ctx.arc(0, 0, 3.6, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      ctx.restore();
    },

    getSnapshot() {
      return {
        x: this.x,
        y: this.y,
        vx: this.vx,
        vy: this.vy,
        radius: this.radius,
        facing: this.facing
      };
    }
  };

  GP.player = PlayerModule;
})(window);
