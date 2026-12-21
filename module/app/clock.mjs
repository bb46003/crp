const { HandlebarsApplicationMixin, ApplicationV2 } = foundry.applications.api;
const { sheets } = foundry.applications;
const { TypeDataModel } = foundry.abstract;
const fields = foundry.data.fields;
const CLOCK_SEGMENTS = 12;
export const CLOCK_THEMES = {
  default: "Heraldyka (orzeł / zakon)",
  iluminacja: "Iluminacja (zieleń / czerwień)",
  lakowa_piecz: "Lakowa pieczęć (zieleń / czerwień)",
};

export class CRPClockModel extends TypeDataModel {
  static defineSchema() {
    return {
      segments: new fields.ArrayField(
        new fields.SchemaField({
          used: new fields.BooleanField({ initial: false }),
          success: new fields.BooleanField({ initial: false }), // sensowne tylko gdy used === true
        }),
        {
          required: true,
          initial: () =>
            Array.from({ length: CLOCK_SEGMENTS }, () => ({
              used: false,
              success: false,
            })),
          validate: (v) => Array.isArray(v) && v.length === CLOCK_SEGMENTS,
          validationError: `segments musi mieć dokładnie ${CLOCK_SEGMENTS} elementów`,
        },
      ),

      // w defineSchema(), obok segments / active / description:
      theme: new fields.StringField({
        required: true,
        blank: false,
        initial: "default",
        choices: CLOCK_THEMES,
      }),
      // indeks (0–11) aktywnego segmentu albo null
      activeSegment: new fields.NumberField({
        required: true,
        nullable: true,
        integer: true,
        min: 0,
        max: CLOCK_SEGMENTS - 1,
        initial: 0,
      }),
      description: new fields.HTMLField({
        required: true,
        blank: true,
        initial: "",
      }),
      avtiveClock: new fields.BooleanField({ required: true, initial: false }),
      type: new fields.StringField({
        required: true,
        choices: CONFIG.CRP.clockTypes,
        initial: "race",
      }),
      quarts: new fields.ArrayField(
        new fields.SchemaField({
          title: new fields.StringField({ required: true, blank: false }),
          modifier: new fields.NumberField({ required: true, integer: true }),
        }),
      ),
      quartsType: new fields.StringField({
        required: true,
        choices: CONFIG.CRP.quartsTypeLabels,
        initial: "royal",
      }),
      position: new fields.SchemaField({
        left: new fields.NumberField({
          required: true,
          integer: true,
          initial: 0,
        }),
        top: new fields.NumberField({
          required: true,
          integer: true,
          initial: 0,
        }),
        width: new fields.NumberField({
          required: true,
          integer: true,
          initial: 520,
        }),
        height: new fields.NumberField({
          required: true,
          integer: true,
          initial: 520,
        }),
      }),
    };
  }
  prepareDerivedData() {
    super.prepareDerivedData();
    this.prepareQuarts();
    this.prepareActiveSegment();
  }
  prepareQuarts() {
    const type = this.type;
    let quartsType = this.quartsType;
    if (type === "chase") {
      quartsType = "chase";
    }
    const allowedTypes = CONFIG.CRP.clockQuartsTypes[type];
    if (allowedTypes.includes(quartsType)) {
      this.quarts = CONFIG.CRP.quartsTypes[quartsType] ?? [];
    }
  }
  prepareActiveSegment() {
    if (this.type !== "race" && this.activeSegment === 0) {
      this.activeSegment = 0;
      this.segments = this.segments.map((s, i) => {
        if (i === 0) {
          return { used: true, success: true };
        }
        return { used: false, success: false };
      });
    }
    if (this.type === "chase" && this.activeSegment === null) {
      this.activeSegment = 5;
      this.segments = this.segments.map((s, i) => {
        if (i < 6) {
          return { used: true, success: true };
        }
        return { used: false, success: false };
      });
    }
  }
  get filled() {
    return this.segments.filter((s) => s.used).length;
  }
}

const ASSETS = "systems/crp/assets/zegar_wypelnienia";
const THEME_FOLDERS = {
  default: {
    success: "heraldyka_orzel_czerwien",
    fail: "heraldyka_zakon_czern",
  },
  iluminacja: { success: "iluminacja_zielen", fail: "iluminacja_czerwien" },
  lakowa_piecz: {
    success: "lakowa_piecz_zielen",
    fail: "lakowa_piecz_czerwien",
  },
};
const file = (folder, i, extention) =>
  `${ASSETS}/${folder}/segment_${String(i + 1).padStart(2, "0")}.${extention}`;

