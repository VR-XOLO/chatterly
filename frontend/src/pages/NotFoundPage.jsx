import { Link } from 'react-router';
import { buttonStyles } from '../components/buttonStyles.js';
import { MessagePage } from './MessagePage.jsx';

export function NotFoundPage() {
  return (
    <MessagePage
      title="Page not found"
      action={
        <Link to="/" className={buttonStyles({ variant: 'primary' })}>
          Go to the start page
        </Link>
      }
    >
      <p>Nothing exists at this address. The link may be old or mistyped.</p>
    </MessagePage>
  );
}
