import type { FarcadeSDK } from "@farcade/game-sdk";
import GameSettings from "../config/GameSettings";

declare global {
  interface Window {
    FarcadeSDK: FarcadeSDK;
  }
}

interface MatrixDrop {
  x: number;
  y: number;
  speed: number;
  size: number;
  opacity: number;
  laneIndex: number;
  char: string;
  changeTimer: number;
}

interface Obstacle {
  sprite: Phaser.GameObjects.Container;
  width: number;
  height: number;
  laneIndex: number;
  isFloating: boolean;
  obsY: number; // Y position of the obstacle (top edge)
}

interface Coin {
  sprite: Phaser.GameObjects.Container;
  x: number;
  y: number;
  laneIndex: number;
  rotation: number;
  collected: boolean;
  glowPhase: number;
}

interface Shield {
  sprite: Phaser.GameObjects.Container;
  x: number;
  y: number;
  laneIndex: number;
  collected: boolean;
  glowPhase: number;
}

interface JumpParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  size: number;
  color: number;
  laneIndex: number;
}

interface TrailPiece {
  x: number;
  y: number;
  alpha: number;
  width: number;
  height: number;
  color: number;
}

interface RunnerState {
  sprite: Phaser.GameObjects.Rectangle;
  innerSprite: Phaser.GameObjects.Rectangle;
  highlight: Phaser.GameObjects.Rectangle;
  glow: Phaser.GameObjects.Rectangle;
  eyeLeft: Phaser.GameObjects.Arc;
  eyeRight: Phaser.GameObjects.Arc;
  mouth: Phaser.GameObjects.Graphics;
  y: number;
  velocity: number;
  isJumping: boolean;
  jumpCount: number;
  groundY: number;
  color: number;
  colorHex: string;
  isDucking: boolean;
  trail: TrailPiece[];
  normalHeight: number;
  duckHeight: number;
  lives: number;
  lifeIcons: Phaser.GameObjects.Text[];
  hasShield: boolean;
  shieldEndTime: number;
  shieldSprite: Phaser.GameObjects.Arc | null;
}

export class DualMatrixRunnerScene extends Phaser.Scene {
  // Game state
  private gameOver: boolean = false;
  private gameStarted: boolean = false;
  private isCountingDown: boolean = false;
  private score: number = 0;
  private gameSpeed: number = GameSettings.game.initialSpeed;
  private lastSpawnTime: number = 0;
  private nextLaneToSpawn: number = 0;
  private lastCoinSpawnTime: number = 0;
  private lastShieldSpawnTime: number = 0;
  private lastFloatingSpawnTime: number = 0;

  // Two runners - index 0 = top, index 1 = bottom
  private runners: RunnerState[] = [];
  private obstacles: Obstacle[] = [];
  private coins: Coin[] = [];
  private shields: Shield[] = [];
  private jumpParticles: JumpParticle[] = [];
  private particleGraphics!: Phaser.GameObjects.Graphics;
  private trailGraphics!: Phaser.GameObjects.Graphics;

  // Matrix rain for each lane
  private matrixDrops: MatrixDrop[] = [];
  private matrixTexts: Phaser.GameObjects.Text[] = [];

  // Ground elements for each lane
  private grounds: Phaser.GameObjects.Rectangle[] = [];
  private divider!: Phaser.GameObjects.Rectangle;

  // UI Elements
  private scoreText!: Phaser.GameObjects.Text;
  private scoreGlow!: Phaser.GameObjects.Text;
  private countdownOverlay!: Phaser.GameObjects.Container;
  private countdownText!: Phaser.GameObjects.Text;

  // Screen shake
  private screenShakeIntensity: number = 0;
  private screenShakeDecay: number = 0.9;

  // Duck state
  private player1Ducking: boolean = false;
  private player2Ducking: boolean = false;

  // Audio - Web Audio API
  private audioContext: AudioContext | null = null;
  private audioInitialized: boolean = false;
  private isMuted: boolean = false;
  private bgMusic: HTMLAudioElement | null = null;
  private currentMusicIndex: number = 0;

  // Tutorial/First play
  private isFirstPlay: boolean = true;
  private tutorialContainer!: Phaser.GameObjects.Container;
  private goButton!: Phaser.GameObjects.Container;

  constructor() {
    super({ key: "DualMatrixRunnerScene" });
  }

  preload(): void {
    // Audio is generated programmatically using Web Audio API
  }

  create(): void {
    this.createLanes();
    this.createMatrixRain();
    this.createRunners();
    this.createUI();
    // Trail graphics behind player (depth 7)
    this.trailGraphics = this.add.graphics();
    this.trailGraphics.setDepth(7);
    // Particle graphics for jump effects (depth 15)
    this.particleGraphics = this.add.graphics();
    this.particleGraphics.setDepth(15);
    this.setupInput();
    this.setupSDKEvents();
    this.initAudio();
    this.checkFirstPlay();
  }

  private createLanes(): void {
    const { width, height } = GameSettings.canvas;
    const {
      height: laneHeight,
      dividerHeight,
      groundHeight,
    } = GameSettings.lanes;

    // Divider in the middle with glow effect
    const dividerY = laneHeight + dividerHeight / 2;

    // Glow behind divider
    const dividerGlow = this.add.rectangle(
      width / 2,
      dividerY,
      width,
      dividerHeight + 6,
      0xffffff,
      0.15
    );
    dividerGlow.setDepth(49);

    this.divider = this.add.rectangle(
      width / 2,
      dividerY,
      width,
      dividerHeight,
      GameSettings.colors.divider
    );
    this.divider.setDepth(50);

    // Ground for top lane - circuit board style
    const ground1 = this.add.rectangle(
      width / 2,
      laneHeight - groundHeight / 2,
      width,
      groundHeight,
      0x001a00 // Dark green base
    );
    ground1.setStrokeStyle(2, GameSettings.colors.player1);
    ground1.setDepth(5);
    this.grounds.push(ground1);

    // Circuit pattern for top lane - horizontal lines
    const circuitGraphics1 = this.add.graphics();
    circuitGraphics1.setDepth(6);
    circuitGraphics1.lineStyle(1, GameSettings.colors.player1, 0.4);
    // Main circuit line
    circuitGraphics1.beginPath();
    circuitGraphics1.moveTo(0, laneHeight - groundHeight + 4);
    circuitGraphics1.lineTo(width, laneHeight - groundHeight + 4);
    circuitGraphics1.strokePath();
    // Secondary line
    circuitGraphics1.lineStyle(1, GameSettings.colors.player1Dark, 0.6);
    circuitGraphics1.beginPath();
    circuitGraphics1.moveTo(0, laneHeight - 4);
    circuitGraphics1.lineTo(width, laneHeight - 4);
    circuitGraphics1.strokePath();
    // Circuit nodes/dots
    for (let i = 20; i < width; i += 40) {
      circuitGraphics1.fillStyle(GameSettings.colors.player1, 0.7);
      circuitGraphics1.fillCircle(i, laneHeight - groundHeight + 4, 3);
      // Vertical connector lines
      if (i % 80 === 20) {
        circuitGraphics1.lineStyle(1, GameSettings.colors.player1, 0.3);
        circuitGraphics1.beginPath();
        circuitGraphics1.moveTo(i, laneHeight - groundHeight + 4);
        circuitGraphics1.lineTo(i, laneHeight - 4);
        circuitGraphics1.strokePath();
      }
    }

    // Ground for bottom lane - circuit board style
    const ground2Y = height - groundHeight / 2;
    const ground2 = this.add.rectangle(
      width / 2,
      ground2Y,
      width,
      groundHeight,
      0x001a00 // Dark green base
    );
    ground2.setStrokeStyle(2, GameSettings.colors.player2);
    ground2.setDepth(5);
    this.grounds.push(ground2);

    // Circuit pattern for bottom lane
    const circuitGraphics2 = this.add.graphics();
    circuitGraphics2.setDepth(6);
    circuitGraphics2.lineStyle(1, GameSettings.colors.player2, 0.4);
    // Main circuit line
    circuitGraphics2.beginPath();
    circuitGraphics2.moveTo(0, height - groundHeight + 4);
    circuitGraphics2.lineTo(width, height - groundHeight + 4);
    circuitGraphics2.strokePath();
    // Secondary line
    circuitGraphics2.lineStyle(1, GameSettings.colors.player2Dark, 0.6);
    circuitGraphics2.beginPath();
    circuitGraphics2.moveTo(0, height - 4);
    circuitGraphics2.lineTo(width, height - 4);
    circuitGraphics2.strokePath();
    // Circuit nodes/dots
    for (let i = 20; i < width; i += 40) {
      circuitGraphics2.fillStyle(GameSettings.colors.player2, 0.7);
      circuitGraphics2.fillCircle(i, height - groundHeight + 4, 3);
      // Vertical connector lines
      if (i % 80 === 20) {
        circuitGraphics2.lineStyle(1, GameSettings.colors.player2, 0.3);
        circuitGraphics2.beginPath();
        circuitGraphics2.moveTo(i, height - groundHeight + 4);
        circuitGraphics2.lineTo(i, height - 4);
        circuitGraphics2.strokePath();
      }
    }
  }

