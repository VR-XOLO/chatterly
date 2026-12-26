import { Outlet } from 'react-router';
import { Toaster } from '../features/toast/Toaster.jsx';

/** Wraps every page. */
export function Root() {
  return (
    <>
      <Outlet />
      <Toaster />
    </>
  );
}
