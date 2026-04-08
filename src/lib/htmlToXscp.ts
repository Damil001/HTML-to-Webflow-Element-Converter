/**
 * Converts a parsed HTML element tree into Webflow Designer clipboard JSON (@webflow/XscpData).
 * Structure mirrors real Webflow exports (e.g. copy-json.webflow.io) so Cmd/Ctrl+V works in Designer.
 */

export type XscpNode = Record<string, unknown>;

function genId(): string {
  return crypto.randomUUID();
}

function baseAttr(el: Element): { id: string } {
  return { id: el.id || "" };
}

function baseVisibilityAndSearch(): Record<string, unknown> {
  return {
    search: { exclude: false },
    visibility: { conditions: [] },
  };
}

function inlineStyleToLess(el: HTMLElement): string {
  const style = el.style;
  if (!style || style.length === 0) return "";
  const parts: string[] = [];
  for (let i = 0; i < style.length; i++) {
    const prop = style[i];
    const value = style.getPropertyValue(prop);
    parts.push(`${prop}: ${value}`);
  }
  return parts.join("; ") + (parts.length ? ";" : "");
}

function collectTextContent(el: Element): string {
  return Array.from(el.childNodes)
    .filter((n) => n.nodeType === Node.TEXT_NODE)
    .map((n) => (n as Text).textContent || "")
    .join("");
}

/** HTML void elements — Webflow DOM nodes use no `editable` flag and no child ids. */
const VOID_HTML_TAGS = new Set([
  "area",
  "base",
  "br",
  "col",
  "embed",
  "hr",
  "img",
  "input",
  "link",
  "meta",
  "param",
  "source",
  "track",
  "wbr",
]);

function isVoidHtmlTag(tag: string): boolean {
  return VOID_HTML_TAGS.has(tag);
}

/** Custom attributes for Webflow Custom Element (DOM) nodes; `class` maps to Webflow classes separately. */
function collectDomAttributes(el: Element): Array<{ name: string; value: string }> {
  const out: Array<{ name: string; value: string }> = [];
  for (let i = 0; i < el.attributes.length; i++) {
    const a = el.attributes[i];
    if (a.name === "class") continue;
    out.push({ name: a.name, value: a.value });
  }
  return out;
}

class XscpBuilder {
  nodes: XscpNode[] = [];
  styles: XscpNode[] = [];
  assets: XscpNode[] = [];
  private classNameToStyleId = new Map<string, string>();

  resolveClasses(el: Element): string[] {
    const classIds: string[] = [];
    const raw = el.getAttribute("class")?.trim();
    const names = raw ? raw.split(/\s+/).filter(Boolean) : [];
    for (const name of names) {
      let sid = this.classNameToStyleId.get(name);
      if (!sid) {
        sid = genId();
        this.classNameToStyleId.set(name, sid);
        this.styles.push({
          _id: sid,
          fake: false,
          type: "class",
          name,
          namespace: "",
          comb: "",
          styleLess: "",
          variants: {},
          children: [],
          selector: null,
        });
      }
      classIds.push(sid);
    }

    if (el instanceof HTMLElement && el.hasAttribute("style") && el.getAttribute("style")!.trim()) {
      const less = inlineStyleToLess(el);
      if (less) {
        const sid = genId();
        this.styles.push({
          _id: sid,
          fake: false,
          type: "class",
          name: `wfc-inline-${sid.slice(0, 8)}`,
          namespace: "",
          comb: "",
          styleLess: less,
          variants: {},
          children: [],
          selector: null,
        });
        classIds.push(sid);
      }
    }

    return classIds;
  }

  /** Text leaves are appended when visited (always after their parent was already pushed). */
  addTextNode(text: string): string {
    const id = genId();
    this.nodes.push({ _id: id, text: true, v: text });
    return id;
  }

  htmlEmbed(outerHtml: string): string {
    const id = genId();
    this.nodes.push({
      _id: id,
      type: "HtmlEmbed",
      tag: "div",
      classes: [],
      children: [],
      v: outerHtml,
      data: {
        embed: {
          type: "html",
          meta: {
            html: outerHtml,
            div: false,
            iframe: false,
            script: false,
            compilable: false,
          },
        },
        insideRTE: false,
        attr: { id: "" },
        xattr: [],
        search: { exclude: false },
        visibility: { conditions: [] },
        displayName: "",
      },
    });
    return id;
  }