  private createMatrixRain(): void {
    const { width, height } = GameSettings.canvas;
    const { height: laneHeight, dividerHeight } = GameSettings.lanes;
    const {
      characters,
      minSpeed,
      maxSpeed,
      minSize,
      maxSize,
      minOpacity,
      maxOpacity,
    } = GameSettings.matrixRain;

    const dropCountPerLane = Math.floor(width / 20);

    for (let laneIndex = 0; laneIndex < 2; laneIndex++) {
      const laneStartY = laneIndex === 0 ? 0 : laneHeight + dividerHeight;
      const laneEndY = laneIndex === 0 ? laneHeight : height;
      const color =
        laneIndex === 0
          ? GameSettings.colors.player1Hex
          : GameSettings.colors.player2Hex;

      for (let i = 0; i < dropCountPerLane; i++) {
        const char = characters[Math.floor(Math.random() * characters.length)];
        const drop: MatrixDrop = {
          x: i * (width / dropCountPerLane) + Math.random() * 10,
          y: laneStartY + Math.random() * (laneEndY - laneStartY),
          speed: minSpeed + Math.random() * (maxSpeed - minSpeed),
          size: minSize + Math.random() * (maxSize - minSize),
          opacity: minOpacity + Math.random() * (maxOpacity - minOpacity),
          laneIndex,
          char,
          changeTimer: Math.random() * 100,
        };
        this.matrixDrops.push(drop);

        const text = this.add.text(drop.x, drop.y, char, {
          fontFamily: "Courier New",
          fontSize: `${drop.size}px`,
          color,
        });
        text.setAlpha(drop.opacity);
        text.setDepth(0);
        this.matrixTexts.push(text);
      }
    }
  }

  private createRunners(): void {
    const { height } = GameSettings.canvas;
    const {
      height: laneHeight,
      dividerHeight,
      groundHeight,
    } = GameSettings.lanes;
    const { startX, height: playerHeight } = GameSettings.player;

    const ground1Y = laneHeight - groundHeight - playerHeight;
    const runner1 = this.createRunner(
      startX,
      ground1Y,
      GameSettings.colors.player1,
      GameSettings.colors.player1Hex,
      ground1Y,
      0 // laneIndex for life icons position
    );
    this.runners.push(runner1);

    const ground2Y = height - groundHeight - playerHeight;
    const runner2 = this.createRunner(
      startX,
      ground2Y,
      GameSettings.colors.player2,
      GameSettings.colors.player2Hex,
      ground2Y,
      1 // laneIndex for life icons position
    );
    this.runners.push(runner2);
  }

  private createRunner(
    x: number,
    y: number,
    color: number,
    colorHex: string,
    groundY: number,
    laneIndex: number
  ): RunnerState {
    const { width: playerWidth, height: playerHeight } = GameSettings.player;
    const { height: laneHeight, dividerHeight } = GameSettings.lanes;

    // Glow behind player - subtle outer glow
    const glow = this.add.rectangle(
      x + playerWidth / 2,
      y + playerHeight / 2,
      playerWidth + 12,
      playerHeight + 12,
      color,
      0.15
    );
    glow.setDepth(8);

    // Main body sprite with stroke for definition
    const sprite = this.add.rectangle(
      x + playerWidth / 2,
      y + playerHeight / 2,
      playerWidth,
      playerHeight,
      color
    );
    sprite.setStrokeStyle(2, 0x00aa00); // Darker green border
    sprite.setDepth(10);

    // Inner body for depth effect (slightly darker)
    const innerSprite = this.add.rectangle(
      x + playerWidth / 2,
      y + playerHeight / 2 + 2,
      playerWidth - 8,
      playerHeight - 8,
      0x00cc00 // Slightly different shade
    );
    innerSprite.setAlpha(0.3);
    innerSprite.setDepth(11);

    // Highlight on top-left corner for 3D effect
    const highlight = this.add.rectangle(
      x + playerWidth * 0.25,
      y + playerHeight * 0.2,
      playerWidth * 0.3,
      playerHeight * 0.15,
      0xffffff
    );
    highlight.setAlpha(0.15);
    highlight.setDepth(12);

    const eyeSize = 6;
    const eyeOffsetX = playerWidth * 0.28;
    const eyeOffsetY = playerHeight * 0.28;

    // Create eyes - solid black with subtle highlight
    const eyeLeft = this.add.circle(
      x + eyeOffsetX,
      y + eyeOffsetY,
      eyeSize,
      0x000000
    );
    eyeLeft.setStrokeStyle(1.5, 0x004400);
    eyeLeft.setDepth(15);

    const eyeRight = this.add.circle(
      x + playerWidth - eyeOffsetX,
      y + eyeOffsetY,
      eyeSize,
      0x000000
    );
    eyeRight.setStrokeStyle(1.5, 0x004400);
    eyeRight.setDepth(15);

    // Small mouth - simple line
    const mouth = this.add.graphics();
    mouth.lineStyle(2, 0x006600, 0.8);
    mouth.beginPath();
    mouth.moveTo(x + playerWidth * 0.35, y + playerHeight * 0.65);
    mouth.lineTo(x + playerWidth * 0.65, y + playerHeight * 0.65);
    mouth.strokePath();
    mouth.setDepth(15);

    // Life icons - positioned at top left of each lane - much bigger
    const lifeY = laneIndex === 0 ? 12 : laneHeight + dividerHeight + 12;
    const lifeIcons: Phaser.GameObjects.Text[] = [];
    for (let i = 0; i < 3; i++) {
      const lifeIcon = this.add.text(12 + i * 48, lifeY, "♥", {
        fontFamily: "Courier New",
        fontSize: "42px",
        color: "#00FF00",
        stroke: "#00FF00",
        strokeThickness: 3,
      });
      lifeIcon.setDepth(100);
      lifeIcons.push(lifeIcon);
    }

    return {
      sprite,
      innerSprite,
      highlight,
      glow,
      eyeLeft,
      eyeRight,
      mouth,
      y,
      velocity: 0,
      isJumping: false,
      jumpCount: 0,
      groundY,
      color,
      colorHex,
      isDucking: false,
      trail: [],
      normalHeight: playerHeight,
      duckHeight: playerHeight * 0.5,
      lives: 3,
      lifeIcons,
      hasShield: false,
      shieldEndTime: 0,
      shieldSprite: null,
    };
  }

  private createUI(): void {
    const { width } = GameSettings.canvas;

    // Neon score - glow layer
    this.scoreGlow = this.add.text(width / 2, 30, "0", {
      fontFamily: "Courier New",
      fontSize: "36px",
      color: "#00ff00",
    });
    this.scoreGlow.setOrigin(0.5);
    this.scoreGlow.setDepth(99);
    this.scoreGlow.setAlpha(0.4);
    this.scoreGlow.setVisible(false);

    // Neon score - main text
    this.scoreText = this.add.text(width / 2, 30, "0", {
      fontFamily: "Courier New",
      fontSize: "32px",
      color: "#00FF00",
      stroke: "#00ff00",
      strokeThickness: 1,
    });
    this.scoreText.setOrigin(0.5);
    this.scoreText.setDepth(100);
    this.scoreText.setVisible(false);

    this.createCountdownOverlay();
  }

