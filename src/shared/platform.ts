/**
 * The texts of the app are written with Windows words. This turns them into the words of the system
 * the app runs on. Only for fixed texts, never for names the user typed.
 */
export function platformText(text: string, platform: string): string {
  if (platform !== 'linux' && platform !== 'darwin') return text
  return text
    .replace(/recycle bin/g, 'trash')
    .replace(/reinstalling Windows/g, 'reinstalling your system')
}
