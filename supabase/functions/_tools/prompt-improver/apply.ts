// Writes an accepted prompt into its source file by swapping the exact old text for the new.

/** Returns the file text with the prompt replaced. Throws unless the old prompt occurs exactly once. */
export function replacePrompt(fileText: string, oldPrompt: string, newPrompt: string): string {
  if (!oldPrompt) throw new Error('Old prompt is empty');
  const first = fileText.indexOf(oldPrompt);
  if (first === -1) throw new Error('Old prompt not found in the source file');
  if (fileText.indexOf(oldPrompt, first + 1) !== -1) throw new Error('Old prompt occurs more than once in the source file');
  return fileText.slice(0, first) + newPrompt + fileText.slice(first + oldPrompt.length);
}

export async function applyPrompt(path: string | URL, oldPrompt: string, newPrompt: string): Promise<void> {
  const text = await Deno.readTextFile(path);
  await Deno.writeTextFile(path, replacePrompt(text, oldPrompt, newPrompt));
}