  private createCountdownOverlay(): void {
    const { width, height } = GameSettings.canvas;

    this.countdownOverlay = this.add.container(width / 2, height / 2);
    this.countdownOverlay.setDepth(200);

    const overlay = this.add.rectangle(
      0,
      0,
      width,
      height,
      GameSettings.colors.background,
      0.95
    );

    this.countdownText = this.add.text(0, 0, "3", {
      fontFamily: "Courier New",
      fontSize: "120px",
      color: "#00FF00",
    });
    this.countdownText.setOrigin(0.5);
    this.countdownText.setVisible(false);

    this.countdownOverlay.add([overlay, this.countdownText]);

    // Create tutorial container (shown only first time)
    this.createTutorialOverlay();
  }

  private createTutorialOverlay(): void {
    const { width, height } = GameSettings.canvas;
    const { height: laneHeight, dividerHeight } = GameSettings.lanes;

    this.tutorialContainer = this.add.container(width / 2, height / 2);
    this.tutorialContainer.setDepth(201);

    // Top runner controls
    const topTitle = this.add.text(0, -220, "TOP RUNNER", {
      fontFamily: "Courier New",
      fontSize: "38px",
      color: "#00FF00",
      stroke: "#00FF00",
      strokeThickness: 1,
    });
    topTitle.setOrigin(0.5);

    const topControls = this.add.text(0, -165, "JUMP: W    DUCK: S", {
      fontFamily: "Courier New",
      fontSize: "32px",
      color: "#00FF00",
      stroke: "#00FF00",
      strokeThickness: 1,
    });
    topControls.setOrigin(0.5);

    // Bottom runner controls
    const bottomTitle = this.add.text(0, -80, "BOTTOM RUNNER", {
      fontFamily: "Courier New",
      fontSize: "38px",
      color: "#00FF00",
      stroke: "#00FF00",
      strokeThickness: 1,
    });
    bottomTitle.setOrigin(0.5);

    const bottomControls = this.add.text(0, -25, "JUMP: ↑    DUCK: ↓", {
      fontFamily: "Courier New",
      fontSize: "32px",
      color: "#00FF00",
      stroke: "#00FF00",
      strokeThickness: 1,
    });
    bottomControls.setOrigin(0.5);

    // Mobile hint
    const mobileHint = this.add.text(0, 50, "MOBILE: TAP LEFT/RIGHT SIDE", {
      fontFamily: "Courier New",
      fontSize: "24px",
      color: "#00FF00",
      stroke: "#00FF00",
      strokeThickness: 1,
    });
    mobileHint.setOrigin(0.5);

    // GO button
    this.goButton = this.add.container(0, 150);

    const buttonBg = this.add.rectangle(0, 0, 160, 60, 0x000000, 0.9);
    buttonBg.setStrokeStyle(3, 0x00ff00);

    const buttonText = this.add.text(0, 0, "GO!", {
      fontFamily: "Courier New",
      fontSize: "36px",
      color: "#00FF00",
    });
    buttonText.setOrigin(0.5);

    this.goButton.add([buttonBg, buttonText]);
    this.goButton.setSize(160, 60);
    this.goButton.setInteractive({ useHandCursor: true });

    // Button hover effects
    this.goButton.on("pointerover", () => {
      buttonBg.setFillStyle(0x003300, 1);
    });
    this.goButton.on("pointerout", () => {
      buttonBg.setFillStyle(0x000000, 0.9);
    });
    this.goButton.on("pointerdown", () => {
      this.startFromTutorial();
    });

    // Also allow keyboard to start
    this.input.keyboard?.once("keydown-SPACE", () => {
      if (this.tutorialContainer.visible) {
        this.startFromTutorial();
      }
    });
    this.input.keyboard?.once("keydown-ENTER", () => {
      if (this.tutorialContainer.visible) {
        this.startFromTutorial();
      }
    });

    this.tutorialContainer.add([
      topTitle,
      topControls,
      bottomTitle,
      bottomControls,
      mobileHint,
      this.goButton,
    ]);
  }

  private startFromTutorial(): void {
    this.isFirstPlay = false;
    this.tutorialContainer.setVisible(false);
    this.countdownText.setVisible(true);
    this.startCountdown();

    // Save that user has played
    this.savePlayedState();
  }

  private async checkFirstPlay(): Promise<void> {
    try {
      if (window.FarcadeSDK) {
        await window.FarcadeSDK.ready();
        // If gameState exists, user has played before
        const gameState = window.FarcadeSDK.gameState;
        this.isFirstPlay = gameState === null || gameState === undefined;
      }
    } catch (e) {
      console.warn("SDK check failed:", e);
      this.isFirstPlay = true;
    }

    if (this.isFirstPlay) {
      this.tutorialContainer.setVisible(true);
      this.countdownText.setVisible(false);
    } else {
      this.tutorialContainer.setVisible(false);
      this.countdownText.setVisible(true);
      this.startCountdown();
    }
  }

  private savePlayedState(): void {
    try {
      if (window.FarcadeSDK?.singlePlayer?.actions?.saveGameState) {
        window.FarcadeSDK.singlePlayer.actions.saveGameState({
          gameState: { hasPlayed: true },
        });
      }
    } catch (e) {
      console.warn("Failed to save game state:", e);
    }
  }

  private initAudio(): void {
    if (this.audioInitialized) return;
    try {
      this.audioContext = new (window.AudioContext ||
        (window as any).webkitAudioContext)();
      this.audioInitialized = true;

      // Setup background music from registry (loaded by PreloadScene)
      this.setupMusicFromRegistry();
    } catch (e) {
      console.warn("Web Audio API not supported:", e);
    }
  }

  private setupMusicFromRegistry(): void {
    // Check if all music is loaded from PreloadScene
    const allMusicUrls = this.registry.get("allMusicUrls") as
      | string[]
      | undefined;

    if (allMusicUrls && allMusicUrls.length > 0) {
      // Pick a random track to start
      this.currentMusicIndex = Math.floor(Math.random() * allMusicUrls.length);
      this.bgMusic = new Audio(allMusicUrls[this.currentMusicIndex]);
      this.bgMusic.loop = false;
      this.bgMusic.volume = GameSettings.audio.musicVolume;

      // When track ends, play next one randomly
      this.bgMusic.addEventListener("ended", () => {
        this.playNextTrack();
      });
    } else {
      // Fallback: load music directly if registry is empty
      this.fallbackLoadMusic();
    }
  }

  private fallbackLoadMusic(): void {
    // Combine preload music with regular music
    const preloadMusic = GameSettings.audio.urls.preloadMusic;
    const musicUrls = [preloadMusic, ...GameSettings.audio.urls.music];

    if (musicUrls.length > 0) {
      this.currentMusicIndex = Math.floor(Math.random() * musicUrls.length);
      this.bgMusic = new Audio(musicUrls[this.currentMusicIndex]);
      this.bgMusic.loop = false;
      this.bgMusic.volume = GameSettings.audio.musicVolume;

      this.bgMusic.addEventListener("ended", () => {
        this.playNextTrack();
      });
    }
  }

  private playNextTrack(): void {
    // Get all music URLs (from registry or fallback)
    let musicUrls = this.registry.get("allMusicUrls") as string[] | undefined;
    if (!musicUrls) {
      const preloadMusic = GameSettings.audio.urls.preloadMusic;
      musicUrls = [preloadMusic, ...GameSettings.audio.urls.music];
    }

    if (!musicUrls || musicUrls.length === 0) return;

    // Pick a random different track
    let newIndex = this.currentMusicIndex;
    if (musicUrls.length > 1) {
      while (newIndex === this.currentMusicIndex) {
        newIndex = Math.floor(Math.random() * musicUrls.length);
      }
    }
    this.currentMusicIndex = newIndex;

    if (this.bgMusic) {
      this.bgMusic.src = musicUrls[this.currentMusicIndex];
      this.bgMusic.load();
      if (this.gameStarted && !this.gameOver && !this.isMuted) {
        this.bgMusic.play().catch(() => {});
      }
    }
  }

  private startMusic(): void {
    if (this.bgMusic && !this.isMuted) {
      this.bgMusic.currentTime = 0;
      this.bgMusic.play().catch(() => {
        // Autoplay blocked - will play on next user interaction
      });
    }
  }

  private stopMusic(): void {
    if (this.bgMusic) {
      this.bgMusic.pause();
      this.bgMusic.currentTime = 0;
    }
  }

