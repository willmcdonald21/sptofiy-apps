/**
 * Set a button's name, and its icon if it has one. The name is read aloud and
 * shown as a tooltip; `words` writes it on the button too, for when an icon
 * alone would be unclear.
 */
export function label(button, text, { icon = null, words = false } = {}) {
  button.ariaLabel = text;
  button.title = words ? '' : text;
  button.querySelector('span').textContent = text;
  if (icon) button.querySelector('use').setAttribute('href', `#i-${icon}`);
  button.classList.toggle('words', words);
}
