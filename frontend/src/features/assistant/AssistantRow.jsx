import { NavLink } from 'react-router';
import { AiAvatar } from '../../components/Avatar.jsx';
import { useGetAiInfoQuery } from '../ai/aiApi.js';
import { rowStyles } from '../conversations/rowStyles.js';

/** The way to the assistant, above the chats. Hidden when the server has no AI. */
export function AssistantRow() {
  const { data } = useGetAiInfoQuery();
  if (!data?.isAvailable) return null;
  return (
    <NavLink to="/chats/assistant" className={({ isActive }) => rowStyles(isActive)}>
      <AiAvatar />
      <span className="min-w-0 flex-1">
        <span className="block font-semibold">AI assistant</span>
        <span className="block truncate text-sm leading-6 text-muted">
          Ask Google Gemini a question
        </span>
      </span>
    </NavLink>
  );
}
