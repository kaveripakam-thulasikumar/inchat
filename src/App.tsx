import { useEffect } from 'react';
import { api } from './lib/api';
import { connectSocket, disconnectSocket } from './lib/socket';
import { useChatStore } from './store';
import { BrandLogo } from './components/Brand';
import { Onboarding } from './components/Onboarding';
import { Sidebar, MobileHeader, MobileNav } from './components/Navigation';
import { Rightbar } from './components/Rightbar';
import { Home } from './components/Home';
import { Explore, Profile, Notifications } from './components/Social';
import { Messages } from './components/Messages';
import { Calls } from './components/Calls';
import { ModalHost } from './components/Modals';
import { CallOverlay } from './components/CallOverlay';
import { Toasts } from './components/Toasts';

function CurrentView() {
  const view = useChatStore(s => s.view);
  switch (view) {
    case 'home': return <Home />;
    case 'explore': return <Explore />;
    case 'messages': return <Messages />;
    case 'calls': return <Calls />;
    case 'notifications': return <Notifications />;
    case 'profile': return <Profile />;
  }
}

export default function App() {
  const session = useChatStore(s => s.session);
  const ready = useChatStore(s => s.ready);

  useEffect(() => {
    if (!session) return;
    let cancelled = false;
    let retryTimer: number | undefined;
    const load = (attempt = 0) => {
      api.bootstrap()
        .then(data => {
          if (cancelled) return;
          useChatStore.getState().setBootstrap(data);
          connectSocket();
        })
        .catch(e => {
          if (cancelled) return;
          if (e?.message === 'Session expired' || attempt >= 2) {
            useChatStore.getState().toast(e?.message || 'Could not connect', 'error');
            useChatStore.getState().logout();
            return;
          }
          retryTimer = window.setTimeout(() => load(attempt + 1), 700 * (attempt + 1));
        });
    };
    load();
    return () => { cancelled = true; clearTimeout(retryTimer); disconnectSocket(); };
  }, [session?.username, session?.id]);

  if (!session) return <><Onboarding /><Toasts /></>;

  if (!ready) return (
    <div className="min-h-screen flex flex-col items-center justify-center gap-4">
      <BrandLogo />
      <span className="text-sm ig-muted">Connecting...</span>
    </div>
  );

  return (
    <div className="flex justify-center min-h-screen max-w-[1280px] mx-auto">
      <Sidebar />
      <main className="flex-1 min-w-0 border-x ig-border ig-surface mobile-safe md:pb-0">
        <MobileHeader />
        <CurrentView />
      </main>
      <Rightbar />
      <MobileNav />
      <ModalHost />
      <CallOverlay />
      <Toasts />
    </div>
  );
}
