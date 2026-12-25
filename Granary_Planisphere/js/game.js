(function (global) {
  "use strict";

  const GP = (global.GranaryPlanisphere = global.GranaryPlanisphere || {});

  const MAX_DT = 0.05; // Clamp frame delta to prevent tunneling after tab switches
  const VIRTUAL_SPAN = 1080; // Fits terraced grain elevators, star wheels, portals & constellations
  const SETTINGS_KEY = "gp_g1687_settings";
  const PROGRESS_KEY = "gp_g1687_progress";
  const EMP_INITIAL_DELAY = 9;
  const EMP_WARNING_DURATION = 3;
  const EMP_LOCK_DURATION = 3;
  const EMP_IDLE_DURATION = 12;

  /**
   * Canonical finite state enum for the central game engine.
   */
  const GameState = Object.freeze({
    MENU: "MENU",
    LEVEL_SELECT: "LEVEL_SELECT",
    PLAYING: "PLAYING",
    PAUSED: "PAUSED",
    LEVEL_COMPLETE: "LEVEL_COMPLETE",
    GAME_OVER: "GAME_OVER"
  });

  /**
   * Explicit allowed state transitions to prevent illegal jumps.
   */
  const VALID_TRANSITIONS = Object.freeze({
    MENU: new Set([GameState.LEVEL_SELECT, GameState.PLAYING]),
    LEVEL_SELECT: new Set([GameState.MENU, GameState.PLAYING, GameState.PAUSED]),
    PLAYING: new Set([GameState.PAUSED, GameState.LEVEL_COMPLETE, GameState.GAME_OVER, GameState.LEVEL_SELECT, GameState.MENU]),
    PAUSED: new Set([GameState.PLAYING, GameState.LEVEL_SELECT, GameState.MENU]),
    LEVEL_COMPLETE: new Set([GameState.PLAYING, GameState.LEVEL_SELECT, GameState.MENU]),
    GAME_OVER: new Set([GameState.PLAYING, GameState.LEVEL_SELECT, GameState.MENU])
  });

  const PREVENT_SCROLL_KEYS = new Set([
    "ArrowUp",
    "ArrowDown",
    "ArrowLeft",
    "ArrowRight",
    "Space"
  ]);

  function isEditableTarget(target) {
    if (!target || typeof target !== "object") return false;
    const tag = (target.tagName || "").toUpperCase();
    return tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || Boolean(target.isContentEditable);
  }

  function isInteractiveButton(target) {
    if (!target || typeof target !== "object") return false;
    const tag = (target.tagName || "").toUpperCase();
    return tag === "BUTTON" || tag === "A";
  }

  /**
   * Central game engine and state container for Granary Planisphere (G1687).
   */
  class GranaryPlanisphereGame {
    constructor(options = {}) {
      this.canvas = options.canvas || null;
      this.ctx = this.canvas ? this.canvas.getContext("2d") : null;

      // Module references
      this.audio = GP.audio;
      this.levels = GP.levels;
      this.planisphere = GP.planisphere;
      this.hazards = GP.hazards;
      this.player = GP.player;
      this.ui = GP.ui;

      // Lightweight event bus
      this.listeners = new Map();

      // Central game state
      this.state = {
        meta: {
          title: "Granary Planisphere",
          id: "G1687",
          version: "0.6.0-starwheels"
        },
        gameState: GameState.MENU,
        phase: "menu", // Lowercase mirror of gameState for CSS/compatibility
        screen: "none", // Secondary modal overlay: "none" | "howToPlay" | "settings" | "credits"
        levelIndex: 0,
        selectedWheelIndex: 0,
        wheels: [],
        constellation: {
          id: "",
          label: "",
          matches: [],
          matchedCount: 0,
          totalCount: 0,
          complete: false
        },
        portalUnlocked: false,
        portalActivating: false,
        emp: {
          enabled: false,
          state: "disabled",
          remaining: 0,
          targetWheelId: null,
          targetWheelLabel: ""
        },
        hazards: {
          state: "clear",
          label: "Clear",
          warningCount: 0,
          dangerCount: 0
        },
        tutorial: {
          enabled: false,
          selectedWheel: false,
          rotatedWheel: false
        },
        progress: {
          unlockedLevelIndex: 0,
          completedLevelIds: []
        },
        score: 0,
        lives: 3,
        dt: 0,
        rawDt: 0,
        elapsed: 0,
        time: 0,
        timeScale: 1,
        fps: 0,
        settings: {
          muted: false,
          musicVolume: 0.18,
          sfxVolume: 0.25,
          reducedMotion: false
        },
        debug: {
          enabled: false
        },
        viewport: {
          width: 0,
          height: 0,
          dpr: 1,
          centerX: 0,
          centerY: 0,
          scale: 1
        },
        input: {
          keys: new Set(),
          axes: { x: 0, y: 0, rotate: 0 },
          justPressed: { primary: false },
          wheelDelta: 0,
          pointer: {
            activeId: null,
            screenX: 0,
            screenY: 0,
            worldX: 0,
            worldY: 0,
            down: false,
            inside: false
          }
        }
      };

      this._levelSelectReturnState = GameState.MENU;
      this._wheelScrollCooldown = 0;
      this._hazardHitCooldown = 0;
      this._hopperHazardStates = new Map();
      this._empState = "disabled";
      this._empTimer = 0;
      this._empTargetWheelId = null;
      this._empLockedWheelId = null;
      this._mostRecentlyUsedWheelId = null;
      this._lastEmpHudKey = null;
      this._lastHazardHudKey = null;
      this._lastTimerSecond = 0;
      this._pendingConfirmation = null;
      this.currentLevel = null;
      this.rafId = null;
      this.lastTimestamp = 0;
      this.fpsAccumulator = 0;
      this.fpsFrames = 0;
      this.resizeObserver = null;
      this._collisionShapes = [];
      this._portalCollisionShape = {
        id: null,
        kind: "blocked-area",
        shape: "circle",
        x: 0,
        y: 0,
        radius: 0,
        solid: true
      };
      this._bound = {};
    }

    init() {
      if (!this.canvas || !this.ctx) {
        throw new Error("Granary Planisphere requires a valid 2D HTML5 canvas.");
      }

      this.loadSettings();
      this.loadProgress();

      if (this.audio) {
        this.audio.init({
          muted: this.state.settings.muted,
          musicVolume: this.state.settings.musicVolume,
          sfxVolume: this.state.settings.sfxVolume
        });
      }

      if (this.ui) {
        const allLevels = this.levels ? this.levels.getAll() : [];
        this.ui.init({
          onOpenLevelSelect: () => this.openLevelSelect(),
          onOpenScreen: (screen) => this.openScreen(screen),
          onBack: () => this.back(),
          onReturnMenu: () => this.returnToMenu(),
          onContinue: () => this.continueLevel(),
          onSelectLevel: (idx) => this.startLevel(idx),
          onNextLevel: () => this.nextLevel(),
          onStart: () => this.start(),
          onResume: () => this.resume(),
          onReset: () => this.requestRestart(),
          onConfirmAction: () => this.confirmPendingAction(),
          onCancelAction: () => this.cancelPendingAction(),
          onTogglePause: () => this.togglePause(),
          onToggleMute: () => this.toggleMute(),
          onMusicVolumeChange: (vol) => this.setMusicVolume(vol),
          onSfxVolumeChange: (vol) => this.setSfxVolume(vol),
          onToggleReducedMotion: () => this.toggleReducedMotion(),
          onToggleDebug: () => this.toggleDebug(),
          onPrevStage: () => this.cycleLevel(-1),
          onNextStage: () => this.cycleLevel(1)
        }, allLevels, this.state.progress);
      }

      this.loadLevel(0);
      this.setupInputListeners();
      this.setupResizeHandling();
      this.resize();
      this.syncUI();
      this.startLoop();

      this.emit("initialized", this.getState());
      return this;
    }

    /* ---------------- Settings Persistence ---------------- */

    loadSettings() {
      try {
        const raw = global.localStorage && global.localStorage.getItem(SETTINGS_KEY);
        if (!raw) return;
        const parsed = JSON.parse(raw);
        if (!parsed || typeof parsed !== "object") return;
        if (typeof parsed.muted === "boolean") this.state.settings.muted = parsed.muted;
        if (typeof parsed.musicVolume === "number" && !Number.isNaN(parsed.musicVolume)) {
          this.state.settings.musicVolume = Math.max(0, Math.min(1, parsed.musicVolume));
        }
        const savedSfxVolume = typeof parsed.sfxVolume === "number"
          ? parsed.sfxVolume
          : parsed.volume;
        if (typeof savedSfxVolume === "number" && !Number.isNaN(savedSfxVolume)) {
          this.state.settings.sfxVolume = Math.max(0, Math.min(1, savedSfxVolume));
        }
        if (typeof parsed.reducedMotion === "boolean") {
          this.state.settings.reducedMotion = parsed.reducedMotion;
        }
      } catch (_err) {
        // Ignore storage restrictions (e.g., strict file:// contexts)
      }
    }

    saveSettings() {
      try {
        if (!global.localStorage) return;
        global.localStorage.setItem(SETTINGS_KEY, JSON.stringify({
          muted: this.state.settings.muted,
          musicVolume: this.state.settings.musicVolume,
          sfxVolume: this.state.settings.sfxVolume,
          reducedMotion: this.state.settings.reducedMotion
        }));
      } catch (_err) {
        // Ignore storage restrictions
      }
    }

    createProgressState(completedLevelIds = []) {
      const levels = this.levels ? this.levels.getAll() : [];
      const completedSet = new Set(completedLevelIds);
      const sequentiallyCompleted = [];
      for (let i = 0; i < levels.length; i += 1) {
        if (!completedSet.has(levels[i].id)) break;
        sequentiallyCompleted.push(levels[i].id);
      }
      return {
        unlockedLevelIndex: Math.min(sequentiallyCompleted.length, Math.max(0, levels.length - 1)),
        completedLevelIds: sequentiallyCompleted
      };
    }

    loadProgress() {
      let raw;
      try {
        const storage = global.localStorage;
        if (!storage) return;
        raw = storage.getItem(PROGRESS_KEY);
      } catch (error) {
        console.warn("[GranaryPlanisphere] Could not read saved progress.", error);
        return;
      }
      if (!raw) return;

      let saved;
      try {
        saved = JSON.parse(raw);
      } catch (error) {
        console.warn("[GranaryPlanisphere] Saved progress is not valid JSON.", error);
        return;
      }
      if (!saved || saved.version !== 1 || !Array.isArray(saved.completedLevelIds)) {
        console.warn("[GranaryPlanisphere] Saved progress has an unsupported format.");
        return;
      }

      const levelIds = new Set(this.levels ? this.levels.getAll().map((level) => level.id) : []);
      const completedLevelIds = saved.completedLevelIds.filter((id) => levelIds.has(id));
      this.state.progress = this.createProgressState(completedLevelIds);
    }

    saveProgress() {
      try {
        const storage = global.localStorage;
        if (!storage) {
          console.warn("[GranaryPlanisphere] Progress storage is unavailable.");
          return false;
        }
        storage.setItem(PROGRESS_KEY, JSON.stringify({
          version: 1,
          completedLevelIds: this.state.progress.completedLevelIds
        }));
        return true;
      } catch (error) {
        console.warn("[GranaryPlanisphere] Could not save progress.", error);
        return false;
      }
    }

    isLevelUnlocked(index) {
      const count = this.levels ? this.levels.getCount() : 0;
      return Number.isInteger(index)
        && index >= 0
        && index < count
        && index <= this.state.progress.unlockedLevelIndex;
    }

    getContinueLevelIndex() {
      const levels = this.levels ? this.levels.getAll() : [];
      if (levels.length === 0) return 0;
      for (let i = 0; i <= this.state.progress.unlockedLevelIndex; i += 1) {
        if (!this.state.progress.completedLevelIds.includes(levels[i].id)) return i;
      }
      return Math.max(0, this.state.progress.unlockedLevelIndex);
    }

    continueLevel() {
      return this.startLevel(this.getContinueLevelIndex());
    }

    markCurrentLevelCompleted() {
      if (!this.currentLevel) return;
      const completedLevelIds = new Set(this.state.progress.completedLevelIds);
      completedLevelIds.add(this.currentLevel.id);
      this.state.progress = this.createProgressState(Array.from(completedLevelIds));
      this.saveProgress();
      if (this.ui && this.levels) {
        this.ui.renderLevelCards(this.levels.getAll(), this.state.progress);
      }
      this.syncUI();
    }

    /* ---------------- Event Bus ---------------- */

    on(eventName, callback) {
      if (!this.listeners.has(eventName)) {
        this.listeners.set(eventName, new Set());
      }
      this.listeners.get(eventName).add(callback);
      return () => this.off(eventName, callback);
    }

    off(eventName, callback) {
      const set = this.listeners.get(eventName);
      if (set) set.delete(callback);
    }

    emit(eventName, payload) {
      const set = this.listeners.get(eventName);
      if (!set) return;
      set.forEach((cb) => {
        try {
          cb(payload);
        } catch (err) {
          console.error(`[GranaryPlanisphere] Listener error for "${eventName}":`, err);
        }
      });
    }

    /* ---------------- Central State Machine ---------------- */

    getState() {
      return this.state;
    }

    isInputActive() {
      return this.state.gameState === GameState.PLAYING && this.state.screen === "none";
    }

    canTransition(fromState, toState) {
      const allowed = VALID_TRANSITIONS[fromState];
      return Boolean(allowed && allowed.has(toState));
    }

    transitionTo(nextState, { force = false } = {}) {
      if (!Object.prototype.hasOwnProperty.call(GameState, nextState)) {
        console.warn(`[GranaryPlanisphere] Unknown state "${nextState}".`);
        return false;
      }

      const prevState = this.state.gameState;
      if (prevState === nextState) {
        this.state.screen = "none";
        this.syncUI();
        return true;
      }

      if (!force && !this.canTransition(prevState, nextState)) {
        console.warn(`[GranaryPlanisphere] Blocked invalid transition: ${prevState} -> ${nextState}`);
        return false;
      }

      // Prevent stuck keys / phantom wheel or pointer actions across state boundaries
      this.resetInputState();

      this.state.gameState = nextState;
      this.state.phase = nextState.toLowerCase();
      this.state.screen = "none";
      this.syncUI();
      this.emit("stateChange", { from: prevState, to: nextState });
      return true;
    }

    openLevelSelect() {
      this.unlockAudio();
      if (this.state.gameState === GameState.PAUSED) {
        this._levelSelectReturnState = GameState.PAUSED;
      } else {
        this._levelSelectReturnState = GameState.MENU;
      }
      this.transitionTo(GameState.LEVEL_SELECT);
      if (this.audio) this.audio.playCue("tick");
    }

    openScreen(screenName) {
      this.unlockAudio();
      this.resetInputState();
      this.state.screen = screenName;
      this.syncUI();
      if (this.audio) this.audio.playCue("tick");
    }

    back() {
      this.unlockAudio();
      if (this.state.screen !== "none") {
        this.state.screen = "none";
        this.syncUI();
        if (this.audio) this.audio.playCue("tick");
        return;
      }

      if (this.state.gameState === GameState.LEVEL_SELECT) {
        const dest = this._levelSelectReturnState === GameState.PAUSED
          ? GameState.PAUSED
          : GameState.MENU;
        this.transitionTo(dest);
        if (this.audio) this.audio.playCue("tick");
      }
    }

    returnToMenu() {
      if (this.state.gameState === GameState.PLAYING || this.state.gameState === GameState.PAUSED) {
        this.requestConfirmation("menu");
        return;
      }
      this.performReturnToMenu();
    }

    performReturnToMenu(playCue = true) {
      this.unlockAudio();
      this.transitionTo(GameState.MENU);
      if (playCue && this.audio) this.audio.playCue("pause");
    }

    loadLevel(index) {
      if (!this.levels || !this.isLevelUnlocked(index)) return false;
      const level = this.levels.getLevel(index);
      if (!level || !this.levels.validateLevel(level)) return false;

      this.state.levelIndex = index;
      this.currentLevel = level;
      this._hazardHitCooldown = 0;
      this._hopperHazardStates.clear();

      if (this.planisphere) this.planisphere.init(level);
      if (this.hazards) this.hazards.init(level);
      if (this.player) this.player.reset(level.playerSpawn);
      this._empState = level.empEnabled ? "idle" : "disabled";
      this._empTimer = level.empEnabled ? EMP_INITIAL_DELAY : 0;
      this._empTargetWheelId = null;
      this._empLockedWheelId = null;
      this._mostRecentlyUsedWheelId = null;
      this._lastEmpHudKey = null;
      this._lastHazardHudKey = null;
      this.state.emp = {
        enabled: Boolean(level.empEnabled),
        state: this._empState,
        remaining: this._empTimer,
        targetWheelId: null,
        targetWheelLabel: ""
      };
      this.state.tutorial = {
        enabled: Boolean(level.tutorial),
        selectedWheel: false,
        rotatedWheel: false
      };
      this._lastTimerSecond = Math.floor(this.state.elapsed);
      if (this.planisphere) {
        this.planisphere.setEmpTargetWheel(null);
        this.planisphere.setEmpLockedWheel(null);
      }

      this.syncWheelState();
      this.syncUI();
      this.emit("levelLoaded", level);
      return true;
    }

    syncWheelState() {
      if (!this.planisphere || typeof this.planisphere.getWheelStates !== "function") {
        this.state.wheels = [];
        this.state.selectedWheelIndex = 0;
        this.state.constellation = {
          id: "",
          label: "",
          matches: [],
          matchedCount: 0,
          totalCount: 0,
          complete: false
        };
        this.state.portalUnlocked = false;
        this.state.portalActivating = false;
        return;
      }
      this.state.wheels = this.planisphere.getWheelStates();
      this.state.selectedWheelIndex = this.planisphere.getSelectedWheelIndex();
      this.state.constellation = this.planisphere.getConstellationStatus();
      const portalStatus = this.planisphere.getPortalStatus();
      this.state.portalUnlocked = portalStatus.unlocked;
      this.state.portalActivating = portalStatus.activating;
    }

    publishEmpState() {
      const enabled = Boolean(this.currentLevel && this.currentLevel.empEnabled);
      const targetWheelId = this._empState === "active"
        ? this._empLockedWheelId
        : this._empState === "warning" ? this._empTargetWheelId : null;
      const targetWheel = targetWheelId && this.planisphere
        ? this.planisphere.starWheelSockets.find((wheel) => wheel.id === targetWheelId)
        : null;
      this.state.emp = {
        enabled,
        state: this._empState,
        remaining: Math.max(0, this._empTimer),
        targetWheelId: targetWheelId || null,
        targetWheelLabel: targetWheel ? targetWheel.label : ""
      };

      const displayKey = `${this._empState}:${Math.ceil(this._empTimer)}:${targetWheelId || ""}`;
      if (displayKey !== this._lastEmpHudKey) {
        this._lastEmpHudKey = displayKey;
        this.syncWheelState();
        this.syncUI();
        this.emit("empStateChange", this.state.emp);
      }
    }

    setEmpWarningTarget(wheelId) {
      const wheel = this.planisphere
        ? this.planisphere.setEmpTargetWheel(wheelId)
        : null;
      this._empTargetWheelId = wheel ? wheel.id : null;
      this.publishEmpState();
      return wheel;
    }

    updateEmpPulse(dt) {
      if (!this.currentLevel || !this.currentLevel.empEnabled || dt <= 0) return;
      this._empTimer = Math.max(0, this._empTimer - dt);

      if (this._empTimer === 0) {
        if (this._empState === "idle") {
          this._empState = "warning";
          this._empTimer = EMP_WARNING_DURATION;
          const targetId = this._mostRecentlyUsedWheelId
            || (this.planisphere && this.planisphere.getSelectedWheel()
              ? this.planisphere.getSelectedWheel().id
              : null);
          this.setEmpWarningTarget(targetId);
          if (this.audio) this.audio.playCue("empWarning");
        } else if (this._empState === "warning") {
          this._empState = "active";
          this._empTimer = EMP_LOCK_DURATION;
          const targetId = this._empTargetWheelId
            || (this.planisphere && this.planisphere.getSelectedWheel()
              ? this.planisphere.getSelectedWheel().id
              : null);
          const lockedWheel = this.planisphere
            ? this.planisphere.setEmpLockedWheel(targetId)
            : null;
          this._empLockedWheelId = lockedWheel ? lockedWheel.id : null;
          if (this.audio) this.audio.playCue("empPulse");
        } else if (this._empState === "active") {
          this._empState = "idle";
          this._empTimer = EMP_IDLE_DURATION;
          this._empLockedWheelId = null;
          this._empTargetWheelId = null;
          if (this.planisphere) {
            this.planisphere.setEmpLockedWheel(null);
            this.planisphere.setEmpTargetWheel(null);
          }
          if (this.audio) this.audio.playCue("empRelease");
        }
      }

      this.publishEmpState();
    }

    recordWheelUse(wheel) {
      if (!wheel) return;
      this._mostRecentlyUsedWheelId = wheel.id;
      if (this._empState === "warning") {
        this.setEmpWarningTarget(wheel.id);
      }
    }

    recordTutorialSelection() {
      if (!this.state.tutorial.enabled || this.state.tutorial.selectedWheel) return;
      this.state.tutorial.selectedWheel = true;
      this.syncUI();
    }

    notifyEmpWheelBlocked(wheel) {
      if (this.audio) this.audio.playCue("empBlocked");
      this.emit("empWheelInteractionBlocked", wheel ? wheel.getState() : null);
    }

    selectWheelByIndex(index, playSound = true) {
      if (!this.planisphere || typeof this.planisphere.selectWheel !== "function") return null;
      if (this.planisphere.isWheelEmpLocked(index)) {
        const idx = typeof index === "number"
          ? index
          : this.planisphere.starWheelSockets.findIndex((wheel) => wheel.id === index);
        this.notifyEmpWheelBlocked(this.planisphere.starWheelSockets[idx] || null);
        return null;
      }
      const wheel = this.planisphere.selectWheel(index);
      if (!wheel) return null;
      this.recordTutorialSelection();
      this.recordWheelUse(wheel);
      this.syncWheelState();
      if (playSound && this.audio) this.audio.playCue("wheelSelect");
      this.emit("wheelSelected", wheel.getState());
      return wheel;
    }

    cycleWheelSelection(delta) {
      if (!this.planisphere || typeof this.planisphere.cycleSelectedWheel !== "function") return null;
      const wheel = this.planisphere.cycleSelectedWheel(delta);
      if (!wheel) return null;
      this.recordTutorialSelection();
      this.recordWheelUse(wheel);
      this.syncWheelState();
      if (this.audio) this.audio.playCue("wheelSelect");
      this.emit("wheelSelected", wheel.getState());
      return wheel;
    }

    rotateActiveWheel(stepDelta) {
      if (!this.planisphere || typeof this.planisphere.rotateSelectedWheel !== "function") return null;
      const wheel = this.planisphere.getSelectedWheel();
      if (!wheel) return null;
      if (wheel.empLocked) {
        this.notifyEmpWheelBlocked(wheel);
        return null;
      }
      const wasAligned = wheel.isAligned();
      const constellationWasComplete = this.state.constellation.complete;
      const snapshot = this.planisphere.rotateSelectedWheel(stepDelta);
      if (!snapshot) {
        this.syncWheelState();
        this.syncUI();
        if (this.audio) this.audio.playCue("wheelLocked");
        this.emit("wheelRotationBlocked", wheel.getState());
        return null;
      }
      if (this.state.tutorial.enabled) {
        this.state.tutorial.rotatedWheel = true;
      }
      this.recordWheelUse(wheel);
      this.syncWheelState();
      this.syncUI();
      if (snapshot && this.audio) {
        if (!wasAligned && snapshot.aligned) {
          this.audio.playCue("wheelAlign");
        } else {
          this.audio.playCue("wheelRotate");
        }
      }
      this.emit("wheelRotated", snapshot);
      this.emit("constellationProgress", this.state.constellation);
      if (!constellationWasComplete) this.checkConstellationCompletion();
      return snapshot;
    }

    checkConstellationCompletion() {
      const status = this.state.constellation;
      if (this.state.gameState !== GameState.PLAYING) return false;

      const revealStarted = this.planisphere.triggerConstellationReveal();
      if (!revealStarted) return false;
      this.emit("constellationPatternRevealed", status);
      if (status.complete) this.emit("constellationAligned", status);
      return revealStarted;
    }

    syncPortalState() {
      if (!this.planisphere || typeof this.planisphere.getPortalStatus !== "function") return;
      const status = this.planisphere.getPortalStatus();
      if (this.state.portalUnlocked === status.unlocked && this.state.portalActivating === status.activating) return;
      const activationStarted = status.activating && !this.state.portalActivating;
      this.state.portalUnlocked = status.unlocked;
      this.state.portalActivating = status.activating;
      if (activationStarted && this.audio) this.audio.playCue("portalActivate");
      this.syncUI();
      this.emit("portalStateChange", status);
    }

    checkPortalEntry() {
      if (!this.isInputActive()
        || !this.state.portalUnlocked
        || !this.player
        || !this.planisphere
        || !this.planisphere.destination) return false;
      const portalStatus = this.planisphere.getPortalStatus();
      const constellationStatus = this.planisphere.getConstellationStatus();
      if (!portalStatus.unlocked || !constellationStatus.complete) return false;
      const portal = this.planisphere.destination;
      const dx = this.player.x - portal.x;
      const dy = this.player.y - portal.y;
      const enterRadius = (portal.radius || 0) + (this.player.radius || 0);
      if (dx * dx + dy * dy > enterRadius * enterRadius) return false;

      const hasTwinTargets = Array.isArray(this.planisphere.constellationPatterns)
        && this.planisphere.constellationPatterns.length > 1;
      const alignmentText = hasTwinTargets ? "Both constellations are aligned." : "The constellation is aligned.";
      this.completeLevel(`You entered the ${portal.label || "sky portal"}. ${alignmentText}`);
      return true;
    }

    getPlayerCollisionShapes() {
      const shapes = this._collisionShapes;
      shapes.length = 0;
      if (this.planisphere && typeof this.planisphere.getCollisionShapes === "function") {
        this.planisphere.getCollisionShapes(shapes);
      }
      if (this.hazards && typeof this.hazards.getCollisionShapes === "function") {
        this.hazards.getCollisionShapes(shapes);
      }

      const portal = this.planisphere && this.planisphere.destination;
      if (portal && !portal.unlocked) {
        const shape = this._portalCollisionShape;
        shape.id = portal.id;
        shape.x = portal.x;
        shape.y = portal.y;
        shape.radius = portal.radius || 0;
        shapes.push(shape);
      }
      return shapes;
    }

    handleHazardCollision(hazard) {
      if (!this.player || this._hazardHitCooldown > 0) return;
      this.state.lives = Math.max(0, this.state.lives - 1);
      this._hazardHitCooldown = 0.9;
      if (this.planisphere && hazard && typeof this.planisphere.triggerHopperImpact === "function") {
        this.planisphere.triggerHopperImpact(hazard.id);
      }
      this.player.reset(this.currentLevel ? this.currentLevel.playerSpawn : undefined);
      if (this.audio) this.audio.playCue("hopperHit");
      this.syncUI();
      this.emit("playerHazardCollision", {
        lives: this.state.lives,
        hazard
      });

      if (this.state.lives === 0) {
        this.triggerGameOver("A hazard struck the astrolabe. The observatory's last reserve is lost.");
      }
    }

    syncHopperHazardAudio(forceWarning = false) {
      if (!this.planisphere || !Array.isArray(this.planisphere.augerHoppers)) return;
      let warningStarted = false;
      let dangerStarted = false;
      let warningCount = 0;
      let dangerCount = 0;
      let dormantCount = 0;

      for (let i = 0; i < this.planisphere.augerHoppers.length; i += 1) {
        const hopper = this.planisphere.augerHoppers[i];
        const key = hopper.id || String(i);
        if (hopper.hazardState === "warning") warningCount += 1;
        if (hopper.hazardState === "danger") dangerCount += 1;
        if (hopper.hazardState === "dormant") dormantCount += 1;
        const previousState = this._hopperHazardStates.get(key);
        if (previousState !== hopper.hazardState) {
          warningStarted = warningStarted || hopper.hazardState === "warning";
          dangerStarted = dangerStarted || hopper.hazardState === "danger";
          this._hopperHazardStates.set(key, hopper.hazardState);
        }
        if (forceWarning && hopper.hazardState === "warning") warningStarted = true;
      }

      const hazardState = dangerCount > 0
        ? "danger"
        : warningCount > 0 ? "warning"
          : dormantCount > 0 && dormantCount === this.planisphere.augerHoppers.length ? "dormant" : "clear";
      const hazardLabel = hazardState === "danger" && warningCount > 0
        ? `Danger ${dangerCount} · Warn ${warningCount}`
        : hazardState === "danger" ? `Danger ${dangerCount}`
        : hazardState === "warning" ? `Warning ${warningCount}`
          : hazardState === "dormant" ? "Dormant" : "Clear";
      const hazardKey = `${hazardState}:${warningCount}:${dangerCount}`;
      if (this._lastHazardHudKey !== hazardKey) {
        this._lastHazardHudKey = hazardKey;
        this.state.hazards = { state: hazardState, label: hazardLabel, warningCount, dangerCount };
        this.syncUI();
      }

      if (!this.audio) return;
      if (warningStarted) this.audio.playCue("hopperWarning");
      if (dangerStarted) this.audio.playCue("hopperDanger");
    }

    startLevel(index, confirmed = false) {
      if (!this.isLevelUnlocked(index)) return false;
      if (!confirmed
        && this.state.gameState === GameState.LEVEL_SELECT
        && this._levelSelectReturnState === GameState.PAUSED
        && this.currentLevel) {
        this.requestConfirmation("startLevel", index);
        return false;
      }
      this.unlockAudio();
      this.state.score = 0;
      this.state.lives = 3;
      this.state.elapsed = 0;
      if (!this.loadLevel(index)) return false;
      this.transitionTo(GameState.PLAYING);
      this.syncHopperHazardAudio(true);
      if (this.canvas) this.canvas.focus();
      if (this.audio) this.audio.playCue("start");
      this.checkConstellationCompletion();
      return true;
    }

    nextLevel() {
      if (!this.levels) return;
      const count = this.levels.getCount();
      if (count === 0) return;
      const nextIndex = this.state.levelIndex + 1 < count
        ? this.state.levelIndex + 1
        : 0;
      if (this.state.gameState === GameState.LEVEL_COMPLETE && nextIndex === 0) {
        this.requestConfirmation("startLevel", nextIndex);
        return;
      }
      this.startLevel(nextIndex);
    }

    start() {
      this.startLevel(this.state.levelIndex);
    }

    cycleLevel(delta) {
      if (!this.levels) return;
      const count = this.levels.getCount();
      if (count <= 1) return;
      const nextIndex = (this.state.levelIndex + delta + count) % count;
      if (!this.isLevelUnlocked(nextIndex)) return;
      if (this.state.gameState === GameState.PLAYING || this.state.gameState === GameState.PAUSED) {
        this.requestConfirmation("startLevel", nextIndex);
        return;
      }
      this.unlockAudio();
      this.state.elapsed = 0;
      if (!this.loadLevel(nextIndex)) return;
      this.checkConstellationCompletion();
      if (this.audio) this.audio.playCue("tick");
    }

    resetStage() {
      this.unlockAudio();
      this.state.elapsed = 0;
      this.state.score = 0;
      this.state.lives = 3;
      this.loadLevel(this.state.levelIndex);
      this.transitionTo(GameState.PLAYING);
      if (this.canvas) this.canvas.focus();
      if (this.audio) this.audio.playCue("reset");
      this.checkConstellationCompletion();
    }

    requestRestart() {
      this.requestConfirmation("restart");
    }

    requestConfirmation(action, levelIndex = null) {
      if (this._pendingConfirmation) return;
      const resumeOnCancel = this.state.gameState === GameState.PLAYING;
      if (resumeOnCancel) this.pause();

      let confirmation;
      if (action === "menu") {
        confirmation = {
          eyebrow: "Leave Observatory",
          heading: "Return to the main menu?",
          summary: "Your current level progress will be lost.",
          confirmLabel: "Leave Level"
        };
      } else if (action === "startLevel") {
        const level = this.levels && this.levels.getLevel(levelIndex);
        confirmation = {
          eyebrow: "Switch Observatory",
          heading: "Leave this level?",
          summary: `Your current run will be lost. Start ${level ? level.name : "the selected level"}?`,
          confirmLabel: "Switch Level"
        };
      } else {
        confirmation = {
          eyebrow: "Restart Level",
          heading: "Restart this level?",
          summary: "Your timer, lives, and puzzle progress will reset.",
          confirmLabel: "Restart"
        };
      }

      this._pendingConfirmation = { action, levelIndex, resumeOnCancel };
      this.resetInputState();
      if (this.ui && typeof this.ui.showConfirmation === "function") {
        this.ui.showConfirmation(confirmation);
      }
    }

    cancelPendingAction() {
      const pending = this._pendingConfirmation;
      if (!pending) return;
      this._pendingConfirmation = null;
      if (this.ui && typeof this.ui.hideConfirmation === "function") {
        this.ui.hideConfirmation(true);
      }
      if (pending.resumeOnCancel && this.state.gameState === GameState.PAUSED) {
        this.resume();
      }
    }

    confirmPendingAction() {
      const pending = this._pendingConfirmation;
      if (!pending) return;
      this._pendingConfirmation = null;
      if (this.ui && typeof this.ui.hideConfirmation === "function") {
        this.ui.hideConfirmation(false);
      }

      if (pending.action === "menu") {
        this.performReturnToMenu(false);
      } else if (pending.action === "startLevel") {
        this.startLevel(pending.levelIndex, true);
      } else {
        this.resetStage();
      }
    }

    pause() {
      if (this.state.gameState !== GameState.PLAYING) return;
      this.transitionTo(GameState.PAUSED);
      if (this.audio) this.audio.playCue("pause");
    }

    resume() {
      if (this.state.gameState !== GameState.PAUSED) return;
      this.unlockAudio();
      this.transitionTo(GameState.PLAYING);
      if (this.canvas) this.canvas.focus();
      if (this.audio) this.audio.playCue("resume");
    }

    togglePause() {
      if (this.state.screen !== "none") {
        this.back();
        return;
      }
      if (this.state.gameState === GameState.PLAYING) {
        this.pause();
      } else if (this.state.gameState === GameState.PAUSED) {
        this.resume();
      }
    }

    completeLevel(summaryText) {
      if (this.state.gameState !== GameState.PLAYING) return;
      if (!this.planisphere
        || !this.state.portalUnlocked
        || !this.planisphere.getPortalStatus().unlocked
        || !this.planisphere.getConstellationStatus().complete) return;
      this.markCurrentLevelCompleted();
      const count = this.levels ? this.levels.getCount() : 1;
      const isFinal = this.state.levelIndex >= count - 1;
      if (this.ui) {
        const isTutorial = Boolean(this.currentLevel && this.currentLevel.tutorial);
        this.ui.setLevelCompleteScreen({
          eyebrow: isTutorial ? "First Constellation Revealed" : isFinal ? "All Terraces Aligned" : "Terrace Aligned",
          heading: isTutorial ? "Celestial Awakening Complete" : isFinal ? "Ascension Complete" : "Level Complete",
          summary: summaryText || (isFinal
            ? "Every granary planisphere terrace is calibrated."
            : "Proceed to the upper elevation terrace."),
          isFinal
        });
      }
      this.transitionTo(GameState.LEVEL_COMPLETE);
      if (this.audio) this.audio.playCue("levelComplete");
    }

    triggerGameOver(summaryText = "The brass rings drifted out of phase.") {
      if (this.state.gameState !== GameState.PLAYING) return;
      if (this.ui) {
        this.ui.setEndScreen({
          eyebrow: "Alignment Lost",
          heading: "Game Over",
          summary: summaryText
        });
      }
      this.transitionTo(GameState.GAME_OVER);
      if (this.audio) this.audio.playCue("gameOver");
    }

    /* ---------------- Settings Actions ---------------- */

    toggleMute() {
      if (this.state.settings.muted) this.unlockAudio();
      const muted = this.audio
        ? this.audio.toggleMute()
        : !this.state.settings.muted;
      this.state.settings.muted = muted;
      this.saveSettings();
      this.syncUI();
      if (!muted && this.audio) {
        this.audio.playCue("tick");
      }
    }

    setMusicVolume(value) {
      this.unlockAudio();
      const vol = Math.max(0, Math.min(1, Number(value)));
      if (Number.isNaN(vol)) return;
      this.state.settings.musicVolume = vol;
      if (this.audio && typeof this.audio.setMusicVolume === "function") {
        this.audio.setMusicVolume(vol);
      }
      this.saveSettings();
      this.syncUI();
    }

    setSfxVolume(value) {
      this.unlockAudio();
      const vol = Math.max(0, Math.min(1, Number(value)));
      if (Number.isNaN(vol)) return;
      this.state.settings.sfxVolume = vol;
      if (this.audio && typeof this.audio.setSfxVolume === "function") {
        this.audio.setSfxVolume(vol);
      }
      this.saveSettings();
      this.syncUI();
    }

    setVolume(value) {
      return this.setSfxVolume(value);
    }

    toggleReducedMotion() {
      this.state.settings.reducedMotion = !this.state.settings.reducedMotion;
      this.saveSettings();
      this.syncUI();
      if (this.audio) this.audio.playCue("tick");
    }

    toggleDebug() {
      this.state.debug.enabled = !this.state.debug.enabled;
      this.syncUI();
    }

    unlockAudio() {
      if (this.audio) this.audio.unlock();
    }

    syncUI() {
      if (this.ui) {
        this.ui.sync(this.state, this.currentLevel);
      }
    }

    /* ---------------- Responsive Canvas ---------------- */

    setupResizeHandling() {
      this._bound.onResize = () => this.resize();
      global.addEventListener("resize", this._bound.onResize);

      if (typeof ResizeObserver === "function" && this.canvas.parentElement) {
        this.resizeObserver = new ResizeObserver(() => this.resize());
        this.resizeObserver.observe(this.canvas.parentElement);
      }
    }

    resize() {
      const parent = this.canvas.parentElement;
      const cssWidth = parent ? parent.clientWidth : global.innerWidth;
      const cssHeight = parent ? parent.clientHeight : global.innerHeight;
      const dpr = Math.min(global.devicePixelRatio || 1, 2);

      const width = Math.max(1, Math.floor(cssWidth));
      const height = Math.max(1, Math.floor(cssHeight));
      const backingWidth = Math.floor(width * dpr);
      const backingHeight = Math.floor(height * dpr);
      const vp = this.state.viewport;

      if (this.canvas.width === backingWidth
        && this.canvas.height === backingHeight
        && this.canvas.style.width === `${width}px`
        && this.canvas.style.height === `${height}px`
        && vp.width === width
        && vp.height === height
        && vp.dpr === dpr) {
        this.updatePointerWorld();
        return;
      }

      this.canvas.width = backingWidth;
      this.canvas.height = backingHeight;
      this.canvas.style.width = `${width}px`;
      this.canvas.style.height = `${height}px`;

      this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      vp.width = width;
      vp.height = height;
      vp.dpr = dpr;
      vp.centerX = width * 0.5;
      vp.centerY = height * 0.5;
      vp.scale = Math.max(0.32, Math.min(width, height) / VIRTUAL_SPAN);

      this.updatePointerWorld();
    }

    screenToWorld(sx, sy) {
      const vp = this.state.viewport;
      return {
        x: (sx - vp.centerX) / vp.scale,
        y: (sy - vp.centerY) / vp.scale
      };
    }

    updatePointerWorld() {
      const ptr = this.state.input.pointer;
      const world = this.screenToWorld(ptr.screenX, ptr.screenY);
      ptr.worldX = world.x;
      ptr.worldY = world.y;
    }

    /* ---------------- Conflict-Free Keyboard & Mouse Input ---------------- */

    setupInputListeners() {
      this._bound.onKeyDown = (e) => {
        // Never hijack typing or keyboard adjustment of form controls (e.g., volume slider)
        if (isEditableTarget(e.target)) return;

        const hasModifier = e.ctrlKey || e.metaKey || e.altKey;
        const playing = this.isInputActive();

        if (this._pendingConfirmation) {
          if (!hasModifier && e.code === "Escape") {
            e.preventDefault();
            this.cancelPendingAction();
          }
          return;
        }

        // Prevent arrow/space scrolling during active gameplay
        if (playing && PREVENT_SCROLL_KEYS.has(e.code)) {
          e.preventDefault();
        }

        // Allow native Enter/Space button activation without triggering gameplay actions
        const focusedButton = isInteractiveButton(e.target);

        if (!hasModifier && !e.repeat) {
          if (e.code === "Escape") {
            e.preventDefault();
            if (this.state.screen !== "none" || this.state.gameState === GameState.LEVEL_SELECT) {
              this.back();
            } else {
              this.togglePause();
            }
            return;
          }
          if (e.code === "KeyP" && (this.state.gameState === GameState.PLAYING || this.state.gameState === GameState.PAUSED) && this.state.screen === "none") {
            this.togglePause();
            return;
          }
          if (e.code === "KeyM") {
            this.toggleMute();
            return;
          }
          if (e.code === "Backquote") {
            this.toggleDebug();
            return;
          }
          if (e.code === "BracketLeft" && this.state.screen === "none" && (this.state.gameState === GameState.PLAYING || this.state.gameState === GameState.MENU)) {
            this.cycleLevel(-1);
            return;
          }
          if (e.code === "BracketRight" && this.state.screen === "none" && (this.state.gameState === GameState.PLAYING || this.state.gameState === GameState.MENU)) {
            this.cycleLevel(1);
            return;
          }
          if (e.code === "Tab" && playing) {
            e.preventDefault();
            this.cycleWheelSelection(e.shiftKey ? -1 : 1);
            return;
          }
          if (e.code === "KeyQ" && playing) {
            this.rotateActiveWheel(-1);
            return;
          }
          if (e.code === "KeyE" && playing) {
            this.rotateActiveWheel(1);
            return;
          }
          if ((e.code === "KeyA" || e.code === "ArrowLeft") && playing) {
            this.rotateActiveWheel(-1);
            return;
          }
          if ((e.code === "KeyD" || e.code === "ArrowRight") && playing) {
            this.rotateActiveWheel(1);
            return;
          }
          if (playing && e.code.startsWith("Digit")) {
            const num = parseInt(e.code.slice(5), 10);
            if (num >= 1 && num <= 9) {
              this.selectWheelByIndex(num - 1, true);
              return;
            }
          }
          if (e.code === "Space" && playing && !focusedButton) {
            this.unlockAudio();
            this.state.input.justPressed.primary = true;
            if (this.audio) this.audio.playCue("tick");
          }
          if (e.code === "Enter" && !focusedButton && this.state.screen === "none") {
            if (this.state.gameState === GameState.MENU) {
              this.openLevelSelect();
              return;
            }
            if (this.state.gameState === GameState.PAUSED) {
              this.resume();
              return;
            }
          }
        }

        // Track movement/rotation keys only during active gameplay and without browser shortcuts
        if (playing && !hasModifier) {
          this.state.input.keys.add(e.code);
          this.recomputeAxes();
        }
      };

      this._bound.onKeyUp = (e) => {
        if (this.state.input.keys.delete(e.code)) {
          this.recomputeAxes();
        }
      };

      this._bound.onBlur = () => {
        this.resetInputState();
      };

      this._bound.onVisibilityChange = () => {
        if (document.hidden) {
          this.resetInputState();
          if (this.state.gameState === GameState.PLAYING) {
            this.pause();
          }
        }
      };

      this._bound.onPointerMove = (e) => {
        const rect = this.canvas.getBoundingClientRect();
        const ptr = this.state.input.pointer;
        ptr.screenX = e.clientX - rect.left;
        ptr.screenY = e.clientY - rect.top;
        ptr.inside = true;
        this.updatePointerWorld();

        if (this.planisphere && typeof this.planisphere.updateWheelHover === "function") {
          const hit = this.planisphere.updateWheelHover(ptr.worldX, ptr.worldY, this.isInputActive());
          const empLocked = hit !== -1
            && typeof this.planisphere.isWheelEmpLocked === "function"
            && this.planisphere.isWheelEmpLocked(hit);
          this.canvas.style.cursor = hit === -1 ? "crosshair" : empLocked ? "not-allowed" : "pointer";
        }
      };

      this._bound.onPointerLeave = () => {
        this.state.input.pointer.inside = false;
        if (this.planisphere && typeof this.planisphere.updateWheelHover === "function") {
          this.planisphere.updateWheelHover(0, 0, false);
        }
        this.canvas.style.cursor = "crosshair";
      };

      this._bound.onPointerDown = (e) => {
        if (!this.isInputActive()) return;

        this.unlockAudio();
        const rect = this.canvas.getBoundingClientRect();
        const ptr = this.state.input.pointer;
        ptr.activeId = e.pointerId;
        ptr.screenX = e.clientX - rect.left;
        ptr.screenY = e.clientY - rect.top;
        ptr.inside = true;
        ptr.down = true;
        this.updatePointerWorld();

        // Star-wheel hit test: click selects a wheel; clicking the selected wheel rotates it +1
        if (this.planisphere && typeof this.planisphere.hitTestWheel === "function") {
          const hitIdx = this.planisphere.hitTestWheel(ptr.worldX, ptr.worldY);
          if (hitIdx !== -1) {
            if (this.planisphere.isWheelEmpLocked(hitIdx)) {
              this.notifyEmpWheelBlocked(this.planisphere.starWheelSockets[hitIdx]);
              return;
            }
            if (e.button === 2) {
              this.selectWheelByIndex(hitIdx, false);
              this.rotateActiveWheel(-1);
              return;
            }
            if (e.button === 0) {
              if (this.planisphere.getSelectedWheelIndex() === hitIdx) {
                this.rotateActiveWheel(1);
              } else {
                this.selectWheelByIndex(hitIdx, true);
              }
              return;
            }
          }
        }

        // Ignore secondary/middle buttons outside star wheels
        if (e.button !== 0) return;

        this.state.input.justPressed.primary = true;
        if (this.audio) this.audio.playCue("tick");
      };

      this._bound.onContextMenu = (e) => {
        if (!this.isInputActive()) return;
        const rect = this.canvas.getBoundingClientRect();
        const world = this.screenToWorld(e.clientX - rect.left, e.clientY - rect.top);
        if (this.planisphere && typeof this.planisphere.hitTestWheel === "function") {
          if (this.planisphere.hitTestWheel(world.x, world.y) !== -1) {
            e.preventDefault();
          }
        }
      };

      this._bound.onPointerUp = (e) => {
        const ptr = this.state.input.pointer;
        if (ptr.activeId === null || ptr.activeId === e.pointerId) {
          ptr.down = false;
          ptr.activeId = null;
        }
      };

      this._bound.onPointerCancel = () => {
        const ptr = this.state.input.pointer;
        ptr.down = false;
        ptr.activeId = null;
      };

      this._bound.onWheel = (e) => {
        if (!this.isInputActive()) return;
        e.preventDefault();
        if (this._wheelScrollCooldown > 0 || Math.abs(e.deltaY) < 4) return;
        this._wheelScrollCooldown = 0.09;
        this.rotateActiveWheel(e.deltaY > 0 ? 1 : -1);
      };

      global.addEventListener("keydown", this._bound.onKeyDown);
      global.addEventListener("keyup", this._bound.onKeyUp);
      global.addEventListener("blur", this._bound.onBlur);
      document.addEventListener("visibilitychange", this._bound.onVisibilityChange);

      this.canvas.addEventListener("pointermove", this._bound.onPointerMove);
      this.canvas.addEventListener("pointerleave", this._bound.onPointerLeave);
      this.canvas.addEventListener("pointerdown", this._bound.onPointerDown);
      this.canvas.addEventListener("contextmenu", this._bound.onContextMenu);
      global.addEventListener("pointerup", this._bound.onPointerUp);
      global.addEventListener("pointercancel", this._bound.onPointerCancel);
      this.canvas.addEventListener("wheel", this._bound.onWheel, { passive: false });
    }

    resetInputState() {
      this.state.input.keys.clear();
      this.state.input.axes.x = 0;
      this.state.input.axes.y = 0;
      this.state.input.axes.rotate = 0;
      this.state.input.justPressed.primary = false;
      this.state.input.wheelDelta = 0;
      this.state.input.pointer.down = false;
      this.state.input.pointer.activeId = null;
    }

    recomputeAxes() {
      const keys = this.state.input.keys;
      let x = 0;
      let y = 0;
      let rotate = 0;

      if (keys.has("KeyW") || keys.has("ArrowUp")) y -= 1;
      if (keys.has("KeyS") || keys.has("ArrowDown")) y += 1;
      if (keys.has("KeyJ")) x -= 1;
      if (keys.has("KeyL")) x += 1;
      if (keys.has("KeyQ")) rotate -= 1;
      if (keys.has("KeyE")) rotate += 1;

      // Normalize diagonal movement vector.
      if (x !== 0 && y !== 0) {
        const inv = 1 / Math.SQRT2;
        x *= inv;
        y *= inv;
      }

      this.state.input.axes.x = x;
      this.state.input.axes.y = y;
      this.state.input.axes.rotate = rotate;
    }

    clearPerFrameInput() {
      this.state.input.justPressed.primary = false;
      this.state.input.wheelDelta = 0;
    }

    /* ---------------- Main Loop (Separate update & render) ---------------- */

    startLoop() {
      if (this.rafId !== null) return;
      this.lastTimestamp = performance.now();

      const tick = (timestamp) => {
        const rawDt = Math.max(0, (timestamp - this.lastTimestamp) / 1000);
        this.lastTimestamp = timestamp;
        const dt = Math.min(MAX_DT, rawDt) * this.state.timeScale;

        this.state.rawDt = rawDt;
        this.state.dt = dt;

        this.fpsAccumulator += rawDt;
        this.fpsFrames += 1;
        if (this.fpsAccumulator >= 0.5) {
          this.state.fps = Math.round(this.fpsFrames / this.fpsAccumulator);
          this.fpsAccumulator = 0;
          this.fpsFrames = 0;
        }

        this.update(dt);
        this.render();
        this.clearPerFrameInput();

        this.rafId = global.requestAnimationFrame(tick);
      };

      this.rafId = global.requestAnimationFrame(tick);
    }

    stopLoop() {
      if (this.rafId !== null) {
        global.cancelAnimationFrame(this.rafId);
        this.rafId = null;
      }
    }

    update(dt) {
      const gs = this.state.gameState;
      const isPaused = gs === GameState.PAUSED
        || (gs === GameState.LEVEL_SELECT && this._levelSelectReturnState === GameState.PAUSED);
      const isPlaying = gs === GameState.PLAYING && this.state.screen === "none";
      const arenaRadius = this.currentLevel ? this.currentLevel.arenaRadius : 360;

      if (!isPaused) {
        this.state.time += dt;
        if (this._wheelScrollCooldown > 0) {
          this._wheelScrollCooldown = Math.max(0, this._wheelScrollCooldown - dt);
        }
        if (this._hazardHitCooldown > 0) {
          this._hazardHitCooldown = Math.max(0, this._hazardHitCooldown - dt);
        }
      }

      if (isPlaying) {
        this.state.elapsed += dt;
        const timerSecond = Math.floor(this.state.elapsed);
        if (timerSecond !== this._lastTimerSecond) {
          this._lastTimerSecond = timerSecond;
          this.syncUI();
        }
        if (this.currentLevel && this.currentLevel.timeLimit
          && this.state.elapsed >= this.currentLevel.timeLimit) {
          this.triggerGameOver("The chamber timer expired. Align both constellations and enter the Apex Portal before time runs out.");
          return;
        }
        this.updateEmpPulse(dt);
      }

      if (this.planisphere && !isPaused) {
        const bgDt = (!isPlaying && this.state.settings.reducedMotion) ? dt * 0.25 : dt;
        this.planisphere.update(bgDt, isPlaying ? this.state.input : null, isPlaying);
        this.syncHopperHazardAudio();
        this.syncPortalState();
      }

      if (isPlaying) {
        if (this.hazards) {
          this.hazards.update(dt, {
            arenaRadius,
            planisphere: this.planisphere,
            player: this.player
          });
        }
        if (this.player) {
          this.player.update(dt, this.state.input, {
            arenaRadius,
            colliders: this.getPlayerCollisionShapes()
          });
        }
        const hazardContact = this.hazards && this.hazards.checkCollision(this.player);
        const blockedByHazard = this.player && this.player.lastCollision
          && this.player.lastCollision.kind === "hazard";
        if ((hazardContact || blockedByHazard) && this._hazardHitCooldown <= 0) {
          this.handleHazardCollision(hazardContact || this.player.lastCollision);
        }
        this.checkPortalEntry();
      }
    }

    render() {
      const ctx = this.ctx;
      const vp = this.state.viewport;
      const t = this.state.time;

      ctx.clearRect(0, 0, vp.width, vp.height);

      // Layer 1: Background architecture & celestial sky
      if (this.planisphere && typeof this.planisphere.renderBackground === "function") {
        this.planisphere.renderBackground(ctx, t, vp);
      } else if (this.planisphere) {
        this.planisphere.render(ctx, t, vp);
      }

      // Layer 2: Interactive puzzle scene, hazards & player
      if (this.planisphere && typeof this.planisphere.renderInteractive === "function") {
        this.planisphere.renderInteractive(ctx, t, vp);
      }

      if (this.hazards) {
        this.hazards.render(ctx, vp);
      }

      if (this.player) {
        this.player.render(ctx, vp, this.isInputActive() ? this.state.input : null);
      }

      // Layer 3: Atmospheric lighting, shafts & grain particles
      if (this.planisphere && typeof this.planisphere.renderEffects === "function") {
        this.planisphere.renderEffects(ctx, t, vp, this.state.settings.reducedMotion);
      }

      // Layer 4: Foreground framing spandrels
      if (this.planisphere && typeof this.planisphere.renderForeground === "function") {
        this.planisphere.renderForeground(ctx, t, vp);
      }

      if (this.state.debug.enabled) {
        this.renderDiagnostics(ctx);
      }
    }

    renderDiagnostics(ctx) {
      const vp = this.state.viewport;
      const ptr = this.state.input.pointer;
      const ax = this.state.input.axes;
      const ringDeg = this.planisphere
        ? (((this.planisphere.getRotation() * 180) / Math.PI) % 360).toFixed(1)
        : "0.0";
      const p = this.player ? this.player.getSnapshot() : { x: 0, y: 0 };
      const stageLabel = this.currentLevel
        ? `${this.currentLevel.code} · ${this.currentLevel.name}`
        : String(this.state.levelIndex + 1);

      const wheelSummary = this.state.wheels.length > 0
        ? (() => {
          const w = this.state.wheels[this.state.selectedWheelIndex] || this.state.wheels[0];
          const alignedCount = this.state.wheels.filter((x) => x.aligned).length;
          return `${w.id} [${w.index}/${w.positions} ${w.symbol}] ${alignedCount}/${this.state.wheels.length} aligned`;
        })()
        : "none";

      const lines = [
        `G1687 · ${this.state.meta.version}`,
        `State: ${this.state.gameState} (${this.state.screen})`,
        `FPS: ${this.state.fps} · dt: ${(this.state.dt * 1000).toFixed(1)} ms`,
        `Stage: ${stageLabel}`,
        `Wheel: ${wheelSummary}`,
        `Viewport: ${vp.width}x${vp.height} @${vp.dpr.toFixed(1)}x (scale ${vp.scale.toFixed(2)})`,
        `Player: (${p.x.toFixed(0)}, ${p.y.toFixed(0)})`,
        `Axes: (${ax.x.toFixed(2)}, ${ax.y.toFixed(2)}, rot ${ax.rotate})`,
        `Pointer: (${ptr.worldX.toFixed(0)}, ${ptr.worldY.toFixed(0)}) ${ptr.inside ? "in" : "out"}`
      ];

      ctx.save();
      ctx.font = '12px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace';
      const pad = 10;
      const lineH = 17;
      const boxW = 328;
      const boxH = pad * 2 + lines.length * lineH;
      const x = 16;
      const y = vp.height - boxH - 54;

      ctx.fillStyle = "rgba(9, 14, 26, 0.84)";
      ctx.strokeStyle = "rgba(91, 192, 190, 0.42)";
      ctx.lineWidth = 1;
      ctx.fillRect(x, y, boxW, boxH);
      ctx.strokeRect(x, y, boxW, boxH);

      ctx.fillStyle = "#f3ebd8";
      ctx.textBaseline = "top";
      lines.forEach((line, idx) => {
        ctx.fillText(line, x + pad, y + pad + idx * lineH);
      });
      ctx.restore();
    }

    destroy() {
      this.stopLoop();
      if (this.resizeObserver) {
        this.resizeObserver.disconnect();
        this.resizeObserver = null;
      }
      global.removeEventListener("resize", this._bound.onResize);
      global.removeEventListener("keydown", this._bound.onKeyDown);
      global.removeEventListener("keyup", this._bound.onKeyUp);
      global.removeEventListener("blur", this._bound.onBlur);
      document.removeEventListener("visibilitychange", this._bound.onVisibilityChange);
      if (this.canvas) {
        this.canvas.removeEventListener("pointermove", this._bound.onPointerMove);
        this.canvas.removeEventListener("pointerleave", this._bound.onPointerLeave);
        this.canvas.removeEventListener("pointerdown", this._bound.onPointerDown);
        this.canvas.removeEventListener("contextmenu", this._bound.onContextMenu);
        this.canvas.removeEventListener("wheel", this._bound.onWheel);
      }
      global.removeEventListener("pointerup", this._bound.onPointerUp);
      global.removeEventListener("pointercancel", this._bound.onPointerCancel);
    }
  }

  GP.GameState = GameState;
  GP.Game = GranaryPlanisphereGame;
})(window);