  private playJumpSound(): void {
    if (!this.audioContext || this.isMuted) return;
    try {
      const oscillator = this.audioContext.createOscillator();
      const gainNode = this.audioContext.createGain();

      oscillator.connect(gainNode);
      gainNode.connect(this.audioContext.destination);

      oscillator.frequency.setValueAtTime(400, this.audioContext.currentTime);
      oscillator.frequency.exponentialRampToValueAtTime(
        600,
        this.audioContext.currentTime + 0.1
      );
      oscillator.type = "sine";

      gainNode.gain.setValueAtTime(0.15, this.audioContext.currentTime);
      gainNode.gain.exponentialRampToValueAtTime(
        0.01,
        this.audioContext.currentTime + 0.15
      );

      oscillator.start(this.audioContext.currentTime);
      oscillator.stop(this.audioContext.currentTime + 0.15);
    } catch (e) {
      // Audio error
    }
  }

  private playHitSound(): void {
    if (!this.audioContext || this.isMuted) return;
    try {
      const oscillator = this.audioContext.createOscillator();
      const gainNode = this.audioContext.createGain();

      oscillator.connect(gainNode);
      gainNode.connect(this.audioContext.destination);

      oscillator.frequency.setValueAtTime(200, this.audioContext.currentTime);
      oscillator.frequency.exponentialRampToValueAtTime(
        50,
        this.audioContext.currentTime + 0.2
      );
      oscillator.type = "sawtooth";

      gainNode.gain.setValueAtTime(0.2, this.audioContext.currentTime);
      gainNode.gain.exponentialRampToValueAtTime(
        0.01,
        this.audioContext.currentTime + 0.2
      );

      oscillator.start(this.audioContext.currentTime);
      oscillator.stop(this.audioContext.currentTime + 0.2);
    } catch (e) {
      // Audio error
    }
  }

  private playBeepSound(frequency: number = 800): void {
    if (!this.audioContext || this.isMuted) return;
    try {
      const oscillator = this.audioContext.createOscillator();
      const gainNode = this.audioContext.createGain();

      oscillator.connect(gainNode);
      gainNode.connect(this.audioContext.destination);

      oscillator.frequency.setValueAtTime(
        frequency,
        this.audioContext.currentTime
      );
      oscillator.type = "square";

      gainNode.gain.setValueAtTime(0.1, this.audioContext.currentTime);
      gainNode.gain.exponentialRampToValueAtTime(
        0.01,
        this.audioContext.currentTime + 0.12
      );

      oscillator.start(this.audioContext.currentTime);
      oscillator.stop(this.audioContext.currentTime + 0.12);
    } catch (e) {
      // Audio error
    }
  }

  private setupInput(): void {
    // Keyboard - Player 1 (Top)
    this.input.keyboard?.on("keydown-W", () => this.handleJump(0));
    this.input.keyboard?.on("keydown-A", () => this.handleJump(0));
    this.input.keyboard?.on("keydown-S", () => {
      this.player1Ducking = true;
    });
    this.input.keyboard?.on("keyup-S", () => {
      this.player1Ducking = false;
    });

    // Keyboard - Player 2 (Bottom)
    this.input.keyboard?.on("keydown-UP", () => this.handleJump(1));
    this.input.keyboard?.on("keydown-L", () => this.handleJump(1));
    this.input.keyboard?.on("keydown-DOWN", () => {
      this.player2Ducking = true;
    });
    this.input.keyboard?.on("keyup-DOWN", () => {
      this.player2Ducking = false;
    });

    // Touch/pointer input
    this.input.on("pointerdown", (pointer: Phaser.Input.Pointer) => {
      if (this.isCountingDown || this.gameOver) return;
      const { width, height } = GameSettings.canvas;
      const laneHeight = GameSettings.lanes.height;

      // Check if tap is in lower portion of each lane for ducking
      if (pointer.x < width / 2) {
        // Left side = top runner
        if (pointer.y > laneHeight * 0.7) {
          this.player1Ducking = true;
        } else {
          this.handleJump(0);
        }
      } else {
        // Right side = bottom runner
        const bottomLaneTop = laneHeight + GameSettings.lanes.dividerHeight;
        if (pointer.y > bottomLaneTop + laneHeight * 0.7) {
          this.player2Ducking = true;
        } else {
          this.handleJump(1);
        }
      }
    });

    this.input.on("pointerup", () => {
      this.player1Ducking = false;
      this.player2Ducking = false;
    });
  }

  private setupSDKEvents(): void {
    if (window.FarcadeSDK) {
      window.FarcadeSDK.on("play_again", () => this.restartGame());
      window.FarcadeSDK.on("toggle_mute", (data: unknown) => {
        const muteData = data as { isMuted?: boolean } | undefined;
        this.isMuted = muteData?.isMuted ?? false;
      });
    }
  }

  private handleJump(runnerIndex: number): void {
    if (!this.gameStarted || this.gameOver) return;

    const runner = this.runners[runnerIndex];
    if (runner.jumpCount >= GameSettings.player.maxJumps) return;
    if (runner.isDucking) return;

    if (runner.jumpCount === 0) {
      runner.velocity = GameSettings.player.jumpPower;
    } else {
      runner.velocity = GameSettings.player.doubleJumpPower;
    }

    runner.isJumping = true;
    runner.jumpCount++;

    // Create jump particles
    this.createJumpParticles(runnerIndex, runner.jumpCount > 1);

    // Play jump sound
    this.playJumpSound();

    this.triggerHaptic();
  }

  private createJumpParticles(
    runnerIndex: number,
    isDoubleJump: boolean
  ): void {
    const runner = this.runners[runnerIndex];
    const {
      width: playerWidth,
      height: playerHeight,
      startX,
    } = GameSettings.player;

    const particleCount = isDoubleJump ? 12 : 8;
    const centerX = startX + playerWidth / 2;
    const centerY = runner.y + playerHeight;

    for (let i = 0; i < particleCount; i++) {
      const angle = Math.PI / 2 + (Math.random() - 0.5) * Math.PI * 0.8;
      const speed = 2 + Math.random() * 3;

      this.jumpParticles.push({
        x: centerX + (Math.random() - 0.5) * playerWidth,
        y: centerY,
        vx: Math.cos(angle) * speed * (isDoubleJump ? 1.5 : 1),
        vy: Math.sin(angle) * speed,
        life: 1,
        maxLife: 1,
        size: 2 + Math.random() * 3,
        color: runner.color,
        laneIndex: runnerIndex,
      });
    }
  }

  private spawnCoin(): void {
    const { width, height } = GameSettings.canvas;
    const {
      height: laneHeight,
      dividerHeight,
      groundHeight,
    } = GameSettings.lanes;

    const laneIndex = Math.floor(Math.random() * 2);

    // Check if there's any obstacle that would overlap with the coin position
    const laneObstacles = this.obstacles.filter(
      (o) => o.laneIndex === laneIndex
    );

    // Check for obstacles in a wider range to avoid any overlap
    const hasNearbyObstacle = laneObstacles.some((obs) => {
      // Check if obstacle is anywhere near where coin would spawn
      return obs.sprite.x > width - 150 && obs.sprite.x < width + 200;
    });

    // Don't spawn coin if there's an obstacle nearby
    if (hasNearbyObstacle) {
      return;
    }

    // Calculate coin Y position at safe height for collection
    let coinY: number;
    if (laneIndex === 0) {
      coinY = laneHeight - groundHeight - 80 - Math.random() * 60;
    } else {
      coinY = height - groundHeight - 80 - Math.random() * 60;
    }

    const container = this.add.container(width + 20, coinY);
    container.setDepth(12);

    // Neon green Bitcoin coin - bigger
    const coinBg = this.add.circle(0, 0, 18, 0x000000, 0.7);
    const coinSymbol = this.add.text(0, 0, "₿", {
      fontFamily: "Courier New",
      fontSize: "24px",
      color: "#00FF00",
      stroke: "#00FF00",
      strokeThickness: 1,
    });
    coinSymbol.setOrigin(0.5);

    // Glow ring - neon green - bigger
    const glowRing = this.add.circle(0, 0, 24, 0x00ff00, 0.3);

    container.add([glowRing, coinBg, coinSymbol]);

    this.coins.push({
      sprite: container,
      x: width + 20,
      y: coinY,
      laneIndex,
      rotation: 0,
      collected: false,
      glowPhase: Math.random() * Math.PI * 2,
    });
  }

