// Kural's colours as VS Code's: the two themes of bridge/themes are made from this with Peacock (bridge/make-themes.mjs),
// and for another accent the host sends only the colours that differ (workbench.colorCustomizations).
import { makeTokens } from "./colors.mjs";

export function workbenchColors(accent, mode, tone = "") {
  const t = makeTokens(accent, mode, tone), v = (k) => t["--" + k];
  const bg = v("surface-1"), work = v("surface-2"), up = v("surface-3"), raised = v("surface-4"), line = v("border-subtle"), line2 = v("border-strong");
  const t1 = v("text-primary"), t2 = v("text-secondary"), t3 = v("text-muted"), acc = v("accent-fill"), on = v("accent-on-fill"), link = v("accent-text"), focus = v("accent-focus");
  const hov = t1 + "0F", sel = t1 + "1A", none = "#00000000";      // selection is grey; colour only for the main button, focus and what is on
  return {
    foreground: t1, descriptionForeground: t3, disabledForeground: v("text-faint"), "icon.foreground": t2, errorForeground: v("removed-text"), focusBorder: focus,
    "widget.border": line2, "widget.shadow": "#00000040", "selection.background": v("selection-alpha"), "textLink.foreground": link, "textLink.activeForeground": link, "progressBar.background": acc,
    "textCodeBlock.background": bg, "textBlockQuote.background": bg, "textBlockQuote.border": line2, "textPreformat.foreground": t1,
    "button.background": acc, "button.foreground": on, "button.hoverBackground": v("accent-fill-hover"), "button.secondaryBackground": raised, "button.secondaryForeground": t1, "button.secondaryHoverBackground": line2,
    "checkbox.background": up, "checkbox.border": line2, "dropdown.background": up, "dropdown.border": line2, "dropdown.foreground": t1,
    "input.background": up, "input.border": line2, "input.foreground": t1, "input.placeholderForeground": t3, "inputOption.activeBackground": v("accent-soft"), "inputOption.activeBorder": focus, "inputOption.activeForeground": t1,
    "badge.background": raised, "badge.foreground": t1,
    "list.activeSelectionBackground": sel, "list.activeSelectionForeground": t1, "list.inactiveSelectionBackground": sel, "list.hoverBackground": hov, "list.focusBackground": sel, "list.focusOutline": focus, "list.highlightForeground": link,
    "activityBar.background": bg, "activityBar.foreground": t1, "activityBar.inactiveForeground": t3, "activityBar.border": line, "activityBar.activeBorder": acc, "activityBarBadge.background": raised, "activityBarBadge.foreground": t1,
    "sideBar.background": bg, "sideBar.foreground": t2, "sideBar.border": line, "sideBarTitle.foreground": t1, "sideBarSectionHeader.background": bg, "sideBarSectionHeader.foreground": t2, "sideBarSectionHeader.border": line,
    "editor.background": work, "editor.foreground": v("syntax-variable"), "editorLineNumber.foreground": v("text-faint"), "editorLineNumber.activeForeground": t2, "editorCursor.foreground": link,
    "editor.selectionBackground": v("selection-alpha"), "editor.inactiveSelectionBackground": v("selection-idle-alpha"), "editor.rangeHighlightBackground": v("selection-idle-alpha"), "editor.symbolHighlightBackground": v("selection-idle-alpha"), "editor.lineHighlightBackground": line + "59", "editor.lineHighlightBorder": none,
    "editor.findMatchBackground": v("find-alpha"), "editor.findMatchHighlightBackground": v("find-alpha"), "editorGhostText.foreground": v("text-faint"),
    "editorIndentGuide.background1": line, "editorIndentGuide.activeBackground1": line2, "editorWhitespace.foreground": line2,
    "editorGutter.addedBackground": v("added-text"), "editorGutter.modifiedBackground": v("info-text"), "editorGutter.deletedBackground": v("removed-text"),
    "editorError.foreground": v("removed-text"), "editorWarning.foreground": v("warning-text"), "editorInfo.foreground": v("info-text"),
    "diffEditor.insertedLineBackground": v("added-line-alpha"), "diffEditor.insertedTextBackground": v("added-word-alpha"), "diffEditor.removedLineBackground": v("removed-line-alpha"), "diffEditor.removedTextBackground": v("removed-word-alpha"),
    "editorWidget.background": up, "editorWidget.border": line2, "editorSuggestWidget.background": up, "editorSuggestWidget.border": line2, "editorSuggestWidget.selectedBackground": sel, "editorSuggestWidget.selectedForeground": t1, "editorSuggestWidget.highlightForeground": link, "editorHoverWidget.background": up, "editorHoverWidget.border": line2,
    // the Ctrl K box is VS Code's comment widget: without these it takes the focus colour for its lines and a grey of its own
    "editorCommentsWidget.unresolvedBorder": line2, "editorCommentsWidget.resolvedBorder": line2, "editorCommentsWidget.replyInputBackground": up, "editorCommentsWidget.rangeBackground": t1 + "0A", "editorCommentsWidget.rangeActiveBackground": t1 + "0F",
    // peek views (go to definition, references) are "info" blue with their own greys
    "peekView.border": line2, "peekViewTitle.background": up, "peekViewTitleLabel.foreground": t1, "peekViewTitleDescription.foreground": t3, "peekViewResult.background": up, "peekViewResult.fileForeground": t1, "peekViewResult.lineForeground": t2, "peekViewResult.selectionBackground": sel, "peekViewResult.selectionForeground": t1, "peekViewResult.matchHighlightBackground": v("find-alpha"), "peekViewEditor.background": work, "peekViewEditorGutter.background": work, "peekViewEditor.matchHighlightBackground": v("find-alpha"),
    // the small blues left in the find, suggest and hover boxes and the lists of quick open
    "editorSuggestWidget.focusHighlightForeground": link, "list.focusHighlightForeground": link, "editorHoverWidget.statusBarBackground": up, "editorWidget.resizeBorder": line2, "pickerGroup.foreground": t3, "pickerGroup.border": line, "editorMarkerNavigation.background": up, "inputValidation.infoBorder": line2, "inputValidation.infoBackground": up, "notificationLink.foreground": link, "notificationsInfoIcon.foreground": t2,
    "quickInput.background": up, "quickInputList.focusBackground": sel, "quickInputList.focusForeground": t1,
    "menu.background": up, "menu.foreground": t1, "menu.border": line2, "menu.selectionBackground": sel, "menu.selectionForeground": t1, "menu.separatorBackground": line,
    "notifications.background": up, "notifications.border": line, "keybindingLabel.background": raised, "keybindingLabel.foreground": t2, "keybindingLabel.border": line2,
    "editorGroup.border": line, "editorGroupHeader.tabsBackground": bg, "editorGroupHeader.tabsBorder": line, "tab.activeBackground": work, "tab.activeForeground": t1, "tab.inactiveBackground": bg, "tab.inactiveForeground": t3, "tab.border": line, "tab.activeBorderTop": none, "tab.hoverBackground": hov,
    "breadcrumb.background": work, "breadcrumb.foreground": t3, "breadcrumb.focusForeground": t1,
    "panel.background": work, "panel.border": line, "panelTitle.activeForeground": t1, "panelTitle.inactiveForeground": t3, "panelTitle.activeBorder": acc,
    "terminal.foreground": t1, "terminal.ansiYellow": v("warning-text"), "terminal.background": work, "terminalCursor.foreground": link, "terminal.selectionBackground": v("selection-alpha"),
    "statusBar.background": bg, "statusBar.foreground": t2, "statusBar.border": line, "statusBar.noFolderBackground": bg, "statusBar.debuggingBackground": bg, "statusBar.debuggingForeground": v("warning-text"), "statusBarItem.prominentBackground": hov, "statusBarItem.prominentForeground": t1, "statusBarItem.hoverBackground": hov, "statusBarItem.remoteBackground": bg, "statusBarItem.remoteForeground": t2,
    "titleBar.activeBackground": bg, "titleBar.activeForeground": t1, "titleBar.inactiveBackground": bg, "titleBar.border": line,
    "scrollbarSlider.background": line2 + "80", "scrollbarSlider.hoverBackground": line2, "scrollbarSlider.activeBackground": line2,
    "gitDecoration.addedResourceForeground": v("added-text"), "gitDecoration.untrackedResourceForeground": v("added-text"), "gitDecoration.modifiedResourceForeground": v("warning-text"), "gitDecoration.deletedResourceForeground": v("removed-text"), "gitDecoration.ignoredResourceForeground": v("text-faint"),
  };
}

