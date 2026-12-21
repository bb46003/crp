const { HandlebarsApplicationMixin, ApplicationV2 } = foundry.applications.api;

export class CRPActorSelector extends HandlebarsApplicationMixin(
  ApplicationV2,
) {
  /** Typy aktorów, które mają się pojawić (kolejność = kolejność pól) */
  static ACTOR_TYPES = ["character", "npc", "npc-knecht", "npc-rycerz"];

  constructor(options = {}) {
    super(options);
    /** @type {string|null} uuid wybranego aktora */
    this.selectedUuid = null;
    /** @type {Function|null} */
    this._resolve = null;
    this._resolved = false;
  }

  static DEFAULT_OPTIONS = {
    id: "crp-actor-selector",
    classes: ["crp-dialog", "actor-selector"],
    tag: "form",
    window: {
      title: "Wybierz aktora",
      icon: "fa-solid fa-user",
      resizable: false,
    },
    position: {
      width: 420,
      height: "auto",
    },
    form: {
      handler: CRPActorSelector.#onSubmit,
      submitOnChange: false,
      closeOnSubmit: true,
    },
    actions: {
      cancel: CRPActorSelector.#onCancel,
    },
  };

  static PARTS = {
    form: {
      template: "systems/crp/templates/dialogs/actor-selector-gm.hbs",
    },
  };

  /* -------------------------------------------- */
  /*  Użycie                                      */
  /* -------------------------------------------- */

  /**
   * Otwiera okno i zwraca uuid wybranego aktora (lub null przy anulowaniu).
   * @param {object} [options]
   * @returns {Promise<string|null>}
   */
  static async prompt(options = {}) {
    return new Promise((resolve) => {
      const app = new this(options);
      app._resolve = resolve;
      app.render({ force: true });
    });
  }

  /* -------------------------------------------- */
  /*  Kontekst                                    */
  /* -------------------------------------------- */

  /** @override */
  async _prepareContext(options) {
    const context = await super._prepareContext(options);

    const groups = this.constructor.ACTOR_TYPES.map((type) => {
      const actors = game.actors
        .filter((a) => a.type === type)
        .map((a) => ({ uuid: a.uuid, name: a.name }))
        .sort((a, b) => a.name.localeCompare(b.name, game.i18n.lang));

      return {
        type,
        label: this._getTypeLabel(type),
        listId: `crp-actors-${type}`,
        actors,
      };
    });

    context.groups = groups;
    return context;
  }

  _getTypeLabel(type) {
    const key = CONFIG.Actor.typeLabels?.[type];
    if (key && game.i18n.has(key)) return game.i18n.localize(key);
    return type;
  }

  /* -------------------------------------------- */
  /*  Logika UI                                   */
  /* -------------------------------------------- */

  async _onRender(context, options) {
    await super._onRender(context, options);

    for (const input of this.element.querySelectorAll("input.actor-input")) {
      input.addEventListener("input", (ev) => {
        this.#filterList(input);
        this.#onInput(ev);
      });
      input.addEventListener("focus", () => this.#filterList(input));
      input.addEventListener("blur", () => this.#closeList(input));
    }

    for (const btn of this.element.querySelectorAll(".actor-toggle")) {
      const input = btn
        .closest(".actor-combobox")
        .querySelector(".actor-input");
      // mousedown + preventDefault, żeby input nie tracił fokusu (blur zamykałby listę)
      btn.addEventListener("mousedown", (ev) => {
        ev.preventDefault();
        if (input.disabled) return;
        const list = btn
          .closest(".actor-combobox")
          .querySelector(".actor-list");
        if (list.matches(":popover-open"))
          this.#closeList(input); // było: classList.contains("open")
        else {
          input.focus();
          this.#filterList(input, true);
        }
      });
    }

    for (const li of this.element.querySelectorAll(".actor-list li")) {
      li.addEventListener("mousedown", (ev) => {
        ev.preventDefault();
        const input = li
          .closest(".actor-combobox")
          .querySelector(".actor-input");
        input.value = li.dataset.name;
        input.dispatchEvent(new Event("input", { bubbles: true }));
        this.#closeList(input);
      });
    }

    this.#updateState();
  }

  /** Filtruje i pokazuje listę. showAll = ignoruje wpisany tekst. */
  #filterList(input, showAll = false) {
    const box = input.closest(".actor-combobox");
    const list = box.querySelector(".actor-list");
    const query = showAll ? "" : input.value.trim().toLowerCase();
    let visible = 0;
    for (const li of list.children) {
      const match = li.dataset.name.toLowerCase().includes(query);
      li.hidden = !match;
      if (match) visible++;
    }
    if (visible > 0) this.#openList(box, list);
    else this.#closeList(input);
  }

  /** Pokazuje listę w top layer, ustawioną pod inputem. */
  #openList(box, list) {
    const rect = box.getBoundingClientRect();
    list.style.left = `${rect.left}px`;
    list.style.top = `${rect.bottom + 2}px`;
    list.style.width = `${rect.width}px`;
    if (!list.matches(":popover-open")) list.showPopover();
  }

  #closeList(input) {
    const list = input.closest(".actor-combobox").querySelector(".actor-list");
    if (list.matches(":popover-open")) list.hidePopover();
  }

  /**
   * Obsługa wpisywania w pole.
   * Jeżeli wpisana wartość dokładnie pasuje do nazwy aktora z listy -> wybór.
   * Jeżeli pole zostało całkiem wyczyszczone -> zwolnienie blokady.
   */
  /**
   * Obsługa wpisywania w pole.
   * - Pole niepuste -> pozostałe inputy są wyłączone.
   * - Pole puste -> wszystkie inputy są ponownie aktywne.
   * - Wartość pasująca dokładnie do nazwy z listy -> wybór aktora (uuid).
   */
  #onInput(event) {
    const input = event.currentTarget;
    const type = input.dataset.type;
    const value = input.value.trim();
    const hidden = this.element.querySelector(
      `input[type="hidden"][data-for="${type}"]`,
    );

    // Pole puste -> czyścimy wybór i odblokowujemy wszystkie pola
    if (value === "") {
      hidden.value = "";
      this.selectedUuid = null;
      this.#updateState(null);
      return;
    }

    // Pole niepuste -> blokujemy pozostałe już od pierwszej wpisanej litery
    this.#updateState(type);
    const option = Array.from(
      input.closest(".actor-combobox").querySelectorAll(".actor-list li"),
    ).find((li) => li.dataset.name === input.value);

    if (option) {
      hidden.value = option.dataset.uuid;
      this.selectedUuid = option.dataset.uuid;
    } else {
      hidden.value = "";
      this.selectedUuid = null;
    }
    // Sprawdzamy, czy wpisana wartość pasuje do aktora z listy

    if (option) {
      hidden.value = option.dataset.uuid;
      this.selectedUuid = option.dataset.uuid;
    } else {
      hidden.value = "";
      this.selectedUuid = null;
    }

    // Odświeżenie stanu przycisku "Wybierz aktora"
    this.#updateState();
  }

  /** Typ, którego pole jest aktualnie aktywne (reszta wyszarzona) */
  #activeType = null;

  /**
   * Aktualizuje stan wyszarzenia pól.
   * @param {string|null|undefined} activeType
   */
  #updateState(activeType) {
    if (activeType !== undefined) this.#activeType = activeType;

    const inputs = this.element.querySelectorAll("input.actor-input");
    for (const input of inputs) {
      const locked =
        this.#activeType && input.dataset.type !== this.#activeType;
      input.disabled = !!locked;
      input.closest(".form-group")?.classList.toggle("disabled", !!locked);
    }

    const submit = this.element.querySelector("button[type='submit']");
    if (submit) submit.disabled = !this.selectedUuid;

    for (const btn of this.element.querySelectorAll(".actor-toggle")) {
      btn.disabled = btn
        .closest(".actor-combobox")
        .querySelector(".actor-input").disabled;
    }
  }

  /* -------------------------------------------- */
  /*  Akcje                                       */
  /* -------------------------------------------- */

  /**
   * Zatwierdzenie formularza.
   * @this {CRPActorSelector}
   */
  static async #onSubmit(event, form, formData) {
    if (!this.selectedUuid) {
      ui.notifications.warn("Nie wybrano aktora.");
      throw new Error("No actor selected"); // blokuje closeOnSubmit
    }
    this._finish(this.selectedUuid);
  }

  /**
   * Anulowanie.
   * @this {CRPActorSelector}
   */
  static async #onCancel(event, target) {
    this._finish(null);
    this.close();
  }

  _finish(value) {
    if (this._resolved) return;
    this._resolved = true;
    this._resolve?.(value);
  }

  /** @override */
  async _onClose(options) {
    // Zamknięcie krzyżykiem = anulowanie
    this._finish(null);
    return super._onClose(options);
  }
}
