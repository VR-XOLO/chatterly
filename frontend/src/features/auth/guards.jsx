import { useDispatch, useSelector } from 'react-redux';
import { Navigate, Outlet, useLocation } from 'react-router';
import { Button } from '../../components/Button.jsx';
import { WakingNotice } from '../../components/WakingNotice.jsx';
import { MessagePage } from '../../pages/MessagePage.jsx';
import { restoreSession } from './restoreSession.js';

/** Returns what to show while it is unknown whether someone is signed in, or null once it is. */
function SessionPending({ status }) {
  const dispatch = useDispatch();

  if (status === 'unavailable') {
    return (
      <MessagePage
        title="Chatterly is not answering"
        action={
          <Button variant="primary" onClick={() => dispatch(restoreSession())}>
            Try again
          </Button>
        }
      >
        <p>You are still signed in. Check your connection, then try again.</p>
      </MessagePage>
    );
  }
  return (
    <main className="mx-auto w-full max-w-sm px-5 py-12 sm:py-20">
      <WakingNotice />
    </main>
  );
}

export function RequireSession() {
  const status = useSelector((state) => state.session.status);
  const { pathname } = useLocation();

  if (status === 'signedIn') return <Outlet />;
  if (status === 'signedOut') return <Navigate to="/login" replace state={{ from: pathname }} />;
  return <SessionPending status={status} />;
}

export function RequireGuest() {
  const status = useSelector((state) => state.session.status);
  const { state } = useLocation();

  if (status === 'signedOut') return <Outlet />;
  if (status === 'signedIn') return <Navigate to={state?.from ?? '/chats'} replace />;
  return <SessionPending status={status} />;
}
