import { act, fireEvent, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { sessionStarted } from '../src/features/auth/sessionSlice.js';
import { cropSide, moveCrop, startCrop } from '../src/features/settings/crop.js';
import { jsonResponse, mockFetch as mockAnyFetch, renderApp } from './helpers.jsx';

const user = {
  id: '1',
  name: 'Priya Nair',
  username: 'priya',
  email: 'priya@example.com',
  about: '',
  avatarUrl: null,
};
const signedIn = (store) => store.dispatch(sessionStarted({ user, accessToken: 't' }));
const ok = (data) => jsonResponse({ success: true, data });

/** The app shell loads requests on every page. Tests here only count their own calls. */
function mockFetch(implementation) {
  const own = vi.fn(implementation);
  mockAnyFetch(async (request) =>
    new URL(request.url).pathname === '/api/conversations'
      ? ok({ conversations: [], nextCursor: null })
      : own(request),
  );
  return own;
}

describe('crop', () => {
  const photo = { width: 1000, height: 600 };

  it('starts with the largest centred square', () => {
    const crop = startCrop(photo);
    expect(crop).toEqual({ zoom: 1, x: 500, y: 300 });
    expect(cropSide(photo, crop)).toBe(600);
  });

  it('never leaves the photo', () => {
    const far = moveCrop(photo, startCrop(photo), { x: 5000, y: -50 });
    expect(far).toEqual({ zoom: 1, x: 700, y: 300 });
    const zoomed = moveCrop(photo, startCrop(photo), { zoom: 2, x: 1000, y: 0 });
    expect(zoomed).toEqual({ zoom: 2, x: 850, y: 150 });
    // Zooming out near a corner has to pull the square back in.
    expect(moveCrop(photo, zoomed, { zoom: 1 })).toEqual({ zoom: 1, x: 700, y: 300 });
  });
});

describe('profile', () => {
  it('saves changes, then has nothing left to save', async () => {
    mockFetch(async (request) => ok({ user: { ...user, ...(await request.json()) } }));
    const { store } = renderApp('/settings/profile', signedIn);
    const save = screen.getByRole('button', { name: 'Save profile' });
    expect(save).toHaveAttribute('aria-disabled', 'true');

    await userEvent.type(screen.getByLabelText('About'), 'At work');
    await userEvent.click(save);
    expect(await screen.findByText('Profile saved')).toBeInTheDocument();
    expect(store.getState().session.user.about).toBe('At work');
    expect(save).toHaveAttribute('aria-disabled', 'true');
  });
});

describe('photo', () => {
  let uploads;

  beforeEach(() => {
    uploads = [];
    vi.stubGlobal(
      'createImageBitmap',
      vi.fn(async (file) => {
        if (file.type === 'text/plain') throw new Error('not a photo');
        return { width: 800, height: 600 };
      }),
    );
    vi.stubGlobal(
      'XMLHttpRequest',
      class {
        upload = {};
        open(_method, url) {
          this.url = url;
        }
        send(body) {
          this.body = body;
          uploads.push(this);
        }
        abort() {
          this.onabort();
        }
      },
    );
    HTMLCanvasElement.prototype.getContext = () => ({ fillRect: vi.fn(), drawImage: vi.fn() });
    HTMLCanvasElement.prototype.toBlob = (done) => done(new Blob(['jpeg']));
  });

  const pick = (type) =>
    act(async () =>
      fireEvent.change(screen.getByLabelText('Choose a photo'), {
        target: { files: [new File(['x'], 'photo', { type })] },
      }),
    );
  const fields = { public_id: 'chatterly/avatars/1/new', signature: 's' };

  it('uploads directly with progress, then shows the new photo', async () => {
    const fetchMock = mockFetch(async (request) =>
      request.url.endsWith('/uploads/signature')
        ? ok({ url: 'https://upload.example', fields })
        : ok({ user: { ...user, avatarUrl: 'https://img.example/new' } }),
    );
    const { store } = renderApp('/settings/profile', signedIn);
    await pick('image/png');
    await userEvent.click(screen.getByRole('button', { name: 'Save photo' }));

    await waitFor(() => expect(uploads).toHaveLength(1));
    const [upload] = uploads;
    expect(upload.url).toBe('https://upload.example');
    expect(upload.body.get('signature')).toBe('s');
    act(() => upload.upload.onprogress({ lengthComputable: true, loaded: 1, total: 2 }));
    expect(screen.getByRole('progressbar')).toHaveValue(0.5);

    upload.status = 200;
    act(() => upload.onload());
    expect(await screen.findByText('Photo saved')).toBeInTheDocument();
    expect(store.getState().session.user.avatarUrl).toBe('https://img.example/new');
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('cancelling stops the upload and saves nothing', async () => {
    const fetchMock = mockFetch(async () => ok({ url: 'https://upload.example', fields }));
    renderApp('/settings/profile', signedIn);
    await pick('image/png');
    await userEvent.click(screen.getByRole('button', { name: 'Save photo' }));
    await waitFor(() => expect(uploads).toHaveLength(1));
    const abort = vi.spyOn(uploads[0], 'abort');
    await userEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(abort).toHaveBeenCalled();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('shows why the server refused, and allows another try', async () => {
    const error = { code: 'UPLOADS_NOT_SET_UP', message: 'Uploads are not set up' };
    mockFetch(async () => jsonResponse({ success: false, error }, 503));
    renderApp('/settings/profile', signedIn);
    await pick('image/png');
    await userEvent.click(screen.getByRole('button', { name: 'Save photo' }));
    expect(await screen.findByText('Uploads are not set up')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Save photo' })).not.toHaveAttribute('aria-busy');
  });

  it('explains when the file is not a photo', async () => {
    mockFetch();
    renderApp('/settings/profile', signedIn);
    await pick('text/plain');
    expect(screen.getByText(/could not be opened as a photo/)).toBeInTheDocument();
  });
});
