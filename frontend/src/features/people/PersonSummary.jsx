import { Avatar } from '../../components/Avatar.jsx';
import { ProfilePhoto } from './ProfilePhoto.jsx';

/** hasPhotoView makes the photo a button. Leave it out inside other buttons and labels. */
export function PersonSummary({ person, isMe = false, hasPhotoView = false }) {
  const Photo = hasPhotoView ? ProfilePhoto : Avatar;
  return (
    <span className="flex min-w-0 items-center gap-2.5">
      <Photo name={person.name} src={person.avatarUrl} size="sm" />
      <span className="min-w-0">
        <span className="block truncate font-semibold">
          {person.name}
          {isMe && ' (you)'}
        </span>
        <span className="block truncate text-sm text-muted">@{person.username}</span>
      </span>
    </span>
  );
}
