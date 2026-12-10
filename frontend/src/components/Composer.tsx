// Zone de saisie multiligne à orientation automatique (F-UI-01) : 4 à 500 caractères,
// Entrée envoie, Maj+Entrée va à la ligne.
import { useState } from "react";

import { MAX_CHARS, MIN_CHARS } from "../lib/labels";
import { Icon } from "./Icons";

export default function Composer({
  disabled,
  onSend,
  placeholder = "Écrivez en arabe, en arabizi ou en darija mêlée de français…",
  label = "Votre message",
  minChars = MIN_CHARS,
}: {
  disabled: boolean;
  onSend: (text: string) => void;
  placeholder?: string;
  label?: string;
  minChars?: number;
}) {
  const [text, setText] = useState("");
  const length = text.trim().length;
  const valid = length >= minChars && length <= MAX_CHARS;

  function submit(): void {
    if (!valid || disabled) return;
    onSend(text.trim());
    setText("");
  }

  return (
    <form
      className="flex items-end gap-3 rounded-bouton p-1 transition focus-within:ring-4 focus-within:ring-vif/15"
      onSubmit={(event) => {
        event.preventDefault();
        submit();
      }}
    >
      <div className="flex-1">
        <label htmlFor="message" className="sr-only">
          {label}
        </label>
        <textarea
          id="message"
          dir="auto"
          rows={2}
          maxLength={MAX_CHARS}
          className="min-h-14 w-full resize-none rounded-bouton bg-transparent px-2 py-2 text-base leading-relaxed text-texte placeholder:text-texte-2 focus:outline-none focus-visible:outline-none"
          placeholder={placeholder}
          value={text}
          onChange={(event) => setText(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) {
              event.preventDefault();
              submit();
            }
          }}
          aria-describedby="message-aide"
        />
        <p id="message-aide" className="px-2 pt-1 text-xs text-texte-2">
          {length > 0 && length < minChars
            ? `${minChars} caractères minimum.`
            : `${length}/${MAX_CHARS} · Entrée pour envoyer, Maj+Entrée pour aller à la ligne.`}
        </p>
      </div>
      <button
        type="submit"
        className="bouton-principal mb-6 min-w-11 px-5"
        disabled={!valid || disabled}
      >
        <Icon name="send" className="size-4" />
        Envoyer
      </button>
    </form>
  );
}
