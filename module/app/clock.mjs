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
      activeClock: CRPClockItem.#activeClock,
      activateQuart: CRPClockItem.#onActivateQuart,
    },
  };

  static PARTS = {
    body: { template: "systems/crp/templates/clock.hbs" },
  };

  /** Aktualny stan zegara (system data Itemu) */
  get clock() {
    return this.document.system;
  }

  /** Edycja tylko dla GM (lub zmień na this.document.isOwner) */
  get isEditable() {
    return game.user.isGM;
  }

  async _prepareContext(options) {
    const context = await super._prepareContext(options);
    const clock = this.clock;
    context.base = `${ASSETS}/zegar_pusty.png`;
    const { overlays, success, fails } = buildOverlays(clock, clock.theme);
    context.overlays = overlays;
    context.success = success;
    context.fails = fails;
    context.hasActive = clock.activeSegment !== null;
    context.activeNumber =
      clock.activeSegment !== null ? clock.activeSegment + 1 : null;
    context.canActivate = !context.hasActive && clock.filled < CLOCK_SEGMENTS;
    context.filled = clock.filled;
    context.total = CLOCK_SEGMENTS;
    context.name = this.item.name;
    context.item = this.document;
    context.clock = clock;
    context.fields = clock.schema.fields;
    context.editable = this.isEditable;
    context.enrichedDescription =
      await foundry.applications.ux.TextEditor.implementation.enrichHTML(
        clock.description,
        { relativeTo: this.document },
      );
    context.activeQuarts = this.prepareActiveQuarts();
    return context;
  }
  prepareActiveQuarts() {
    const currentSegment = this.clock.activeSegment;
    if (currentSegment === null) return 0;
    const quartIndex = Math.floor(currentSegment / 3);
    return quartIndex ?? null;
  }
  /** Zapis zmian do Itemu. `changes` to ścieżki względem `system`. */
  async save(changes) {
    if (!this.isEditable) return;
    await this.document.update({ system: changes });
    game.system.socketHandler.emit({
      operation: "refreshZegar",
      zegar: this.item.uuid,
    });
    // Item.update sam odświeży sheet, więc osobny render() nie jest potrzebny
  }

  static async #onSubmit(event, form, formData) {
    const data = foundry.utils.expandObject(formData.object);
    // Pola formularza powinny mieć name="system.xxx", więc wyciągamy część system
    const target = event.target;
    const changeName = target.value;
    const item = this.document; // zmień na this.item, jeśli tak nazywasz dokument
    const segmentCount = item.system.segments.length;
    if(target.name.includes("type")) {
    if (changeName === "chase") {
      data.system ??= {};
      data.system.activeSegment = 5;
      data.system.segments = Array.from({ length: segmentCount }, (_, i) =>
        i < 6 ? { used: true, success: true } : { used: false, success: false },
      );
    } else if (changeName === "threat") {
      data.system.activeSegment = 0;
      data.system.segments = Array.from({ length: segmentCount }, (_, i) =>
        i < 1 ? { used: true, success: true } : { used: false, success: false },
      );
    } else {
      data.system.activeSegment = null;
      data.system.segments = Array.from({ length: segmentCount }, (_, i) =>
        i < 0 ? { used: true, success: true } : { used: false, success: false },
      );
    }
  }
    await this.document.update(data);
    game.system.socketHandler.emit({
      operation: "refreshZegar",
      zegar: this.item.uuid,
    });
  }
  static async #onActivateQuart(event) {
    const quartIndex = parseInt(event.target.dataset.quart);
    if (isNaN(quartIndex)) return;
    const clock = this.clock;
    const newActiveSegment = quartIndex * 3 + 1;
    if (newActiveSegment >= CLOCK_SEGMENTS) return;
    const segments = clock.toObject().segments;
    for (let i = 0; i < segments.length; i++) {
      if (i < newActiveSegment) {
        segments[i] = { used: true, success: true };
      } else if (i >= newActiveSegment) {
        segments[i] = { used: false, success: false };
      }
    }
    await this.save({
      activeSegment: newActiveSegment - 1,
      segments: segments,
    });
  }
  static async #onActivateNext(event) {
    const clock = this.clock;
    const next = clock.segments.findIndex((s) => !s.used);
    if (next === -1) return;

    if (this.clock.type !== "race") {
      const segments = clock.toObject().segments;
      segments[next] = {
        used: true,
        success: true,
      };
      await this.save({ segments: segments, activeSegment: next });
    } else {
      await this.save({ activeSegment: next });
    }
  }
  static async #onActivePrevious(event) {
    const clock = this.clock;
    const prev = clock.segments.findLastIndex((s) => s.used);
    if (prev === 0) return;

    if (this.clock.type !== "race") {
      const segments = clock.toObject().segments;
      segments[prev] = {
        used: false,
        success: false,
      };
      await this.save({ segments, activeSegment: prev - 1 });
    }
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
    let activeSegment = this.clock.type !== "race" ? 0 : null;
    let segments = this.clock
      .toObject()
      .segments.map(() => ({ used: false, success: false }));
    if (this.clock.type === "chase") {
      activeSegment = 5;
      segments = segments.map((s, i) => {
        if (i < 6) {
          return { used: true, success: true };
        }
        return { used: false, success: false };
      });
    }
    if (this.clock.type === "threat") {
      segments = segments.map((s, i) => {
        if (i < 1) {
          return { used: true, success: true };
        }
        return { used: false, success: false };
      });
    }

    await this.save({ segments: segments, activeSegment: activeSegment });
  }
  static async #activeClock() {
    const isActive = this.item.system.avtiveClock;
    if (!isActive) {
      await this.item.update({ ["system.avtiveClock"]: true });
      game.system.socketHandler.emit({
        operation: "renderZegar",
        zegar: this.item.uuid,
      });
      const allClock = game.items.filter(
        (i) => i.type === "clock" && i.uuid !== this.item.uuid,
      );
      allClock.forEach(async (clock) => {
        if (clock.system.avtiveClock) {
          await clock.update({ ["system.avtiveClock"]: false });
        }
      });
    } else {
      await this.item.update({ ["system.avtiveClock"]: false });
      game.system.socketHandler.emit({
        operation: "closeZegar",
        zegar: this.item.uuid,
      });
    }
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
    const existing = this.#open.get(item.uuid);
    if (existing) {
      existing.data = item;
      return existing.render({ force: true });
    }
    return new this(item).render({ force: true });
  }

  static refresh(item) {
    const app = this.#open.get(item.uuid);
    if (!app) return;
    app.data = item;
    app.render();
  }

  static closeFor(item) {
    this.#open.get(item.uuid)?.close();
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
      game.settings.get("crp", CRPClockApp.SETTING)?.[CRPClockApp.WINDOW_KEY] ??
      {};
    options.position = foundry.utils.mergeObject(
      saved,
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
      this.data.uuid
    ];
    return typeof saved === "string" && saved in THEME_FOLDERS
      ? saved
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
    CRPClockApp.#open.set(this.data.uuid, this);
  }

  _onClose(options) {
    super._onClose(options);
    CRPClockApp.#open.delete(this.data.uuid);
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
    all[CRPClockApp.WINDOW_KEY] = { left, top, width, height };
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
    if (!theme || theme === this.data.system.theme) delete all[this.data.uuid];
    else all[this.data.uuid] = theme;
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
