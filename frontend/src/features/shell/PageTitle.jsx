import { useSelector } from 'react-redux';
import { selectUnreadTotal } from '../conversations/conversationsSlice.js';

/** The browser tab's title, with the number of unread messages in front. */
export function PageTitle({ children }) {
  const unread = useSelector(selectUnreadTotal);
  return <title>{`${unread > 0 ? `(${unread}) ` : ''}${children}, Chatterly`}</title>;
}
