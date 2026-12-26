import { useDispatch } from 'react-redux';
import { toastShown } from '../toast/toastSlice.js';
import { PhotoField } from './PhotoField.jsx';
import { useRemoveAvatarMutation, useSaveAvatarMutation } from './settingsApi.js';

export function AvatarSettings({ user }) {
  const dispatch = useDispatch();
  const [saveAvatar] = useSaveAvatarMutation();
  const [removeAvatar] = useRemoveAvatarMutation();
  const tell = (message) => dispatch(toastShown({ message }));

  return (
    <PhotoField
      name={user.name}
      src={user.avatarUrl}
      save={(publicId) => saveAvatar(publicId).unwrap()}
      onSaved={() => tell('Photo saved')}
      remove={async () => {
        await removeAvatar().unwrap();
        tell('Photo removed');
      }}
    />
  );
}