  convertElement(el: Element): string | null {
    const tag = el.tagName.toLowerCase();

    if (tag === "script" || tag === "style" || tag === "noscript") {
      return null;
    }

    const isSvg =
      tag === "svg" ||
      el.namespaceURI === "http://www.w3.org/2000/svg";
    if (isSvg) {
      return this.htmlEmbed(el.outerHTML);
    }

    if (tag === "img") {
      return this.convertImage(el as HTMLImageElement);
    }

    if (tag === "br") {
      return this.convertDom(el, "br");
    }

    if (tag === "h1" || tag === "h2" || tag === "h3" || tag === "h4" || tag === "h5" || tag === "h6") {
      return this.convertHeading(el, tag);
    }

    if (tag === "p") {
      return this.convertParagraph(el);
    }

    if (tag === "a") {
      return this.convertLink(el as HTMLAnchorElement);
    }

    if (tag === "button") {
      return this.convertDom(el, "button");
    }

    if (
      tag === "span" ||
      tag === "strong" ||
      tag === "b" ||
      tag === "em" ||
      tag === "i" ||
      tag === "small" ||
      tag === "code"
    ) {
      return this.convertInline(el, tag);
    }

    if (tag === "input") {
      return this.convertDom(el, "input");
    }

    if (tag === "textarea" || tag === "select") {
      return this.convertDom(el, tag);
    }

    if (tag === "iframe" || tag === "video" || tag === "audio" || tag === "canvas") {
      return this.htmlEmbed(el.outerHTML);
    }

    return this.convertDom(el, tag);
  }

  private convertImage(el: HTMLImageElement): string {
    const id = genId();
    const classes = this.resolveClasses(el);
    const src = el.getAttribute("src") || "";
    const alt = el.getAttribute("alt") || "";

    this.nodes.push({
      _id: id,
      type: "Image",
      tag: "img",
      classes,
      children: [],
      data: {
        attr: {
          src,
          loading: "lazy",
          width: el.getAttribute("width") || "auto",
          height: el.getAttribute("height") || "auto",
          id: el.id || "",
          alt,
        },
        xattr: [],
        search: { exclude: false },
        visibility: { conditions: [] },
        displayName: "",
      },
    });
    return id;
  }

  /**
   * Webflow's paste handler expects `nodes` in depth-first preorder (parent before descendants).
   * Push the element node first, then append children, then assign `children` ids.
   */
  private convertHeading(el: Element, headingTag: string): string {
    const id = genId();
    const classes = this.resolveClasses(el);
    const node: XscpNode = {
      _id: id,
      type: "Heading",
      tag: headingTag,
      classes,
      children: [],
      data: {
        tag: headingTag,
        attr: baseAttr(el),
        xattr: [],
        ...baseVisibilityAndSearch(),
        displayName: "",
      },
    };
    this.nodes.push(node);
    let childIds = this.convertChildNodes(el);
    if (childIds.length === 0) {
      const t = collectTextContent(el).trim() || el.textContent?.trim() || "";
      if (t) childIds = [this.addTextNode(t)];
    }
    node.children = childIds;
    return id;
  }

  private convertParagraph(el: Element): string {
    const id = genId();
    const classes = this.resolveClasses(el);
    const node: XscpNode = {
      _id: id,
      type: "Paragraph",
      tag: "p",
      classes,
      children: [],
      data: {
        attr: baseAttr(el),
        xattr: [],
        ...baseVisibilityAndSearch(),
        displayName: "",
      },
    };
    this.nodes.push(node);
    let childIds = this.convertChildNodes(el);
    if (childIds.length === 0) {
      const t = collectTextContent(el).trim() || el.textContent?.trim() || "";
      if (t) childIds = [this.addTextNode(t)];
    }
    node.children = childIds;
    return id;
  }

  private convertLink(el: HTMLAnchorElement): string {
    const id = genId();
    const classes = this.resolveClasses(el);
    const href = el.getAttribute("href") || "#";
    const node: XscpNode = {
      _id: id,
      type: "Link",
      tag: "a",
      classes,
      children: [],
      data: {
        search: { exclude: false },
        xattr: [],
        block: "",
        displayName: "",
        attr: baseAttr(el),
        visibility: { conditions: [] },
        button: false,
        link: { mode: "external", url: href },
      },
    };
    this.nodes.push(node);
    let childIds = this.convertChildNodes(el);
    if (childIds.length === 0) {
      const t = el.textContent?.trim() || "";
      if (t) childIds = [this.addTextNode(t)];
    }
    node.children = childIds;
    return id;
  }