  private triggerHaptic(): void {
    try {
      if (window.FarcadeSDK?.singlePlayer?.actions?.hapticFeedback) {
        window.FarcadeSDK.singlePlayer.actions.hapticFeedback();
      }
    } catch (e) {
      // Haptic not available
    }
  }

  private spawnShield(): void {
    const { width, height } = GameSettings.canvas;
    const {
      height: laneHeight,
      dividerHeight,
      groundHeight,
    } = GameSettings.lanes;

    // Random lane
    const laneIndex = Math.floor(Math.random() * 2);

    // Check if there's an obstacle too close in this lane
    const laneObstacles = this.obstacles.filter(
      (o) => o.laneIndex === laneIndex
    );
    const hasNearbyObstacle = laneObstacles.some((obs) => {
      return obs.sprite.x > width - 100 && obs.sprite.x < width + 150;
    });

    // Don't spawn shield if there's an obstacle nearby
    if (hasNearbyObstacle) {
      return;
    }

    // Spawn at accessible height (near ground level where player jumps)
    let shieldY: number;
    if (laneIndex === 0) {
      // Top lane - spawn in jump range
      const groundLevel = laneHeight - groundHeight;
      shieldY = groundLevel - 80 - Math.random() * 60;
    } else {
      // Bottom lane - spawn in jump range
      const groundLevel = height - groundHeight;
      shieldY = groundLevel - 80 - Math.random() * 60;
    }

    const container = this.add.container(width + 30, shieldY);
    container.setDepth(12);

    // Neon green shield powerup - Matrix style hexagon
    const shieldBg = this.add.circle(0, 0, 24, 0x000000, 0.9);

    // Matrix-style shield icon using graphics
    const shieldIcon = this.add.graphics();
    shieldIcon.lineStyle(3, 0x00ff00, 1);
    // Draw shield shape
    shieldIcon.beginPath();
    shieldIcon.moveTo(0, -14);
    shieldIcon.lineTo(12, -8);
    shieldIcon.lineTo(12, 4);
    shieldIcon.lineTo(0, 14);
    shieldIcon.lineTo(-12, 4);
    shieldIcon.lineTo(-12, -8);
    shieldIcon.closePath();
    shieldIcon.strokePath();
    // Inner cross
    shieldIcon.lineStyle(2, 0x00ff00, 0.7);
    shieldIcon.beginPath();
    shieldIcon.moveTo(0, -8);
    shieldIcon.lineTo(0, 8);
    shieldIcon.moveTo(-6, 0);
    shieldIcon.lineTo(6, 0);
    shieldIcon.strokePath();

    // Glow ring - neon green pulsing
    const glowRing = this.add.circle(0, 0, 32, 0x00ff00, 0.4);

    container.add([glowRing, shieldBg, shieldIcon]);

    this.shields.push({
      sprite: container,
      x: width + 30,
      y: shieldY,
      laneIndex,
      collected: false,
      glowPhase: Math.random() * Math.PI * 2,
    });
  }

  private updateShields(): void {
    this.shields.forEach((shield) => {
      shield.x -= this.gameSpeed;
      shield.sprite.x = shield.x;
      shield.glowPhase += 0.1;

      // Pulsing glow effect
      const glowScale = 1 + Math.sin(shield.glowPhase) * 0.15;
      shield.sprite.setScale(glowScale);
    });

    this.shields = this.shields.filter((shield) => {
      if (shield.collected || shield.x < -40) {
        shield.sprite.destroy();
        return false;
      }
      return true;
    });
  }

  private checkShieldCollection(): void {
    const { startX, width: playerWidth } = GameSettings.player;

    this.shields.forEach((shield) => {
      if (shield.collected) return;

      const runner = this.runners[shield.laneIndex];
      const currentHeight = runner.isDucking
        ? runner.duckHeight
        : runner.normalHeight;

      const playerCenterX = startX + playerWidth / 2;
      const playerCenterY = runner.y + currentHeight / 2;

      const dx = playerCenterX - shield.x;
      const dy = playerCenterY - shield.y;
      const dist = Math.sqrt(dx * dx + dy * dy);

      if (dist < 40) {
        shield.collected = true;
        this.triggerHaptic();

        // Activate shield on runner
        runner.hasShield = true;
        runner.shieldEndTime = this.time.now + 5000; // 5 seconds

        // Create shield sprite around player if not exists
        if (!runner.shieldSprite) {
          runner.shieldSprite = this.add.circle(0, 0, 45, 0x00ff00, 0.3);
          runner.shieldSprite.setStrokeStyle(3, 0x00ff00, 0.8);
          runner.shieldSprite.setDepth(11);
        }
        runner.shieldSprite.setVisible(true);

        // Scale up the runner (bigger while shielded)
        this.tweens.add({
          targets: [runner.sprite, runner.glow],
          scaleX: 1.3,
          scaleY: 1.3,
          duration: 200,
          ease: "Back.easeOut",
        });

        // Collection particles - big burst
        for (let i = 0; i < 12; i++) {
          const angle = (Math.PI * 2 * i) / 12;
          this.jumpParticles.push({
            x: shield.x,
            y: shield.y,
            vx: Math.cos(angle) * 5,
            vy: Math.sin(angle) * 5,
            life: 1,
            maxLife: 1,
            size: 5,
            color: 0x00ff00,
            laneIndex: shield.laneIndex,
          });
        }

        // Flash effect
        this.cameras.main.flash(100, 0, 255, 0, false, undefined, this);
      }
    });
  }

  private updateRunnerShields(time: number): void {
    this.runners.forEach((runner) => {
      if (!runner.hasShield) return;

      const timeLeft = runner.shieldEndTime - time;

      // Update shield sprite position
      if (runner.shieldSprite) {
        const currentHeight = runner.isDucking
          ? runner.duckHeight
          : runner.normalHeight;
        const yOffset = runner.isDucking
          ? runner.normalHeight - runner.duckHeight
          : 0;
        runner.shieldSprite.setPosition(
          GameSettings.player.startX + GameSettings.player.width / 2,
          runner.y + yOffset + currentHeight / 2
        );

        // Blink when about to expire (last 1.5 seconds)
        if (timeLeft < 1500) {
          const blinkSpeed = timeLeft < 500 ? 50 : 100;
          const visible = Math.floor(time / blinkSpeed) % 2 === 0;
          runner.shieldSprite.setAlpha(visible ? 0.4 : 0.1);
        } else {
          runner.shieldSprite.setAlpha(0.3 + Math.sin(time / 100) * 0.1);
        }
      }

      // Shield expired
      if (timeLeft <= 0) {
        runner.hasShield = false;
        if (runner.shieldSprite) {
          runner.shieldSprite.setVisible(false);
        }

        // Scale back down
        this.tweens.add({
          targets: [runner.sprite, runner.glow],
          scaleX: 1,
          scaleY: 1,
          duration: 200,
          ease: "Back.easeIn",
        });
      }
    });
  }

  private destroyObstacleWithAnimation(obstacle: Obstacle): void {
    const obsX = obstacle.sprite.x + obstacle.width / 2;
    const obsY = obstacle.sprite.y + obstacle.height / 2;

    // Explosion particles
    for (let i = 0; i < 16; i++) {
      const angle = (Math.PI * 2 * i) / 16;
      const speed = 4 + Math.random() * 4;
      this.jumpParticles.push({
        x: obsX,
        y: obsY,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        life: 1,
        maxLife: 1,
        size: 4 + Math.random() * 4,
        color: 0x00ff00,
        laneIndex: obstacle.laneIndex,
      });
    }

    // Add score for destroying
    this.score += 25;

    // Destroy the obstacle
    obstacle.sprite.destroy();
    this.obstacles = this.obstacles.filter((o) => o !== obstacle);

    // Screen shake for impact
    this.screenShakeIntensity = 5;
  }

  private showLifeLostMessage(runnerIndex: number): void {
    const { width } = GameSettings.canvas;
    const { height: laneHeight, dividerHeight } = GameSettings.lanes;

    // Calculate center of the lane
    let centerY: number;
    if (runnerIndex === 0) {
      centerY = laneHeight / 2;
    } else {
      centerY = laneHeight + dividerHeight + laneHeight / 2;
    }

    const message = this.add.text(width / 2, centerY, "LIFE LOST!", {
      fontFamily: "Courier New",
      fontSize: "28px",
      color: "#00FF00",
      stroke: "#00FF00",
      strokeThickness: 2,
    });
    message.setOrigin(0.5);
    message.setDepth(50);
    message.setAlpha(1);

    // Animate and fade out
    this.tweens.add({
      targets: message,
      y: centerY - 30,
      alpha: 0,
      scale: 1.5,
      duration: 1000,
      ease: "Power2",
      onComplete: () => {
        message.destroy();
      },
    });
  }

