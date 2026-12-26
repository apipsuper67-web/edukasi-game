import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ClassroomRoomModal } from './components/ClassroomRoomModal';
import { GameCanvas, type GameCanvasHandle } from './components/GameCanvas';
import { GameHud } from './components/GameHud';
import { GddGuideModal } from './components/GddGuideModal';
import { QuizArenaView } from './components/QuizArenaView';
import { QuizModal } from './components/QuizModal';
import { RaceTournamentView } from './components/RaceTournamentView';
import { OutcomeModal, PauseModal } from './components/StatusModals';
import { TeamSetupModal } from './components/TeamSetupModal';
import { TitleScreen, type SelectedGameMode } from './components/TitleScreen';
import { DEFAULT_PLAYER_SLOTS, HERO_LIST } from './game/assets';
import { soundEngine } from './game/audio';
import { classroomClient } from './game/classroomClient';
import { LEVELS } from './game/levels';
import { quizArenaClient } from './game/quizArenaClient';
import type { RaceItemType } from './game/raceEngine';
import { raceTournamentClient } from './game/raceTournamentClient';
import {
  loadHighestUnlockedLevel,
  loadLeaderboard,
  saveHighestUnlockedLevel,
  saveLeaderboardEntry,
} from './game/storage';
import type {
  ActiveQuizPrompt,
  GamePhase,
  GradeLevel,
  HeroId,
  HudSnapshot,
  LeaderboardEntry,
  PlayerSlotConfig,
  RunSnapshot,
} from './game/types';
import type { QuizRoomPublicState } from './server/quizRoomStore';
import type { RaceAttackEvent, RaceTournamentPublicState } from './server/raceTournamentStore';
import type { RoomPublicState } from './server/roomStore';

function createInitialHud(levelIndex: number): HudSnapshot {
  const level = LEVELS[levelIndex] ?? LEVELS[0];
  return {
    levelIndex,
    worldId: level.id,
    levelTitle: level.title,
    levelSubtitle: level.subtitle,
    objectiveText: level.objectiveSummary,
    teamScore: 0,
    keysCollected: 0,
    keysRequired: level.keysRequired,
    gateOpen: false,
    hearts: 5,
    maxHearts: 5,
    lastHeartDamageAt: 0,
    elapsedSeconds: 0,
    synergyActive: false,
    wasteSorted: 0,
    wasteTotal: level.collectibles.filter((c) => c.kind === 'waste').length,
    players: [],
    nearbyPrompt: null,
  };
}

