(function (global) {
  "use strict";

  const GP = (global.GranaryPlanisphere = global.GranaryPlanisphere || {});

  /**
   * Hazard entity manager architecture.
   * Uses a pluggable type registry so upcoming phases can add distinct hazards
   * without altering the core simulation loop.
   */
  const registry = Object.create(null);

  const HazardsModule = {
    entities: [],
    collisionShapeCache: [],

    registerType(name, factory) {
      if (typeof name === "string" && typeof factory === "function") {
        registry[name] = factory;
      }
      return this;
    },

    init(level) {
      this.clear();
      const definitions = (level && Array.isArray(level.hazards)) ? level.hazards : [];
      for (let i = 0; i < definitions.length; i += 1) {
        this.spawn(definitions[i].type, definitions[i]);
      }
      return this;
    },

    spawn(type, config = {}) {
      const factory = registry[type];
      if (!factory) return null;
      const entity = factory(config);
      if (entity) {
        this.entities.push(entity);
      }
      return entity;
    },

    clear() {
      this.entities.length = 0;
    },

    getActive() {
      return this.entities.slice();
    },

    getCount() {
      return this.entities.length;
    },

    getCollisionShapes(out) {
      const shapes = this.collisionShapeCache;
      let index = 0;
      for (let i = 0; i < this.entities.length; i += 1) {
        const entity = this.entities[i];
        if (entity.inactive) continue;

        const shape = shapes[index] || (shapes[index] = {});
        const isRectangle = entity.shape === "rect"
          || (Number.isFinite(entity.width) && Number.isFinite(entity.height));
        shape.id = entity.id;
        shape.kind = "hazard";
        shape.shape = isRectangle ? "rect" : "circle";
        shape.x = Number.isFinite(entity.x) ? entity.x : 0;
        shape.y = Number.isFinite(entity.y) ? entity.y : 0;
        shape.width = entity.width || 0;
        shape.height = entity.height || 0;
        shape.radius = entity.radius || 0;
        shape.solid = entity.solid !== false;
        index += 1;
      }
      shapes.length = index;
      if (!out || out === shapes) return shapes;
      for (let i = 0; i < index; i += 1) {
        out.push(shapes[i]);
      }
      return out;
    },

    update(dt, context) {
      for (let i = this.entities.length - 1; i >= 0; i -= 1) {
        const entity = this.entities[i];
        if (typeof entity.update === "function") {
          entity.update(dt, context);
        }
        if (entity.expired) {
          this.entities.splice(i, 1);
        }
      }
    },

    render(ctx, view) {
      if (this.entities.length === 0) return;
      ctx.save();
      ctx.translate(view.centerX, view.centerY);
      ctx.scale(view.scale, view.scale);
      for (let i = 0; i < this.entities.length; i += 1) {
        const entity = this.entities[i];
        if (typeof entity.render === "function") {
          entity.render(ctx);
        }
      }
      ctx.restore();
    },

    /**
     * Checks circle overlap against active circular and rectangular hazards.
     * Returns the first colliding hazard or null.
     */
    checkCollision(target) {
      if (!target) return null;
      for (let i = 0; i < this.entities.length; i += 1) {
        const h = this.entities[i];
        if (h.inactive) continue;
        const radius = target.radius || 0;
        const x = Number.isFinite(h.x) ? h.x : 0;
        const y = Number.isFinite(h.y) ? h.y : 0;
        if (h.shape === "rect" || (Number.isFinite(h.width) && Number.isFinite(h.height))) {
          const halfWidth = (h.width || 0) * 0.5;
          const halfHeight = (h.height || 0) * 0.5;
          const closestX = Math.max(x - halfWidth, Math.min(target.x, x + halfWidth));
          const closestY = Math.max(y - halfHeight, Math.min(target.y, y + halfHeight));
          const dx = target.x - closestX;
          const dy = target.y - closestY;
          if (dx * dx + dy * dy <= radius * radius) return h;
        } else {
          const dx = target.x - x;
          const dy = target.y - y;
          const minDist = radius + (h.radius || 0);
          if (dx * dx + dy * dy <= minDist * minDist) return h;
        }
      }
      return null;
    }
  };

  GP.hazards = HazardsModule;
})(window);
