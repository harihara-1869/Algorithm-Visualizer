import { KeyboardEvent } from 'react';
import { AlgorithmSnapshot } from '../types';

type Props = {
  snapshots: AlgorithmSnapshot[];
  currentIndex: number;
  onChange: (index: number) => void;
  onToggle: () => void;
  isRunning: boolean;
};

export function AlgorithmScrubber({ snapshots, currentIndex, onChange, onToggle, isRunning }: Props) {
  const max = Math.max(0, snapshots.length - 1);
  const progress = max > 0 ? (currentIndex / max) * 100 : 0;
  const phase =
    currentIndex === max && max > 0 ? 'Path found' : currentIndex >= Math.floor((max + 1) * 0.5) ? 'Expanding' : 'Exploring';

  const handleKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.code === 'Space') {
      event.preventDefault();
      onToggle();
    }
  };

  return (
    <div className="scrubber-panel">
      <div className="scrubber-header">
        <span>Algorithm progress</span>
        <strong>
          Step {snapshots.length ? currentIndex + 1 : 0} / {snapshots.length || 0}
        </strong>
      </div>
      <input
        aria-label="Algorithm playback timeline"
        className="scrubber-range"
        type="range"
        min={0}
        max={max}
        step={1}
        disabled={!snapshots.length}
        value={Math.min(currentIndex, max)}
        onChange={(event) => onChange(Number(event.target.value))}
        onKeyDown={handleKeyDown}
        style={{ '--scrubber-progress': `${progress}%` } as React.CSSProperties}
      />
      <div className="phase-row">
        <span className={phase === 'Exploring' ? 'active' : ''}>
          <i className="phase-dot cyan" /> Exploring
        </span>
        <span className={phase === 'Expanding' ? 'active' : ''}>
          <i className="phase-dot orange" /> Expanding
        </span>
        <span className={phase === 'Path found' ? 'active' : ''}>
          <i className="phase-dot green" /> Path found
        </span>
      </div>
      <div className="scrubber-message">{snapshots[currentIndex]?.message ?? (isRunning ? 'Running' : 'Waiting for playback')}</div>
    </div>
  );
}
