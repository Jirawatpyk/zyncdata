/** The monogram's letter (LogoFrame): the first letter or digit of a system's name */
export function initialOf(name: string): string {
  return ((name.match(/[\p{L}\p{N}]/u) || ['?'])[0]).toUpperCase()
}