export function tokenColors(accent, mode) {
  const t = makeTokens(accent, mode), of = (k, ...scope) => ({ scope, settings: { foreground: t["--syntax-" + k] } });
  return [
    of("comment", "comment", "punctuation.definition.comment"),
    of("keyword", "keyword", "storage", "constant.language", "variable.language", "entity.name.tag"),
    of("string", "string", "constant.other.symbol"),
    of("number", "constant.numeric"),
    of("function", "entity.name.function", "support.function", "meta.function-call.generic"),
    of("type", "entity.name.type", "entity.name.class", "support.type", "support.class", "entity.other.inherited-class"),
    of("variable", "variable", "meta.definition.variable", "punctuation", "keyword.operator"),
    // a ```diff block (Kural's change under the lines it is for)
    // Markdown source: a heading, bold, italic and code in a line stand out
    { scope: ["markup.heading", "entity.name.section"], settings: { foreground: t["--syntax-keyword"], fontStyle: "bold" } },
    { scope: ["markup.bold"], settings: { fontStyle: "bold" } }, { scope: ["markup.italic"], settings: { fontStyle: "italic" } },
    { scope: ["markup.inline.raw", "markup.fenced_code.block", "markup.raw"], settings: { foreground: t["--syntax-string"] } },
    { scope: ["markup.inserted", "punctuation.definition.inserted"], settings: { foreground: t["--added-text"] } },
    { scope: ["markup.deleted", "punctuation.definition.deleted"], settings: { foreground: t["--removed-text"] } },
  ];
}

/** What a theme file holds. */
export const theme = (mode) => ({ name: mode === "light" ? "Kural Light" : "Kural Dark", type: mode, semanticHighlighting: true, colors: workbenchColors("peacock", mode), tokenColors: tokenColors("peacock", mode) });

/** The "look" message for a bridge: from the app's look. (A project's own colour is in its workspace file: model.js.) */
export function lookMessage(look) {
  const accent = look.hue ?? look.accent ?? "peacock", tone = String(look.tone || ""), mode = look.mode === "light" ? "light" : "dark";
  const diff = (m) => { const base = workbenchColors("peacock", m); return Object.fromEntries(Object.entries(workbenchColors(accent, m, tone)).filter(([k, v]) => base[k] !== v)); };
  return { mode, colors: { system: look.mode === "system", dark: diff("dark"), light: diff("light") }, ui: String(look.ui || ""), code: String(look.code || ""), size: Number(look.size) || 13 };
}