  private startCountdown(): void {
    this.isCountingDown = true;
    let count = GameSettings.game.countdownDuration;

    this.countdownText.setText(String(count));

    // Play beep for first number
    this.playBeepSound(600);

    this.time.addEvent({
      delay: 1000,
      repeat: count - 1,
      callback: () => {
        count--;

        // Play beep sound for each countdown number (higher pitch for GO!)
        this.playBeepSound(count > 0 ? 600 : 900);

        if (count > 0) {
          this.countdownText.setText(String(count));
          this.tweens.add({
            targets: this.countdownText,
            scale: { from: 1.5, to: 1 },
            duration: 300,
            ease: "Back.easeOut",
          });
        } else {
          this.countdownText.setText("GO!");
          this.tweens.add({
            targets: this.countdownText,
            scale: { from: 1.5, to: 1 },
            duration: 200,
          });

          this.time.delayedCall(500, () => {
            this.countdownOverlay.setVisible(false);
            this.isCountingDown = false;
            this.startGame();
          });
        }
      },
    });
  }

  private startGame(): void {
    this.gameStarted = true;
    this.gameOver = false;
    this.score = 0;
    this.gameSpeed = GameSettings.game.initialSpeed;
    this.lastSpawnTime = this.time.now;
    this.lastCoinSpawnTime = this.time.now;
    this.nextLaneToSpawn = 0;

    // Start background music
    this.startMusic();

    // Reset lives
    this.runners.forEach((runner) => {
      runner.lives = 3;
      runner.lifeIcons.forEach((icon) => {
        icon.setAlpha(1);
        icon.setText("♥");
      });
    });

    this.scoreText.setVisible(true);
    this.scoreGlow.setVisible(true);

    try {
      if (window.FarcadeSDK?.singlePlayer?.actions?.ready) {
        window.FarcadeSDK.singlePlayer.actions.ready();
      }
    } catch (e) {
      console.error("SDK ready call failed:", e);
    }
  }

  private restartGame(): void {
    this.runners.forEach((runner) => {
      runner.y = runner.groundY;
      runner.velocity = 0;
      runner.isJumping = false;
      runner.jumpCount = 0;
      runner.isDucking = false;
      runner.trail = [];
      runner.lives = 3;
      runner.hasShield = false;
      runner.shieldEndTime = 0;
      if (runner.shieldSprite) {
        runner.shieldSprite.setVisible(false);
      }
      // Reset scale
      runner.sprite.setScale(1);
      runner.glow.setScale(1);
      runner.lifeIcons.forEach((icon) => {
        icon.setAlpha(1);
        icon.setText("♥");
      });
    });

    this.obstacles.forEach((obs) => obs.sprite.destroy());
    this.obstacles = [];

    this.coins.forEach((coin) => coin.sprite.destroy());
    this.coins = [];

    this.shields.forEach((shield) => shield.sprite.destroy());
    this.shields = [];

    this.jumpParticles = [];

    this.gameOver = false;
    this.gameStarted = false;
    this.score = 0;
    this.gameSpeed = GameSettings.game.initialSpeed;
    this.scoreText.setText("0");
    this.scoreGlow.setText("0");
    this.scoreText.setVisible(false);
    this.scoreGlow.setVisible(false);
    this.screenShakeIntensity = 0;
    this.lastShieldSpawnTime = 0;
    this.lastFloatingSpawnTime = 0;
    this.lastSpawnTime = 0;
    this.lastCoinSpawnTime = 0;
    this.nextLaneToSpawn = 0;

    // Stop any playing music
    this.stopMusic();

    // On restart, never show tutorial, go straight to countdown
    this.tutorialContainer.setVisible(false);
    this.countdownText.setVisible(true);
    this.countdownOverlay.setVisible(true);
    this.startCountdown();
  }

  private spawnObstacle(laneIndex: number): void {
    const { width, height } = GameSettings.canvas;
    const {
      height: laneHeight,
      dividerHeight,
      groundHeight,
    } = GameSettings.lanes;
    const { width: obsWidth, heights } = GameSettings.obstacles;

    const laneObstacles = this.obstacles.filter(
      (o) => o.laneIndex === laneIndex
    );
    const lastObs = laneObstacles[laneObstacles.length - 1];
    if (
      lastObs &&
      lastObs.sprite.x + obsWidth + GameSettings.game.minObstacleGap > width
    ) {
      return;
    }

    const obsHeight = heights[Math.floor(Math.random() * heights.length)];

    let obsY: number;
    if (laneIndex === 0) {
      obsY = laneHeight - groundHeight - obsHeight;
    } else {
      obsY = height - groundHeight - obsHeight;
    }

    const container = this.add.container(width, obsY);
    container.setDepth(8);

    const color =
      laneIndex === 0
        ? GameSettings.colors.player1
        : GameSettings.colors.player2;
    const darkColor =
      laneIndex === 0
        ? GameSettings.colors.player1Dark
        : GameSettings.colors.player2Dark;

    // Glow behind obstacle
    const glow = this.add.rectangle(
      obsWidth / 2,
      obsHeight / 2,
      obsWidth + 8,
      obsHeight + 8,
      color,
      0.2
    );

    const outer = this.add.rectangle(
      obsWidth / 2,
      obsHeight / 2,
      obsWidth,
      obsHeight,
      color
    );

    // Inner with diagonal stripes pattern
    const inner = this.add.rectangle(
      obsWidth / 2,
      obsHeight / 2,
      obsWidth - 8,
      obsHeight - 8,
      GameSettings.colors.background
    );

    // Create clean parallel diagonal stripes using graphics
    const stripes = this.add.graphics();
    stripes.lineStyle(2, darkColor, 0.7);

    // Draw parallel diagonal lines from top-left to bottom-right
    const padding = 4;
    const stripeGap = 10;

    // Calculate total diagonal distance
    const innerW = obsWidth - padding * 2;
    const innerH = obsHeight - padding * 2;

    // Draw lines starting from left edge and top edge
    for (let offset = -innerH; offset <= innerW; offset += stripeGap) {
      // Start point
      let x1, y1, x2, y2;

      if (offset < 0) {
        // Start from left edge
        x1 = padding;
        y1 = padding - offset;
      } else {
        // Start from top edge
        x1 = padding + offset;
        y1 = padding;
      }

      // End point - go diagonally to bottom-right
      const dx = Math.min(innerW - (x1 - padding), innerH - (y1 - padding));
      x2 = x1 + dx;
      y2 = y1 + dx;

      // Clip to bounds
      if (
        x1 >= padding &&
        x1 <= obsWidth - padding &&
        y1 >= padding &&
        y1 <= obsHeight - padding &&
        x2 >= padding &&
        y2 >= padding
      ) {
        stripes.beginPath();
        stripes.moveTo(x1, y1);
        stripes.lineTo(
          Math.min(x2, obsWidth - padding),
          Math.min(y2, obsHeight - padding)
        );
        stripes.strokePath();
      }
    }

    container.add([glow, outer, inner, stripes]);

    this.obstacles.push({
      sprite: container,
      width: obsWidth,
      height: obsHeight,
      laneIndex,
      isFloating: false,
      obsY,
    });
  }

