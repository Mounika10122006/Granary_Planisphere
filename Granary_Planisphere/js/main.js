(function (global) {
  "use strict";

  const GP = (global.GranaryPlanisphere = global.GranaryPlanisphere || {});

  function bootstrap() {
    const canvas = document.getElementById("gameCanvas");
    if (!canvas || typeof GP.Game !== "function") {
      console.error("[GranaryPlanisphere] Missing canvas or game module.");
      return;
    }

    const game = new GP.Game({ canvas });
    GP.instance = game.init();
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", bootstrap, { once: true });
  } else {
    bootstrap();
  }
})(window);
