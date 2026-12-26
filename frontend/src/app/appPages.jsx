import { ChatsPage } from '../pages/ChatsPage.jsx';

export { AppearanceSettings } from '../features/settings/AppearanceSettings.jsx';
export { PasswordSettings } from '../features/settings/PasswordSettings.jsx';
export { ProfileSettings } from '../features/settings/ProfileSettings.jsx';
export { SessionSettings } from '../features/settings/SessionSettings.jsx';
export { SettingsLayout } from '../features/settings/SettingsLayout.jsx';
export { AppShell } from '../features/shell/AppShell.jsx';

export const Chats = () => <ChatsPage section="chats" />;
export const Requests = () => <ChatsPage section="requests" />;
