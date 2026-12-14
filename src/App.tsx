/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useEffect, useRef, useState } from 'react';
import {
  BookOpen,
  Carrot,
  ChevronDown,
  ChevronUp,
  Film,
  Gift,
  Pause,
  Play,
  RotateCcw,
  Square,
  Trees,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { type ArenaMode } from './scene/audioEngine';
import {
  SantaWorkshopEngine,
  type WorkshopSnapshot,
} from './scene/SantaWorkshopEngine';

const INITIAL_SNAPSHOT: WorkshopSnapshot = {
  arena: 'santa',
  playing: true,
  soundOn: false,
  recording: false,
  packedCount: 0,
  totalCount: 18,
  progress: 0,
  contextLost: false,
  unsupportedRecording: false,
};

export default function App() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const engineRef = useRef<SantaWorkshopEngine | null>(null);
  const [snapshot, setSnapshot] = useState<WorkshopSnapshot>(INITIAL_SNAPSHOT);
  const [dockOpen, setDockOpen] = useState(true);
  const [initError, setInitError] = useState<string | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    let engine: SantaWorkshopEngine | null = null;
    try {
      engine = new SantaWorkshopEngine(canvas, (next) => {
        setSnapshot(next);
      });
      engineRef.current = engine;
    } catch (err) {
      setInitError(
        err instanceof Error
          ? err.message
          : 'Não foi possível iniciar o cenário 3D.',
      );
    }

    return () => {
      engineRef.current = null;
      engine?.dispose();
    };
  }, []);

  const handleSelectArena = (arena: ArenaMode) => {
    engineRef.current?.setArena(arena);
  };

  const handleTogglePlay = () => {
    engineRef.current?.togglePlay();
  };

  const handleRestart = () => {
    engineRef.current?.restart();
  };

  const handleToggleSound = () => {
    engineRef.current?.toggleSound();
  };

  const handleRecord = () => {
    const engine = engineRef.current;
    if (!engine) return;
    if (snapshot.recording) {
      engine.stopRecording();
    } else {
      engine.startRecording();
    }
  };

  const stageBg =
    snapshot.arena === 'santa'
      ? 'bg-[#090f22]'
      : snapshot.arena === 'monkey'
        ? 'bg-[#16281c]'
        : snapshot.arena === 'rabbit'
          ? 'bg-[#1b2919]'
          : 'bg-[#151226]';

  return (
    <main
      className={`relative flex h-screen w-screen items-center justify-center overflow-hidden ${stageBg} select-none`}
    >
      {/* 1920x1080 Compositor Stage */}
      <div className="relative flex h-full w-full items-center justify-center p-2 sm:p-4">
        <canvas
          ref={canvasRef}
          width={SantaWorkshopEngine.WIDTH}
          height={SantaWorkshopEngine.HEIGHT}
          className={`aspect-video max-h-full max-w-full rounded-xl ${stageBg} object-contain shadow-2xl`}
        />

        {(initError || snapshot.contextLost) && (
          <div className="absolute inset-0 z-20 flex items-center justify-center bg-[#141a17]/90 p-6 text-center text-white">
            <div className="max-w-md rounded-2xl border border-white/15 bg-[#1e2622] p-6">
              <h1 className="font-['Fredoka',sans-serif] text-2xl font-bold text-[#fde047]">
                {snapshot.arena === 'santa'
                  ? 'Oficina do Papai Noel 3D'
                  : snapshot.arena === 'monkey'
                    ? 'Árvore do Macaco 3D'
                    : snapshot.arena === 'rabbit'
                      ? 'Horta do Coelho 3D'
                      : 'Estante do Sábio Elfo 3D'}
              </h1>
              <p className="mt-2 text-sm text-stone-300">
                {initError ||
                  'O contexto gráfico WebGL foi pausado temporariamente. Recarregue ou aguarde a restauração.'}
              </p>
            </div>
          </div>
        )}
      </div>

      {/* Collapsible Bottom Control Dock */}
      <div className="pointer-events-none fixed inset-x-0 bottom-3 z-10 flex flex-col items-center gap-1.5 px-3">
        {!dockOpen ? (
          <button
            type="button"
            onClick={() => setDockOpen(true)}
            className="pointer-events-auto flex items-center gap-2 rounded-full border border-white/15 bg-[#1c2320] px-4 py-2 text-xs font-semibold text-stone-100 shadow-lg transition hover:bg-[#26302c]"
          >
            <ChevronUp className="h-4 w-4 text-[#fde047]" />
            <span>Mostrar controles</span>
          </button>
        ) : (
          <div className="pointer-events-auto flex flex-wrap items-center justify-center gap-2 rounded-2xl border border-white/15 bg-[#1c2320]/95 px-3 py-2 text-stone-100 shadow-2xl">
            <div className="flex items-center gap-1 rounded-xl bg-black/30 p-1">
              <button
                type="button"
                onClick={() => handleSelectArena('santa')}
                disabled={snapshot.recording}
                className={`flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-bold transition disabled:opacity-45 ${
                  snapshot.arena === 'santa'
                    ? 'bg-[#dc2626] text-white'
                    : 'text-stone-300 hover:bg-white/10 hover:text-white'
                }`}
              >
                <Gift className="h-3.5 w-3.5" />
                <span>Papai Noel</span>
              </button>
              <button
                type="button"
                onClick={() => handleSelectArena('monkey')}
                disabled={snapshot.recording}
                className={`flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-bold transition disabled:opacity-45 ${
                  snapshot.arena === 'monkey'
                    ? 'bg-[#16a34a] text-white'
                    : 'text-stone-300 hover:bg-white/10 hover:text-white'
                }`}
              >
                <Trees className="h-3.5 w-3.5" />
                <span>Árvore do Macaco</span>
              </button>
              <button
                type="button"
                onClick={() => handleSelectArena('rabbit')}
                disabled={snapshot.recording}
                className={`flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-bold transition disabled:opacity-45 ${
                  snapshot.arena === 'rabbit'
                    ? 'bg-[#ea580c] text-white'
                    : 'text-stone-300 hover:bg-white/10 hover:text-white'
                }`}
              >
                <Carrot className="h-3.5 w-3.5" />
                <span>Coelho</span>
              </button>
              <button
                type="button"
                onClick={() => handleSelectArena('elf')}
                disabled={snapshot.recording}
                className={`flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-bold transition disabled:opacity-45 ${
                  snapshot.arena === 'elf'
                    ? 'bg-[#6d28d9] text-white'
                    : 'text-stone-300 hover:bg-white/10 hover:text-white'
                }`}
              >
                <BookOpen className="h-3.5 w-3.5" />
                <span>Sábio Elfo</span>
              </button>
            </div>

            <button
              type="button"
              onClick={handleTogglePlay}
              disabled={snapshot.recording}
              title={snapshot.playing ? 'Pausar animação' : 'Continuar animação'}
              className="flex items-center gap-1.5 rounded-xl bg-white/10 px-3 py-2 text-xs font-semibold text-white transition hover:bg-white/20 disabled:opacity-45"
            >
              {snapshot.playing ? (
                <Pause className="h-4 w-4" />
              ) : (
                <Play className="h-4 w-4" />
              )}
              <span>{snapshot.playing ? 'Pausar' : 'Continuar'}</span>
            </button>

            <button
              type="button"
              onClick={handleRestart}
              disabled={snapshot.recording}
              title="Reiniciar contagem"
              className="flex items-center gap-1.5 rounded-xl bg-white/10 px-3 py-2 text-xs font-semibold text-white transition hover:bg-white/20 disabled:opacity-45"
            >
              <RotateCcw className="h-4 w-4" />
              <span>Reiniciar</span>
            </button>

            <button
              type="button"
              onClick={handleToggleSound}
              className={`flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold transition ${
                snapshot.soundOn
                  ? 'bg-[#facc15] text-[#3b2a06] hover:bg-[#fde047]'
                  : 'bg-white/10 text-stone-100 hover:bg-white/20'
              }`}
            >
              {snapshot.soundOn ? (
                <Volume2 className="h-4 w-4" />
              ) : (
                <VolumeX className="h-4 w-4" />
              )}
              <span>
                {snapshot.soundOn ? 'Música: ligada' : 'Música: desligada'}
              </span>
            </button>

            <button
              type="button"
              onClick={handleRecord}
              disabled={snapshot.unsupportedRecording}
              className={`flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-bold text-white transition disabled:opacity-45 ${
                snapshot.recording
                  ? 'bg-[#dc2626] hover:bg-[#b91c1c]'
                  : 'bg-[#15803d] hover:bg-[#166534]'
              }`}
            >
              {snapshot.recording ? (
                <Square className="h-3.5 w-3.5 fill-current" />
              ) : (
                <Film className="h-4 w-4" />
              )}
              <span>
                {snapshot.recording
                  ? 'Gravando… (clique para parar)'
                  : 'Gravar vídeo para o YouTube'}
              </span>
            </button>

            <div className="hidden items-center gap-2 border-l border-white/15 pl-3 sm:flex">
              <span className="font-['Fredoka',sans-serif] text-xs font-bold text-[#fde047]">
                {snapshot.packedCount}/{snapshot.totalCount}
              </span>
              <div className="h-2 w-20 overflow-hidden rounded-full bg-white/15">
                <div
                  className="h-full bg-[#22c55e] transition-[width] duration-150"
                  style={{ width: `${Math.round(snapshot.progress * 100)}%` }}
                />
              </div>
            </div>

            <button
              type="button"
              onClick={() => setDockOpen(false)}
              title="Ocultar controles"
              aria-label="Ocultar controles"
              className="rounded-xl p-2 text-stone-300 transition hover:bg-white/10 hover:text-white"
            >
              <ChevronDown className="h-4 w-4" />
            </button>
          </div>
        )}
      </div>
    </main>
  );
}
