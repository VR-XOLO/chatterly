import { useEffect, useRef, useState } from 'react';
import { useDispatch } from 'react-redux';
import { attachRecording } from '../attachments/attachmentActions.js';
import { toastShown } from '../toast/toastSlice.js';
import { stopVoice } from './player.js';
import { startRecording } from './recorder.js';

const MIN_SECONDS = 0.5;

const PROBLEMS = {
  NotAllowedError:
    'Chatterly may not use the microphone. Allow it in the site settings of your browser, then try again.',
  NotFoundError: 'No microphone was found. Connect one, then try again.',
  NotReadableError: 'The microphone is in use by another app. Close it, then try again.',
};

/**
 * Recording for one chat. "now" is null, or { seconds, levels } while it runs. Leaving the chat
 * keeps what was recorded: it waits there to be sent.
 */
export function useRecorder(id) {
  const dispatch = useDispatch();
  const [now, setNow] = useState(null);
  // { isGone, recording }. Isn't there while nothing is recorded.
  const active = useRef(null);

  const finish = async (run) => {
    if (!run || active.current !== run) return;
    active.current = null;
    setNow(null);
    const recorded = await run.recording.stop();
    if (recorded.duration >= MIN_SECONDS) dispatch(attachRecording(id, recorded));
    else dispatch(toastShown({ message: 'The recording was too short', tone: 'error' }));
  };

  const start = async () => {
    if (active.current) return;
    const run = {};
    active.current = run;
    stopVoice();
    try {
      run.recording = await startRecording({
        onTick: ({ seconds, levels }) => {
          if (active.current === run) setNow({ seconds, levels: levels.slice(-48) });
        },
        onEnd: () => finish(run),
      });
      // The question about the microphone was answered after the chat was closed.
      if (active.current !== run) await run.recording.stop();
      else setNow({ seconds: 0, levels: [] });
    } catch (error) {
      if (active.current !== run) return;
      active.current = null;
      const message = PROBLEMS[error.name] ?? 'The recording could not be started.';
      dispatch(toastShown({ message, tone: 'error' }));
    }
  };

  const cancel = () => {
    const run = active.current;
    active.current = null;
    setNow(null);
    run?.recording?.stop();
  };

  const finishNow = useRef(null);
  useEffect(() => {
    finishNow.current = () => {
      const run = active.current;
      if (run?.recording) finish(run);
      else active.current = null;
    };
  });
  useEffect(() => () => finishNow.current(), []);

  return { now, start, cancel, finish: () => finish(active.current) };
}
