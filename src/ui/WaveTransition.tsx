interface WaveTransitionProps {
  kind: 'complete' | 'start';
  wave: number;
}

/**
 * Full-screen 1.5s wave curtain. 'complete' fades to dark before the shop opens;
 * 'start' fades from dark back into the next wave.
 */
export function WaveTransition({ kind, wave }: WaveTransitionProps) {
  const complete = kind === 'complete';
  return (
    <div className={`wave-transition wave-transition--${kind}`} role="status" aria-live="assertive">
      <div className="wave-transition__dim" aria-hidden="true" />
      <div className="wave-transition__content">
        <span className="wave-transition__kicker">ZOMBIE SURVIVAL</span>
        <strong className="wave-transition__title">
          WAVE {wave} {complete ? 'COMPLETE' : 'START'}
        </strong>
        <span className="wave-transition__rule" aria-hidden="true" />
        <span className="wave-transition__sub">{complete ? 'Catch your breath.' : 'Hold the house.'}</span>
      </div>
    </div>
  );
}