export default function App() {
  const searchParams =
    typeof window !== 'undefined' ? new URLSearchParams(window.location.search) : null;
  const autostart = searchParams?.get('autostart') === '1';
  const modeParam = searchParams?.get('mode');
  const inviteRoomParam = (searchParams?.get('room') ?? '')
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '')
    .slice(0, 6);

  const initialActiveGame: SelectedGameMode =
    modeParam === 'quiz' ? 'quiz' : modeParam === 'race' ? 'race' : 'adventure';

  const [selectedGame, setSelectedGame] = useState<SelectedGameMode>(initialActiveGame);
  const [activeView, setActiveView] = useState<'hub' | 'adventure' | 'quiz' | 'race'>(() => {
    if (autostart) return 'adventure';
    if (modeParam === 'quiz') return 'quiz';
    if (modeParam === 'race') return 'race';
    return 'hub';
  });

  const [phase, setPhase] = useState<GamePhase>(autostart ? 'playing' : 'title');
  const [grade, setGrade] = useState<GradeLevel>('SMP');
  const [teamName, setTeamName] = useState<string>('Tim Eduverse');
  const [playerSlots, setPlayerSlots] = useState<PlayerSlotConfig[]>(DEFAULT_PLAYER_SLOTS);
  const [levelIndex, setLevelIndex] = useState<number>(0);
  const [runNonce, setRunNonce] = useState<number>(1);
  const [carriedTeamScore, setCarriedTeamScore] = useState<number>(0);
  const [highestUnlocked, setHighestUnlocked] = useState<number>(() =>
    loadHighestUnlockedLevel()
  );
  const [leaderboard, setLeaderboard] = useState<LeaderboardEntry[]>(() => loadLeaderboard());

  const [showSetup, setShowSetup] = useState<boolean>(false);
  const [showGuide, setShowGuide] = useState<boolean>(false);
  const [showClassroom, setShowClassroom] = useState<boolean>(
    Boolean(inviteRoomParam && !modeParam)
  );

  // Game 1: Adventure Classroom Competition state (hostToken kept strictly in memory)
  const [classroomRoom, setClassroomRoom] = useState<RoomPublicState | null>(null);
  const [myParticipantId, setMyParticipantId] = useState<string | null>(null);
  const [hostToken, setHostToken] = useState<string | null>(null);
  const [classroomError, setClassroomError] = useState<string | null>(null);

  // Game 2: Kuis Pintar Sekelas state (quizHostToken kept strictly in memory)
  const [quizRoom, setQuizRoom] = useState<QuizRoomPublicState | null>(null);
  const [quizParticipantId, setQuizParticipantId] = useState<string | null>(null);
  const [quizHostToken, setQuizHostToken] = useState<string | null>(null);
  const [quizError, setQuizError] = useState<string | null>(null);

  // Game 3: Balapan Edukasi Turnamen 20P state (raceHostToken kept strictly in memory)
  const [raceRoom, setRaceRoom] = useState<RaceTournamentPublicState | null>(null);
  const [raceParticipantId, setRaceParticipantId] = useState<string | null>(null);
  const [raceHostToken, setRaceHostToken] = useState<string | null>(null);
  const [raceLatestEvent, setRaceLatestEvent] = useState<RaceAttackEvent | null>(null);
  const [raceError, setRaceError] = useState<string | null>(null);

  const [muted, setMuted] = useState<boolean>(false);
  const [hud, setHud] = useState<HudSnapshot>(() => createInitialHud(0));
  const [activeQuiz, setActiveQuiz] = useState<ActiveQuizPrompt | null>(null);
  const [runSnapshot, setRunSnapshot] = useState<RunSnapshot | null>(null);

  const canvasHandleRef = useRef<GameCanvasHandle | null>(null);
  const lastSentProgressRef = useRef<string>('');

  const bestScore = leaderboard.length > 0 ? leaderboard[0].score : 0;

  // Sync game state machine to document.body.dataset.state ('title' | 'playing' | 'paused' | 'gameover')
  useEffect(() => {
    if (activeView === 'hub') {
      document.body.dataset.state = 'title';
      return;
    }
    if (activeView === 'quiz' || activeView === 'race') {
      document.body.dataset.state = 'playing';
      return;
    }
    const mapped =
      phase === 'title'
        ? 'title'
        : phase === 'playing'
          ? 'playing'
          : phase === 'paused'
            ? 'paused'
            : 'gameover';
    document.body.dataset.state = mapped;
  }, [activeView, phase]);

  // If invite link had ?room=CODE without ?mode=, look up which game owns that code!
  useEffect(() => {
    if (!inviteRoomParam || modeParam) return;
    let cancelled = false;
    fetch(`/api/rooms/${encodeURIComponent(inviteRoomParam)}`)
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (cancelled || !data?.ok) return;
        if (data.gameType === 'quiz') {
          setShowClassroom(false);
          setSelectedGame('quiz');
          setActiveView('quiz');
        } else if (data.gameType === 'race') {
          setShowClassroom(false);
          setSelectedGame('race');
          setActiveView('race');
        }
      })
      .catch(() => {
        // Fallback stays on Adventure Classroom modal
      });
    return () => {
      cancelled = true;
    };
  }, [inviteRoomParam, modeParam]);

  const startSession = useCallback((targetLevel: number, resetScore = true) => {
    if (document.activeElement instanceof HTMLElement) {
      document.activeElement.blur();
    }
    setShowSetup(false);
    setShowGuide(false);
    setShowClassroom(false);
    setActiveQuiz(null);
    setRunSnapshot(null);
    if (resetScore) {
      setCarriedTeamScore(0);
    }
    setLevelIndex(targetLevel);
    setRunNonce((n) => n + 1);
    setActiveView('adventure');
    setPhase('playing');
  }, []);

  // Subscribe to Game 1 Classroom Competition WebSocket events
  useEffect(() => {
    const unsubscribe = classroomClient.subscribe((ev) => {
      if (ev.type === 'room:created') {
        setClassroomError(null);
        setClassroomRoom(ev.room);
        setMyParticipantId(ev.participantId);
        setHostToken(ev.hostToken);
        setGrade(ev.room.grade);
      } else if (ev.type === 'room:joined') {
        setClassroomError(null);
        setClassroomRoom(ev.room);
        setMyParticipantId(ev.participantId);
        setHostToken(null);
        setGrade(ev.room.grade);
        if (ev.room.status === 'racing') {
          startSession(0, true);
        }
      } else if (ev.type === 'room:started') {
        setClassroomError(null);
        setClassroomRoom(ev.room);
        setGrade(ev.room.grade);
        lastSentProgressRef.current = '';
        startSession(0, true);
      } else if (ev.type === 'room:state') {
        setClassroomRoom(ev.room);
      } else if (ev.type === 'room:left') {
        setClassroomRoom(null);
        setMyParticipantId(null);
        setHostToken(null);
      } else if (ev.type === 'room:error') {
        setClassroomError(ev.error);
      }
    });
    return unsubscribe;
  }, [startSession]);

  // Subscribe to Game 2 Kuis Pintar Sekelas WebSocket events
  useEffect(() => {
    const unsubscribe = quizArenaClient.subscribe((ev) => {
      if (ev.type === 'quiz:created') {
        setQuizError(null);
        setQuizRoom(ev.room);
        setQuizParticipantId(ev.participantId);
        setQuizHostToken(ev.hostToken);
        setGrade(ev.room.grade);
      } else if (ev.type === 'quiz:joined') {
        setQuizError(null);
        setQuizRoom(ev.room);
        setQuizParticipantId(ev.participantId);
        setQuizHostToken(null);
        setGrade(ev.room.grade);
      } else if (ev.type === 'quiz:state') {
        setQuizRoom(ev.room);
      } else if (ev.type === 'quiz:left') {
        setQuizRoom(null);
        setQuizParticipantId(null);
        setQuizHostToken(null);
      } else if (ev.type === 'quiz:error') {
        setQuizError(ev.error);
      }
    });
    return unsubscribe;
  }, []);

  // Subscribe to Game 3 Balapan Edukasi Turnamen 20P WebSocket events
  useEffect(() => {
    const unsubscribe = raceTournamentClient.subscribe((ev) => {
      if (ev.type === 'race:created') {
        setRaceError(null);
        setRaceRoom(ev.room);
        setRaceParticipantId(ev.participantId);
        setRaceHostToken(ev.hostToken);
        setRaceLatestEvent(null);
        setGrade(ev.room.grade);
      } else if (ev.type === 'race:joined') {
        setRaceError(null);
        setRaceRoom(ev.room);
        setRaceParticipantId(ev.participantId);
        setRaceHostToken(null);
        setGrade(ev.room.grade);
      } else if (ev.type === 'race:state') {
        setRaceRoom(ev.room);
      } else if (ev.type === 'race:event') {
        setRaceRoom(ev.room);
        setRaceLatestEvent(ev.event);
      } else if (ev.type === 'race:left') {
        setRaceRoom(null);
        setRaceParticipantId(null);
        setRaceHostToken(null);
        setRaceLatestEvent(null);
      } else if (ev.type === 'race:error') {
        setRaceError(ev.error);
      }
    });
    return unsubscribe;
  }, []);

  // Configure local P1 hero + 1 bot co-op partner when joining/creating Game 1 classroom room
  const applyClassroomHero = useCallback((heroId: HeroId, displayName: string) => {
    setTeamName(displayName);
    const partnerHero = HERO_LIST.find((h) => h.id !== heroId)?.id ?? 'nadia';
    setPlayerSlots([
      { slotIndex: 0, heroId, controlMode: 'human', enabled: true },
      { slotIndex: 1, heroId: partnerHero, controlMode: 'bot', enabled: true },
      { slotIndex: 2, heroId: 'bima', controlMode: 'bot', enabled: false },
      { slotIndex: 3, heroId: 'sari', controlMode: 'bot', enabled: false },
    ]);
  }, []);

  const handleCreateClassroom = useCallback(
    (params: { name: string; heroId: HeroId; grade: GradeLevel; targetLevels: number }) => {
      setClassroomError(null);
      applyClassroomHero(params.heroId, params.name);
      classroomClient.createRoom(params);
    },
    [applyClassroomHero]
  );

  const handleJoinClassroom = useCallback(
    (params: { code: string; name: string; heroId: HeroId }) => {
      setClassroomError(null);
      applyClassroomHero(params.heroId, params.name);
      classroomClient.joinRoom(params);
    },
    [applyClassroomHero]
  );

  const handleStartClassroomRace = useCallback(() => {
    if (!hostToken) return;
    classroomClient.startRace(hostToken);
  }, [hostToken]);

  const handleLeaveClassroom = useCallback(() => {
    classroomClient.leaveRoom();
    setClassroomRoom(null);
    setMyParticipantId(null);
    setHostToken(null);
    setClassroomError(null);
  }, []);

  const handleLaunchSelectedGame = useCallback(() => {
    if (selectedGame === 'adventure') {
      if (classroomRoom) handleLeaveClassroom();
      startSession(levelIndex, true);
    } else if (selectedGame === 'quiz') {
      setActiveView('quiz');
    } else {
      setActiveView('race');
    }
  }, [selectedGame, classroomRoom, handleLeaveClassroom, startSession, levelIndex]);

  const handleHudUpdate = useCallback(
    (nextHud: HudSnapshot) => {
      setHud(nextHud);
      if (classroomRoom && classroomRoom.status === 'racing') {
        const key = `${nextHud.levelIndex}|${nextHud.keysCollected}|${Math.round(nextHud.teamScore)}|${nextHud.hearts}`;
        if (key !== lastSentProgressRef.current) {
          lastSentProgressRef.current = key;
          classroomClient.sendProgress({
            levelIndex: nextHud.levelIndex,
            keysCollected: nextHud.keysCollected,
            score: Math.round(nextHud.teamScore),
            hearts: nextHud.hearts,
            finished: false,
          });
        }
      }
    },
    [classroomRoom]
  );

  const handleToggleMute = useCallback(() => {
    setMuted((prev) => {
      const next = !prev;
      soundEngine.setMuted(next);
      return next;
    });
  }, []);

  const handleLevelComplete = useCallback(
    (snapshot: RunSnapshot) => {
      setActiveQuiz(null);
      setRunSnapshot(snapshot);
      setCarriedTeamScore(snapshot.teamScore);

      if (classroomRoom && classroomRoom.status === 'racing') {
        classroomClient.sendProgress({
          levelIndex: snapshot.levelIndex,
          keysCollected: snapshot.keysCollected,
          score: Math.round(snapshot.teamScore),
          hearts: snapshot.heartsRemaining,
          finished: snapshot.outcome === 'victory',
        });
      }

      if (snapshot.outcome === 'victory') {
        const nextUnlocked = saveHighestUnlockedLevel(3);
        setHighestUnlocked(nextUnlocked);
        const updatedBoard = saveLeaderboardEntry({
          id: `run-${Date.now()}`,
          teamName: snapshot.teamName,
          grade: snapshot.grade,
          score: Math.round(snapshot.teamScore),
          clearSeconds: Math.round(snapshot.elapsedSeconds),
          playerCount: snapshot.players.length,
          stars: snapshot.stars,
          dateLabel: 'Baru saja',
        });
        setLeaderboard(updatedBoard);
        setPhase('victory');
      } else {
        const nextUnlocked = saveHighestUnlockedLevel(snapshot.levelIndex + 1);
        setHighestUnlocked(nextUnlocked);
        setPhase('level_clear');
      }
    },
    [classroomRoom]
  );

  const handleGameOver = useCallback((snapshot: RunSnapshot) => {
    setActiveQuiz(null);
    setRunSnapshot(snapshot);
    setPhase('game_over');
  }, []);

  const handleOutcomePrimaryAction = useCallback(() => {
    if (!runSnapshot) return;
    if (runSnapshot.outcome === 'level_clear') {
      const nextIdx = Math.min(LEVELS.length - 1, runSnapshot.levelIndex + 1);
      startSession(nextIdx, false);
    } else if (runSnapshot.outcome === 'victory') {
      if (classroomRoom && hostToken) {
        classroomClient.startRace(hostToken);
      } else {
        startSession(0, true);
      }
    } else {
      startSession(runSnapshot.levelIndex, false);
    }
  }, [runSnapshot, startSession, classroomRoom, hostToken]);

  // Global keyboard shortcuts: Enter/Space on Hub Title, P/Escape pause, M mute, R restart (Game 1)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (
        e.target instanceof HTMLInputElement ||
        e.target instanceof HTMLTextAreaElement
      ) {
        return;
      }

      if (activeView === 'hub' && !showSetup && !showGuide && !showClassroom) {
        if (e.code === 'Enter' || e.code === 'Space') {
          e.preventDefault();
          handleLaunchSelectedGame();
        }
        return;
      }

      if (activeView !== 'adventure') return;

      if (e.code === 'KeyM' && phase !== 'title') {
        e.preventDefault();
        handleToggleMute();
        return;
      }

      if (activeQuiz || showClassroom) return;

      if (phase === 'playing') {
        if (e.code === 'Escape' || e.code === 'KeyP') {
          e.preventDefault();
          setPhase('paused');
        } else if (e.code === 'KeyR') {
          e.preventDefault();
          startSession(levelIndex, false);
        }
      } else if (phase === 'paused') {
        if (e.code === 'Escape' || e.code === 'KeyP') {
          e.preventDefault();
          setPhase('playing');
        }
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    activeView,
    phase,
    showSetup,
    showGuide,
    showClassroom,
    activeQuiz,
    levelIndex,
    startSession,
    handleLaunchSelectedGame,
    handleToggleMute,
  ]);

  return (
    <div className="relative w-screen h-screen overflow-hidden bg-[#18222f]">
      {/* TITLE HUB SCREEN (3-GAME SUITE) */}
      {activeView === 'hub' && (
        <TitleScreen
          selectedGame={selectedGame}
          grade={grade}
          playerSlots={playerSlots}
          onSelectGame={setSelectedGame}
          onLaunchSelectedGame={handleLaunchSelectedGame}
          onOpenClassroomAdventure={() => setShowClassroom(true)}
          onOpenSetup={() => setShowSetup(true)}
          onOpenGuide={() => setShowGuide(true)}
        />
      )}

      {/* GAME 1: PETUALANGAN 4 DUNIA */}
      {activeView === 'adventure' && (
        <div className="relative w-full h-full">
          <GameCanvas
            ref={canvasHandleRef}
            levelIndex={levelIndex}
            targetLevels={classroomRoom ? classroomRoom.targetLevels : LEVELS.length}
            runNonce={runNonce}
            grade={grade}
            teamName={teamName}
            playerSlots={playerSlots}
            phase={phase}
            quizOpen={Boolean(activeQuiz)}
            carriedTeamScore={carriedTeamScore}
            bestScore={bestScore}
            onHudUpdate={handleHudUpdate}
            onOpenQuiz={setActiveQuiz}
            onLevelComplete={handleLevelComplete}
            onGameOver={handleGameOver}
          />

          <GameHud
            hud={hud}
            muted={muted}
            classroomRoom={classroomRoom}
            myParticipantId={myParticipantId}
            onToggleMute={handleToggleMute}
            onPause={() => setPhase('paused')}
            onRestartLevel={() => startSession(levelIndex, false)}
            onTriggerNearbyInteract={() => canvasHandleRef.current?.triggerNearbyInteract()}
          />
        </div>
      )}

      {/* GAME 2: KUIS PINTAR SEKELAS */}
      {activeView === 'quiz' && (
        <QuizArenaView
          initialRoomCode={inviteRoomParam}
          defaultName={teamName}
          defaultGrade={grade}
          room={quizRoom}
          myParticipantId={quizParticipantId}
          hostToken={quizHostToken}
          errorMessage={quizError}
          onCreateRoom={(params) => {
            setQuizError(null);
            setTeamName(params.name);
            setGrade(params.grade);
            quizArenaClient.createRoom(params);
          }}
          onJoinRoom={(params) => {
            setQuizError(null);
            setTeamName(params.name);
            quizArenaClient.joinRoom(params);
          }}
          onStartQuiz={() => {
            if (quizHostToken) quizArenaClient.startQuiz(quizHostToken);
          }}
          onSubmitAnswer={(answerIndex) => quizArenaClient.submitAnswer(answerIndex)}
          onRevealQuestion={() => {
            if (quizHostToken) quizArenaClient.revealQuestion(quizHostToken);
          }}
          onNextQuestion={() => {
            if (quizHostToken) quizArenaClient.nextQuestion(quizHostToken);
          }}
          onLeaveRoom={() => {
            quizArenaClient.leaveRoom();
            setQuizRoom(null);
            setQuizParticipantId(null);
            setQuizHostToken(null);
            setQuizError(null);
          }}
          onClearError={() => setQuizError(null)}
          onReturnHome={() => {
            setActiveView('hub');
            setPhase('title');
          }}
        />
      )}

      {/* GAME 3: BALAPAN EDUKASI TURNAMEN 20P */}
      {activeView === 'race' && (
        <RaceTournamentView
          initialRoomCode={inviteRoomParam}
          defaultName={teamName}
          defaultGrade={grade}
          room={raceRoom}
          myParticipantId={raceParticipantId}
          hostToken={raceHostToken}
          latestEvent={raceLatestEvent}
          errorMessage={raceError}
          onCreateRoom={(params) => {
            setRaceError(null);
            setTeamName(params.name);
            setGrade(params.grade);
            raceTournamentClient.createRoom(params);
          }}
          onJoinRoom={(params) => {
            setRaceError(null);
            setTeamName(params.name);
            raceTournamentClient.joinRoom(params);
          }}
          onStartTournament={() => {
            if (raceHostToken) raceTournamentClient.startTournament(raceHostToken);
          }}
          onStartFinal={() => {
            if (raceHostToken) raceTournamentClient.startFinal(raceHostToken);
          }}
          onSyncProgress={(params) => raceTournamentClient.sendProgress(params)}
          onUseItem={(item: RaceItemType) => raceTournamentClient.useItem(item)}
          onLeaveRoom={() => {
            raceTournamentClient.leaveRoom();
            setRaceRoom(null);
            setRaceParticipantId(null);
            setRaceHostToken(null);
            setRaceLatestEvent(null);
            setRaceError(null);
          }}
          onClearError={() => setRaceError(null)}
          onReturnHome={() => {
            setActiveView('hub');
            setPhase('title');
          }}
        />
      )}

      {/* GAME 1 CLASSROOM COMPETITION & INVITE MODAL */}
      {showClassroom && (
        <ClassroomRoomModal
          initialRoomCode={inviteRoomParam}
          defaultName={teamName}
          defaultGrade={grade}
          room={classroomRoom}
          myParticipantId={myParticipantId}
          hostToken={hostToken}
          errorMessage={classroomError}
          onCreateRoom={handleCreateClassroom}
          onJoinRoom={handleJoinClassroom}
          onStartRace={handleStartClassroomRace}
          onLeaveRoom={handleLeaveClassroom}
          onClearError={() => setClassroomError(null)}
          onClose={() => setShowClassroom(false)}
        />
      )}

      {/* TEAM SETUP MODAL */}
      {showSetup && (
        <TeamSetupModal
          teamName={teamName}
          grade={grade}
          playerSlots={playerSlots}
          selectedLevelIndex={levelIndex}
          highestUnlockedLevel={highestUnlocked}
          onChangeTeamName={setTeamName}
          onChangeGrade={setGrade}
          onChangeSlots={setPlayerSlots}
          onSelectLevel={setLevelIndex}
          onClose={() => setShowSetup(false)}
          onStartGame={() => {
            if (classroomRoom) handleLeaveClassroom();
            startSession(levelIndex, true);
          }}
        />
      )}

      {/* GDD & ASSET GUIDE MODAL */}
      {showGuide && <GddGuideModal onClose={() => setShowGuide(false)} />}

      {/* GAME 1 ACTIVE EDUCATIONAL QUIZ MODAL */}
      {activeView === 'adventure' && activeQuiz && phase === 'playing' && (
        <QuizModal
          prompt={activeQuiz}
          onSubmitAnswer={(idx) =>
            canvasHandleRef.current?.submitQuizAnswer(idx) ?? {
              correct: false,
              pointsAwarded: 0,
              specialtyBonus: false,
              isGameOver: false,
            }
          }
          onTryFreshQuestion={() => canvasHandleRef.current?.openReplacementQuestion()}
          onCloseAfterResult={() => setActiveQuiz(null)}
        />
      )}

      {/* GAME 1 PAUSE MODAL */}
      {activeView === 'adventure' && phase === 'paused' && (
        <PauseModal
          levelTitle={hud.levelTitle}
          onResume={() => setPhase('playing')}
          onRestart={() => startSession(levelIndex, false)}
          onReturnTitle={() => {
            setActiveQuiz(null);
            setPhase('title');
            setActiveView('hub');
          }}
        />
      )}

      {/* GAME 1 LEVEL CLEAR / VICTORY / GAME OVER MODAL */}
      {activeView === 'adventure' &&
        (phase === 'level_clear' || phase === 'victory' || phase === 'game_over') &&
        runSnapshot && (
          <OutcomeModal
            snapshot={runSnapshot}
            leaderboard={leaderboard}
            classroomRoom={classroomRoom}
            myParticipantId={myParticipantId}
            onOpenClassroomLobby={() => {
              setPhase('title');
              setActiveView('hub');
              setShowClassroom(true);
            }}
            onPrimaryAction={handleOutcomePrimaryAction}
            onReturnTitle={() => {
              setRunSnapshot(null);
              setPhase('title');
              setActiveView('hub');
            }}
          />
        )}
    </div>
  );
}
