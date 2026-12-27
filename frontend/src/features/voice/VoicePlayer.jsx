import { PauseIcon, PlayIcon } from '../../components/icons.jsx';
import { cn } from '../../lib/cn.js';
import { formatDuration } from '../../lib/format.js';
import { nextSpeed, seek, togglePlay, useVoice } from './player.js';
import { Waveform } from './Waveform.jsx';

/** Takes its colours from what is around it. */
export function VoicePlayer({ src, duration, peaks }) {
  const { isPlaying, time, hasFailed, speed } = useVoice(src);
  const button = 'grid shrink-0 place-items-center rounded-md font-semibold hover:bg-current/10';
  const position = Math.min(time, duration);
  return (
    <div className="w-72 max-w-full">
      <div className="flex items-center gap-2">
        <button
          type="button"
          aria-label={`${isPlaying ? 'Pause' : 'Play'} voice message, ${formatDuration(duration)}`}
          title={isPlaying ? 'Pause' : 'Play'}
          onClick={() => togglePlay(src)}
          className={cn(button, '-ml-1.5 size-11')}
        >
          {isPlaying ? <PauseIcon /> : <PlayIcon />}
        </button>
        <div className="relative min-w-0 flex-1 rounded-sm outline-offset-2 has-focus-visible:outline-2">
          <Waveform peaks={peaks} played={position / duration} />
          <input
            type="range"
            aria-label="Position"
            aria-valuetext={`${formatDuration(position)} of ${formatDuration(duration)}`}
            min={0}
            max={duration}
            step={0.1}
            value={position}
            onChange={(event) => seek(src, Number(event.target.value))}
            className="absolute inset-0 size-full cursor-pointer opacity-0"
          />
        </div>
        <span aria-hidden="true" className="w-9 shrink-0 text-right text-sm">
          {formatDuration(position > 0 ? position : duration)}
        </span>
        <button
          type="button"
          aria-label={`Speed: ${speed}. Change it`}
          title="Change speed"
          onClick={nextSpeed}
          className={cn(button, '-mr-1.5 h-9 w-10 text-sm pointer-coarse:h-11')}
        >
          {speed}×
        </button>
      </div>
      {hasFailed && <p className="pb-1 text-sm">This voice message could not be played.</p>}
    </div>
  );
}
