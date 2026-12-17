/**
 * Decoupled health + shield vital pool with two-stage out-of-combat regeneration.
 *
 * Damage is always applied to shield first and overflow goes to health. Taking any
 * damage interrupts regeneration and resets the out-of-combat timer. After
 * `outOfCombatDelay` health begins recovering; `shieldExtraDelay` seconds later
 * shield also begins recovering (both may recover at the same time).
 */

export interface VitalsModeConfig {
  maxHealth: number;
  maxShield: number;
}

export interface VitalsRegenConfig {
  /** Seconds after the last damage before health regeneration begins. */
  outOfCombatDelay: number;
  /** Extra seconds after health regen starts before shield regeneration begins. */
  shieldExtraDelay: number;
  /** Health restored per second once health regeneration is active. */
  healthRegenPerSecond: number;
  /** Shield restored per second once shield regeneration is active. */
  shieldRegenPerSecond: number;
  /** Danger state is active while health is below this fraction of max health. */
  dangerHealthRatio: number;
}

export interface VitalsConfig {
  tdm: VitalsModeConfig;
  zombie: VitalsModeConfig;
  regen: VitalsRegenConfig;
}

export interface VitalsState {
  health: number;
  maxHealth: number;
  shield: number;
  maxShield: number;
  danger: boolean;
}

export interface VitalsHooks {
  /** Fired once when shield transitions from > 0 to 0. */
  onShieldBroken?: (state: VitalsState) => void;
  /** Fired when the health-based danger state toggles. */
  onDangerChange?: (danger: boolean, state: VitalsState) => void;
  /** Fired when natural shield regeneration starts from below max shield. */
  onShieldRegenStart?: (state: VitalsState) => void;
}

export interface VitalsDamageResult {
  requested: number;
  shieldDamage: number;
  healthDamage: number;
  shieldBroken: boolean;
  lethal: boolean;
  state: VitalsState;
}

export class VitalsSystem {
  private _maxHealth: number;
  private _maxShield: number;
  private regen: VitalsRegenConfig;
  private hooks: VitalsHooks;
  private _health: number;
  private _shield: number;
  private _danger = false;
  private sinceDamage = 0;
  private shieldRegenActive = false;

  constructor(mode: VitalsModeConfig, regen: VitalsRegenConfig, hooks: VitalsHooks = {}) {
    this._maxHealth = Math.max(1, mode.maxHealth);
    this._maxShield = Math.max(0, mode.maxShield);
    this.regen = regen;
    this.hooks = hooks;
    this._health = this._maxHealth;
    this._shield = this._maxShield;
  }

  get maxHealth(): number {
    return this._maxHealth;
  }

  get maxShield(): number {
    return this._maxShield;
  }

  get health(): number {
    return this._health;
  }

  get shield(): number {
    return this._shield;
  }

  get danger(): boolean {
    return this._danger;
  }

  /** Seconds elapsed since the last damage tick (clamped by regeneration logic only in use). */
  get timeSinceDamage(): number {
    return this.sinceDamage;
  }

  get isShieldRegenerating(): boolean {
    return this.shieldRegenActive;
  }

  getState(): VitalsState {
    return {
      health: this._health,
      maxHealth: this._maxHealth,
      shield: this._shield,
      maxShield: this._maxShield,
      danger: this._danger,
    };
  }

  /** Switch mode/config (e.g. TDM <-> Zombie) and refill both pools. */
  configure(mode: VitalsModeConfig, regen: VitalsRegenConfig): void {
    this._maxHealth = Math.max(1, mode.maxHealth);
    this._maxShield = Math.max(0, mode.maxShield);
    this.regen = regen;
    this.resetFull();
  }

