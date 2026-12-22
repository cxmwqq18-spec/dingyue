"use client";

import { useEffect } from "react";

/** Presentation-only: switching the prompt style updates the editable prompt
 * textarea so the selected style and prompt stay paired on submit. */
export function PromptBoxSync() {
  useEffect(() => {
    const field = document.querySelector<HTMLTextAreaElement>("#v-landing-prompt");
    const form = field?.closest("form");
    if (!field || !form) return;
    const radios = Array.from(form.querySelectorAll<HTMLInputElement>('input[name="style"]'));
    const apply = () => {
      const checked = radios.find((radio) => radio.checked);
      if (checked?.dataset.prompt) field.value = checked.dataset.prompt;
    };
    radios.forEach((radio) => radio.addEventListener("change", apply));
    return () => radios.forEach((radio) => radio.removeEventListener("change", apply));
  }, []);
  return null;
}
