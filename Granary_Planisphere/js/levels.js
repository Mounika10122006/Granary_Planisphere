(function (global) {
  "use strict";

  const GP = (global.GranaryPlanisphere = global.GranaryPlanisphere || {});

  /**
   * Declarative level registry.
   * Coordinates use the centered virtual playfield (arenaRadius <= 380 units).
   * Both levels share the ancient celestial grain elevator art direction while
   * varying elevation palette, terrace architecture, chambers, portals, and star wheels.
   */
  const LEVEL_LIST = [
    {
      id: "stage-01",
      code: "01",
      name: "Celestial Awakening",
      subtitle: "First Planisphere",
      description: "Easy tutorial: learn the star wheels, reveal the Harvest Crown, and enter the sky portal.",
      difficulty: "Easy tutorial",
      tutorial: true,
      arenaRadius: 360,
      empEnabled: false,
      blockedAreas: [
        { id: "center-pivot", shape: "circle", x: 0, y: 0, radius: 16 }
      ],
      playerSpawn: { x: 0, y: 120 },
      destination: { id: "goal-north", x: 0, y: -286, radius: 34, label: "Sky Portal" },
      platforms: [
        { id: "grain-west", kind: "grain", x: -214, y: 92, width: 92, height: 44, fill: 0.82 },
        { id: "grain-east", kind: "grain", x: 214, y: 92, width: 92, height: 44, fill: 0.76 },
        { id: "mech-nw", kind: "mechanical", x: -178, y: -116, width: 88, height: 36, travelX: 14, travelY: 0, speed: 0.9, phase: 0 },
        { id: "mech-ne", kind: "mechanical", x: 178, y: -116, width: 88, height: 36, travelX: -14, travelY: 0, speed: 0.9, phase: 1.4 }
      ],
      starWheelSockets: [
        {
          id: "wheel-n",
          label: "North",
          x: 0,
          y: -145,
          radius: 40,
          positions: 4,
          initialIndex: 2,
          targetIndex: 0,
          symbols: ["sheaf", "moon", "star", "sun"]
        },
        {
          id: "wheel-w",
          label: "West",
          x: -212,
          y: -8,
          radius: 38,
          positions: 4,
          initialIndex: 1,
          targetIndex: 0,
          symbols: ["sun", "scales", "moon", "hourglass"]
        },
        {
          id: "wheel-e",
          label: "East",
          x: 212,
          y: -8,
          radius: 38,
          positions: 4,
          initialIndex: 3,
          targetIndex: 0,
          symbols: ["star", "sheaf", "sun", "moon"]
        }
      ],
      constellationPattern: {
        id: "harvest-crown",
        label: "Harvest Crown",
        wheels: [
          { wheelId: "wheel-n", position: 0, symbol: "sheaf" },
          { wheelId: "wheel-w", position: 0, symbol: "sun" },
          { wheelId: "wheel-e", position: 0, symbol: "star" }
        ],
        connections: [
          ["wheel-n", "wheel-e"],
          ["wheel-e", "wheel-w"],
          ["wheel-w", "wheel-n"]
        ]
      },
      augerHoppers: [
        { id: "hopper-sw", x: -118, y: 218, radius: 28, dangerRadius: 42, hazardOffset: 0, speed: 1.8, dir: 1 },
        { id: "hopper-se", x: 118, y: 218, radius: 28, dangerRadius: 42, hazardOffset: 1.2, speed: 1.8, dir: -1 }
      ],
      hopperHazardsAfterReveal: true,
      theme: {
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
      },
      rings: [
        { id: "outer", radius: 340, initialAngle: 0, speed: 0.018, divisions: 12, label: "Zodiac", style: "zodiac" },
        { id: "middle", radius: 245, initialAngle: Math.PI / 6, speed: -0.014, divisions: 8, label: "Seasons", style: "vernier" },
        { id: "inner", radius: 145, initialAngle: 0, speed: 0, divisions: 4, label: "Granary", style: "compass" }
      ],
      chambers: [
        { id: "nw-silo", angle: -Math.PI * 0.75, dist: 425, width: 112, depth: 62, fill: 0.78, label: "Silo I" },
        { id: "ne-silo", angle: -Math.PI * 0.25, dist: 425, width: 112, depth: 62, fill: 0.64, label: "Silo II" },
        { id: "se-silo", angle: Math.PI * 0.25, dist: 425, width: 112, depth: 62, fill: 0.85, label: "Silo III" },
        { id: "sw-silo", angle: Math.PI * 0.75, dist: 425, width: 112, depth: 62, fill: 0.56, label: "Silo IV" }
      ],
      starWheels: [
        { angle: -Math.PI * 0.5, dist: 456, radius: 40, teeth: 12, spokes: 6, speed: 0.28 },
        { angle: 0, dist: 452, radius: 36, teeth: 10, spokes: 5, speed: -0.34 },
        { angle: Math.PI, dist: 452, radius: 36, teeth: 10, spokes: 5, speed: 0.34 }
      ],
      portals: [
        { id: "north-gate", angle: -Math.PI / 2, dist: 386, radius: 28, style: "arch" },
        { id: "south-gate", angle: Math.PI / 2, dist: 386, radius: 24, style: "orb" }
      ],
      lanterns: [
        { angle: -Math.PI * 0.88, dist: 392, radius: 95 },
        { angle: -Math.PI * 0.12, dist: 392, radius: 95 },
        { angle: Math.PI * 0.12, dist: 392, radius: 95 },
        { angle: Math.PI * 0.88, dist: 392, radius: 95 }
      ],
      constellations: [
        { id: "sheaf", angle: -Math.PI * 0.62, dist: 505, scale: 1.0 },
        { id: "sickle", angle: -Math.PI * 0.38, dist: 505, scale: 0.95 },
        { id: "mill", angle: Math.PI * 0.38, dist: 505, scale: 0.95 },
        { id: "compass", angle: Math.PI * 0.62, dist: 505, scale: 1.0 }
      ],
      hazards: []
    },
    {
      id: "stage-02",
      code: "02",
      name: "Twin Sky Chambers",
      subtitle: "Split-Lane Observatory",
      description: "Hard challenge: align six star wheels across two lanes to reveal both constellations before time runs out.",
      difficulty: "Hard",
      arenaRadius: 360,
      timeLimit: 150,
      empEnabled: true,
      blockedAreas: [
        { id: "center-pivot", shape: "circle", x: 0, y: 0, radius: 16 }
      ],
      playerSpawn: { x: 0, y: 160 },
      destination: { id: "goal-spire", x: 0, y: -288, radius: 36, label: "Apex Portal" },
      platforms: [
        { id: "grain-w2", kind: "grain", x: -222, y: -42, width: 86, height: 42, fill: 0.88 },
        { id: "grain-e2", kind: "grain", x: 222, y: -42, width: 86, height: 42, fill: 0.84 },
        { id: "grain-s2", kind: "grain", x: 0, y: 238, width: 96, height: 40, fill: 0.78 },
        { id: "mech-nw2", kind: "mechanical", x: -142, y: -158, width: 82, height: 34, travelX: 12, travelY: 0, speed: 1.1, phase: 0.3 },
        { id: "mech-ne2", kind: "mechanical", x: 142, y: -158, width: 82, height: 34, travelX: -12, travelY: 0, speed: 1.1, phase: 2.1 },
        { id: "mech-mid2", kind: "mechanical", x: 0, y: 86, width: 84, height: 32, travelX: 18, travelY: 0, speed: 0.85, phase: 0.9 }
      ],
      starWheelSockets: [
        {
          id: "wheel-nw",
          label: "NW",
          x: -126,
          y: -226,
          radius: 36,
          positions: 6,
          initialIndex: 4,
          targetIndex: 1,
          symbols: ["sheaf", "moon", "star", "sun", "scales", "hourglass"]
        },
        {
          id: "wheel-w",
          label: "W",
          x: -262,
          y: -54,
          radius: 36,
          positions: 6,
          initialIndex: 1,
          targetIndex: 4,
          symbols: ["sun", "scales", "moon", "hourglass", "sheaf", "star"]
        },
        {
          id: "wheel-sw",
          label: "SW",
          x: -150,
          y: 140,
          radius: 36,
          positions: 6,
          initialIndex: 0,
          targetIndex: 3,
          symbols: ["star", "hourglass", "sun", "moon", "sheaf", "scales"]
        },
        {
          id: "wheel-ne",
          label: "NE",
          x: 126,
          y: -226,
          radius: 36,
          positions: 6,
          initialIndex: 2,
          targetIndex: 5,
          symbols: ["sun", "sheaf", "scales", "hourglass", "moon", "star"]
        },
        {
          id: "wheel-e",
          label: "E",
          x: 262,
          y: -54,
          radius: 36,
          positions: 6,
          initialIndex: 4,
          targetIndex: 2,
          symbols: ["moon", "scales", "star", "sheaf", "hourglass", "sun"]
        },
        {
          id: "wheel-se",
          label: "SE",
          x: 150,
          y: 140,
          radius: 36,
          positions: 6,
          initialIndex: 1,
          targetIndex: 0,
          symbols: ["moon", "scales", "star", "sheaf", "hourglass", "sun"]
        }
      ],
      constellationPatterns: [
        {
          id: "dawn-serpent",
          label: "Dawn Serpent",
          wheels: [
            { wheelId: "wheel-nw", position: 1, symbol: "moon" },
            { wheelId: "wheel-w", position: 4, symbol: "sheaf" },
            { wheelId: "wheel-sw", position: 3, symbol: "moon" }
          ],
          connections: [
            ["wheel-nw", "wheel-w"],
            ["wheel-w", "wheel-sw"],
            ["wheel-sw", "wheel-nw"]
          ]
        },
        {
          id: "dusk-arrow",
          label: "Dusk Arrow",
          wheels: [
            { wheelId: "wheel-ne", position: 5, symbol: "star" },
            { wheelId: "wheel-e", position: 2, symbol: "star" },
            { wheelId: "wheel-se", position: 0, symbol: "moon" }
          ],
          connections: [
            ["wheel-ne", "wheel-e"],
            ["wheel-e", "wheel-se"]
          ]
        }
      ],
      augerHoppers: [
        { id: "hop2-n", x: 0, y: -138, radius: 25, dangerRadius: 38, hazardOffset: 0, speed: 2.1, dir: 1 },
        { id: "hop2-sw", x: -230, y: 198, radius: 27, dangerRadius: 40, hazardOffset: 1.2, speed: 1.9, dir: -1 },
        { id: "hop2-se", x: 230, y: 198, radius: 27, dangerRadius: 40, hazardOffset: 2.4, speed: 1.9, dir: 1 }
      ],
      hopperHazardsAfterReveal: false,
      theme: {
        skyInner: "#1e3257",
        skyMid: "#0f1c35",
        skyOuter: "#050916",
        horizonGlow: "rgba(242, 194, 92, 0.18)",
        stoneDark: "#191310",
        stoneMid: "#2b2019",
        stoneLight: "#493528",
        stoneEdge: "#82603d",
        floorInner: "#172542",
        floorOuter: "#0c1528",
        brassDark: "#6e4b1c",
        brassMid: "#c7913b",
        brassBright: "#fae095",
        portalCore: "#fff4cf",
        portalRim: "#f0b84b",
        accentGlow: "#6cd4cf",
        terraceCount: 5,
        stoneBlocks: 36,
        moteTint: "255, 224, 148"
      },
      rings: [
        { id: "outer", radius: 342, initialAngle: Math.PI / 12, speed: -0.022, divisions: 12, label: "Zodiac", style: "zodiac" },
        { id: "middle", radius: 252, initialAngle: 0, speed: 0.019, divisions: 12, label: "Meridian", style: "vernier" },
        { id: "inner", radius: 158, initialAngle: Math.PI / 6, speed: -0.012, divisions: 6, label: "Apex", style: "compass" }
      ],
      chambers: [
        { id: "vault-1", angle: -Math.PI * (2 / 3), dist: 432, width: 96, depth: 58, fill: 0.88, label: "Vault A" },
        { id: "vault-2", angle: -Math.PI / 3, dist: 432, width: 96, depth: 58, fill: 0.72, label: "Vault B" },
        { id: "vault-3", angle: 0, dist: 432, width: 96, depth: 58, fill: 0.91, label: "Vault C" },
        { id: "vault-4", angle: Math.PI / 3, dist: 432, width: 96, depth: 58, fill: 0.67, label: "Vault D" },
        { id: "vault-5", angle: Math.PI * (2 / 3), dist: 432, width: 96, depth: 58, fill: 0.82, label: "Vault E" },
        { id: "vault-6", angle: Math.PI, dist: 432, width: 96, depth: 58, fill: 0.76, label: "Vault F" }
      ],
      starWheels: [
        { angle: -Math.PI * 0.5, dist: 458, radius: 38, teeth: 12, spokes: 6, speed: 0.32 },
        { angle: -Math.PI / 6, dist: 458, radius: 36, teeth: 10, spokes: 5, speed: -0.32 },
        { angle: -Math.PI * (5 / 6), dist: 458, radius: 36, teeth: 10, spokes: 5, speed: 0.32 },
        { angle: Math.PI * 0.5, dist: 458, radius: 38, teeth: 12, spokes: 6, speed: -0.28 }
      ],
      portals: [
        { id: "apex-north", angle: -Math.PI / 2, dist: 386, radius: 28, style: "arch" },
        { id: "apex-se", angle: Math.PI / 6, dist: 386, radius: 24, style: "orb" },
        { id: "apex-sw", angle: Math.PI * (5 / 6), dist: 386, radius: 24, style: "orb" }
      ],
      lanterns: [
        { angle: 0, dist: 394, radius: 105 },
        { angle: Math.PI, dist: 394, radius: 105 },
        { angle: -Math.PI * 0.33, dist: 396, radius: 92 },
        { angle: -Math.PI * 0.67, dist: 396, radius: 92 },
        { angle: Math.PI * 0.33, dist: 396, radius: 92 },
        { angle: Math.PI * 0.67, dist: 396, radius: 92 }
      ],
      constellations: [
        { id: "scales", angle: -Math.PI * 0.84, dist: 512, scale: 0.95 },
        { id: "crown", angle: -Math.PI * 0.5, dist: 518, scale: 1.05 },
        { id: "hourglass", angle: -Math.PI * 0.16, dist: 512, scale: 0.95 },
        { id: "astrolabe", angle: Math.PI * 0.16, dist: 512, scale: 0.95 },
        { id: "sheaf", angle: Math.PI * 0.5, dist: 518, scale: 1.0 },
        { id: "sickle", angle: Math.PI * 0.84, dist: 512, scale: 0.95 }
      ],
      hazards: []
    }
  ];

  function cloneConstellationPattern(pattern) {
    return {
      ...pattern,
      wheels: pattern.wheels.map((wheel) => ({ ...wheel })),
      connections: pattern.connections.map((connection) => connection.slice())
    };
  }

  const LevelsModule = {
    getAll() {
      return LEVEL_LIST.slice();
    },

    getCount() {
      return LEVEL_LIST.length;
    },

    getLevel(index) {
      if (LEVEL_LIST.length === 0) return null;
      const safeIndex = Math.max(0, Math.min(LEVEL_LIST.length - 1, index | 0));
      return this.cloneLevel(LEVEL_LIST[safeIndex]);
    },

    getInitialLevel() {
      return this.getLevel(0);
    },

    cloneLevel(level) {
      return {
        ...level,
        playerSpawn: { ...level.playerSpawn },
        theme: level.theme ? { ...level.theme } : {},
        rings: level.rings.map((ring) => ({ ...ring })),
        chambers: (level.chambers || []).map((c) => ({ ...c })),
        platforms: (level.platforms || []).map((p) => ({ ...p })),
        starWheelSockets: (level.starWheelSockets || []).map((s) => ({
          ...s,
          symbols: Array.isArray(s.symbols) ? s.symbols.slice() : undefined
        })),
        constellationPattern: level.constellationPattern ? cloneConstellationPattern(level.constellationPattern) : null,
        constellationPatterns: Array.isArray(level.constellationPatterns)
          ? level.constellationPatterns.map(cloneConstellationPattern)
          : undefined,
        augerHoppers: (level.augerHoppers || []).map((h) => ({ ...h })),
        destination: level.destination ? { ...level.destination } : null,
        starWheels: (level.starWheels || []).map((w) => ({ ...w })),
        portals: (level.portals || []).map((p) => ({ ...p })),
        lanterns: (level.lanterns || []).map((l) => ({ ...l })),
        constellations: (level.constellations || []).map((cs) => ({ ...cs })),
        hazards: level.hazards.map((hazard) => ({ ...hazard }))
      };
    },

    validateLevel(level) {
      if (!level || typeof level !== "object") return false;
      if (typeof level.id !== "string" || typeof level.arenaRadius !== "number") return false;
      if (level.timeLimit !== undefined && (!Number.isFinite(level.timeLimit) || level.timeLimit <= 0)) return false;
      if (!level.playerSpawn || typeof level.playerSpawn.x !== "number") return false;
      if (!Array.isArray(level.rings)) return false;
      if (!Array.isArray(level.hazards)) return false;
      if (!Array.isArray(level.starWheelSockets) || level.starWheelSockets.length === 0) return false;
      const patterns = Array.isArray(level.constellationPatterns) && level.constellationPatterns.length > 0
        ? level.constellationPatterns
        : level.constellationPattern ? [level.constellationPattern] : [];
      if (patterns.length === 0) return false;

      const allTargetWheels = new Set();
      const patternIds = new Set();
      for (const pattern of patterns) {
        if (!pattern || typeof pattern.id !== "string" || typeof pattern.label !== "string") return false;
        if (patternIds.has(pattern.id)) return false;
        patternIds.add(pattern.id);
        if (!Array.isArray(pattern.wheels) || pattern.wheels.length === 0 || !Array.isArray(pattern.connections) || pattern.connections.length === 0) return false;

        const patternWheels = new Set();
        for (const target of pattern.wheels) {
          if (!target || typeof target.wheelId !== "string") return false;
          const wheel = level.starWheelSockets.find((item) => item.id === target.wheelId);
          if (!wheel || patternWheels.has(target.wheelId) || allTargetWheels.has(target.wheelId)) return false;
          if (!Number.isInteger(wheel.positions) || wheel.positions < 2) return false;
          if (!Number.isInteger(target.position) || target.position < 0 || target.position >= wheel.positions) return false;
          if (typeof target.symbol !== "string" || !Array.isArray(wheel.symbols) || wheel.symbols[target.position] !== target.symbol) return false;
          if (wheel.targetIndex !== target.position) return false;
          patternWheels.add(target.wheelId);
          allTargetWheels.add(target.wheelId);
        }
        for (const connection of pattern.connections) {
          if (!Array.isArray(connection) || connection.length !== 2) return false;
          if (connection[0] === connection[1] || !patternWheels.has(connection[0]) || !patternWheels.has(connection[1])) return false;
        }
      }
      return allTargetWheels.size === level.starWheelSockets.length;
    }
  };

  GP.levels = LevelsModule;
})(window);
