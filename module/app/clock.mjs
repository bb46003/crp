const { HandlebarsApplicationMixin } = foundry.applications.api;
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
          initial: () => Array.from({ length: CLOCK_SEGMENTS }, () => ({ used: false, success: false })),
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
      activeSegment: new fields.NumberField({ required: true, nullable: true, integer: true, min: 0, max: CLOCK_SEGMENTS - 1, initial: 0 }),
      description: new fields.HTMLField({ required: true, blank: true, initial: "" }),
      avtiveClock: new fields.BooleanField({required: true, initial: false})
    };
  }

  get filled() {
    return this.segments.filter((s) => s.used).length;
  }
}


const ASSETS = "systems/crp/assets/zegar_wypelnienia";
const THEME_FOLDERS = {
  default:      { success: "heraldyka_orzel_czerwien", fail: "heraldyka_zakon_czern" },
  iluminacja:   { success: "iluminacja_zielen",        fail: "iluminacja_czerwien" },
  lakowa_piecz: { success: "lakowa_piecz_zielen",      fail: "lakowa_piecz_czerwien" },
};
const file = (folder, i, extention) =>
  `${ASSETS}/${folder}/segment_${String(i + 1).padStart(2, "0")}.${extention}`;

export class CRPClockApp extends HandlebarsApplicationMixin(sheets.ItemSheetV2) {
  static DEFAULT_OPTIONS = {
    id: "crp-clock-{id}",
    classes: ["crp-clock"],
    tag: "form",
    window: { title: "crp.clock", resizable: true },
    position: { width: 520, height: "auto" },
    form: {
      handler: CRPClockApp.#onSubmit,
      submitOnChange: true,
      closeOnSubmit: false,
    },
    actions: {
      activateNext: CRPClockApp.#onActivateNext,
      resolveSegment: CRPClockApp.#onResolveSegment,
      resetClock: CRPClockApp.#onReset,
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
    const folders = THEME_FOLDERS[clock.theme] ?? THEME_FOLDERS.default;

    context.base = `${ASSETS}/zegar_pusty.png`;
    context.overlays = clock.segments.flatMap((seg, i) => {
      if (clock.activeSegment === i) return [{ state: "active", src: file("aktywny", i, "png") }];
      if (seg.used) {
        const folder = seg.success ? folders.success : folders.fail;
        return [{ state: seg.success ? "success" : "fail", src: file(folder, i, "webp") }];
      }
      return [];
    });

    context.hasActive = clock.activeSegment !== null;
    context.activeNumber = clock.activeSegment !== null ? clock.activeSegment + 1 : null;
    context.canActivate = !context.hasActive && clock.filled < CLOCK_SEGMENTS;
    context.filled = clock.filled;
    context.total = CLOCK_SEGMENTS;
    context.name = this.item.name;
    context.item = this.document;
    context.clock = clock;
    context.fields = clock.schema.fields;
    context.editable = this.isEditable;
    context.enrichedDescription = await foundry.applications.ux.TextEditor.implementation.enrichHTML(
      clock.description, { relativeTo: this.document },
    );
    return context;
  }

  /** Zapis zmian do Itemu. `changes` to ścieżki względem `system`. */
  async save(changes) {
    if (!this.isEditable) return;
    await this.document.update({ system: changes });
    // Item.update sam odświeży sheet, więc osobny render() nie jest potrzebny
  }

  static async #onSubmit(event, form, formData) {
    const data = foundry.utils.expandObject(formData.object);
    // Pola formularza powinny mieć name="system.xxx", więc wyciągamy część system
    await this.document.update(data);
  }

  static async #onActivateNext() {
    const clock = this.clock;
    const next = clock.segments.findIndex((s) => !s.used);
    if (next === -1 || clock.activeSegment !== null) return;
    await this.save({ activeSegment: next });
  }

  static async #onResolveSegment(event, target) {
    const clock = this.clock;
    if (clock.activeSegment === null) return;
    const segments = clock.toObject().segments;
    segments[clock.activeSegment] = { used: true, success: target.dataset.success === "true" };
    await this.save({ segments, activeSegment: null });
  }

  static async #onReset() {
    const confirmed = await foundry.applications.api.DialogV2.confirm({
      window: { title: "Reset zegara" },
      content: "<p>Wyczyścić wszystkie segmenty?</p>",
    });
    if (!confirmed) return;
    const segments = this.clock.toObject().segments.map(() => ({ used: false, success: false }));
    await this.save({ segments, activeSegment: null });
  }
}