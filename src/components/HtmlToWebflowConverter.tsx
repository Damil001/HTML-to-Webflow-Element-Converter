"use client";

import { useCallback, useMemo, useState } from "react";
import { useCopyToWebflow } from "webflow-clipboard/react";
import { htmlToXscpJson } from "@/lib/htmlToXscp";

const SAMPLE = `<section class="hero">
  <h1>Welcome</h1>
  <p>This paragraph has <strong>bold</strong> and a <a href="https://webflow.com">link</a>.</p>
  <img src="https://uploads-ssl.webflow.com/5db1c76aadcfe25e881680fa/5db86dc421496616bf357c25_placeholder.svg" alt="Placeholder" />
</section>`;

export function HtmlToWebflowConverter() {
  const [html, setHtml] = useState(SAMPLE);
  const [convertError, setConvertError] = useState<string | null>(null);
  const { copyToWebflow, status, error, successMessage, reset } = useCopyToWebflow();

  const xscpJson = useMemo(() => {
    if (!html.trim()) return null;
    try {
      return htmlToXscpJson(html);
    } catch (e) {
      return null;
    }
  }, [html]);

  const handleCopy = useCallback(() => {
    setConvertError(null);
    reset();
    try {
      const json = htmlToXscpJson(html);
      copyToWebflow(json);
    } catch (e) {
      setConvertError(e instanceof Error ? e.message : "Conversion failed.");
    }
  }, [html, copyToWebflow, reset]);

  return (
    <div className="mx-auto flex w-full max-w-4xl flex-col gap-8 px-4 py-12 sm:px-6">
      <header className="space-y-2">
        <h1 className="text-2xl font-semibold tracking-tight text-zinc-900 dark:text-zinc-50">
          HTML → Webflow
        </h1>
        <p className="max-w-2xl text-sm leading-relaxed text-zinc-600 dark:text-zinc-400">
          Paste HTML below, then use the Copy for Webflow button. Open the Webflow Designer,
          click the canvas or an element in the Navigator, and press{" "}
          <kbd className="rounded border border-zinc-300 bg-zinc-100 px-1.5 py-0.5 font-mono text-xs dark:border-zinc-600 dark:bg-zinc-800">
            Ctrl+V
          </kbd>{" "}
          (Windows) or{" "}
          <kbd className="rounded border border-zinc-300 bg-zinc-100 px-1.5 py-0.5 font-mono text-xs dark:border-zinc-600 dark:bg-zinc-800">
            Cmd+V
          </kbd>{" "}
          (Mac). Structural HTML (section, div, details, table cells, etc.) is pasted as Webflow Custom
          Elements (clipboard{" "}
          <code className="rounded bg-zinc-100 px-1 py-0.5 font-mono text-[0.7rem] dark:bg-zinc-800">
            type: DOM
          </code>
          ). Headings, paragraphs, links, and images stay as native Webflow elements. SVG and some
          media still use HTML embeds.
        </p>
      </header>

      <div className="flex flex-col gap-3">
        <label htmlFor="html-input" className="text-sm font-medium text-zinc-800 dark:text-zinc-200">
          HTML
        </label>
        <textarea
          id="html-input"
          value={html}
          onChange={(e) => {
            setHtml(e.target.value);
            setConvertError(null);
            reset();
          }}
          spellCheck={false}
          className="min-h-[220px] w-full resize-y rounded-lg border border-zinc-200 bg-white p-4 font-mono text-sm leading-relaxed text-zinc-900 shadow-sm outline-none ring-zinc-400 focus:border-zinc-400 focus:ring-2 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100 dark:focus:border-zinc-500 dark:focus:ring-zinc-600"
          placeholder="Paste your HTML snippet…"
        />
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <button
          type="button"
          onClick={handleCopy}
          disabled={!html.trim()}
          className="inline-flex items-center justify-center rounded-lg bg-zinc-900 px-5 py-2.5 text-sm font-medium text-white transition hover:bg-zinc-800 disabled:cursor-not-allowed disabled:opacity-50 dark:bg-zinc-100 dark:text-zinc-900 dark:hover:bg-zinc-200"
        >
          Copy for Webflow
        </button>
        {xscpJson && (
          <span className="text-xs text-zinc-500 dark:text-zinc-400">
            {Math.round(xscpJson.length / 1024)} KB clipboard payload
          </span>
        )}
      </div>

      {(convertError || error) && (
        <p className="text-sm text-red-600 dark:text-red-400" role="alert">
          {convertError || error}
        </p>
      )}

      {status === "ok" && successMessage && (
        <p className="text-sm text-emerald-700 dark:text-emerald-400">{successMessage}</p>
      )}

      <details className="rounded-lg border border-zinc-200 bg-zinc-50 dark:border-zinc-700 dark:bg-zinc-900/50">
        <summary className="cursor-pointer px-4 py-3 text-sm font-medium text-zinc-700 dark:text-zinc-300">
          Preview generated JSON (optional)
        </summary>
        <pre className="max-h-64 overflow-auto border-t border-zinc-200 p-4 font-mono text-xs text-zinc-800 dark:border-zinc-700 dark:text-zinc-200">
          {xscpJson ?? (html.trim() ? "// Fix HTML errors above to see JSON" : "// Enter HTML to see JSON")}
        </pre>
      </details>
    </div>
  );
}
