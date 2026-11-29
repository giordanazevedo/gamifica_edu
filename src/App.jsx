import { useState, useEffect, useCallback, useMemo } from 'react';
import { Flame, Star, ChevronLeft, Home, Map as MapIcon, Trophy, User, Swords } from 'lucide-react';
import { useAuth } from './hooks/useAuth';
import Onboarding from './components/Onboarding';
import FirstVisitSetup from './components/FirstVisitSetup';
import MainMap from './components/MainMap';
import QuizGame from './components/QuizGame';
import Dashboard from './components/Dashboard';
import ShopModal from './components/ShopModal';
import Ranking from './components/Ranking';
import BattleHub from './components/BattleHub';
import PvPBattleArena from './components/PvPBattleArena';
import BattleInviteModal from './components/BattleInviteModal';
import AvatarDisplay from './components/AvatarDisplay';
import MultiplicationChallenge from './components/MultiplicationChallenge';
import { updatePresence, getOrGenerateFriendCode } from './services/pvpService';
import { mergeAnsweredQuestions, setQuestionProgressUser } from './data/questionBank';
import './App.css';

function App() {
  const {
    user,
    profile,
    todayKey,
    loading,
    error: authError,
    register,
    login,
    loginWithGoogle,
    resetPassword,
    logout,
    updateAccountProfile,
    completeFirstVisitSetup,
    saveProgress,
    addQuizReward,
    addXp,
    markQuestionAnswered,
    addBattleReward,
    fetchRanking,
  } = useAuth();

  const [currentScreen, setCurrentScreen] = useState('dashboard');
  const [selectedSubject, setSelectedSubject] = useState(null);
  const [selectedTopic, setSelectedTopic] = useState(null);
  const [selectedDifficulty, setSelectedDifficulty] = useState('misturado');
  const [showShop, setShowShop] = useState(false);
  const [activeMapSubject, setActiveMapSubject] = useState(null);
  const [activeBattleId, setActiveBattleId] = useState(null);

  // Estado local do jogo (sincronizado com profile do Firebase)
  const [xp, setXp] = useState(0);
  const [lives, setLives] = useState(3);
  const [completedTopics, setCompletedTopics] = useState([]);
  const [avatar, setAvatar] = useState('👦🏽');
  const [streak, setStreak] = useState(1);
  const presenceName = profile?.name || 'Jogador';
  const storedFriendCode = profile?.friendCode;
  const presenceFriendCode = useMemo(
    () => getOrGenerateFriendCode({ name: presenceName, friendCode: storedFriendCode }),
    [presenceName, storedFriendCode]
  );

  // Sincroniza estado local quando o perfil do Firebase carrega
  useEffect(() => {
    if (profile) {
      setXp(profile.xp || 0);
      setCompletedTopics(profile.completedTopics || []);
      setAvatar(profile.avatar || '👦🏽');
      setStreak(profile.streak || 1);
    }
  }, [profile]);

  const answeredQuestions = profile?.answeredQuestions;
  const currentUid = user?.uid;
  useEffect(() => {
    setQuestionProgressUser(currentUid);
    mergeAnsweredQuestions(answeredQuestions);
  }, [currentUid, answeredQuestions]);

  // Atualiza presença online e código de amigo
  useEffect(() => {
    if (user?.uid && presenceFriendCode) {
      const refreshPresence = () => {
        updatePresence(user.uid, document.visibilityState === 'visible', presenceFriendCode);
      };
      refreshPresence();
      const interval = setInterval(() => {
        if (document.visibilityState === 'visible') {
          updatePresence(user.uid, true);
        }
      }, 30000);
      document.addEventListener('visibilitychange', refreshPresence);
      return () => {
        clearInterval(interval);
        document.removeEventListener('visibilitychange', refreshPresence);
        updatePresence(user.uid, false);
      };
    }
  }, [user?.uid, presenceFriendCode]);

  // Salva alterações pontuais do perfil no Firebase
  const persistProgress = useCallback((updates) => {
    saveProgress(updates);
  }, [saveProgress]);

  const handleMinigameWin = (earnedXp) => {
    setLives(prev => Math.min(3, prev + 1));
    addXp(earnedXp).catch(() => {});
  };

  // Regeneração de vidas
  useEffect(() => {
    if (lives < 3 && currentScreen === 'map') {
      const timer = setTimeout(() => setLives(3), 30000);
      return () => clearTimeout(timer);
    }
  }, [lives, currentScreen]);

  // === Handlers de Autenticação ===
  const handleOnboardingComplete = async ({ action, ...data }) => {
    if (action === 'login') {
      return await login({ email: data.email, password: data.password });
    } else if (action === 'register') {
      return await register(data);
    } else if (action === 'google') {
      return await loginWithGoogle(data);
    } else if (action === 'reset') {
      return await resetPassword(data.email);
    }
  };

  const handleLogout = async () => {
    await logout();
    setCurrentScreen('dashboard');
    setXp(0);
    setCompletedTopics([]);
    setAvatar('👦🏽');
    setStreak(1);
    setLives(3);
  };

  // === Handlers de Jogo ===
  const handleNavigate = (screen, subjectId = null) => {
    if (subjectId) setActiveMapSubject(subjectId);
    setCurrentScreen(screen);
  };

  const handleTopicSelect = (subject, topic, difficulty) => {
    if (lives <= 0) {
      alert('Você está sem vidas! Espere um pouco para regenerá-las.');
      return;
    }
    setSelectedSubject(subject);
    setSelectedTopic(topic);
    setSelectedDifficulty(difficulty);
    setCurrentScreen('quiz');
  };

  // O XP do modo solo já é creditado a cada acerto (addXp); aqui só registramos conclusão e medalha
  const handleQuizComplete = async (earnedXp, isFailure) => {
    const topicKey = `${selectedSubject.id}_${profile?.grade}_${selectedTopic.id}`;
    // Só dados simples vão para o Firestore: o ícone da matéria é um componente React
    const medal = earnedXp > 0 && !isFailure
      ? {
        id: topicKey,
        subjectId: selectedSubject.id,
        name: `Mestre em ${selectedTopic.title}`,
      }
      : null;

    try {
      const updatedProfile = await addQuizReward({
        earnedXp: 0,
        completedTopicKey: isFailure ? null : topicKey,
        medal,
      });
      setXp(updatedProfile.xp);
      setCompletedTopics(updatedProfile.completedTopics);
      if (isFailure) setLives(prev => Math.max(0, prev - 1));
      setCurrentScreen('map');
      return { success: true };
    } catch (error) {
      console.error('Não foi possível salvar o resultado do quiz:', error);
      throw error;
    }
  };

  // Envia só o avatar: reenviar XP/medalhas daqui poderia apagar pontos ganhos em outro aparelho
  const handleEquipAvatar = (id) => {
    setAvatar(id);
    persistProgress({ avatar: id });
  };

  // === Loading Screen ===
  if (loading) {
    return (
      <div className="mobile-app-container">
        <div className="loading-screen" role="status" aria-live="polite">
          <img src="/logo.png" alt="GamificaEdu" className="loading-logo" />
          <p className="loading-title">Seu aprendizado, uma nova aventura.</p>
          <span className="loading-caption">Preparando sua jornada</span>
          <div className="loading-dots" aria-hidden="true"><i /><i /><i /></div>
        </div>
      </div>
    );
  }

  // === Onboarding (não autenticado) ===
  if (!user || !profile) {
    return (
      <div className="mobile-app-container">
        <div className="mobile-app-content mobile-app-content--auth">
          <Onboarding onComplete={handleOnboardingComplete} />
        </div>
      </div>
    );
  }

  if (profile.onboardingCompleted === false) {
    return (
      <div className="mobile-app-container">
        <div className="mobile-app-content mobile-app-content--auth">
          <FirstVisitSetup
            profile={profile}
            onComplete={completeFirstVisitSetup}
          />
        </div>
      </div>
    );
  }

  // === App Principal (autenticado) ===
  return (
    <div className="mobile-app-container">
      <div className="mobile-app-content">

        {/* Mobile Header */}
        <header className="mobile-header">
          <div className="profile-info">
            {currentScreen !== 'dashboard' && (
              <button
                className="back-btn"
                onClick={() => {
                  if (currentScreen === 'quiz') setCurrentScreen('map');
                  else if (currentScreen === 'pvp_arena') setCurrentScreen('battle');
                  else setCurrentScreen('dashboard');
                }}
                title="Voltar"
              >
                <ChevronLeft size={28} />
              </button>
            )}
            <div className="avatar-img" onClick={() => setShowShop(true)} style={{ cursor: 'pointer', overflow: 'hidden', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
              <AvatarDisplay avatar={avatar} size="46px" />
            </div>
            <div className="user-details">
              <h2>{profile?.name} <span>›</span></h2>
              <p>{profile?.role === 'professor' ? 'Professor' : '9º Ano'} · GamificaEdu</p>
            </div>
            <div className="header-actions">
              <span style={{ display: 'flex', alignItems: 'center', gap: '4px', fontSize: '0.95rem', fontWeight: '700', cursor: 'pointer' }} title="Dias Seguidos">
                <Flame size={18} color="#f97316" /> {streak}
              </span>
              <span onClick={() => setShowShop(true)} style={{ display: 'flex', alignItems: 'center', gap: '4px', fontSize: '0.95rem', fontWeight: '700', cursor: 'pointer' }} title="XP Atual">
                <Star size={18} color="#eab308" /> {xp.toLocaleString('pt-BR')}
              </span>
              <button onClick={handleLogout} className="logout-btn" title="Sair">
                ⏻
              </button>
            </div>
          </div>
        </header>

        <main className="mobile-main">
          {currentScreen === 'dashboard' && (
            <Dashboard
              xp={xp}
              streak={streak}
              completedToday={profile.dailyProgress?.date === todayKey ? profile.dailyProgress.completed || 0 : 0}
              onNavigate={handleNavigate}
            />
          )}
          {currentScreen === 'multiplication' && (
            <MultiplicationChallenge
              onComplete={(earnedXp) => {
                if (earnedXp > 0) handleMinigameWin(earnedXp);
                setCurrentScreen('dashboard');
              }}
              onExit={() => setCurrentScreen('dashboard')}
            />
          )}
          {currentScreen === 'map' && (
            <MainMap
              userGrade={profile.grade}
              completedTopics={completedTopics}
              onSelectTopic={handleTopicSelect}
              initialSubjectId={activeMapSubject}
            />
          )}
          {currentScreen === 'quiz' && (
            <QuizGame
              subject={selectedSubject}
              grade={profile.grade}
              topic={selectedTopic}
              initialDifficulty={selectedDifficulty}
              onComplete={handleQuizComplete}
              onCorrectAnswer={addXp}
              onQuestionAnswered={markQuestionAnswered}
              onExit={() => setCurrentScreen('map')}
            />
          )}
          {currentScreen === 'ranking' && (
            <Ranking
              fetchRanking={fetchRanking}
              currentUid={user.uid}
              onBack={() => setCurrentScreen('dashboard')}
            />
          )}
          {currentScreen === 'battle' && (
            <BattleHub
              user={user}
              profile={profile}
              onStartBattle={(battleId) => {
                setActiveBattleId(battleId);
                setCurrentScreen('pvp_arena');
              }}
              onNavigateSolo={() => setCurrentScreen('map')}
            />
          )}
          {currentScreen === 'pvp_arena' && (
            <PvPBattleArena
              battleId={activeBattleId}
              currentUid={user.uid}
              onExit={() => setCurrentScreen('battle')}
              onFinishReward={async (earnedXp, isWinner) => {
                const updatedXp = await addBattleReward(earnedXp, isWinner);
                setXp(updatedXp);
              }}
            />
          )}
        </main>
      </div>

      {/* Bottom Nav */}
      <nav className="bottom-nav">
        <button className={`nav-item ${currentScreen === 'dashboard' ? 'active' : ''}`} onClick={() => setCurrentScreen('dashboard')} title="Início">
          <Home size={24} />
        </button>
        <button className={`nav-item ${currentScreen === 'map' ? 'active' : ''}`} onClick={() => setCurrentScreen('map')} title="Mapa">
          <MapIcon size={24} />
        </button>
        <button className={`nav-item ${currentScreen === 'battle' || currentScreen === 'pvp_arena' ? 'active' : ''}`} onClick={() => setCurrentScreen('battle')} title="Duelo 1x1">
          <Swords size={24} />
        </button>
        <button className={`nav-item ${currentScreen === 'ranking' ? 'active' : ''}`} onClick={() => setCurrentScreen('ranking')} title="Ranking">
          <Trophy size={24} />
        </button>
        <button className="nav-item" onClick={() => setShowShop(true)} title="Perfil">
          <User size={24} />
        </button>
      </nav>

      {showShop && (
        <ShopModal
          currentAvatar={avatar}
          onEquip={handleEquipAvatar}
          profile={profile}
          onUpdateProfile={updateAccountProfile}
          onLogout={handleLogout}
          onClose={() => setShowShop(false)}
        />
      )}

      {/* Modal global de desafio de duelo em tempo real */}
      <BattleInviteModal
        currentProfile={profile}
        onAcceptBattle={(battleId) => {
          setActiveBattleId(battleId);
          setCurrentScreen('pvp_arena');
        }}
      />
    </div>
  );
}

export default App;
