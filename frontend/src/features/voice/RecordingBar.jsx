import { useEffect, useRef } from 'react';
import { Button } from '../../components/Button.jsx';
import { StopIcon } from '../../components/icons.jsx';
import { formatDuration } from '../../lib/format.js';
import { MAX_SECONDS } from './recorder.js';
import { Waveform } from './Waveform.jsx';

const BARS = 48;
const WARN_SECONDS = 30;
// A normal voice reaches about a fifth of what is possible.
const GAIN = 400;

/** Takes the place of the text field while recording. */
export function RecordingBar({ now: { seconds, levels }, onCancel, onStop }) {
  const stop = useRef(null);
  useEffect(() => stop.current.focus(), []);
  const left = MAX_SECONDS - seconds;
  const bars = [...Array(BARS - levels.length).fill(0), ...levels];
  return (
    <div
      role="group"
      aria-label="Recording a voice message"
      onKeyDown={(event) => event.key === 'Escape' && onCancel()}
      className="flex items-center gap-2"
    >
      <Button variant="ghost" className="min-h-11" onClick={onCancel}>
        Cancel
      </Button>
      <Waveform
        peaks={bars.map((level) => Math.min(100, level * GAIN))}
        className="min-w-0 flex-1 text-link"
      />
      <span className="shrink-0 font-semibold">
        {left <= WARN_SECONDS ? `${formatDuration(left)} left` : formatDuration(seconds)}
      </span>
      <Button
        ref={stop}
        variant="primary"
        className="size-11 px-0!"
        aria-label="Stop recording"
        title="Stop recording"
        onClick={onStop}
      >
        <StopIcon />
      </Button>
    </div>
  );
}
