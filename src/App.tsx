import { useCallback, useState } from 'react';
import { AuthProvider, useAuth } from './context/AuthContext.tsx';
import { apiRequest } from './lib/api.ts';
import type { AppPage, AuthUser, UserRole } from './types.ts';
import { Navbar } from './components/Navbar.tsx';
import { Footer } from './components/Footer.tsx';
import { VideoCallModal } from './components/VideoCallModal.tsx';
import { HomePage } from './pages/HomePage.tsx';
import { AuthPage } from './pages/AuthPage.tsx';
import { ExploreAlumniPage } from './pages/ExploreAlumniPage.tsx';
import { ConnectionsPage } from './pages/ConnectionsPage.tsx';
import { AppointmentsPage } from './pages/AppointmentsPage.tsx';
import { ProfilePage } from './pages/ProfilePage.tsx';

function AlconWideApp() {
  const { user, loading, unreadMessages, unreadNotifications, logout } = useAuth();
  const [page, setPage] = useState<AppPage>('home');
  const [authMode, setAuthMode] = useState<'login' | 'signup'>('login');
  const [authRole, setAuthRole] = useState<UserRole>('student');
  const [pendingAlumnusId, setPendingAlumnusId] = useState<number | null>(null);
  const [activeConversationId, setActiveConversationId] = useState<number | null>(null);
  const [activeVideoAppointmentId, setActiveVideoAppointmentId] = useState<number | null>(null);

  const navigate = useCallback((nextPage: AppPage, sectionId?: string) => {
    setPage(nextPage);
    if (sectionId) {
      setTimeout(() => {
        const target = document.getElementById(sectionId);
        target?.scrollIntoView({ behavior: 'smooth' });
      }, 60);
    } else {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  }, []);

  const handleAuthenticated = (loggedInUser: AuthUser) => {
    if (pendingAlumnusId && loggedInUser.role === 'student') {
      setPage('explore');
      return;
    }
    setPage(loggedInUser.role === 'student' ? 'explore' : 'appointments');
  };

  const handleSignOut = async () => {
    await logout();
    setPage('home');
    setActiveConversationId(null);
    setPendingAlumnusId(null);
  };

  const handleSelectAlumniFromHome = (alumnusUserId: number) => {
    setPendingAlumnusId(alumnusUserId);
    if (user?.role === 'student') {
      navigate('explore');
    } else if (!user) {
      setAuthMode('signup');
      setAuthRole('student');
      navigate('auth');
    } else {
      navigate('appointments');
    }
  };

  const handleOpenBecomeMentor = () => {
    if (user?.role === 'alumni') {
      navigate('profile');
      return;
    }
    setAuthMode('signup');
    setAuthRole('alumni');
    navigate('auth');
  };

  const handleStartChat = async (targetUserId: number) => {
    try {
      const res = await apiRequest<{ conversation: { id: number } }>('/api/conversations', {
        method: 'POST',
        body: JSON.stringify({ targetUserId }),
      });
      setActiveConversationId(res.conversation.id);
      navigate('connections');
    } catch {
      navigate('connections');
    }
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#F5DABF] text-[#2B1714]">
      <Navbar
        currentPage={page}
        user={user}
        unreadMessages={unreadMessages}
        unreadNotifications={unreadNotifications}
        onNavigate={navigate}
        onSignOut={handleSignOut}
      />

      <main className="flex-1">
        {loading ? (
          <div className="py-24 text-center text-sm text-[#5C403B]">Loading Alcon Wide...</div>
        ) : page === 'home' ? (
          <HomePage
            user={user}
            onNavigate={navigate}
            onSelectAlumniFromHome={handleSelectAlumniFromHome}
            onOpenBecomeMentor={handleOpenBecomeMentor}
          />
        ) : page === 'auth' ? (
          <AuthPage
            initialMode={authMode}
            initialRole={authRole}
            onAuthenticated={handleAuthenticated}
          />
        ) : !user ? (
          <AuthPage
            initialMode="login"
            initialRole="student"
            onAuthenticated={handleAuthenticated}
          />
        ) : page === 'explore' && user.role === 'student' ? (
          <ExploreAlumniPage
            user={user}
            initialAlumnusId={pendingAlumnusId}
            onClearInitialAlumnus={() => setPendingAlumnusId(null)}
            onStartChat={handleStartChat}
          />
        ) : page === 'connections' ? (
          <ConnectionsPage
            user={user}
            initialConversationId={activeConversationId}
            onClearInitialConversation={() => setActiveConversationId(null)}
          />
        ) : page === 'appointments' ? (
          <AppointmentsPage
            user={user}
            onJoinVideo={(apptId) => setActiveVideoAppointmentId(apptId)}
            onStartChat={handleStartChat}
          />
        ) : page === 'profile' ? (
          <ProfilePage user={user} />
        ) : (
          <AppointmentsPage
            user={user}
            onJoinVideo={(apptId) => setActiveVideoAppointmentId(apptId)}
            onStartChat={handleStartChat}
          />
        )}
      </main>

      <Footer user={user} onNavigate={navigate} />

      {user && activeVideoAppointmentId !== null && (
        <VideoCallModal
          appointmentId={activeVideoAppointmentId}
          userDisplayName={user.fullName}
          onClose={() => setActiveVideoAppointmentId(null)}
        />
      )}
    </div>
  );
}

export default function App() {
  return (
    <AuthProvider>
      <AlconWideApp />
    </AuthProvider>
  );
}
