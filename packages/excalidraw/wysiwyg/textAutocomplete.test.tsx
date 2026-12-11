import { KEYS } from "@excalidraw/common";

import { actionToggleTextAutocomplete } from "../actions";
import { Excalidraw } from "../index";
import { API } from "../tests/helpers/api";
import { Keyboard } from "../tests/helpers/ui";
import { getTextEditor } from "../tests/queries/dom";
import {
  act,
  fireEvent,
  render,
  screen,
  unmountComponent,
} from "../tests/test-utils";

import { getTextSuggestions } from "./textAutocomplete";

const { h } = window;

const suggest = (text: string, words: string[], caret = text.length) =>
  getTextSuggestions(
    text,
    caret,
    words.reduce(
      (counts, word) => counts.set(word, (counts.get(word) ?? 0) + 1),
      new Map<string, number>(),
    ),
  )?.suggestions ?? [];

describe("getTextSuggestions()", () => {
  it("completes the word at the caret, whatever its casing", () => {
    expect(suggest("my auth", ["Authentication", "Payment"])).toEqual([
      "Authentication",
    ]);
    expect(suggest("AUTH", ["Authentication"])).toEqual(["Authentication"]);
  });

  it("ranks by frequency, then by length", () => {
    expect(
      suggest("ser", ["serialize", "serverless", "server", "serverless"]),
    ).toEqual(["serverless", "server", "serialize"]);
  });

  it("suggests a word once, in its most common casing", () => {
    expect(suggest("pay", ["PAYMENT", "Payment", "Payment"])).toEqual([
      "Payment",
    ]);
  });

  it("suggests words from elsewhere in the text", () => {
    expect(suggest("gateway\ngat", [])).toEqual(["gateway"]);
  });

  it("doesn't suggest inside a word, after one, or for a short or complete one", () => {
    expect(suggest("auth", ["authentication"], 2)).toEqual([]);
    expect(suggest("auth ", ["authentication"])).toEqual([]);
    expect(suggest("a", ["authentication"])).toEqual([]);
    expect(suggest("Server", ["server"])).toEqual([]);
  });

  it("supports other scripts", () => {
    expect(suggest("при", ["привет"])).toEqual(["привет"]);
    expect(suggest("Ém", ["émission"])).toEqual(["émission"]);
  });
});

describe("text autocomplete", () => {
  unmountComponent();

  const getOptions = () =>
    screen.queryAllByRole("option").map((option) => option.textContent);

  const getSelected = () =>
    screen.getByRole("option", { selected: true }).textContent;

  const type = (editor: HTMLTextAreaElement, value: string) =>
    fireEvent.input(editor, { target: { value } });

  const edit = async (value: string, props = {}) => {
    await render(<Excalidraw handleKeyboardGlobally={true} {...props} />);
    const edited = API.createElement({ type: "text", text: "x" });
    API.setElements([
      API.createElement({ type: "text", text: "Server Serverless" }),
      API.createElement({ type: "text", text: "Server" }),
      API.createElement({ type: "text", text: "Serial", isDeleted: true }),
      edited,
    ]);
    API.setSelectedElements([edited]);
    Keyboard.keyPress(KEYS.ENTER);
    const editor = await getTextEditor();
    type(editor, value);
    return editor;
  };

  it("suggests words on the canvas, and Tab accepts one", async () => {
    const editor = await edit("my ser");
    expect(getOptions().map((text) => text?.replace("Tab", ""))).toEqual([
      "Server",
      "Serverless",
    ]);
    fireEvent.keyDown(editor, { key: KEYS.TAB });
    expect(editor.value).toBe("my Server");
    expect(editor.selectionStart).toBe("my Server".length);
    expect(getOptions()).toEqual([]);
    expect(h.elements.at(-1)).toMatchObject({ originalText: "my Server" });
  });

  it("keeps the text after the caret", async () => {
    const editor = await edit("x");
    fireEvent.input(editor, {
      target: { value: "ser -> db", selectionStart: 3, selectionEnd: 3 },
    });
    fireEvent.keyDown(editor, { key: KEYS.TAB });
    expect(editor.value).toBe("Server -> db");
  });

  it("is navigable, then Enter accepts", async () => {
    const editor = await edit("ser");
    expect(editor).toHaveAttribute(
      "aria-activedescendant",
      "text-autocomplete-0",
    );
    fireEvent.keyDown(editor, { key: KEYS.ARROW_DOWN });
    expect(getSelected()).toContain("Serverless");
    fireEvent.keyDown(editor, { key: KEYS.ARROW_DOWN });
    expect(getSelected()).not.toContain("Serverless");
    fireEvent.keyDown(editor, { key: KEYS.ARROW_UP });
    fireEvent.keyDown(editor, { key: KEYS.ENTER });
    expect(editor.value).toBe("Serverless");
  });

  it("leaves Enter alone until navigated", async () => {
    const editor = await edit("ser");
    // (not prevented: the browser inserts the line break)
    expect(fireEvent.keyDown(editor, { key: KEYS.ENTER })).toBe(true);
    expect(editor.value).toBe("ser");
  });

  it("leaves Escape alone until navigated", async () => {
    const editor = await edit("ser");
    fireEvent.keyDown(editor, { key: KEYS.ESCAPE });
    expect(h.state.editingTextElement).toBe(null);
    expect(getOptions()).toEqual([]);
  });

  it("Escape closes it once navigated, and only then ends the edit", async () => {
    const editor = await edit("ser");
    fireEvent.keyDown(editor, { key: KEYS.ARROW_DOWN });
    fireEvent.keyDown(editor, { key: KEYS.ESCAPE });
    expect(getOptions()).toEqual([]);
    expect(h.state.editingTextElement).not.toBe(null);
    fireEvent.keyDown(editor, { key: KEYS.ESCAPE });
    expect(h.state.editingTextElement).toBe(null);
  });

  it("accepts by click, without ending the edit", async () => {
    const editor = await edit("ser");
    const option = screen.getAllByRole("option")[1];
    expect(fireEvent.mouseDown(option)).toBe(false);
    fireEvent.click(option);
    expect(editor.value).toBe("Serverless");
    expect(h.state.editingTextElement).not.toBe(null);
  });

  it("closes when the caret moves away", async () => {
    const editor = await edit("ser");
    act(() => editor.setSelectionRange(1, 1));
    fireEvent(document, new Event("selectionchange"));
    expect(getOptions()).toEqual([]);
  });

  it("still indents on Tab without suggestions", async () => {
    const editor = await edit("xyz");
    expect(getOptions()).toEqual([]);
    fireEvent.keyDown(editor, { key: KEYS.TAB });
    expect(editor.value).toBe("    xyz");
  });

  it("can be turned off, and back on", async () => {
    const editor = await edit("xyz");
    const toggle = () =>
      act(() =>
        h.app.actionManager.executeAction(actionToggleTextAutocomplete),
      );

    toggle();
    expect(h.state.isTextAutocompleteEnabled).toBe(false);
    type(editor, "ser");
    expect(getOptions()).toEqual([]);
    fireEvent.keyDown(editor, { key: KEYS.TAB });
    expect(editor.value).toBe("    ser");

    toggle();
    type(editor, "ser");
    expect(getOptions().length).toBe(2);
  });

  it("is off in zen mode, and without the default UI", async () => {
    await edit("ser", { zenModeEnabled: true });
    expect(getOptions()).toEqual([]);
    unmountComponent();
    await edit("ser", { ui: false });
    expect(getOptions()).toEqual([]);
  });
});
