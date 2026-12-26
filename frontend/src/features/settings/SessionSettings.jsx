import { useDispatch } from 'react-redux';
import { Button } from '../../components/Button.jsx';
import { useLogoutAllMutation, useLogoutMutation } from '../auth/authApi.js';
import { toastShown } from '../toast/toastSlice.js';

export function SessionSettings() {
  const dispatch = useDispatch();
  const [logout, { isLoading }] = useLogoutMutation();
  const [logoutAll, { isLoading: isLeavingAll }] = useLogoutAllMutation();

  const run = async (action) => {
    const { error } = await action();
    if (error) dispatch(toastShown({ message: error.message, tone: 'error' }));
  };

  return (
    <div className="grid gap-6">
      <div>
        <p className="mb-3">Your chats stay on your account.</p>
        <Button loading={isLoading} loadingText="Signing out" onClick={() => run(logout)}>
          Sign out
        </Button>
      </div>
      <div className="border-t border-line pt-6">
        <p className="mb-3">
          Lost a device, or used a shared one? Sign out everywhere, including here.
        </p>
        <Button
          variant="danger"
          loading={isLeavingAll}
          loadingText="Signing out"
          onClick={() => run(logoutAll)}
        >
          Sign out on all devices
        </Button>
      </div>
    </div>
  );
}