const USED = { used: true, success: true };
const UNUSED = { used: false, success: false };

/** First `usedCount` segments filled, the rest empty. */
const makeSegments = (total, usedCount = 0) =>
  Array.from({ length: total }, (_, i) => ({
    ...(i < usedCount ? USED : UNUSED),
  }));

const INITIAL = {
  chase: { activeSegment: 5, used: 6 },
  threat: { activeSegment: 0, used: 1 },
};

/** Starting state for a clock type (single source of truth for submit + reset). */
function initialState(type, total) {
  const { activeSegment = null, used = 0 } = INITIAL[type] ?? {};
  return { activeSegment, segments: makeSegments(total, used) };
}

export class CRPClockItem extends HandlebarsApplicationMixin(
  sheets.ItemSheetV2,
) {
  static DEFAULT_OPTIONS = {
    id: "crp-clock-{id}",
    classes: ["crp-clock"],
    tag: "form",
    window: { title: "crp.clock", resizable: true },
    position: { width: 520, height: "auto" },
    form: {
      handler: CRPClockItem.#onSubmit,
      submitOnChange: true,
      closeOnSubmit: false,
    },
    actions: {
      activateNext: CRPClockItem.#onActivateNext,
      activePrevious: CRPClockItem.#onActivePrevious,
      resolveSegment: CRPClockItem.#onResolveSegment,
      resetClock: CRPClockItem.#onReset,
      activeClock: CRPClockItem.#onToggleActive,
      activateQuart: CRPClockItem.#onActivateQuart,
    },
  };

  static PARTS = {
    body: { template: "systems/crp/templates/clock.hbs" },
  };

  get clock() {
    return this.document.system;
  }

  get isEditable() {
    return game.user.isGM;
  }

  /* -------------------------------------------- */
  /*  Rendering                                   */
  /* -------------------------------------------- */

  async _prepareContext(options) {
    const context = await super._prepareContext(options);
    const clock = this.clock;
    const { overlays, success, fails } = buildOverlays(clock, clock.theme);
    const hasActive = clock.activeSegment !== null;

    return Object.assign(context, {
      base: `${ASSETS}/zegar_pusty.png`,
      overlays,
      success,
      fails,
      hasActive,
      activeNumber: hasActive ? clock.activeSegment + 1 : null,
      canActivate: !hasActive && clock.filled < CLOCK_SEGMENTS,
      filled: clock.filled,
      total: CLOCK_SEGMENTS,
      name: this.document.name,
      item: this.document,
      clock,
      fields: clock.schema.fields,
      editable: this.isEditable,
      activeQuarts: hasActive ? Math.floor(clock.activeSegment / 3) : 0,
      enrichedDescription:
        await foundry.applications.ux.TextEditor.implementation.enrichHTML(
          clock.description,
          { relativeTo: this.document },
        ),
    });
  }

  async _onRender(context, options) {
    await super._onRender(context, options);
    // Restore the saved position only once. Doing it on every render fights
    // the user's dragging and re-triggers the save below.
    if (!options.isFirstRender) return;

    const pos = this.#numericPosition(this.clock.position);
    if (pos) this.setPosition(pos);
  }

  /* -------------------------------------------- */
  /*  Position persistence                        */
  /* -------------------------------------------- */

  /** Keep only finite numeric keys ("auto" height etc. are dropped). */
  #numericPosition(source) {
    const result = {};
    for (const key of ["left", "top", "width", "height"]) {
      if (Number.isFinite(source?.[key])) result[key] = source[key];
    }
    return foundry.utils.isEmpty(result) ? null : result;
  }

  #savePosition = foundry.utils.debounce(async () => {
    const minimalize = this.options?.classes?.includes("minimized");
    if (!this.isEditable || minimalize) return;
    const pos = this.#numericPosition(this.position);
    if (!pos) return;
    const saved = this.#numericPosition(this.clock.position);
    if (foundry.utils.objectsEqual(pos, saved ?? {})) return;
    // render:false -> no re-render caused by merely moving the window
    await this.document.update({ "system.position": pos }, { render: false });
  }, 300);

  _onPosition(position) {
    super._onPosition(position);
    this.#savePosition();
  }

  /* -------------------------------------------- */
  /*  Persistence                                 */
  /* -------------------------------------------- */

  async commit(data) {
    if (!this.isEditable) return;
    await this.document.update(data);
    game.system.socketHandler.emit({
      operation: "refreshZegar",
      zegar: this.document.uuid,
    });
  }

  /** `changes` are paths relative to `system`. */
  save(changes) {
    return this.commit({ system: changes });
  }

  /* -------------------------------------------- */
  /*  Handlers                                    */
  /* -------------------------------------------- */

  static async #onSubmit(event, form, formData) {
    const data = foundry.utils.expandObject(formData.object);
    const { name, value } = event.target;

    // Changing the clock type resets the segments to that type's initial state
    if (typeof name === "string" && name.includes("type")) {
      data.system = {
        ...data.system,
        ...initialState(value, this.clock.segments.length),
      };
    }
    await this.commit(data);
  }

  static async #onActivateQuart(event, target) {
    const quart = Number.parseInt(target.dataset.quart);
    if (Number.isNaN(quart)) return;

    const filled = quart * 3 + 1;
    if (filled >= CLOCK_SEGMENTS) return;

    await this.save({
      activeSegment: filled - 1,
      segments: makeSegments(this.clock.segments.length, filled),
    });
  }

  static async #onActivateNext() {
    const clock = this.clock;
    const next = clock.segments.findIndex((s) => !s.used);
    if (next === -1) return;

    if (clock.type === "race") return this.save({ activeSegment: next });

    const segments = clock.toObject().segments;
    segments[next] = { ...USED };
    await this.save({ segments, activeSegment: next });
  }

  static async #onActivePrevious() {
    const clock = this.clock;
    if (clock.type === "race") return;

    const prev = clock.segments.findLastIndex((s) => s.used);
    if (prev <= 0) return; // also guards the "nothing used" (-1) case

    const segments = clock.toObject().segments;
    segments[prev] = { ...UNUSED };
    await this.save({ segments, activeSegment: prev - 1 });
  }

  static async #onResolveSegment(event, target) {
    const clock = this.clock;
    if (clock.activeSegment === null) return;

    const segments = clock.toObject().segments;
    segments[clock.activeSegment] = {
      used: true,
      success: target.dataset.success === "true",
    };
    await this.save({ segments, activeSegment: null });
  }

  static async #onReset() {
    const confirmed = await foundry.applications.api.DialogV2.confirm({
      window: { title: "Reset zegara" },
      content: "<p>Wyczyścić wszystkie segmenty?</p>",
    });
    if (!confirmed) return;

    await this.save(initialState(this.clock.type, this.clock.segments.length));
  }

  static async #onToggleActive() {
    const active = !this.document.system.avtiveClock; // sic: matches schema key
    await this.document.update({ "system.avtiveClock": active });
    game.system.socketHandler.emit({
      operation: active ? "renderZegar" : "closeZegar",
      zegar: this.document.uuid,
    });
  }
}