  /**
   * Update limits/regen while keeping current health/shield.
   * `addedHealth`/`addedShield` fill the newly gained capacity (used by upgrade cards).
   */
  reconfigure(
    mode: VitalsModeConfig,
    regen: VitalsRegenConfig,
    addedHealth = 0,
    addedShield = 0,
  ): void {
    this._maxHealth = Math.max(1, mode.maxHealth);
    this._maxShield = Math.max(0, mode.maxShield);
    this.regen = regen;
    if (addedHealth > 0) this._health = Math.min(this._maxHealth, this._health + addedHealth);
    if (addedShield > 0) this._shield = Math.min(this._maxShield, this._shield + addedShield);
    this._health = Math.min(this._health, this._maxHealth);
    this._shield = Math.min(this._shield, this._maxShield);
    if (this._shield >= this._maxShield) this.shieldRegenActive = false;
    this.updateDanger();
  }

  /** Restores both pools to full and clears combat/regeneration timers. */
  resetFull(): void {
    this._health = this._maxHealth;
    this._shield = this._maxShield;
    this.sinceDamage = 0;
    this.shieldRegenActive = false;
    this.updateDanger();
  }

  applyDamage(amount: number): VitalsDamageResult {
    if (!Number.isFinite(amount) || amount <= 0) {
      return {
        requested: 0,
        shieldDamage: 0,
        healthDamage: 0,
        shieldBroken: false,
        lethal: this._health <= 0,
        state: this.getState(),
      };
    }

    // Any damage interrupts natural regeneration and resets the out-of-combat timer.
    this.sinceDamage = 0;
    this.shieldRegenActive = false;

    const prevShield = this._shield;
    const shieldDamage = Math.min(prevShield, amount);
    this._shield = Math.max(0, prevShield - amount);
    const overflow = amount - shieldDamage;
    const healthDamage = Math.min(this._health, Math.max(0, overflow));
    this._health = Math.max(0, this._health - overflow);

    const shieldBroken = prevShield > 0 && this._shield <= 0;
    const state = this.getState();
    if (shieldBroken) this.hooks.onShieldBroken?.(state);
    this.updateDanger();
    return {
      requested: amount,
      shieldDamage,
      healthDamage,
      shieldBroken,
      lethal: this._health <= 0,
      state: this.getState(),
    };
  }

  /** Restores health only (medkits / healing skills); does not touch shield. */
  healHealth(amount: number): void {
    if (!Number.isFinite(amount) || amount <= 0) return;
    this._health = Math.min(this._maxHealth, this._health + amount);
    this.updateDanger();
  }

  /** External shield refill (e.g. Adrenaline skill). Not counted as natural regen. */
  refillShield(): void {
    this._shield = this._maxShield;
    this.shieldRegenActive = false;
  }

  /** Advances the two-stage out-of-combat regeneration by `dt` seconds. */
  update(dt: number): void {
    if (!Number.isFinite(dt) || dt <= 0) return;
    this.sinceDamage += dt;
    if (this._health <= 0) return;

    if (this._health < this._maxHealth && this.sinceDamage >= this.regen.outOfCombatDelay) {
      this._health = Math.min(
        this._maxHealth,
        this._health + this.regen.healthRegenPerSecond * dt,
      );
    }

    const shieldReady = this.sinceDamage >= this.regen.outOfCombatDelay + this.regen.shieldExtraDelay;
    if (this._shield < this._maxShield && shieldReady) {
      if (!this.shieldRegenActive) {
        this.shieldRegenActive = true;
        this.hooks.onShieldRegenStart?.(this.getState());
      }
      this._shield = Math.min(
        this._maxShield,
        this._shield + this.regen.shieldRegenPerSecond * dt,
      );
      if (this._shield >= this._maxShield) this.shieldRegenActive = false;
    } else if (this._shield >= this._maxShield) {
      this.shieldRegenActive = false;
    }
  }

  private updateDanger(): void {
    const ratio = Math.max(0, Math.min(1, this.regen.dangerHealthRatio));
    const next = this._health < this._maxHealth * ratio;
    if (next === this._danger) return;
    this._danger = next;
    this.hooks.onDangerChange?.(next, this.getState());
  }
}
