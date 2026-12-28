export class CRPChatMessage extends ChatMessage {
  async renderHTML(options = {}) {
    const html = await super.renderHTML(options);
    html.classList.add("crp-chat");
    return html;
  }

  /** Renderuje szablon karty (nie zmienia oryginalnych danych). */
  static async renderCard(template, data, messageId) {
    const context = { ...data, messageId };

    if (template === "skill-roll" && data.agonia) {
      template = "agonia-roll";
      context.rollLabel = `${data.rollLabel}<br><strong>Test Agonii</strong>`;
    }

    return foundry.applications.handlebars.renderTemplate(
      `systems/crp/templates/chat/${template}.hbs`,
      context,
    );
  }

  /** Tworzy wiadomość od razu z gotową treścią. */
  static async createCard(template, crp, messageData = {}) {
    const _id = foundry.utils.randomID();
    const content = await this.renderCard(template, crp, _id);

    const data = {
      ...messageData,
      _id,
      content,
      system: { ...messageData.system, crp },
    };

    if (crp.oposite) {
      data.flags = {
        ...messageData.flags,
        crp: { ...messageData.flags?.crp, oposite: true },
      };
    }

    return this.create(data, { keepId: true });
  }

  async #updateCard(template) {
    const data = this.system.crp;
    if (!data) return;

    const content = await this.constructor.renderCard(template, data, this.id);
    await this.update({ content });
  }

  async regenerateAtakRollContent() {
    await this.#updateCard("atak-roll");
  }

  async regenerateSkillRoll() {
    await this.#updateCard("skill-roll");
  }

  async maneuverToChat() {
    await this.#updateCard("maneuver");
  }

  async regenerateOpositeRoll() {
    await this.#updateCard("oposite-test");
  }
}
