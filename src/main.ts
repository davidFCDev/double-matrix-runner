import { initRemix } from "@insidethesim/remix-dev";
import GameSettings from "./config/GameSettings";
import { DualMatrixRunnerScene } from "./scenes/DualMatrixRunnerScene";
import { PreloadScene } from "./scenes/PreloadScene";

// SDK mock is automatically initialized by the framework (dev-init.ts)

// Game configuration - Matrix Runner
const config: Phaser.Types.Core.GameConfig = {
  type: Phaser.WEBGL,
  width: GameSettings.canvas.width,
  height: GameSettings.canvas.height,
  scale: {
    mode: Phaser.Scale.FIT,
    parent: document.body,
    width: GameSettings.canvas.width,
    height: GameSettings.canvas.height,
    autoCenter: Phaser.Scale.CENTER_BOTH,
    max: {
      width: 1280,
      height: 1920,
    },
  },
  backgroundColor: GameSettings.colors.backgroundHex,
  scene: [PreloadScene, DualMatrixRunnerScene],
  physics: {
    default: "arcade",
  },
  fps: {
    target: 60,
  },
  pixelArt: false,
  antialias: true,
  audio: {
    disableWebAudio: false,
  },
};

// Create the game instance
const game = new Phaser.Game(config);

// Store globally for performance monitoring and HMR cleanup
(window as any).game = game;

// Initialize Remix framework after game is created
game.events.once("ready", () => {
  initRemix(game, {
    multiplayer: false,
  });
});