  // Spawn floating obstacle - player must duck to pass
  private spawnFloatingObstacle(laneIndex: number): void {
    const { width, height } = GameSettings.canvas;
    const {
      height: laneHeight,
      dividerHeight,
      groundHeight,
    } = GameSettings.lanes;
    const { width: playerWidth, height: playerHeight } = GameSettings.player;
    const duckHeight = playerHeight * 0.5;

    // Check we don't spawn too close to another obstacle (use larger gap for floating)
    const laneObstacles = this.obstacles.filter(
      (o) => o.laneIndex === laneIndex
    );
    const lastObs = laneObstacles[laneObstacles.length - 1];
    const minGap =
      GameSettings.game.minFloatingGap || GameSettings.game.minObstacleGap;
    if (lastObs && lastObs.sprite.x + minGap > width) {
      return;
    }

    const obsWidth = 60; // Wider than ground obstacles
    const obsHeight = 200; // Tall enough to prevent jumping over

    // Calculate ground Y for this lane
    let groundY: number;
    if (laneIndex === 0) {
      groundY = laneHeight - groundHeight;
    } else {
      groundY = height - groundHeight;
    }

    // Position: player duckHeight is 20px, normalHeight is 40px
    // The bottom of floating obstacle should be at groundY - duckHeight - small gap
    // This means player must duck (20px tall) to pass under it
    const gapAboveDuck = 4; // Small gap so it's passable when ducking
    const floatingBottomY = groundY - duckHeight - gapAboveDuck;
    const obsY = floatingBottomY - obsHeight; // Top of the obstacle

    const container = this.add.container(width, obsY);
    container.setDepth(8);

    const color =
      laneIndex === 0
        ? GameSettings.colors.player1
        : GameSettings.colors.player2;
    const darkColor =
      laneIndex === 0
        ? GameSettings.colors.player1Dark
        : GameSettings.colors.player2Dark;

    // Glow behind obstacle
    const glow = this.add.rectangle(
      obsWidth / 2,
      obsHeight / 2,
      obsWidth + 8,
      obsHeight + 8,
      color,
      0.2
    );

    const outer = this.add.rectangle(
      obsWidth / 2,
      obsHeight / 2,
      obsWidth,
      obsHeight,
      color
    );

    // Inner with different pattern for floating (horizontal lines)
    const inner = this.add.rectangle(
      obsWidth / 2,
      obsHeight / 2,
      obsWidth - 6,
      obsHeight - 6,
      GameSettings.colors.background
    );

    // Horizontal stripes for floating obstacles (different from ground ones)
    const stripes = this.add.graphics();
    stripes.lineStyle(2, darkColor, 0.7);
    const stripeGap = 6;
    for (let y = 4; y < obsHeight - 4; y += stripeGap) {
      stripes.beginPath();
      stripes.moveTo(4, y);
      stripes.lineTo(obsWidth - 4, y);
      stripes.strokePath();
    }

    container.add([glow, outer, inner, stripes]);

    this.obstacles.push({
      sprite: container,
      width: obsWidth,
      height: obsHeight,
      laneIndex,
      isFloating: true,
      obsY,
    });
  }

  update(time: number, delta: number): void {
    this.updateMatrixRain();
    this.updateParticles();
    this.updateScreenShake();

    if (!this.gameStarted || this.gameOver) return;

    this.updateDuckState();
    this.updateRunners();
    this.updateTrails();

    this.gameSpeed = Math.min(
      this.gameSpeed + GameSettings.game.speedIncrement,
      GameSettings.game.maxSpeed
    );

    this.updateObstacles();
    this.updateCoins();

    // Spawn obstacles - alternating at start, random after score 500
    if (
      time - this.lastSpawnTime >
      GameSettings.game.spawnInterval + Math.random() * 300
    ) {
      // After score 500, randomly choose lane (more challenging)
      // Before that, alternate lanes (easier for beginners)
      if (this.score >= 500) {
        // 70% chance random, 30% chance alternate for variety
        const randomLane =
          Math.random() < 0.7
            ? Math.floor(Math.random() * 2)
            : this.nextLaneToSpawn;
        this.spawnObstacle(randomLane);
        this.nextLaneToSpawn = randomLane === 0 ? 1 : 0;
      } else {
        this.spawnObstacle(this.nextLaneToSpawn);
        this.nextLaneToSpawn = this.nextLaneToSpawn === 0 ? 1 : 0;
      }
      this.lastSpawnTime = time;
    }

    // Spawn floating obstacles (duck to pass) - after score 300, less frequent
    if (
      this.score >= 300 &&
      time - this.lastFloatingSpawnTime > 4000 + Math.random() * 3000
    ) {
      const floatingLane = Math.floor(Math.random() * 2);
      this.spawnFloatingObstacle(floatingLane);
      this.lastFloatingSpawnTime = time;
    }

    // Spawn coins
    if (time - this.lastCoinSpawnTime > 2500 + Math.random() * 2000) {
      this.spawnCoin();
      this.lastCoinSpawnTime = time;
    }

    // Spawn shields randomly (less frequent)
    if (time - this.lastShieldSpawnTime > 12000 + Math.random() * 8000) {
      this.spawnShield();
      this.lastShieldSpawnTime = time;
    }

    // Update runner shield states
    this.updateRunnerShields(time);

    this.checkCollisions();
    this.checkCoinCollection();
    this.checkShieldCollection();
    this.updateShields();

    this.score += this.gameSpeed; // More points per frame
    const scoreVal = Math.floor(this.score);
    this.scoreText.setText(String(scoreVal));
    this.scoreGlow.setText(String(scoreVal));

    this.updateRunnerVisuals();

    // Animate score glow
    this.scoreGlow.setAlpha(0.3 + Math.sin(time / 200) * 0.15);
  }

  private updateDuckState(): void {
    this.runners[0].isDucking =
      this.player1Ducking && !this.runners[0].isJumping;
    this.runners[1].isDucking =
      this.player2Ducking && !this.runners[1].isJumping;
  }

  private updateTrails(): void {
    const {
      width: playerWidth,
      height: playerHeight,
      startX,
    } = GameSettings.player;

    this.runners.forEach((runner) => {
      // Add trail piece - starts BEHIND the player, not at player position
      if (this.gameStarted && !this.gameOver) {
        const currentHeight = runner.isDucking
          ? runner.duckHeight
          : runner.normalHeight;
        // When ducking, offset Y position to match the player's actual position
        const yOffset = runner.isDucking
          ? runner.normalHeight - runner.duckHeight
          : 0;
        runner.trail.push({
          x: startX - 10, // Start behind the player
          y: runner.y + yOffset + currentHeight / 2,
          alpha: 0.25, // Lower initial opacity
          width: playerWidth * 0.6, // Narrower trail
          height: currentHeight * 0.8,
          color: runner.color,
        });
      }

      // Update and cull trail - faster fade out
      runner.trail = runner.trail.filter((piece) => {
        piece.x -= this.gameSpeed * 0.6;
        piece.alpha -= 0.04; // Faster fade
        return piece.alpha > 0 && piece.x > -20;
      });
    });
  }

  private updateParticles(): void {
    this.particleGraphics.clear();
    this.trailGraphics.clear();

    this.jumpParticles = this.jumpParticles.filter((particle) => {
      particle.x += particle.vx;
      particle.y += particle.vy;
      particle.vy += 0.15;
      particle.life -= 0.03;

      if (particle.life <= 0) return false;

      const alpha = particle.life;
      this.particleGraphics.fillStyle(particle.color, alpha);
      this.particleGraphics.fillCircle(
        particle.x,
        particle.y,
        particle.size * particle.life
      );

      return true;
    });

    // Draw trails on separate graphics layer (behind player)
    this.runners.forEach((runner) => {
      runner.trail.forEach((piece) => {
        this.trailGraphics.fillStyle(piece.color, piece.alpha * 0.4);
        this.trailGraphics.fillRect(
          piece.x - piece.width / 2,
          piece.y - piece.height / 2,
          piece.width,
          piece.height
        );
      });
    });
  }

  private updateScreenShake(): void {
    if (this.screenShakeIntensity > 0.1) {
      const offsetX = (Math.random() - 0.5) * this.screenShakeIntensity;
      const offsetY = (Math.random() - 0.5) * this.screenShakeIntensity;
      this.cameras.main.setScroll(offsetX, offsetY);
      this.screenShakeIntensity *= this.screenShakeDecay;
    } else {
      this.cameras.main.setScroll(0, 0);
      this.screenShakeIntensity = 0;
    }
  }

  private updateMatrixRain(): void {
    const { height } = GameSettings.canvas;
    const { height: laneHeight, dividerHeight } = GameSettings.lanes;
    const { characters, minSpeed, maxSpeed, minOpacity, maxOpacity } =
      GameSettings.matrixRain;

    this.matrixDrops.forEach((drop, index) => {
      const laneStartY = drop.laneIndex === 0 ? 0 : laneHeight + dividerHeight;
      const laneEndY = drop.laneIndex === 0 ? laneHeight : height;

      drop.y += drop.speed;
      drop.changeTimer++;

      if (drop.y > laneEndY) {
        drop.y = laneStartY - drop.size;
        drop.speed = minSpeed + Math.random() * (maxSpeed - minSpeed);
        drop.opacity = minOpacity + Math.random() * (maxOpacity - minOpacity);
      }

      const text = this.matrixTexts[index];
      text.setY(drop.y);

      // Change character less frequently for smoother look
      if (drop.changeTimer > 15) {
        drop.char = characters[Math.floor(Math.random() * characters.length)];
        text.setText(drop.char);
        drop.changeTimer = 0;
      }

      text.setAlpha(drop.opacity);
    });
  }

