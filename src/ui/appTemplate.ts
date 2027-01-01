export function appTemplate(): string {
    return `
      <div class="hud">
        <div class="scenario-card panel collapsed">
          <div class="scenario-topline">
            <span class="kicker">Lesson</span>
            <div class="panel-head-actions">
              <span class="scenario-status">Running</span>
              <button type="button" class="panel-toggle" data-ui="toggle-lesson" aria-expanded="false" aria-label="Expand lesson details">More</button>
            </div>
          </div>
          <div class="scenario-title">Free drive</div>
          <div class="scenario-description"></div>
          <ol class="scenario-steps"></ol>
          <div class="scenario-progress"><span class="scenario-progress-fill"></span></div>
          <div class="scenario-footer">
            <span class="scenario-message"></span>
            <span class="scenario-elapsed">0:00</span>
          </div>
        </div>

        <div class="status-stack">
          <div class="live-status">
            <div class="camera-label">Cockpit</div>
            <div class="status-lights"></div>
          </div>
          <div class="diagnostics-chip panel" data-diagnostics>
            <span data-diag="fps">-- FPS</span>
            <span data-diag="step">--</span>
            <span data-diag="cpu">--</span>
          </div>
        </div>

        <div class="warning-row"></div>
        <div class="instructor-panel panel collapsed">
          <div class="instructor-head">
            <div class="panel-label">Instructor</div>
            <button type="button" class="panel-toggle" data-ui="toggle-instructor" aria-expanded="false" aria-label="Expand instructor messages">More</button>
          </div>
          <div class="instructor-list"></div>
        </div>

        <div class="prompt panel">
          <div class="prompt-key">Hint</div>
          <div class="prompt-text">Press I to switch on the ignition, then hold K to start.</div>
        </div>

        <div class="dashboard-panel">
          <canvas id="dashboard-canvas" aria-label="Instrument cluster"></canvas>
        </div>
        <section class="exterior-instruments" aria-label="Driving instruments">
          <div class="exterior-speed"><b data-exterior-speed>0</b><span data-exterior-unit>km/h</span><strong data-exterior-gear>N</strong></div>
          <div class="exterior-rpm"><span data-exterior-revs></span></div>
          <div class="exterior-rev-label"><span data-exterior-rpm>0 rpm</span><b class="shift-cue">Shift up</b></div>
        </section>

        <button class="pause-button" data-ui="pause" aria-label="Pause">II</button>
        <div class="touch-controls" aria-label="Touch driving controls">
          <div class="touch-steer">
            <button class="touch-button" data-touch="steerLeft" aria-label="Steer left">Left</button>
            <button class="touch-button" data-touch="steerRight" aria-label="Steer right">Right</button>
          </div>
          <div class="touch-actions">
            <button class="touch-button small" data-touch="shiftUp">Shift up</button>
            <button class="touch-button small" data-touch="shiftDown">Shift down</button>
            <button class="touch-button small" data-touch="handbrake">Handbrake</button>
            <button class="touch-button small" data-touch="engine">Engine</button>
            <button class="touch-button small" data-touch="camera">Camera</button>
          </div>
          <div class="touch-pedals">
            <button class="touch-button small" data-touch="clutchIn">Clutch</button>
            <button class="touch-button small" data-touch="clutchOut">Release</button>
            <button class="touch-button" data-touch="brake">Brake</button>
            <button class="touch-button throttle" data-touch="throttle">Throttle</button>
          </div>
        </div>
        <div class="toast-stack"></div>
      </div>

      <section class="telemetry-panel panel" hidden>
        <div class="panel-header">
          <div>
            <div class="panel-label">Telemetry</div>
            <div class="panel-title">Last 20 seconds</div>
          </div>
          <button class="icon-button" data-ui="close-telemetry" aria-label="Close telemetry">×</button>
        </div>
        <canvas id="telemetry-canvas"></canvas>
        <div class="telemetry-stats"></div>
        <div class="button-row">
          <button class="button secondary" data-ui="export">Export JSON</button>
          <button class="button secondary" data-ui="replay">Replay last 20 s</button>
        </div>
        <p class="fine-print">Samples are recorded at 20 Hz from the fixed-step simulation. Export for offline analysis or replay the visual state.</p>
      </section>

      <section class="overlay start-overlay">
        <div class="start-shell">
          <div class="start-copy">
            <div class="brand-mark" aria-hidden="true">
              <svg viewBox="0 0 48 48" fill="none" stroke="currentColor" stroke-width="1.1">
                <path d="M24 2.5 45.5 24 24 45.5 2.5 24 24 2.5Z" />
                <path d="M16.5 12.5v23M31.5 12.5v23M16.5 24h15" />
                <circle cx="16.5" cy="12.5" r="1.6" fill="currentColor" stroke="none" />
                <circle cx="31.5" cy="12.5" r="1.6" fill="currentColor" stroke="none" />
                <circle cx="16.5" cy="35.5" r="1.6" fill="currentColor" stroke="none" />
                <circle cx="31.5" cy="35.5" r="1.6" fill="currentColor" stroke="none" />
              </svg>
            </div>
            <p class="eyebrow">Manual transmission simulator</p>
            <h1>Bite<br><em>point</em></h1>
            <p class="start-lead">Feel the bite. Nail the shift. Drive an open city grid and endless routes with a manual gearbox and no speed ceiling.</p>
            <div class="start-actions">
              <button class="button primary" data-ui="start">Start driving</button>
              <button class="button ghost" data-ui="help-start">Controls</button>
            </div>
            <div class="start-footnote">Six speeds, 250 Hz physics, open city and endless routes</div>
          </div>
          <div class="start-select">
            <div class="panel-label">Choose your setup</div>
            <div class="setup-tabs" role="tablist" aria-label="Setup">
              <button class="setup-tab active" data-setup-tab="car" role="tab">Car</button>
              <button class="setup-tab" data-setup-tab="drive" role="tab">Drive</button>
            </div>
            <div class="scenario-scroll">
              <div class="scenario-grid"></div>
              <div class="custom-scrollbar scenario-scrollbar" data-scenario-scrollbar aria-hidden="true">
                <div class="custom-scrollbar-thumb" data-scenario-scrollbar-thumb></div>
              </div>
            </div>
            <div class="setup-summary"></div>
            <div class="start-hints">
              <span><b>I</b> ignition</span>
              <span><b>K</b> starter</span>
              <span><b>Z / X</b> clutch</span>
              <span><b>Enter + arrows</b> H-pattern</span>
            </div>
          </div>
        </div>
      </section>

      <section class="overlay pause-overlay" hidden>
        <div class="pause-shell">
          <div class="pause-side">
            <div class="panel-label">Bite Point</div>
            <h2>Pit stop</h2>
            <div class="pause-tabs"></div>
            <div class="pause-side-footer">Esc resumes, F1 controls</div>
          </div>
          <div class="pause-main">
            <div class="pause-content"></div>
          </div>
          <div class="custom-scrollbar" data-scrollbar aria-hidden="true">
            <div class="custom-scrollbar-thumb" data-scrollbar-thumb></div>
          </div>
        </div>
      </section>

      <section class="overlay help-overlay" hidden>
        <div class="help-shell">
          <div class="panel-header">
            <div>
              <div class="panel-label">Driver's handbook</div>
              <h2>Controls & technique</h2>
            </div>
            <button class="icon-button" data-ui="close-help" aria-label="Close help">×</button>
          </div>
          <div class="help-content"></div>
        </div>
      </section>
    `;
}
