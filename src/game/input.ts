import type { GamepadAction, GamepadSnapshot } from './gamepad';
import { GamepadInput } from './gamepad';

export type InputMode = 'keyboard' | 'gamepad';

const GAME_KEYS = new Set([
  'KeyW',
  'KeyA',
  'KeyS',
  'KeyD',
  'KeyR',
  'KeyE',
  'KeyQ',
  'KeyG',
  'Space',
  'ShiftLeft',
  'ShiftRight',
  'Tab',
  'Digit1',
  'Digit2',
  'Digit3',
  'Digit4',
  'KeyC',
  'Escape',
]);

export class InputManager {
  private canvas: HTMLCanvasElement;
  private onLockChange?: () => void;
  private enabled = false;
  private keys = new Set<string>();
  private pressed = new Set<string>();
  private mouseDown = new Set<number>();
  private mousePressed = new Set<number>();
  private mouseReleased = new Set<number>();
  private dx = 0;
  private dy = 0;
  private wheel = 0;
  private virtualMoveX = 0;
  private virtualMoveY = 0;
  private virtualSprint = false;
  private gamepadEnabled = false;
  private inputMode: InputMode = 'keyboard';
  private readonly gamepadInput = new GamepadInput();
  private listeners: Array<[EventTarget, string, EventListener]> = [];

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    this.bind(window, 'keydown', this.handleKeyDown as EventListener);
    this.bind(window, 'keyup', this.handleKeyUp as EventListener);
    this.bind(window, 'blur', this.handleBlur as EventListener);
    this.bind(document, 'mousemove', this.handleMouseMove as EventListener);
    this.bind(canvas, 'mousedown', this.handleMouseDown as EventListener);
    this.bind(window, 'mouseup', this.handleMouseUp as EventListener);
    this.bind(canvas, 'wheel', this.handleWheel as EventListener, { passive: false });
    this.bind(window, 'contextmenu', this.handleContext as EventListener);
  }

  setLockChangeHandler(handler: () => void): void {
    this.onLockChange = handler;
  }

  private bind(target: EventTarget, type: string, listener: EventListener, options?: AddEventListenerOptions): void {
    target.addEventListener(type, listener, options);
    this.listeners.push([target, type, listener]);
  }

  private handleKeyDown = (event: KeyboardEvent): void => {
    if (!this.enabled) return;
    if (GAME_KEYS.has(event.code)) {
      event.preventDefault();
    } else if (event.code === 'Tab') {
      event.preventDefault();
    }
    if (!this.keys.has(event.code)) this.pressed.add(event.code);
    this.keys.add(event.code);
    if (event.code === 'Escape') this.onLockChange?.();
  };

  private handleKeyUp = (event: KeyboardEvent): void => {
    this.keys.delete(event.code);
  };

  private handleBlur = (): void => {
    this.clear();
  };

  private handleMouseMove = (event: MouseEvent): void => {
    if (!this.enabled) return;
    if (document.pointerLockElement !== this.canvas) return;
    if (event.movementX !== 0 || event.movementY !== 0) {
      // Mouse movement always takes over from the controller and disables aim assist.
      this.inputMode = 'keyboard';
    }
    this.dx += event.movementX;
    this.dy += event.movementY;
  };

  private handleMouseDown = (event: MouseEvent): void => {
    if (!this.enabled) return;
    this.inputMode = 'keyboard';
    // Suppress selection / context-menu defaults, including right-click ADS while pointer-locked.
    event.preventDefault();
    if (!this.mouseDown.has(event.button)) this.mousePressed.add(event.button);
    this.mouseDown.add(event.button);
  };

  private handleMouseUp = (event: MouseEvent): void => {
    if (this.mouseDown.has(event.button)) this.mouseReleased.add(event.button);
    this.mouseDown.delete(event.button);
  };

  private handleWheel = (event: WheelEvent): void => {
    if (!this.enabled) return;
    event.preventDefault();
    this.wheel += event.deltaY;
  };

  private handleContext = (event: Event): void => {
    event.preventDefault();
  };

  setEnabled(enabled: boolean): void {
    this.enabled = enabled;
    if (!enabled) this.clear();
  }

  clear(): void {
    this.keys.clear();
    this.pressed.clear();
    this.mouseDown.clear();
    this.mousePressed.clear();
    this.mouseReleased.clear();
    this.dx = 0;
    this.dy = 0;
    this.wheel = 0;
    this.virtualMoveX = 0;
    this.virtualMoveY = 0;
    this.virtualSprint = false;
    this.gamepadInput.clearButtons();
    this.inputMode = 'keyboard';
  }

  /** Wipe per-frame edges after the game has consumed input. */
  endFrame(): void {
    this.pressed.clear();
    this.mousePressed.clear();
    this.mouseReleased.clear();
    this.wheel = 0;
    this.gamepadInput.endFrame();
  }

  isDown(code: string): boolean {
    return this.keys.has(code);
  }

  wasPressed(code: string): boolean {
    return this.pressed.has(code);
  }

  isMouseDown(button: number): boolean {
    return this.mouseDown.has(button);
  }

  wasMousePressed(button: number): boolean {
    return this.mousePressed.has(button);
  }

  wasMouseReleased(button: number): boolean {
    return this.mouseReleased.has(button);
  }

  consumeLook(): { dx: number; dy: number } {
    const out = { dx: this.dx, dy: this.dy };
    this.dx = 0;
    this.dy = 0;
    return out;
  }


  // -------------------------------------------------------------------------
  // Touch / virtual controls
  // -------------------------------------------------------------------------

  /** Merge keyboard WASD with the virtual joystick into one movement vector. */
  getMoveAxes(): { forward: number; right: number } {
    const keyForward = (this.keys.has('KeyW') ? 1 : 0) - (this.keys.has('KeyS') ? 1 : 0);
    const keyRight = (this.keys.has('KeyD') ? 1 : 0) - (this.keys.has('KeyA') ? 1 : 0);
    const gamepad = this.gamepadEnabled ? this.gamepadInput.snapshot : null;
    const gpForward = gamepad ? gamepad.moveY : 0;
    const gpRight = gamepad ? gamepad.moveX : 0;
    const forward = Math.max(-1, Math.min(1, keyForward + this.virtualMoveY + gpForward));
    const right = Math.max(-1, Math.min(1, keyRight + this.virtualMoveX + gpRight));
    return { forward, right };
  }

  // -------------------------------------------------------------------------
  // Gamepad (standard / Xbox mapping)
  // -------------------------------------------------------------------------

  /** Polls the browser Gamepad API once per frame. Disabled pads are ignored completely. */
  pollGamepad(enabled: boolean, moveDeadzone: number, lookDeadzone: number): void {
    this.gamepadEnabled = enabled;
    if (!enabled) {
      this.gamepadInput.reset();
      this.inputMode = 'keyboard';
      return;
    }
    this.gamepadInput.poll(moveDeadzone, lookDeadzone);
    if (this.gamepadInput.snapshot.active) this.inputMode = 'gamepad';
  }

  getGamepad(): Readonly<GamepadSnapshot> {
    return this.gamepadInput.snapshot;
  }

  getInputMode(): InputMode {
    return this.inputMode;
  }

  isGamepadDown(action: GamepadAction): boolean {
    return (
      this.enabled &&
      this.gamepadEnabled &&
      this.gamepadInput.snapshot.buttons[action] === true
    );
  }

  wasGamepadPressed(action: GamepadAction): boolean {
    return (
      this.enabled &&
      this.gamepadEnabled &&
      this.gamepadInput.snapshot.pressed[action] === true
    );
  }

  isGamepadSprinting(): boolean {
    return (
      this.enabled &&
      this.gamepadEnabled &&
      this.gamepadInput.snapshot.buttons.sprint === true
    );
  }

  setVirtualMove(x: number, y: number, force = 0): void {
    if (!this.enabled) {
      this.virtualMoveX = 0;
      this.virtualMoveY = 0;
      this.virtualSprint = false;
      return;
    }
    this.virtualMoveX = Math.max(-1, Math.min(1, x));
    this.virtualMoveY = Math.max(-1, Math.min(1, y));
    // Pushing the stick almost fully forward engages sprint, like most mobile shooters.
    this.virtualSprint = force > 0.86 && y > 0.6;
  }

  isVirtualSprinting(): boolean {
    return this.virtualSprint;
  }

  /** Right-thumb swipe. The multiplier turns comfortable swipes into useful turns. */
  addVirtualLook(dx: number, dy: number): void {
    if (!this.enabled) return;
    this.dx += dx * 2.4;
    this.dy += dy * 2.4;
  }

  setVirtualMouse(button: number, down: boolean): void {
    if (!down) {
      if (this.mouseDown.has(button)) this.mouseReleased.add(button);
      this.mouseDown.delete(button);
      return;
    }
    if (!this.enabled) return;
    if (!this.mouseDown.has(button)) this.mousePressed.add(button);
    this.mouseDown.add(button);
  }

  pressVirtualKey(code: string): void {
    if (!this.enabled) return;
    this.pressed.add(code);
  }

  consumeWheel(): number {
    const w = this.wheel;
    this.wheel = 0;
    return w;
  }

  dispose(): void {
    for (const [target, type, listener] of this.listeners) {
      target.removeEventListener(type, listener);
    }
    this.listeners = [];
    this.canvas = document.createElement('canvas');
  }
}
