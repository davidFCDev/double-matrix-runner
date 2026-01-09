/**
 * Game Settings for Dual Matrix Runner
 * Two parallel runners with split-screen control
 */

export const GameSettings = {
  canvas: {
    width: 720,
    height: 1080,
  },

  // Each lane takes half the screen
  lanes: {
    height: 530, // Height of each lane (leaving space for divider)
    dividerHeight: 6,
    groundHeight: 20,
  },

  player: {
    startX: 60,
    width: 40,
    height: 40,
    gravity: 0.9,
    jumpPower: -17,
    doubleJumpPower: -14,
    maxJumps: 2,
  },

  game: {
    initialSpeed: 4,
    maxSpeed: 10,
    speedIncrement: 0.003,
    minObstacleGap: 300, // Increased for time to react between jump/duck
    minFloatingGap: 350, // Extra gap for floating obstacles
    spawnInterval: 1200,
    countdownDuration: 3, // seconds
  },

  obstacles: {
    width: 30,
    heights: [50, 75, 100], // Different obstacle heights
  },

  colors: {
    // Player 1 (Top) - Neon Green Matrix style
    player1: 0x00ff00,
    player1Hex: "#00FF00",
    player1Dark: 0x006600,
    // Player 2 (Bottom) - Neon Green Matrix style (slightly different shade)
    player2: 0x00ff00,
    player2Hex: "#00FF00",
    player2Dark: 0x006600,
    // General
    background: 0x000000,
    backgroundHex: "#000000",
    divider: 0x00ff00,
    neonGreen: 0x00ff00,
    neonGreenHex: "#00FF00",
  },

  audio: {
    jumpVolume: 0.25,
    hitVolume: 0.3,
    beepVolume: 0.2,
    musicVolume: 0.25,
    urls: {
      jump: "https://assets.mixkit.co/active_storage/sfx/2571/2571-preview.mp3",
      hit: "https://assets.mixkit.co/active_storage/sfx/2568/2568-preview.mp3",
      beep: "https://assets.mixkit.co/active_storage/sfx/2869/2869-preview.mp3",
      // Music tracks for gameplay
      music: [
        "https://remix.gg/blob/2xr5QS1B3U7h/matrix3-axKiAkLozU-iZrkJjzx654tszUeQoU726ftpnVzLt.mp3?NNC8",
        "https://remix.gg/blob/2xr5QS1B3U7h/matrix1-KucZuDkm6J-KaziL5yJOKQq3eqLNvcr36NtXSDWGM.mp3?n4MZ",
      ],
      // Preload music (for PreloadScene later)
      preloadMusic:
        "https://remix.gg/blob/2xr5QS1B3U7h/matrix2-iZz9hPpXvP-ZjblsHo847CwSDh6IG27fKp11oiehv.mp3?cMGV",
    },
  },

  matrixRain: {
    characters: "01ABCDEFGHIJKLMNOPQRSTUVWXYZ",
    minSpeed: 1,
    maxSpeed: 2.5,
    minSize: 10,
    maxSize: 18,
    minOpacity: 0.4,
    maxOpacity: 0.8,
  },

  controls: {
    // Desktop keys
    player1Key: "W", // Top player
    player2Key: "UP", // Bottom player (arrow up)
    // Alternative keys
    player1AltKey: "A",
    player2AltKey: "L",
  },
};

export default GameSettings;