export class CRPClockApp extends HandlebarsApplicationMixin(ApplicationV2) {
  static #open = new Map();
  static SETTING = "clockThemes"; // { _window?: {left, top, width, height}, [uuid]: themeKey }
  static WINDOW_KEY = "_window";

  static DEFAULT_OPTIONS = {
    id: "crp-clock-app-{id}",
    classes: ["crp-clock", "crp-clock-app"],
    tag: "form",
    window: { resizable: true },
    position: { width: 520, height: "auto" },
    form: {
      handler: CRPClockApp.#onSubmit,
      submitOnChange: true,
      closeOnSubmit: false,
    },
    actions: { resetTheme: CRPClockApp.#onResetTheme },
  };

  static PARTS = {
    body: { template: "systems/crp/templates/clock.hbs" },
  };

  /* ---------- static API ---------- */

  static show(item) {
    if (!item) return;
    const existing = this.#open.get(item._id);
    if (existing) {
      existing.data = item;
      return existing.render({ force: true });
    }
    return new this(item).render({ force: true });
  }

  static refresh(item) {
    const app = this.#open.get(item._id);
    if (!app) return;
    app.data = item;
    app.render();
  }

  static async closeFor(item) {
    const currentSetting = game.settings.get("crp", CRPClockApp.SETTING) ?? {};
    if (currentSetting[item._id]) {
      delete currentSetting[item._id];
      await game.settings.set("crp", CRPClockApp.SETTING, currentSetting);
    }
    this.#open.get(item._id)?.close();
  }

  /* ---------- setting helpers ---------- */

  static #readAll() {
    return foundry.utils.deepClone(
      game.settings.get("crp", CRPClockApp.SETTING) ?? {},
    );
  }

  /* ---------- construction ---------- */

