import { NavLink } from 'react-router';
import { Avatar } from '../../components/Avatar.jsx';
import { cn } from '../../lib/cn.js';
import { useGetAiInfoQuery } from '../ai/aiApi.js';

/** The way to the assistant, above the chats. Hidden when the server has no AI. */
export function AssistantRow() {
  const { data } = useGetAiInfoQuery();
  if (!data?.isAvailable) return null;
  return (
    <NavLink
      to="/chats/assistant"
      className={({ isActive }) =>
        cn(
          'flex items-center gap-2.5 border-b border-line px-3 py-2 -outline-offset-2',
          isActive ? 'bg-selected' : 'hover:bg-panel',
        )
      }
    >
      <Avatar name="A I" />
      <span className="min-w-0 flex-1">
        <span className="block font-semibold">AI assistant</span>
        <span className="block truncate text-muted">Ask Google Gemini a question</span>
      </span>
    </NavLink>
  );
}
