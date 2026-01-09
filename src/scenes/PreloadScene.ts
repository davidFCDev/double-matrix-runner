import GameSettings from "../config/GameSettings";
import { PreloadSceneBase } from "./PreloadSceneBase";

/**
 * PreloadScene - Carga los assets iniciales del juego
 *
 * Estrategia de audio:
 * - Durante preload: Se carga la música de preload (matrix2) para reproducir durante la animación
 * - Lazy loading: Las otras canciones (matrix1, matrix3) se cargan después en segundo plano
 * - Una vez cargadas todas, se selecciona aleatoriamente al iniciar partida
 */
export class PreloadScene extends PreloadSceneBase {
  private preloadMusic: HTMLAudioElement | null = null;
  private musicStarted: boolean = false;

  constructor() {
    super("PreloadScene", "DualMatrixRunnerScene");
  }

  protected loadProjectAssets(): void {
    // Cargar la música de preload como HTML Audio (más rápido para empezar a sonar)
    const preloadMusicUrl = GameSettings.audio.urls.preloadMusic;
    if (preloadMusicUrl) {
      this.preloadMusic = new Audio(preloadMusicUrl);
      this.preloadMusic.volume = GameSettings.audio.musicVolume;
      this.preloadMusic.loop = true;

      // Intentar reproducir cuando esté lista
      this.preloadMusic.addEventListener("canplaythrough", () => {
        if (!this.musicStarted) {
          this.musicStarted = true;
          this.preloadMusic?.play().catch(() => {
            // Autoplay bloqueado, se reproducirá con interacción del usuario
          });
        }
      });

      // Empezar a cargar
      this.preloadMusic.load();
    }

    // No hay otros assets que cargar por ahora (todo se genera proceduralmente)
    // Si tuviéramos sprites/imágenes, los cargaríamos aquí:
    // this.load.image('key', 'url');
  }

  protected onAssetsLoaded(): void {
    // Los assets básicos están cargados
    // Guardamos la referencia de la música de preload para pasarla a la escena principal
    if (this.preloadMusic) {
      // Guardar en el registro del juego para que DualMatrixRunnerScene pueda usarla
      this.registry.set("preloadMusic", this.preloadMusic);
      this.registry.set(
        "preloadMusicUrl",
        GameSettings.audio.urls.preloadMusic
      );
    }

    // Iniciar carga lazy de las otras canciones en segundo plano
    this.lazyLoadMusicTracks();
  }

  private lazyLoadMusicTracks(): void {
    const musicUrls = GameSettings.audio.urls.music;
    const loadedTracks: string[] = [];

    // Precargar las otras canciones en segundo plano
    musicUrls.forEach((url, index) => {
      const audio = new Audio();
      audio.preload = "auto";
      audio.src = url;

      audio.addEventListener(
        "canplaythrough",
        () => {
          loadedTracks.push(url);

          // Cuando todas estén cargadas, guardar en registry
          if (loadedTracks.length === musicUrls.length) {
            // Combinar la música de preload con las otras para tener todas disponibles
            const allMusicUrls = [
              GameSettings.audio.urls.preloadMusic,
              ...musicUrls,
            ];
            this.registry.set("allMusicUrls", allMusicUrls);
            this.registry.set("musicLoaded", true);
          }
        },
        { once: true }
      );

      // Iniciar precarga
      audio.load();
    });
  }

  protected checkTransition(): void {
    if (this.animationComplete && this.assetsLoaded) {
      // Fade out de la música de preload antes de transicionar
      if (this.preloadMusic && this.musicStarted) {
        this.fadeOutMusic(() => {
          this.scene.start(this.nextSceneKey);
        });
      } else {
        this.scene.start(this.nextSceneKey);
      }
    }
  }

  private fadeOutMusic(callback: () => void): void {
    if (!this.preloadMusic) {
      callback();
      return;
    }

    const fadeInterval = 50;
    const fadeDuration = 500;
    const steps = fadeDuration / fadeInterval;
    const volumeStep = this.preloadMusic.volume / steps;
    let currentStep = 0;

    const fadeTimer = setInterval(() => {
      currentStep++;
      if (this.preloadMusic) {
        this.preloadMusic.volume = Math.max(
          0,
          this.preloadMusic.volume - volumeStep
        );
      }

      if (currentStep >= steps) {
        clearInterval(fadeTimer);
        if (this.preloadMusic) {
          this.preloadMusic.pause();
          this.preloadMusic = null;
        }
        callback();
      }
    }, fadeInterval);
  }
}
