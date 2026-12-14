import DOMPurify from "dompurify";

export function sanitizeEmailHtml(dirtyHtml: string, allowRemoteImages = false): string {
  if (!dirtyHtml) return "";
  const clean = DOMPurify.sanitize(dirtyHtml, {
    FORBID_TAGS: ["script", "iframe", "object", "embed", "form", "link", "base"],
    FORBID_ATTR: ["onerror", "onload", "onclick", "onmouseover", "onfocus", "onblur", "formaction"],
    ALLOW_DATA_ATTR: false,
    ADD_ATTR: ["target", "width"],
  });
  const tempDiv = document.createElement("div");
  tempDiv.innerHTML = clean;
  if (!allowRemoteImages) {
    tempDiv.querySelectorAll("style").forEach((style) => {
      style.textContent = (style.textContent ?? "")
        .replace(/@import\s+(?:url\([^)]*\)|[^;]+);?/gi, "")
        .replace(/url\(\s*(['"]?)(?:https?:)?\/\/[^)]*\)/gi, "none");
    });
    tempDiv.querySelectorAll<HTMLElement>("[style]").forEach((element) => {
      const style = element.getAttribute("style") ?? "";
      element.setAttribute("style", style
        .replace(/@import\s+(?:url\([^)]*\)|[^;]+);?/gi, "")
        .replace(/url\(\s*(['"]?)(?:https?:)?\/\/[^)]*\)/gi, "none"));
    });
    tempDiv.querySelectorAll("img").forEach((image) => {
      const source = image.getAttribute("src");
      if (!source || !/^(?:https?:)?\/\//i.test(source)) return;
      image.setAttribute("data-blocked-src", source);
      image.setAttribute("src", "data:image/svg+xml;utf8,<svg xmlns=\"http://www.w3.org/2000/svg\" width=\"100\" height=\"20\"><text y=\"15\" fill=\"%23999\" font-size=\"12\">Image Blocked</text></svg>");
      image.setAttribute("alt", "[Remote tracking image blocked]");
      image.setAttribute("style", `${image.getAttribute("style") ?? ""};border:1px dashed #cbd5e1;padding:4px`);
    });
  }
  return tempDiv.innerHTML;
}
