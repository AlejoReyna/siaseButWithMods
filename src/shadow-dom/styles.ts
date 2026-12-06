export function adoptShadowStyles(root: ShadowRoot, cssText: string): void {
  try {
    if (
      typeof CSSStyleSheet !== 'undefined' &&
      typeof CSSStyleSheet.prototype.replaceSync === 'function' &&
      'adoptedStyleSheets' in root
    ) {
      const sheet = new CSSStyleSheet();
      sheet.replaceSync(cssText);
      root.adoptedStyleSheets = [...root.adoptedStyleSheets, sheet];
      return;
    }
  } catch {
    // Fall back to an inline <style> tag in environments without constructable stylesheets (e.g. jsdom).
  }

  const style = (root.ownerDocument ?? document).createElement('style');
  style.textContent = cssText;
  root.append(style);
}