  private updateRunners(): void {
    this.runners.forEach((runner) => {
      runner.velocity += GameSettings.player.gravity;
      runner.y += runner.velocity;

      if (runner.y >= runner.groundY) {
        runner.y = runner.groundY;
        runner.velocity = 0;
        runner.isJumping = false;
        runner.jumpCount = 0;
      }
    });
  }

  private updateRunnerVisuals(): void {
    const {
      width: playerWidth,
      height: playerHeight,
      startX,
    } = GameSettings.player;

    this.runners.forEach((runner) => {
      const currentHeight = runner.isDucking
        ? runner.duckHeight
        : runner.normalHeight;
      const yOffset = runner.isDucking
        ? runner.normalHeight - runner.duckHeight
        : 0;

      runner.sprite.setSize(playerWidth, currentHeight);
      runner.sprite.setPosition(
        startX + playerWidth / 2,
        runner.y + yOffset + currentHeight / 2
      );

      // Inner sprite follows main sprite
      runner.innerSprite.setSize(playerWidth - 8, currentHeight - 8);
      runner.innerSprite.setPosition(
        startX + playerWidth / 2,
        runner.y + yOffset + currentHeight / 2 + 2
      );

      // Highlight on top (scaled when ducking)
      const highlightH = runner.isDucking
        ? currentHeight * 0.2
        : currentHeight * 0.15;
      runner.highlight.setSize(playerWidth * 0.3, highlightH);
      runner.highlight.setPosition(
        startX + playerWidth * 0.25,
        runner.y + yOffset + currentHeight * 0.2
      );

      // Glow follows the actual player size when ducking
      runner.glow.setSize(playerWidth + 12, currentHeight + 12);
      runner.glow.setPosition(
        startX + playerWidth / 2,
        runner.y + yOffset + currentHeight / 2
      );

      const eyeOffsetX = playerWidth * 0.28;
      const eyeOffsetY = currentHeight * 0.28;

      runner.eyeLeft.setPosition(
        startX + eyeOffsetX,
        runner.y + yOffset + eyeOffsetY
      );
      runner.eyeRight.setPosition(
        startX + playerWidth - eyeOffsetX,
        runner.y + yOffset + eyeOffsetY
      );

      // Update mouth position
      runner.mouth.clear();
      runner.mouth.lineStyle(2, 0x006600, 0.8);
      runner.mouth.beginPath();
      runner.mouth.moveTo(
        startX + playerWidth * 0.35,
        runner.y + yOffset + currentHeight * 0.65
      );
      runner.mouth.lineTo(
        startX + playerWidth * 0.65,
        runner.y + yOffset + currentHeight * 0.65
      );
      runner.mouth.strokePath();
    });
  }

  private updateObstacles(): void {
    this.obstacles.forEach((obs) => {
      obs.sprite.x -= this.gameSpeed;
    });

    this.obstacles = this.obstacles.filter((obs) => {
      if (obs.sprite.x + obs.width < 0) {
        obs.sprite.destroy();
        return false;
      }
      return true;
    });
  }

  private updateCoins(): void {
    this.coins.forEach((coin) => {
      coin.x -= this.gameSpeed;
      coin.sprite.x = coin.x;
      coin.glowPhase += 0.08;

      // Pulsing glow effect
      const glowScale = 1 + Math.sin(coin.glowPhase) * 0.1;
      coin.sprite.setScale(glowScale);
    });

    this.coins = this.coins.filter((coin) => {
      if (coin.collected || coin.x < -30) {
        coin.sprite.destroy();
        return false;
      }
      return true;
    });
  }

  private checkCoinCollection(): void {
    const {
      startX,
      width: playerWidth,
      height: playerHeight,
    } = GameSettings.player;

    this.coins.forEach((coin) => {
      if (coin.collected) return;

      const runner = this.runners[coin.laneIndex];
      const currentHeight = runner.isDucking
        ? runner.duckHeight
        : runner.normalHeight;

      const playerCenterX = startX + playerWidth / 2;
      const playerCenterY = runner.y + currentHeight / 2;

      const dx = playerCenterX - coin.x;
      const dy = playerCenterY - coin.y;
      const dist = Math.sqrt(dx * dx + dy * dy);

      if (dist < 35) {
        coin.collected = true;
        // Coins add 50 points to score
        this.score += 50;
        this.triggerHaptic();

        // Collection particles - neon green
        for (let i = 0; i < 6; i++) {
          const angle = (Math.PI * 2 * i) / 6;
          this.jumpParticles.push({
            x: coin.x,
            y: coin.y,
            vx: Math.cos(angle) * 3,
            vy: Math.sin(angle) * 3,
            life: 1,
            maxLife: 1,
            size: 3,
            color: 0x00ff00,
            laneIndex: coin.laneIndex,
          });
        }
      }
    });
  }

  private checkCollisions(): void {
    const {
      startX,
      width: playerWidth,
      height: playerHeight,
    } = GameSettings.player;

    for (let i = 0; i < 2; i++) {
      const runner = this.runners[i];
      const laneObstacles = this.obstacles.filter((o) => o.laneIndex === i);

      const currentHeight = runner.isDucking
        ? runner.duckHeight
        : runner.normalHeight;
      const yOffset = runner.isDucking
        ? runner.normalHeight - runner.duckHeight
        : 0;

      for (const obs of laneObstacles) {
        const playerLeft = startX + 3;
        const playerRight = startX + playerWidth - 3;
        const playerTop = runner.y + yOffset + 3;
        const playerBottom = runner.y + yOffset + currentHeight - 3;

        const obsLeft = obs.sprite.x;
        const obsRight = obs.sprite.x + obs.width;
        const obsTop = obs.sprite.y;
        const obsBottom = obs.sprite.y + obs.height;

        if (
          playerRight > obsLeft &&
          playerLeft < obsRight &&
          playerBottom > obsTop &&
          playerTop < obsBottom
        ) {
          this.handleCollision(i, obs);
          return;
        }
      }
    }
  }

  private handleCollision(runnerIndex: number, obstacle: Obstacle): void {
    const runner = this.runners[runnerIndex];

    // If runner has shield, destroy obstacle instead of losing life
    if (runner.hasShield) {
      this.destroyObstacleWithAnimation(obstacle);
      this.triggerHaptic();
      return;
    }

    // Play hit sound
    this.playHitSound();

    // Remove the obstacle that was hit
    obstacle.sprite.destroy();
    this.obstacles = this.obstacles.filter((o) => o !== obstacle);

    // Lose a life
    runner.lives--;

    // Update life icons
    if (runner.lives >= 0 && runner.lives < runner.lifeIcons.length) {
      runner.lifeIcons[runner.lives].setAlpha(0.2);
      runner.lifeIcons[runner.lives].setText("♡");
    }

    // Show life lost message in the lane center
    this.showLifeLostMessage(runnerIndex);

    // Screen shake on hit
    this.screenShakeIntensity = 8;

    // Flash the runner
    this.tweens.add({
      targets: [runner.sprite, runner.glow],
      alpha: 0.3,
      duration: 100,
      yoyo: true,
      repeat: 3,
    });

    // Haptic feedback on hit
    this.triggerHaptic();

    // Check if game over (any runner loses all lives)
    if (runner.lives <= 0) {
      this.handleGameOver();
    }
  }

  private handleGameOver(): void {
    this.gameOver = true;
    this.gameStarted = false;

    // Stop background music
    this.stopMusic();

    // Screen shake on death
    this.screenShakeIntensity = 15;

    try {
      if (window.FarcadeSDK?.singlePlayer?.actions?.gameOver) {
        window.FarcadeSDK.singlePlayer.actions.gameOver({
          score: Math.floor(this.score),
        });
      }
    } catch (e) {
      console.error("Game over SDK call failed:", e);
    }
  }
}
