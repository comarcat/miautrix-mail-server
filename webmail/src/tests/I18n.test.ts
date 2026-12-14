import { describe, expect, it } from "vitest";
import { detectLanguage, translate, type I18nKey } from "../i18n";

describe("locale helpers", () => {
  it("uses Spanish for Spanish browser language and English otherwise", () => {
    expect(detectLanguage("es-MX")).toBe("es");
    expect(detectLanguage("fr-CA")).toBe("en");
  });

  it("returns a readable fallback when a runtime key is missing", () => {
    expect(translate("es", "missing.key" as I18nKey)).toBe("missing.key");
  });

  it("uses the matching catalog for a known key", () => {
    expect(translate("es", "nav.mail")).toBe("Correo");
    expect(translate("en", "nav.mail")).toBe("Inbox");
  });
});