  private convertInline(el: Element, tag: string): string {
    const id = genId();
    const classes = this.resolveClasses(el);
    const node: XscpNode = {
      _id: id,
      type: "Span",
      tag,
      classes,
      children: [],
      data: {
        attr: baseAttr(el),
        xattr: [],
        ...baseVisibilityAndSearch(),
        displayName: "",
      },
    };
    this.nodes.push(node);
    let childIds = this.convertChildNodes(el);
    if (childIds.length === 0) {
      const t = collectTextContent(el).trim() || el.textContent?.trim() || "";
      if (t) childIds = [this.addTextNode(t)];
    }
    node.children = childIds;
    return id;
  }

  /**
   * Webflow "Custom Element" in Xscp: `type: "DOM"`, outer `tag: "div"`, real tag in `data.tag`,
   * custom attributes in `data.attributes`, optional `data.editable` for containers.
   * @see https://www.flowscriipt.com/tools/webflow-dom-elements (community reference)
   */
  private convertDom(el: Element, htmlTag: string): string {
    const id = genId();
    const classes = this.resolveClasses(el);
    const voidTag = isVoidHtmlTag(htmlTag);
    const attributes = collectDomAttributes(el);

    const data: Record<string, unknown> = {
      tag: htmlTag,
      attributes,
    };
    if (!voidTag) {
      data.editable = true;
    }

    const node: XscpNode = {
      _id: id,
      type: "DOM",
      tag: "div",
      classes,
      children: [],
      data,
    };
    this.nodes.push(node);

    if (voidTag) {
      return id;
    }

    const childIds = this.convertChildNodes(el);
    node.children = childIds;
    return id;
  }

  private convertChildNodes(el: Element): string[] {
    const ids: string[] = [];
    for (const child of Array.from(el.childNodes)) {
      if (child.nodeType === Node.TEXT_NODE) {
        const raw = (child as Text).textContent ?? "";
        if (!raw) continue;
        const t = raw.replace(/\s+/g, " ");
        if (t.trim()) {
          ids.push(this.addTextNode(t));
        }
      } else if (child.nodeType === Node.ELEMENT_NODE) {
        const cid = this.convertElement(child as Element);
        if (cid) ids.push(cid);
      }
    }
    return ids;
  }
}

function normalizeRootElement(doc: Document): Element {
  const body = doc.body;
  const elements = Array.from(body.children);
  if (elements.length === 1) {
    return elements[0]!;
  }
  if (elements.length > 1) {
    const wrap = doc.createElement("div");
    wrap.setAttribute("data-wfc-root", "true");
    for (const e of elements) {
      wrap.appendChild(e);
    }
    return wrap;
  }

  const text = body.textContent?.trim();
  if (text) {
    const p = doc.createElement("p");
    p.textContent = text;
    return p;
  }

  throw new Error("No HTML content found. Paste a snippet with at least one element or text.");
}

/**
 * Parses HTML string and returns Webflow Xscp JSON string ready for writeClipboardXscp.
 */
export function htmlToXscpJson(html: string): string {
  const parser = new DOMParser();
  const doc = parser.parseFromString(html, "text/html");

  const parserError = doc.querySelector("parsererror");
  if (parserError) {
    throw new Error("Could not parse HTML.");
  }

  const root = normalizeRootElement(doc);
  const builder = new XscpBuilder();
  const rootId = builder.convertElement(root);
  if (!rootId) {
    throw new Error("Nothing to convert (content may be only scripts or empty).");
  }

  const payload = {
    nodes: builder.nodes,
    styles: builder.styles,
    assets: builder.assets,
    ix1: [],
    ix2: { interactions: [], events: [], actionLists: [] },
  };

  const xscp = {
    type: "@webflow/XscpData",
    payload,
    meta: {
      unlinkedSymbolCount: 0,
      droppedLinks: 0,
      dynBindRemovedCount: 0,
      dynListBindRemovedCount: 0,
      paginationRemovedCount: 0,
    },
  };

  return JSON.stringify(xscp);
}
