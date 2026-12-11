import { useLayoutEffect, useRef } from "react";

import { clamp } from "@excalidraw/math";

import { atom, useAtomValue } from "../editor-jotai";
import { t } from "../i18n";
import { getShortcutKey } from "../shortcut";

import { getDropdownMenuItemClassName } from "./dropdownMenu/common";
import MenuItemContent from "./dropdownMenu/DropdownMenuItemContent";

import "./TextAutocomplete.scss";

import type App from "./App";

export const TEXT_AUTOCOMPLETE_ID = "text-autocomplete";

/** between the line being typed and the menu */
const GAP = 6;
/** from the menu's edge to its text, which lines up with the word's */
const TEXT_INSET = 12;
/** between the menu and the editor's edges */
const VIEWPORT_PADDING = 8;

export const getTextAutocompleteOptionId = (index: number) =>
  `${TEXT_AUTOCOMPLETE_ID}-${index}`;

/** suggestions for the word being typed (see textWysiwyg) */
export const textAutocompleteAtom = atom<{
  /** the editor it's for (the store is shared by all editors on a page) */
  app: App;
  /** the word on screen, relative to the editor */
  anchor: { left: number; top: number; bottom: number };
  suggestions: readonly string[];
  selectedIndex: number;
  onSelect: (suggestion: string) => void;
  onHover: (index: number) => void;
} | null>(null);

export const TextAutocomplete = ({ app }: { app: App }) => {
  const autocomplete = useAtomValue(textAutocompleteAtom);
  const ref = useRef<HTMLDivElement>(null);

  // (every render: typing changes both the anchor and the menu's size)
  useLayoutEffect(() => {
    const menu = ref.current;
    if (!menu || !autocomplete) {
      return;
    }
    const { anchor } = autocomplete;
    const { width, height } = app.state;
    const left = clamp(
      anchor.left - TEXT_INSET,
      VIEWPORT_PADDING,
      Math.max(VIEWPORT_PADDING, width - menu.offsetWidth - VIEWPORT_PADDING),
    );
    const below = anchor.bottom + GAP;
    const above = anchor.top - GAP - menu.offsetHeight;
    const top =
      below + menu.offsetHeight + VIEWPORT_PADDING > height && above > 0
        ? above
        : below;
    menu.style.transform = `translate(${Math.round(left)}px, ${Math.round(
      top,
    )}px)`;
  });

  if (!autocomplete || autocomplete.app !== app) {
    return null;
  }

  return (
    <div
      ref={ref}
      id={TEXT_AUTOCOMPLETE_ID}
      className="TextAutocomplete dropdown-menu manual-hover"
      role="listbox"
      aria-label={t("labels.textAutocomplete")}
      // keep the focus, and thus the edit, in the text editor
      onMouseDown={(event) => event.preventDefault()}
    >
      {autocomplete.suggestions.map((suggestion, index) => {
        const isSelected = index === autocomplete.selectedIndex;
        return (
          <div
            key={suggestion}
            id={getTextAutocompleteOptionId(index)}
            className={getDropdownMenuItemClassName("", isSelected)}
            role="option"
            aria-selected={isSelected}
            // (not on enter: the menu may open under a resting pointer)
            onPointerMove={() => !isSelected && autocomplete.onHover(index)}
            onClick={() => autocomplete.onSelect(suggestion)}
          >
            <MenuItemContent
              shortcut={isSelected ? getShortcutKey("Tab") : undefined}
            >
              {suggestion}
            </MenuItemContent>
          </div>
        );
      })}
    </div>
  );
};
