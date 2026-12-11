import { CaptureUpdateAction } from "@excalidraw/history";

import { TextIcon } from "../components/icons";

import { register } from "./register";

export const actionToggleTextAutocomplete = register({
  name: "textAutocomplete",
  label: "labels.textAutocomplete",
  icon: TextIcon,
  keywords: ["autocomplete", "complete", "suggest", "words", "typing"],
  // text can't be edited in view mode
  viewMode: false,
  trackEvent: {
    category: "canvas",
    predicate: (appState) => !appState.isTextAutocompleteEnabled,
  },
  perform(elements, appState) {
    return {
      appState: {
        ...appState,
        isTextAutocompleteEnabled: !this.checked!(appState),
      },
      captureUpdate: CaptureUpdateAction.NEVER,
    };
  },
  checked: (appState) => appState.isTextAutocompleteEnabled,
});
