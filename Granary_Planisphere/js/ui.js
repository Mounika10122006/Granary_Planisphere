(function (global) {
  "use strict";

  const GP = (global.GranaryPlanisphere = global.GranaryPlanisphere || {});

  const STATE_LABELS = {
    MENU: "Menu",
    LEVEL_SELECT: "Select",
    PLAYING: "Active",
    PAUSED: "Paused",
    LEVEL_COMPLETE: "Cleared",
    GAME_OVER: "Game Over"
  };

  /**
   * UI controller & multi-screen router.
   * Mirrors the central engine's 6 canonical states (MENU, LEVEL_SELECT,
   * PLAYING, PAUSED, LEVEL_COMPLETE, GAME_OVER) and modal sub-overlays
   * (howToPlay, settings, credits) into the DOM with smooth CSS transitions.
   */
  const UIModule = {
    els: {},
    handlers: {},
    totalLevels: 0,
    confirmationReturnFocus: null,
    lastCache: {
      gameState: null,
      screen: null,
      stage: null,
      stageName: null,
      objective: null,
      timer: null,
      timerMode: null,
      completionPercent: null,
      constellations: null,
      selectedWheel: null,
      hazard: null,
      hasNextLevel: null,
      score: null,
      lives: null,
      constellation: null,
      portalUnlocked: null,
      portalActivating: null,
      emp: null,
      muted: null,
      musicVolume: null,
      sfxVolume: null,
      reducedMotion: null,
      debugEnabled: null,
      version: null
    },

    init(handlers = {}, levels = [], progress = {}) {
      this.handlers = handlers;
      this.totalLevels = levels.length;
      this.els = {
        app: document.getElementById("app"),
        level: document.getElementById("hudLevel"),
        stage: document.getElementById("hudStage"),
        stageName: document.getElementById("hudStageName"),
        objectivePanel: document.getElementById("objectivePanel"),
        objectiveHeading: document.getElementById("objectiveHeading"),
        objective: document.getElementById("objectiveText"),
        timerLabel: document.getElementById("hudTimerLabel"),
        timer: document.getElementById("hudTimer"),
        completionPercent: document.getElementById("hudCompletionPercent"),
        puzzleProgress: document.getElementById("hudPuzzleProgress"),
        puzzleProgressFill: document.getElementById("hudPuzzleProgressFill"),
        btnStagePrev: document.getElementById("btnStagePrev"),
        btnStageNext: document.getElementById("btnStageNext"),
        btnHudMenu: document.getElementById("btnHudMenu"),
        score: document.getElementById("hudScore"),
        lives: document.getElementById("hudLives"),
        constellation: document.getElementById("hudConstellation"),
        constellations: document.getElementById("hudConstellations"),
        selectedWheel: document.getElementById("hudSelectedWheel"),
        hazard: document.getElementById("hudHazard"),
        portal: document.getElementById("hudPortal"),
        emp: document.getElementById("hudEmp"),
        phase: document.getElementById("hudPhase"),
        btnAudio: document.getElementById("btnAudio"),
        btnPause: document.getElementById("btnPause"),

        // Overlays
        overlayMenu: document.getElementById("overlayMenu"),
        overlayLevels: document.getElementById("overlayLevels"),
        overlayHowTo: document.getElementById("overlayHowTo"),
        overlaySettings: document.getElementById("overlaySettings"),
        overlayCredits: document.getElementById("overlayCredits"),
        overlayPaused: document.getElementById("overlayPaused"),
        overlayLevelComplete: document.getElementById("overlayLevelComplete"),
        overlayEnd: document.getElementById("overlayEnd"),
        overlayConfirmation: document.getElementById("overlayConfirmation"),
        confirmationEyebrow: document.getElementById("confirmationEyebrow"),
        confirmationHeading: document.getElementById("confirmationHeading"),
        confirmationSummary: document.getElementById("confirmationSummary"),
        btnConfirmAction: document.getElementById("btnConfirmAction"),
        btnCancelAction: document.getElementById("btnCancelAction"),

        // Main Menu buttons
        btnMenuPlay: document.getElementById("btnMenuPlay"),
        btnMenuContinue: document.getElementById("btnMenuContinue"),
        btnMenuLevels: document.getElementById("btnMenuLevels"),
        btnMenuHowTo: document.getElementById("btnMenuHowTo"),
        btnMenuSettings: document.getElementById("btnMenuSettings"),
        btnMenuAudio: document.getElementById("btnMenuAudio"),
        menuAudioLabel: document.getElementById("menuAudioLabel"),
        btnMenuCredits: document.getElementById("btnMenuCredits"),

        // Submenu containers & back buttons
        levelCards: document.getElementById("levelCards"),
        btnLevelsBack: document.getElementById("btnLevelsBack"),
        btnHowToBack: document.getElementById("btnHowToBack"),
        btnSettingsBack: document.getElementById("btnSettingsBack"),
        btnCreditsBack: document.getElementById("btnCreditsBack"),

        // Settings controls
        btnSettingAudio: document.getElementById("btnSettingAudio"),
        rangeMusicVolume: document.getElementById("rangeMusicVolume"),
        labelMusicVolume: document.getElementById("labelMusicVolume"),
        rangeSfxVolume: document.getElementById("rangeSfxVolume"),
        labelSfxVolume: document.getElementById("labelSfxVolume"),
        btnSettingMotion: document.getElementById("btnSettingMotion"),
        btnSettingDebug: document.getElementById("btnSettingDebug"),

        // Credits
        creditsVersion: document.getElementById("creditsVersion"),

        // Paused overlay
        btnResume: document.getElementById("btnResume"),
        btnReset: document.getElementById("btnReset"),
        btnPauseLevels: document.getElementById("btnPauseLevels"),
        btnPauseMenu: document.getElementById("btnPauseMenu"),

        // Level Complete overlay
        completeEyebrow: document.getElementById("completeEyebrow"),
        completeHeading: document.getElementById("completeHeading"),
        completeSummary: document.getElementById("completeSummary"),
        btnCompleteNext: document.getElementById("btnCompleteNext"),
        btnCompleteReplay: document.getElementById("btnCompleteReplay"),
        btnCompleteLevels: document.getElementById("btnCompleteLevels"),
        btnCompleteMenu: document.getElementById("btnCompleteMenu"),

        // Game Over overlay
        endEyebrow: document.getElementById("endEyebrow"),
        endHeading: document.getElementById("endHeading"),
        endSummary: document.getElementById("endSummary"),
        btnRestart: document.getElementById("btnRestart"),
        btnEndLevels: document.getElementById("btnEndLevels"),
        btnEndMenu: document.getElementById("btnEndMenu")
      };

      this.renderLevelCards(levels, progress);
      this.bindEvents();
      return this;
    },

    renderLevelCards(levels, progress = {}) {
      if (!this.els.levelCards) return;
      this.els.levelCards.innerHTML = "";
      const completedIds = new Set(Array.isArray(progress.completedLevelIds) ? progress.completedLevelIds : []);
      const unlockedLevelIndex = Number.isInteger(progress.unlockedLevelIndex)
        ? Math.max(0, Math.min(levels.length - 1, progress.unlockedLevelIndex))
        : 0;

      levels.forEach((level, index) => {
        const card = document.createElement("button");
        card.type = "button";
        const unlocked = index <= unlockedLevelIndex;
        const completed = completedIds.has(level.id);
        const status = completed ? "Completed" : unlocked ? "Unlocked" : "Locked";
        card.className = `level-card${unlocked ? "" : " is-locked"}${completed ? " is-completed" : ""}`;
        card.disabled = !unlocked;
        card.setAttribute("role", "listitem");
        card.dataset.levelIndex = String(index);
        card.setAttribute(
          "aria-label",
          `Stage ${level.code || String(index + 1).padStart(2, "0")}: ${level.name || "Untitled Terrace"}. ${status}${unlocked ? "" : ". Complete the previous level to unlock."}`
        );

        const chamberCount = Array.isArray(level.chambers) ? level.chambers.length : 0;
        const portalCount = Array.isArray(level.portals) ? level.portals.length : 0;
        const wheelCount = Array.isArray(level.starWheelSockets) ? level.starWheelSockets.length : 0;
        const difficultyStat = level.difficulty
          ? `<span class="level-stat">${level.difficulty}</span>`
          : "";

        card.innerHTML = `
          <div class="level-card-top">
            <span class="level-badge">Stage ${level.code || String(index + 1).padStart(2, "0")}</span>
            <span class="level-elev">${level.subtitle || "Observatory"}</span>
          </div>
          <span class="level-card-status">${status}</span>
          <h3 class="level-name">${level.name || "Untitled Terrace"}</h3>
          <p class="level-desc">${level.description || ""}</p>
          <div class="level-stats">
            ${difficultyStat}
            <span class="level-stat">${chamberCount} Silos</span>
            <span class="level-stat">${portalCount} Portals</span>
            <span class="level-stat">${wheelCount} Star Wheels</span>
          </div>
        `;

        card.addEventListener("click", () => {
          if (typeof this.handlers.onSelectLevel === "function") {
            this.handlers.onSelectLevel(index);
          }
        });

        this.els.levelCards.appendChild(card);
      });
    },

    bindEvents() {
      const bindClick = (el, handlerName, arg) => {
        if (!el) return;
        el.addEventListener("click", () => {
          const fn = this.handlers[handlerName];
          if (typeof fn === "function") fn(arg);
        });
      };

      // Main menu: Play opens Level Select per design
      bindClick(this.els.btnMenuPlay, "onOpenLevelSelect");
      bindClick(this.els.btnMenuContinue, "onContinue");
      bindClick(this.els.btnMenuLevels, "onOpenLevelSelect");
      bindClick(this.els.btnMenuHowTo, "onOpenScreen", "howToPlay");
      bindClick(this.els.btnMenuSettings, "onOpenScreen", "settings");
      bindClick(this.els.btnMenuCredits, "onOpenScreen", "credits");
      bindClick(this.els.btnMenuAudio, "onToggleMute");

      // Back buttons from Level Select and sub-overlays
      bindClick(this.els.btnLevelsBack, "onBack");
      bindClick(this.els.btnHowToBack, "onBack");
      bindClick(this.els.btnSettingsBack, "onBack");
      bindClick(this.els.btnCreditsBack, "onBack");

      // Settings controls
      bindClick(this.els.btnSettingAudio, "onToggleMute");
      bindClick(this.els.btnSettingMotion, "onToggleReducedMotion");
      bindClick(this.els.btnSettingDebug, "onToggleDebug");

      const bindVolume = (el, handlerName) => {
        if (!el) return;
        el.addEventListener("input", (e) => {
          const pct = Math.max(0, Math.min(100, Number(e.target.value) || 0));
          if (typeof this.handlers[handlerName] === "function") {
            this.handlers[handlerName](pct / 100);
          }
        });
      };
      bindVolume(this.els.rangeMusicVolume, "onMusicVolumeChange");
      bindVolume(this.els.rangeSfxVolume, "onSfxVolumeChange");

      // HUD controls
      bindClick(this.els.btnHudMenu, "onReturnMenu");
      bindClick(this.els.btnPause, "onTogglePause");
      bindClick(this.els.btnAudio, "onToggleMute");
      bindClick(this.els.btnStagePrev, "onPrevStage");
      bindClick(this.els.btnStageNext, "onNextStage");

      // Paused overlay
      bindClick(this.els.btnResume, "onResume");
      bindClick(this.els.btnReset, "onReset");
      bindClick(this.els.btnPauseLevels, "onOpenLevelSelect");
      bindClick(this.els.btnPauseMenu, "onReturnMenu");

      // Level Complete overlay
      bindClick(this.els.btnCompleteNext, "onNextLevel");
      bindClick(this.els.btnCompleteReplay, "onReset");
      bindClick(this.els.btnCompleteLevels, "onOpenLevelSelect");
      bindClick(this.els.btnCompleteMenu, "onReturnMenu");

      // Game Over overlay
      bindClick(this.els.btnRestart, "onReset");
      bindClick(this.els.btnEndLevels, "onOpenLevelSelect");
      bindClick(this.els.btnEndMenu, "onReturnMenu");

      // Session action confirmation
      bindClick(this.els.btnConfirmAction, "onConfirmAction");
      bindClick(this.els.btnCancelAction, "onCancelAction");
    },

    sync(state, level) {
      if (!state) return;

      const gameState = state.gameState || "MENU";
      const screen = state.screen || "none";
      const phaseAttr = gameState.toLowerCase();
      const stageCode = (level && level.code) || String((state.levelIndex || 0) + 1).padStart(2, "0");
      const stageName = (level && level.name) || "";
      const progress = state.progress || {};
      const unlockedLevelIndex = Number.isInteger(progress.unlockedLevelIndex)
        ? Math.max(0, Math.min(this.totalLevels - 1, progress.unlockedLevelIndex))
        : 0;
      const currentLevelIndex = state.levelIndex || 0;
      const hasNextLevel = currentLevelIndex < unlockedLevelIndex;
      const scoreText = String(Math.floor(state.score || 0));
      const livesText = String(Math.max(0, state.lives || 0));
      const constellation = state.constellation || {};
      const constellationText = `${constellation.matchedCount || 0}/${constellation.totalCount || 0}`;
      const patternProgress = Array.isArray(constellation.patterns)
        ? constellation.patterns.map((pattern) => `${pattern.label} ${pattern.matchedCount}/${pattern.totalCount}`)
        : [];
      const constellationCacheKey = `${constellationText}:${patternProgress.join("|")}`;
      const multiTarget = patternProgress.length > 1;
      const completionPercent = constellation.totalCount
        ? Math.max(0, Math.min(100, Math.round((constellation.matchedCount / constellation.totalCount) * 100)))
        : 0;
      const completionPercentText = `${completionPercent}%`;
      const completedConstellations = Array.isArray(constellation.patterns)
        ? constellation.patterns.filter((pattern) => pattern.complete).length
        : constellation.complete ? 1 : 0;
      const totalConstellations = Array.isArray(constellation.patterns) ? constellation.patterns.length : 0;
      const constellationsText = `${completedConstellations}/${totalConstellations}`;
      const selectedWheel = Array.isArray(state.wheels) ? state.wheels[state.selectedWheelIndex] : null;
      const selectedWheelText = selectedWheel ? selectedWheel.label : "None";
      const hazards = state.hazards || { state: "clear", label: "Clear", warningCount: 0, dangerCount: 0 };
      const hazardText = hazards.label || "Clear";
      const hazardAriaLabel = hazards.state === "danger" && hazards.warningCount > 0
        ? `${hazards.dangerCount} clogged auger hopper${hazards.dangerCount === 1 ? "" : "s"} active; ${hazards.warningCount} warning`
        : hazards.state === "danger"
          ? `${hazards.dangerCount} clogged auger hopper${hazards.dangerCount === 1 ? "" : "s"} active`
          : hazards.state === "warning"
            ? `${hazards.warningCount} clogged auger hopper${hazards.warningCount === 1 ? "" : "s"} warning`
          : hazards.state === "dormant" ? "Hopper hazards dormant" : "No hopper warning";
      const portalUnlocked = Boolean(state.portalUnlocked);
      const portalActivating = Boolean(state.portalActivating);
      const emp = state.emp || { enabled: false, state: "disabled", remaining: 0 };
      const empSeconds = Math.max(0, Math.ceil(emp.remaining || 0));
      const empText = !emp.enabled
        ? "Disabled"
        : emp.state === "warning" ? `Warn ${empSeconds}s`
          : emp.state === "active" ? `Locked ${empSeconds}s`
            : `Warn in ${empSeconds}s`;
      const empCacheKey = `${empText}:${emp.targetWheelId || ""}`;
      const empTargetText = emp.targetWheelLabel
        ? `${emp.targetWheelLabel} wheel`
        : "most recently used wheel";
      const empAriaLabel = !emp.enabled
        ? "EMP disabled"
        : emp.state === "warning" ? `EMP warning; ${empTargetText} will lock in ${empSeconds} seconds`
          : emp.state === "active" ? `EMP pulse; ${empTargetText} locked for ${empSeconds} seconds`
            : `EMP warning in ${empSeconds} seconds`;
      const tutorial = state.tutorial || {};
      const tutorialEnabled = Boolean(tutorial.enabled);
      const objectivesEnabled = gameState === "PLAYING" && screen === "none" && Boolean(level);
      const objectiveHeading = `${stageName || "Level"} · Objective`;
      const tutorialObjective = tutorialEnabled
        ? portalUnlocked ? "Portal open! Guide the astrolabe into the glowing doorway with W/S or J/L."
          : constellation.complete ? "Harvest Crown aligned! Watch the constellation reveal; the sky portal opens shortly."
            : tutorial.rotatedWheel ? `Align all three wheels to their glowing symbols. Progress: ${constellation.matchedCount || 0}/${constellation.totalCount || 0}.`
              : tutorial.selectedWheel ? "Rotate the selected wheel one position with A/D, the arrow keys, or Q/E."
                : "Select a wheel by clicking it or pressing Tab. North starts selected; A/D or the arrow keys rotate it."
        : multiTarget ? portalUnlocked ? "Both constellations are revealed. Reach the Apex Portal with W/S or J/L."
          : constellation.complete ? "Both targets are aligned. Watch their reveals; the portal opens when both are ready."
            : `Align both split-lane targets: ${patternProgress.join(" · ")}. Avoid active hoppers; EMP locks the last wheel you used.`
          : portalUnlocked ? "The constellation is revealed. Reach the glowing sky portal."
            : constellation.complete ? "The constellation is aligned. Wait for its reveal, then enter the portal."
              : `Align the star wheels with their constellation symbols: ${constellation.matchedCount || 0}/${constellation.totalCount || 0} aligned.`;
      const elapsedSeconds = Math.floor(Math.max(0, state.elapsed || 0));
      const hasTimeLimit = Boolean(level && typeof level.timeLimit === "number" && level.timeLimit > 0);
      const timerSeconds = hasTimeLimit
        ? Math.max(0, Math.ceil(level.timeLimit - (state.elapsed || 0)))
        : elapsedSeconds;
      const timerText = `${String(Math.floor(timerSeconds / 60)).padStart(2, "0")}:${String(timerSeconds % 60).padStart(2, "0")}`;
      const timerMode = hasTimeLimit ? "Remaining" : "Elapsed";
      const timerAriaLabel = hasTimeLimit
        ? `Time remaining ${Math.floor(timerSeconds / 60)} minutes ${timerSeconds % 60} seconds`
        : `Elapsed time ${Math.floor(timerSeconds / 60)} minutes ${timerSeconds % 60} seconds`;
      const muted = Boolean(state.settings && state.settings.muted);
      const musicVolumePct = Math.round(((state.settings && typeof state.settings.musicVolume === "number") ? state.settings.musicVolume : 0.18) * 100);
      const sfxVolumePct = Math.round(((state.settings && typeof state.settings.sfxVolume === "number") ? state.settings.sfxVolume : 0.25) * 100);
      const reducedMotion = Boolean(state.settings && state.settings.reducedMotion);
      const debugEnabled = Boolean(state.debug && state.debug.enabled);
      const version = (state.meta && state.meta.version) || "";

      if (this.lastCache.gameState !== gameState || this.lastCache.screen !== screen) {
        this.lastCache.gameState = gameState;
        this.lastCache.screen = screen;

        if (this.els.app) {
          this.els.app.dataset.phase = phaseAttr;
          this.els.app.dataset.screen = screen;
        }
        if (this.els.phase) {
          this.els.phase.textContent = STATE_LABELS[gameState] || gameState;
        }

        const hasSubOverlay = screen !== "none";
        this.setActive(this.els.overlayMenu, !hasSubOverlay && gameState === "MENU");
        this.setActive(this.els.overlayLevels, !hasSubOverlay && gameState === "LEVEL_SELECT");
        this.setActive(this.els.overlayPaused, !hasSubOverlay && gameState === "PAUSED");
        this.setActive(this.els.overlayLevelComplete, !hasSubOverlay && gameState === "LEVEL_COMPLETE");
        this.setActive(this.els.overlayEnd, !hasSubOverlay && gameState === "GAME_OVER");

        this.setActive(this.els.overlayHowTo, screen === "howToPlay");
        this.setActive(this.els.overlaySettings, screen === "settings");
        this.setActive(this.els.overlayCredits, screen === "credits");

        if (this.els.btnPause) {
          this.els.btnPause.textContent = gameState === "PAUSED" ? "Resume" : "Pause";
          this.els.btnPause.disabled = gameState !== "PLAYING" && gameState !== "PAUSED";
        }
      }

      if (this.els.app) {
        this.els.app.dataset.objectives = String(objectivesEnabled);
      }
      if (this.els.objectivePanel) {
        this.els.objectivePanel.setAttribute("aria-hidden", String(!objectivesEnabled));
      }
      if (this.els.objectiveHeading && this.els.objectiveHeading.textContent !== objectiveHeading) {
        this.els.objectiveHeading.textContent = objectiveHeading;
      }
      if (this.lastCache.objective !== tutorialObjective) {
        this.lastCache.objective = tutorialObjective;
        if (this.els.objective) this.els.objective.textContent = tutorialObjective;
      }
      if (this.lastCache.timerMode !== timerMode) {
        this.lastCache.timerMode = timerMode;
        if (this.els.timerLabel) this.els.timerLabel.textContent = timerMode;
        if (this.els.timer && this.els.timer.parentElement) {
          const timeLabel = timerMode === "Remaining" ? "Remaining time" : "Elapsed time";
          this.els.timer.parentElement.setAttribute("aria-label", timeLabel);
          this.els.timer.parentElement.setAttribute("title", timeLabel);
        }
      }
      if (this.lastCache.timer !== timerText) {
        this.lastCache.timer = timerText;
        if (this.els.timer) {
          this.els.timer.textContent = timerText;
          this.els.timer.setAttribute("aria-label", timerAriaLabel);
        }
      }
      if (this.lastCache.completionPercent !== completionPercentText) {
        this.lastCache.completionPercent = completionPercentText;
        if (this.els.completionPercent) this.els.completionPercent.textContent = completionPercentText;
      }
      if (this.els.puzzleProgress) {
        this.els.puzzleProgress.setAttribute("aria-valuenow", String(completionPercent));
      }
      if (this.els.puzzleProgressFill) {
        this.els.puzzleProgressFill.style.width = `${completionPercent}%`;
      }
      if (this.els.level) {
        this.els.level.setAttribute("aria-label", `Level ${stageCode}: ${stageName}`);
      }

      if (this.lastCache.hasNextLevel !== hasNextLevel) {
        this.lastCache.hasNextLevel = hasNextLevel;
        if (this.els.btnCompleteNext) {
          this.els.btnCompleteNext.textContent = hasNextLevel ? "Next Level" : "Play Again";
        }
      }
      if (this.els.btnStagePrev) this.els.btnStagePrev.disabled = currentLevelIndex <= 0;
      if (this.els.btnStageNext) this.els.btnStageNext.disabled = currentLevelIndex >= unlockedLevelIndex;

      if (this.lastCache.stage !== stageCode) {
        this.lastCache.stage = stageCode;
        if (this.els.stage) this.els.stage.textContent = stageCode;
      }

      if (this.lastCache.stageName !== stageName) {
        this.lastCache.stageName = stageName;
        if (this.els.stageName) this.els.stageName.textContent = stageName;
      }

      if (this.lastCache.score !== scoreText) {
        this.lastCache.score = scoreText;
        if (this.els.score) this.els.score.textContent = scoreText;
      }

      if (this.lastCache.lives !== livesText) {
        this.lastCache.lives = livesText;
        if (this.els.lives) {
          this.els.lives.textContent = livesText;
          this.els.lives.setAttribute("aria-label", `Lives remaining: ${livesText}`);
        }
      }

      if (this.lastCache.constellation !== constellationCacheKey) {
        this.lastCache.constellation = constellationCacheKey;
        if (this.els.constellation) {
          this.els.constellation.textContent = constellationText;
          const progressLabel = multiTarget
            ? `Twin target progress: ${patternProgress.join("; ")}. ${constellationText} total wheels aligned`
            : `Constellation progress: ${constellationText} wheels aligned`;
          this.els.constellation.setAttribute("aria-label", progressLabel);
          this.els.constellation.parentElement.classList.toggle("is-aligned", Boolean(constellation.complete));
        }
      } else if (this.els.constellation) {
        this.els.constellation.parentElement.classList.toggle("is-aligned", Boolean(constellation.complete));
      }
      if (this.lastCache.constellations !== constellationsText) {
        this.lastCache.constellations = constellationsText;
        if (this.els.constellations) {
          this.els.constellations.textContent = constellationsText;
          this.els.constellations.setAttribute(
            "aria-label",
            `${completedConstellations} of ${totalConstellations} constellations completed`
          );
        }
      }
      if (this.lastCache.selectedWheel !== selectedWheelText) {
        this.lastCache.selectedWheel = selectedWheelText;
        if (this.els.selectedWheel) this.els.selectedWheel.textContent = selectedWheelText;
      }
      if (this.lastCache.hazard !== `${hazards.state}:${hazardText}`) {
        this.lastCache.hazard = `${hazards.state}:${hazardText}`;
        if (this.els.hazard) {
          this.els.hazard.textContent = hazardText;
          this.els.hazard.setAttribute("aria-label", hazardAriaLabel);
          const chip = this.els.hazard.parentElement;
          chip.classList.toggle("is-clear", hazards.state === "clear");
          chip.classList.toggle("is-dormant", hazards.state === "dormant");
          chip.classList.toggle("is-warning", hazards.state === "warning");
          chip.classList.toggle("is-danger", hazards.state === "danger");
        }
      }

      if (this.lastCache.portalUnlocked !== portalUnlocked) {
        this.lastCache.portalUnlocked = portalUnlocked;
      }
      if (this.lastCache.portalActivating !== portalActivating) {
        this.lastCache.portalActivating = portalActivating;
      }
      if (this.els.portal) {
        const portalLabel = portalUnlocked ? "Open" : portalActivating ? "Opening" : "Locked";
        this.els.portal.textContent = portalLabel;
        this.els.portal.setAttribute("aria-label", `Sky portal ${portalLabel.toLowerCase()}`);
        this.els.portal.parentElement.classList.toggle("is-open", portalUnlocked);
        this.els.portal.parentElement.classList.toggle("is-opening", portalActivating);
      }

      if (this.lastCache.emp !== empCacheKey) {
        this.lastCache.emp = empCacheKey;
        if (this.els.emp) {
          this.els.emp.textContent = empText;
          this.els.emp.setAttribute("aria-label", empAriaLabel);
        }
      }
      if (this.els.emp && this.els.emp.parentElement) {
        this.els.emp.parentElement.classList.toggle("is-warning", emp.state === "warning");
        this.els.emp.parentElement.classList.toggle("is-active", emp.state === "active");
      }

      if (this.lastCache.muted !== muted) {
        this.lastCache.muted = muted;
        if (this.els.btnAudio) {
          this.els.btnAudio.setAttribute("aria-pressed", String(muted));
          this.els.btnAudio.setAttribute("aria-label", muted ? "Unmute audio" : "Mute audio");
          this.els.btnAudio.textContent = muted ? "Audio Off" : "Audio On";
        }
        if (this.els.btnMenuAudio) {
          this.els.btnMenuAudio.setAttribute("aria-pressed", String(muted));
          this.els.btnMenuAudio.setAttribute("aria-label", muted ? "Unmute audio" : "Mute audio");
        }
        if (this.els.menuAudioLabel) {
          this.els.menuAudioLabel.textContent = muted ? "Sound: Off" : "Sound: On";
        }
        if (this.els.btnSettingAudio) {
          this.els.btnSettingAudio.setAttribute("aria-pressed", String(muted));
          this.els.btnSettingAudio.setAttribute("aria-label", muted ? "Unmute audio" : "Mute audio");
          this.els.btnSettingAudio.textContent = muted ? "Unmute" : "Mute";
        }
      }

      if (this.lastCache.musicVolume !== musicVolumePct) {
        this.lastCache.musicVolume = musicVolumePct;
        if (this.els.rangeMusicVolume && Number(this.els.rangeMusicVolume.value) !== musicVolumePct) {
          this.els.rangeMusicVolume.value = String(musicVolumePct);
        }
        if (this.els.labelMusicVolume) {
          this.els.labelMusicVolume.textContent = `${musicVolumePct}%`;
        }
      }

      if (this.lastCache.sfxVolume !== sfxVolumePct) {
        this.lastCache.sfxVolume = sfxVolumePct;
        if (this.els.rangeSfxVolume && Number(this.els.rangeSfxVolume.value) !== sfxVolumePct) {
          this.els.rangeSfxVolume.value = String(sfxVolumePct);
        }
        if (this.els.labelSfxVolume) {
          this.els.labelSfxVolume.textContent = `${sfxVolumePct}%`;
        }
      }

      if (this.lastCache.reducedMotion !== reducedMotion) {
        this.lastCache.reducedMotion = reducedMotion;
        if (this.els.app) {
          this.els.app.dataset.motion = reducedMotion ? "reduced" : "normal";
        }
        if (this.els.btnSettingMotion) {
          this.els.btnSettingMotion.setAttribute("aria-pressed", String(reducedMotion));
          this.els.btnSettingMotion.textContent = reducedMotion ? "On" : "Off";
        }
      }

      if (this.lastCache.debugEnabled !== debugEnabled) {
        this.lastCache.debugEnabled = debugEnabled;
        if (this.els.btnSettingDebug) {
          this.els.btnSettingDebug.setAttribute("aria-pressed", String(debugEnabled));
          this.els.btnSettingDebug.textContent = debugEnabled ? "On" : "Off";
        }
      }

      if (this.lastCache.version !== version) {
        this.lastCache.version = version;
        if (this.els.creditsVersion) {
          this.els.creditsVersion.textContent = version;
        }
      }
    },

    setLevelCompleteScreen({ eyebrow = "Terrace Aligned", heading = "Level Complete", summary = "", isFinal = false } = {}) {
      if (this.els.completeEyebrow) this.els.completeEyebrow.textContent = eyebrow;
      if (this.els.completeHeading) this.els.completeHeading.textContent = heading;
      if (this.els.completeSummary) this.els.completeSummary.textContent = summary;
      if (this.els.btnCompleteNext) this.els.btnCompleteNext.hidden = isFinal;
      if (this.els.btnCompleteReplay) {
        this.els.btnCompleteReplay.textContent = isFinal ? "Replay Final Level" : "Replay Level";
      }
    },

    showConfirmation({ eyebrow = "Confirm Action", heading = "Continue?", summary = "", confirmLabel = "Confirm" } = {}) {
      if (this.els.confirmationEyebrow) this.els.confirmationEyebrow.textContent = eyebrow;
      if (this.els.confirmationHeading) this.els.confirmationHeading.textContent = heading;
      if (this.els.confirmationSummary) this.els.confirmationSummary.textContent = summary;
      if (this.els.btnConfirmAction) this.els.btnConfirmAction.textContent = confirmLabel;
      this.confirmationReturnFocus = document.activeElement;
      this.setActive(this.els.overlayConfirmation, true);
      if (this.els.btnConfirmAction) this.els.btnConfirmAction.focus();
    },

    hideConfirmation(restoreFocus) {
      this.setActive(this.els.overlayConfirmation, false);
      if (restoreFocus && this.confirmationReturnFocus && this.confirmationReturnFocus.isConnected) {
        this.confirmationReturnFocus.focus();
      }
      this.confirmationReturnFocus = null;
    },

    setEndScreen({ eyebrow = "Alignment Lost", heading = "Game Over", summary = "" } = {}) {
      if (this.els.endEyebrow) this.els.endEyebrow.textContent = eyebrow;
      if (this.els.endHeading) this.els.endHeading.textContent = heading;
      if (this.els.endSummary) this.els.endSummary.textContent = summary;
    },

    setActive(el, active) {
      if (!el) return;
      el.classList.toggle("is-active", active);
      el.setAttribute("aria-hidden", String(!active));
    }
  };

  GP.ui = UIModule;
})(window);