  constructor(item, options = {}) {
    // restore the shared position/size saved last time
    const saved =
      game.settings.get("crp", CRPClockApp.SETTING)?.[item._id] ?? {};
    options.position = foundry.utils.mergeObject(
      {
        top: saved.top,
        left: saved.left,
        width: saved.width,
        height: saved.height,
      },
      options.position ?? {},
      { inplace: false },
    );
    super(options);
    this.data = item;
  }

  get title() {
    return this.data.name;
  }

  /** Theme chosen by the player, otherwise the item's default */
  get theme() {
    const saved = game.settings.get("crp", CRPClockApp.SETTING)?.[
      this.data._id
    ];
    return typeof saved?.theme === "string" && saved.theme in THEME_FOLDERS
      ? saved.theme
      : this.data.system.theme;
  }

  /* ---------- context ---------- */

  async _prepareContext(options) {
    const context = await super._prepareContext(options);
    const system = this.data.system;
    const theme = this.theme;
    context.clock = system;
    context.name = this.data.name;
    context.base = `${ASSETS}/zegar_pusty.png`;
    const { overlays, success, fails } = buildOverlays(system, theme);
    context.overlays = overlays;
    context.success = success;
    context.fails = fails;
    context.hasActive = system.activeSegment !== null;
    context.activeNumber =
      system.activeSegment !== null ? system.activeSegment + 1 : null;
    context.filled = system.filled;
    context.total = CLOCK_SEGMENTS;
    context.themes = CLOCK_THEMES;
    context.theme = theme;
    context.customTheme = theme !== system.theme;
    context.isEditable = false;
    context.fields = system.schema.fields;
    context.enrichedDescription =
      await foundry.applications.ux.TextEditor.implementation.enrichHTML(
        system.description,
        { relativeTo: this.data },
      );
    context.activeQuarts = this.prepareActiveQuarts();
    return context;
  }
  prepareActiveQuarts() {
    const currentSegment = this.data.system.activeSegment;
    if (currentSegment === null) return 0;
    const quartIndex = Math.floor(currentSegment / 3);
    return quartIndex ?? null;
  }
  /* ---------- lifecycle ---------- */

  _onFirstRender(context, options) {
    super._onFirstRender(context, options);
    CRPClockApp.#open.set(this.data._id, this);
  }

  _onClose(options) {
    super._onClose(options);
    CRPClockApp.#open.delete(this.data._id);
    for (const [name, id] of this._hooks ?? []) Hooks.off(name, id);
    this._hooks = [];
    this.#writePosition(); // flush the latest position immediately
  }

  async close(options = {}) {
    if (options.closeKey) return false; // Escape does not close the window
    return super.close(options);
  }

  /* ---------- position and size (shared by all clocks) ---------- */

  async #writePosition() {
    const { left, top, width, height } = this.position;
    const all = CRPClockApp.#readAll();
    all[this.data._id] = { left, top, width, height, theme: this.theme };
    await game.settings.set("crp", CRPClockApp.SETTING, all);
  }

  #savePositionDebounced = foundry.utils.debounce(
    () => this.#writePosition(),
    300,
  );

  _onPosition(position) {
    super._onPosition(position);
    this.#savePositionDebounced();
  }

  /* ---------- theme (per clock) ---------- */

  async _saveTheme(theme) {
    const all = CRPClockApp.#readAll();
    const thisClock = all[this.data._id] ?? {};
    Object.assign(thisClock, { theme: theme });
    all[this.data._id] = thisClock;
    await game.settings.set("crp", CRPClockApp.SETTING, all);
    this.render();
  }

  static async #onSubmit(event, form, formData) {
    await this._saveTheme(formData.object.theme);
  }

  static async #onResetTheme() {
    await this._saveTheme(null);
  }
}
function buildOverlays(clock, theme) {
  const folders = THEME_FOLDERS[theme] ?? THEME_FOLDERS.default;
  const isRace = clock.type === "race";
  let success = 0;
  let fails = 0;

  const overlays = clock.segments.flatMap((seg, i) => {
    const isActive = clock.activeSegment === i;

    // race: active replaces everything else (old behavior)
    if (isRace && isActive) {
      return [{ state: "active", src: file("aktywny", i, "png") }];
    }

    const result = [];

    if (seg.used) {
      if (seg.success) success++;
      else fails++;

      const folder = seg.success ? folders.success : folders.fail;
      result.push({
        state: seg.success ? "success" : "fail",
        src: file(folder, i, "webp"),
      });
    }

    // non-race: active is added on top of the used overlay
    if (isActive) {
      result.push({ state: "active", src: file("aktywny", i, "png") });
    }

    return result;
  });

  return { overlays, success, fails };
}
